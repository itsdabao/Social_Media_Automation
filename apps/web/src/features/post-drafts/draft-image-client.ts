import {
  IMAGE_UPLOAD_CONTENT_TYPE,
  MAX_UPLOAD_IMAGE_BYTES,
} from "@social-media/contracts/media";
import type { DraftImageOutcome } from "./server/draft-image-api.ts";

const ACCEPTED_IMAGE_TYPES: readonly string[] = ["image/jpeg", "image/png"];

export const DRAFT_IMAGE_ACCEPT = ACCEPTED_IMAGE_TYPES.join(",");

// Matches how the limit is defined (10 * 1024 * 1024), so it shows as 10 MB.
const BYTES_PER_MEGABYTE = 1024 * 1024;
const megabyteFormat = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 1,
});

// Rounds up to one decimal so a file just over the limit never shows as the
// limit itself: 10.02 MB reads "10,1 MB", not "10 MB".
export function formatMegabytes(bytes: number): string {
  const tenthsOfMegabyte = Math.ceil((bytes / BYTES_PER_MEGABYTE) * 10);
  return `${megabyteFormat.format(tenthsOfMegabyte / 10)} MB`;
}

export function describeTooLargeImage(fileBytes: number): string {
  const fileSize = formatMegabytes(fileBytes);
  const limit = formatMegabytes(MAX_UPLOAD_IMAGE_BYTES);
  return `Ảnh ${fileSize}, vượt giới hạn ${limit}.`;
}

function isDraftImageOutcome(value: unknown): value is DraftImageOutcome {
  return (
    value === "uploaded" ||
    value === "draft_not_found" ||
    value === "unsupported_type" ||
    value === "too_large" ||
    value === "image_already_attached" ||
    value === "unavailable" ||
    value === "unauthenticated" ||
    value === "uncertain"
  );
}

function readOutcome(payload: unknown): DraftImageOutcome {
  if (typeof payload !== "object" || payload === null) {
    return "uncertain";
  }
  if (!("outcome" in payload) || !isDraftImageOutcome(payload.outcome)) {
    return "uncertain";
  }

  return payload.outcome;
}

// Sends the chosen file to the web app's own route. The checks below only save
// a round trip; the API repeats them because the browser cannot be trusted.
export async function requestDraftImageUpload(
  draftId: string,
  file: File,
  signal: AbortSignal,
): Promise<DraftImageOutcome> {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return "unsupported_type";
  }
  if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
    return "too_large";
  }

  try {
    const response = await fetch(
      `/api/drafts/${encodeURIComponent(draftId)}/image`,
      {
        method: "POST",
        headers: { "Content-Type": IMAGE_UPLOAD_CONTENT_TYPE },
        body: file,
        signal,
      },
    );
    const payload: unknown = await response.json().catch(() => null);
    return readOutcome(payload);
  } catch {
    // Cancelled, offline or timed out after sending: the image may be stored.
    return "uncertain";
  }
}
