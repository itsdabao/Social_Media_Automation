import type { ImageContentType } from "../../domain/image-rules.js";

export class MediaAssetStorageError extends Error {
  readonly kind: "unavailable" | "unexpected";

  // Fields are declared explicitly because Node's TypeScript stripping used by
  // `node --test` does not support constructor parameter properties.
  constructor(kind: "unavailable" | "unexpected") {
    super(kind);
    this.kind = kind;
  }
}

export interface MediaAsset {
  readonly id: string;
  readonly ownerId: string;
  readonly draftId: string;
  readonly storageKey: string;
  readonly contentType: ImageContentType;
  readonly byteSize: number;
  readonly createdAt: Date;
}

export interface CreateMediaAssetInput {
  readonly id: string;
  readonly ownerId: string;
  readonly draftId: string;
  readonly storageKey: string;
  readonly contentType: ImageContentType;
  readonly byteSize: number;
}

export interface MediaAssetRepository {
  // Returns "already_attached" when the draft already has an image. The
  // database constraint decides, so two concurrent uploads cannot both win.
  create(
    input: CreateMediaAssetInput,
  ): Promise<MediaAsset | "already_attached">;
  findByDraftId(draftId: string): Promise<MediaAsset | null>;
}
