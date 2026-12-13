import {
  isSessionToken,
  SESSION_COOKIE_NAME,
} from "@social-media/contracts/auth";
import {
  parseCreatePostDraftRequest,
  parsePostDraftResponse,
} from "@social-media/contracts/post-drafts";
import type { PostDraftResponse } from "@social-media/contracts/post-drafts";
import { readApiOrigin } from "../../../server/api-origin.ts";

const DRAFT_REQUEST_TIMEOUT_MS = 5000;

type DraftListResult =
  | { readonly status: "loaded"; readonly drafts: readonly PostDraftResponse[] }
  | { readonly status: "unauthenticated" | "unavailable" };

export type DraftSaveOutcome =
  "saved" | "invalid_caption" | "unauthenticated" | "uncertain";

async function requestDrafts(
  token: string,
  signal: AbortSignal,
  body?: string,
): Promise<Response> {
  const endpoint = new URL("/drafts", readApiOrigin(process.env.API_BASE_URL));
  const headers = new Headers({ Cookie: `${SESSION_COOKIE_NAME}=${token}` });
  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(endpoint, {
    method: body === undefined ? "GET" : "POST",
    headers,
    ...(body === undefined ? {} : { body }),
    cache: "no-store",
    redirect: "error",
    signal,
  });
}

export async function readPostDrafts(
  token: string | undefined,
): Promise<DraftListResult> {
  if (!isSessionToken(token)) {
    return { status: "unauthenticated" };
  }

  try {
    const response = await requestDrafts(
      token,
      AbortSignal.timeout(DRAFT_REQUEST_TIMEOUT_MS),
    );
    if (!response.ok) {
      await response.body?.cancel();
      return {
        status: response.status === 401 ? "unauthenticated" : "unavailable",
      };
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) {
      return { status: "unavailable" };
    }
    const drafts: PostDraftResponse[] = [];
    for (const entry of payload) {
      const draft = parsePostDraftResponse(entry);
      if (!draft) {
        return { status: "unavailable" };
      }
      drafts.push(draft);
    }
    return { status: "loaded", drafts };
  } catch {
    return { status: "unavailable" };
  }
}

export async function submitPostDraft(
  token: string | undefined,
  caption: unknown,
): Promise<DraftSaveOutcome> {
  if (!isSessionToken(token)) {
    return "unauthenticated";
  }
  const input = parseCreatePostDraftRequest({ caption });
  if (!input) {
    return "invalid_caption";
  }

  try {
    const response = await requestDrafts(
      token,
      AbortSignal.timeout(DRAFT_REQUEST_TIMEOUT_MS),
      JSON.stringify(input),
    );
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 401) {
        return "unauthenticated";
      }
      if (response.status === 400) {
        return "invalid_caption";
      }
      return "uncertain";
    }

    const payload: unknown = await response.json();
    return response.status === 201 && parsePostDraftResponse(payload)
      ? "saved"
      : "uncertain";
  } catch {
    // The API may have persisted the draft before the connection closed.
    return "uncertain";
  }
}
