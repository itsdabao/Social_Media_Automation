import type { PostDraftPageResponse } from "@social-media/contracts/post-drafts";

/**
 * Adds a page loaded with `requestedCursor` to the end of the visible list.
 * The list may have been refreshed while the request was running. The page then
 * no longer continues it, and adding it would leave a gap, so it is dropped.
 */
export function appendDraftPage(
  visible: PostDraftPageResponse,
  requestedCursor: string,
  nextPage: PostDraftPageResponse,
): PostDraftPageResponse {
  if (visible.nextCursor !== requestedCursor) {
    return visible;
  }

  return {
    drafts: [...visible.drafts, ...nextPage.drafts],
    nextCursor: nextPage.nextCursor,
  };
}
