export type MediaContentType = "image/jpeg" | "image/png";

// Largest image the API accepts, in bytes. The web may use it to reject a file
// before sending it; the API still enforces the limit on its own.
export const MAX_UPLOAD_IMAGE_BYTES = 10 * 1024 * 1024;

// Body content type the web must use when sending raw image bytes.
export const IMAGE_UPLOAD_CONTENT_TYPE = "application/octet-stream";

export interface MediaUploadResponse {
  readonly id: string;
  readonly contentType: MediaContentType;
  readonly byteSize: number;
}

const MEDIA_UPLOAD_ERROR_CODES = [
  "draft_not_found",
  "unsupported_type",
  "too_large",
  "image_already_attached",
  "media_storage_unavailable",
  "database_unavailable",
  "media_storage_failed",
] as const;

export type MediaUploadErrorCode = (typeof MEDIA_UPLOAD_ERROR_CODES)[number];

function isMediaUploadErrorCode(value: unknown): value is MediaUploadErrorCode {
  return MEDIA_UPLOAD_ERROR_CODES.some((code) => code === value);
}

function isMediaContentType(value: unknown): value is MediaContentType {
  return value === "image/jpeg" || value === "image/png";
}

export function parseMediaUploadResponse(
  input: unknown,
): MediaUploadResponse | null {
  if (typeof input !== "object" || input === null) {
    return null;
  }

  if (!("id" in input) || typeof input.id !== "string" || input.id === "") {
    return null;
  }
  if (!("contentType" in input) || !isMediaContentType(input.contentType)) {
    return null;
  }
  if (
    !("byteSize" in input) ||
    typeof input.byteSize !== "number" ||
    !Number.isInteger(input.byteSize) ||
    input.byteSize <= 0
  ) {
    return null;
  }

  return {
    id: input.id,
    contentType: input.contentType,
    byteSize: input.byteSize,
  };
}

// Reads the stable `{ error: { code } }` payload. Returns null for a code this
// version does not know, so callers treat it as an unexpected failure.
export function parseMediaUploadErrorCode(
  input: unknown,
): MediaUploadErrorCode | null {
  if (typeof input !== "object" || input === null || !("error" in input)) {
    return null;
  }

  const error = input.error;
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return null;
  }

  return isMediaUploadErrorCode(error.code) ? error.code : null;
}
