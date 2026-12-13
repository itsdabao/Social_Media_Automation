import {
  ConflictException,
  Controller,
  ForbiddenException,
  Header,
  Headers,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Post,
  ServiceUnavailableException,
  UnsupportedMediaTypeException,
  UseFilters,
  Body,
} from "@nestjs/common";
import type { PasswordSessionService } from "@social-media/backend/auth";
import { MAX_IMAGE_BYTES } from "@social-media/backend/media";
import type { uploadDraftImage } from "@social-media/backend/media";
import type { MediaUploadResponse } from "@social-media/contracts/media";
import { PASSWORD_SESSION_SERVICE } from "../auth/auth.controller.js";
import { requireSignedInUser } from "../auth/require-signed-in-user.js";
import { DraftStorageFilter } from "../post-drafts/draft-storage.filter.js";
import { MediaAssetStorageFilter } from "./media-asset-storage.filter.js";

export const UPLOAD_DRAFT_IMAGE = Symbol("UPLOAD_DRAFT_IMAGE");

// The wiring supplies the application dependencies; the controller passes only
// what the caller sent plus the identity it resolved itself.
export type UploadDraftImage = (
  input: Parameters<typeof uploadDraftImage>[1],
) => ReturnType<typeof uploadDraftImage>;

function rejectDirectBrowserMutation(origin: string | undefined): void {
  if (origin !== undefined) {
    throw new ForbiddenException({ error: { code: "origin_not_allowed" } });
  }
}

// The raw body parser only produces a Buffer for the image upload content
// type. Anything else arrives as a parsed object (or an empty one).
function readImageBytes(body: unknown): Buffer {
  if (!Buffer.isBuffer(body) || body.length === 0) {
    throw new UnsupportedMediaTypeException({
      error: { code: "unsupported_type" },
    });
  }

  return body;
}

@Controller("drafts")
@UseFilters(DraftStorageFilter, MediaAssetStorageFilter)
export class DraftImageController {
  constructor(
    @Inject(PASSWORD_SESSION_SERVICE)
    private readonly sessions: PasswordSessionService | null,
    @Inject(UPLOAD_DRAFT_IMAGE)
    private readonly uploadImage: UploadDraftImage,
  ) {}

  @Post(":draftId/image")
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  async upload(
    @Param("draftId") draftId: string,
    @Body() body: unknown,
    @Headers("cookie") cookieHeader: string | undefined,
    @Headers("origin") origin: string | undefined,
  ): Promise<MediaUploadResponse> {
    rejectDirectBrowserMutation(origin);
    const user = await requireSignedInUser(cookieHeader, this.sessions);
    const bytes = readImageBytes(body);

    const result = await this.uploadImage({
      ownerId: user.id,
      draftId,
      bytes,
    });

    switch (result.status) {
      case "uploaded":
        return {
          id: result.asset.id,
          contentType: result.asset.contentType,
          byteSize: result.asset.byteSize,
        };
      case "draft_not_found":
        throw new NotFoundException({ error: { code: "draft_not_found" } });
      case "unsupported_type":
        throw new UnsupportedMediaTypeException({
          error: { code: "unsupported_type" },
        });
      case "too_large":
        throw new PayloadTooLargeException({
          error: {
            code: "too_large",
            maxBytes: MAX_IMAGE_BYTES,
            actualBytes: bytes.length,
          },
        });
      case "already_attached":
        throw new ConflictException({
          error: { code: "image_already_attached" },
        });
      case "storage_unavailable":
        throw new ServiceUnavailableException({
          error: { code: "media_storage_unavailable" },
        });
    }
  }
}
