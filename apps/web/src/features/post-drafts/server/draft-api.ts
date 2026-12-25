import {
  isSessionToken,
  SESSION_COOKIE_NAME,
} from "@social-media/contracts/auth";
import {
  parseCreatePostDraftRequest,
  parsePostDraftPageResponse,
  parsePostDraftResponse,
} from "@social-media/contracts/post-drafts";
import type { PostDraftPageResponse } from "@social-media/contracts/post-drafts";
import { readApiOrigin } from "../../../server/api-origin.ts";

const DRAFT_REQUEST_TIMEOUT_MS = 5000;

export type DraftListResult =
  | { readonly status: "loaded"; readonly page: PostDraftPageResponse }
  | { readonly status: "unauthenticated" | "unavailable" };

export type DraftSaveOutcome =
  "saved" | "invalid_caption" | "unauthenticated" | "uncertain";

function draftsEndpoint(): URL {
  return new URL("/drafts", readApiOrigin(process.env.API_BASE_URL));
}

async function requestDrafts(
  endpoint: URL,
  token: string,
  signal: AbortSignal,
  body?: string,
): Promise<Response> {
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

// Reads the newest page, or the page after `cursor` when one is given.
export async function readPostDrafts(
  token: string | undefined,
  cursor?: string,
): Promise<DraftListResult> {
  if (!isSessionToken(token)) {
    return { status: "unauthenticated" };
  }

  try {
    const endpoint = draftsEndpoint();
    if (cursor !== undefined) {
      endpoint.searchParams.set("cursor", cursor);
    }
    const response = await requestDrafts(
      endpoint,
      token,
      AbortSignal.timeout(DRAFT_REQUEST_TIMEOUT_MS),
    );
    if (!response.ok) {
      await response.body?.cancel();
      return {
        status: response.status === 401 ? "unauthenticated" : "unavailable",
      };
    }

    const page = parsePostDraftPageResponse(await response.json());
    return page ? { status: "loaded", page } : { status: "unavailable" };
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
      draftsEndpoint(),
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
