import { decodeDraftCursor, encodeDraftCursor } from "../draft-cursor.ts";
import type {
  PostDraft,
  PostDraftRepository,
} from "../ports/post-draft.repository.port.js";

export interface ListPostDraftsInput {
  readonly ownerId: string;
  readonly pageSize: number;
  // The nextCursor of the previous page. Omitted for the first page.
  readonly cursor?: string;
}

export type ListPostDraftsResult =
  | {
      readonly status: "listed";
      readonly drafts: readonly PostDraft[];
      readonly nextCursor: string | null;
    }
  | { readonly status: "invalid_cursor" };

export async function listPostDrafts(
  repository: Pick<PostDraftRepository, "findPage">,
  input: ListPostDraftsInput,
): Promise<ListPostDraftsResult> {
  const after =
    input.cursor === undefined ? null : decodeDraftCursor(input.cursor);
  if (input.cursor !== undefined && after === null) {
    return { status: "invalid_cursor" };
  }

  // One extra draft shows whether another page exists without counting them all.
  const found = await repository.findPage({
    ownerId: input.ownerId,
    after,
    maxDrafts: input.pageSize + 1,
  });
  const drafts = found.slice(0, input.pageSize);
  const lastDraft = drafts.at(-1);
  const hasNextPage = found.length > input.pageSize;

  return {
    status: "listed",
    drafts,
    nextCursor: hasNextPage && lastDraft ? encodeDraftCursor(lastDraft) : null,
  };
}
