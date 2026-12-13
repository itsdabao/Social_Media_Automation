import type { PostDraftRepository } from "../../../post-drafts/application/ports/post-draft.repository.port.js";
import { detectImageType } from "../../domain/detect-image-type.ts";
import {
  buildDraftImageKey,
  isImageWithinSizeLimit,
} from "../../domain/image-rules.ts";
import type {
  MediaAsset,
  MediaAssetRepository,
} from "../ports/media-asset.repository.port.js";
import { MediaStorageError } from "../ports/media-storage.port.ts";
import type { MediaStorage } from "../ports/media-storage.port.js";

export interface UploadDraftImageDependencies {
  readonly drafts: Pick<PostDraftRepository, "findById">;
  readonly assets: MediaAssetRepository;
  readonly storage: MediaStorage;
  readonly createAssetId: () => string;
}

export interface UploadDraftImageInput {
  readonly ownerId: string;
  readonly draftId: string;
  readonly bytes: Buffer;
}

export type UploadDraftImageResult =
  | { readonly status: "uploaded"; readonly asset: MediaAsset }
  | {
      readonly status:
        | "draft_not_found"
        | "unsupported_type"
        | "too_large"
        | "already_attached"
        | "storage_unavailable";
    };

export async function uploadDraftImage(
  dependencies: UploadDraftImageDependencies,
  input: UploadDraftImageInput,
): Promise<UploadDraftImageResult> {
  // Ownership is checked first so a caller cannot probe other users' drafts
  // with differently shaped files.
  const draft = await dependencies.drafts.findById({
    draftId: input.draftId,
    ownerId: input.ownerId,
  });
  if (!draft) {
    return { status: "draft_not_found" };
  }

  // The type comes from the file's own bytes, never from a caller-supplied
  // header or file name.
  const contentType = detectImageType(input.bytes);
  if (!contentType) {
    return { status: "unsupported_type" };
  }
  if (!isImageWithinSizeLimit(input.bytes.length)) {
    return { status: "too_large" };
  }

  // Cheap early exit that avoids writing an object we would have to orphan.
  // The unique constraint in create() remains the real guard against races.
  const existingAsset = await dependencies.assets.findByDraftId(draft.id);
  if (existingAsset) {
    return { status: "already_attached" };
  }

  const assetId = dependencies.createAssetId();
  const storageKey = buildDraftImageKey({
    ownerId: input.ownerId,
    draftId: draft.id,
    assetId,
    contentType,
  });

  // The object is written before the row. A failure in between leaves an
  // unreferenced object, which is harmless. The reverse order could leave a row
  // that points to a file that does not exist.
  try {
    await dependencies.storage.put({
      key: storageKey,
      bytes: input.bytes,
      contentType,
    });
  } catch (error: unknown) {
    if (error instanceof MediaStorageError) {
      return { status: "storage_unavailable" };
    }
    throw error;
  }

  const created = await dependencies.assets.create({
    id: assetId,
    ownerId: input.ownerId,
    draftId: draft.id,
    storageKey,
    contentType,
    byteSize: input.bytes.length,
  });
  if (created === "already_attached") {
    return { status: "already_attached" };
  }

  return { status: "uploaded", asset: created };
}
