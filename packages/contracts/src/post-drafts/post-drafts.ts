export interface CreatePostDraftRequest {
  readonly caption: string;
}

export interface PostDraftResponse {
  readonly id: string;
  readonly caption: string;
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
