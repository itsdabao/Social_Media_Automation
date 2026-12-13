import {
  isSessionToken,
  SESSION_COOKIE_NAME,
} from "@social-media/contracts/auth";
import {
  IMAGE_UPLOAD_CONTENT_TYPE,
  MAX_UPLOAD_IMAGE_BYTES,
  parseMediaUploadErrorCode,
  parseMediaUploadResponse,
} from "@social-media/contracts/media";
import type { NextRequest } from "next/server.js";
import { readApiOrigin } from "../../../server/api-origin.ts";

// Longer than the draft calls: the request carries the whole image.
const IMAGE_UPLOAD_TIMEOUT_MS = 30_000;
const DEFAULT_WEB_ORIGIN = "http://127.0.0.1:3000";
const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export type DraftImageOutcome =
  | "uploaded"
  | "draft_not_found"
  | "unsupported_type"
  | "too_large"
  | "image_already_attached"
  | "unavailable"
  | "unauthenticated"
  // The request may have reached the API before the connection failed, so the
  // image might be stored. A retry is safe: it answers image_already_attached.
  | "uncertain";

const HTTP_STATUS_BY_OUTCOME: Readonly<Record<DraftImageOutcome, number>> = {
  uploaded: 201,
  draft_not_found: 404,
  unsupported_type: 415,
  too_large: 413,
  image_already_attached: 409,
  unavailable: 503,
  unauthenticated: 401,
  uncertain: 502,
};

function mapApiFailure(status: number, payload: unknown): DraftImageOutcome {
  if (status === 401) {
    return "unauthenticated";
  }

  const code = parseMediaUploadErrorCode(payload);
  switch (code) {
    case "draft_not_found":
    case "unsupported_type":
    case "too_large":
    case "image_already_attached":
      return code;
    case "media_storage_unavailable":
    case "database_unavailable":
      return "unavailable";
    case "media_storage_failed":
    case null:
      return "uncertain";
  }
}

export async function submitDraftImage(
  token: string | undefined,
  draftId: string,
  bytes: ArrayBuffer,
): Promise<DraftImageOutcome> {
  if (!isSessionToken(token)) {
    return "unauthenticated";
  }
  if (bytes.byteLength > MAX_UPLOAD_IMAGE_BYTES) {
    return "too_large";
  }

  try {
    const endpoint = new URL(
      `/drafts/${encodeURIComponent(draftId)}/image`,
      readApiOrigin(process.env.API_BASE_URL),
    );
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Cookie: `${SESSION_COOKIE_NAME}=${token}`,
        "Content-Type": IMAGE_UPLOAD_CONTENT_TYPE,
      },
      body: bytes,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(IMAGE_UPLOAD_TIMEOUT_MS),
    });

    const payload: unknown = await response.json().catch(() => null);
    if (response.ok) {
      return response.status === 201 && parseMediaUploadResponse(payload)
        ? "uploaded"
        : "uncertain";
    }

    return mapApiFailure(response.status, payload);
  } catch {
    return "uncertain";
  }
}

function outcomeResponse(outcome: DraftImageOutcome): Response {
  return Response.json(
    { outcome },
    { status: HTTP_STATUS_BY_OUTCOME[outcome], headers: NO_STORE_HEADERS },
  );
}

// Route-handler logic: only the signed-in web origin may call it, and the
// session cookie is attached here so the browser never handles the API token.
export async function forwardDraftImage(
  request: NextRequest,
  draftId: string,
): Promise<Response> {
  const allowedOrigin = process.env.WEB_AUTH_ORIGIN ?? DEFAULT_WEB_ORIGIN;
  if (request.headers.get("origin") !== allowedOrigin) {
    return Response.json(
      { error: { code: "origin_not_allowed" } },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  // Refuse before buffering a body that is already known to be too large.
  const declaredLength = Number(request.headers.get("content-length"));
  if (declaredLength > MAX_UPLOAD_IMAGE_BYTES) {
    return outcomeResponse("too_large");
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const bytes = await request.arrayBuffer();
  return outcomeResponse(await submitDraftImage(token, draftId, bytes));
}
