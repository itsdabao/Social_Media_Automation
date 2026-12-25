export interface CreatePostDraftRequest {
  readonly caption: string;
}

export interface PostDraftResponse {
  readonly id: string;
  readonly caption: string;
}

export interface PostDraftPageResponse {
  readonly drafts: readonly PostDraftResponse[];
  // Send it back as ?cursor= to read the next page. Null on the last page.
  readonly nextCursor: string | null;
}

export function parsePostDraftResponse(
  input: unknown,
): PostDraftResponse | null {
  if (
    typeof input !== "object" ||
    input === null ||
    !("id" in input) ||
    typeof input.id !== "string" ||
    input.id.length === 0 ||
    !("caption" in input) ||
    typeof input.caption !== "string"
  ) {
    return null;
  }

  return { id: input.id, caption: input.caption };
}

export function parsePostDraftPageResponse(
  input: unknown,
): PostDraftPageResponse | null {
  if (
    typeof input !== "object" ||
    input === null ||
    !("drafts" in input) ||
    !Array.isArray(input.drafts) ||
    !("nextCursor" in input)
  ) {
    return null;
  }

  const { nextCursor } = input;
  if (
    nextCursor !== null &&
    (typeof nextCursor !== "string" || nextCursor === "")
  ) {
    return null;
  }

  const drafts: PostDraftResponse[] = [];
  for (const entry of input.drafts) {
    const draft = parsePostDraftResponse(entry);
    if (!draft) {
      return null;
    }
    drafts.push(draft);
  }

  return { drafts, nextCursor };
}

export function parseCreatePostDraftRequest(
  input: unknown,
): CreatePostDraftRequest | null {
  if (typeof input !== "object" || input === null) {
    return null;
  }

  if (!("caption" in input) || typeof input.caption !== "string") {
    return null;
  }

  const caption = input.caption.trim();
  if (caption.length === 0 || caption.includes("\u0000")) {
    return null;
  }

  return { caption };
}
