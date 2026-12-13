export type ImageContentType = "image/jpeg" | "image/png";

// Upper bound for one uploaded image. Rejecting early keeps a single request
// from filling memory, because the API holds the whole file as a Buffer.
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const FILE_EXTENSION_BY_CONTENT_TYPE: Readonly<
  Record<ImageContentType, string>
> = {
  "image/jpeg": "jpg",
  "image/png": "png",
};

export interface BuildDraftImageKeyInput {
  readonly ownerId: string;
  readonly draftId: string;
  readonly assetId: string;
  readonly contentType: ImageContentType;
}

export function isImageWithinSizeLimit(byteSize: number): boolean {
  return byteSize > 0 && byteSize <= MAX_IMAGE_BYTES;
}

// The caller supplies assetId so this stays a pure function. The key helps
// trace and clean up objects; access is decided by the database row, not by
// the key.
export function buildDraftImageKey(input: BuildDraftImageKeyInput): string {
  const extension = FILE_EXTENSION_BY_CONTENT_TYPE[input.contentType];
  return `drafts/${input.ownerId}/${input.draftId}/${input.assetId}.${extension}`;
}
