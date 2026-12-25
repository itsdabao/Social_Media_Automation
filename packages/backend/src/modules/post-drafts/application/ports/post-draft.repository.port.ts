import type { DraftCursor } from "../draft-cursor.js";

export class DraftStorageError extends Error {
  constructor(readonly kind: "unavailable" | "unexpected") {
    super(kind);
  }
}

export interface PostDraft {
  readonly id: string;
  readonly ownerId: string;
  readonly caption: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreatePostDraftInput {
  readonly ownerId: string;
  readonly caption: string;
}

export interface FindPostDraftInput {
  readonly ownerId: string;
  readonly draftId: string;
}

export interface FindPostDraftsPageInput {
  readonly ownerId: string;
  // The last draft already seen, or null to start from the newest draft.
  readonly after: DraftCursor | null;
  readonly maxDrafts: number;
}

export interface PostDraftRepository {
  create(input: CreatePostDraftInput): Promise<PostDraft>;
  findById(input: FindPostDraftInput): Promise<PostDraft | null>;
  // Newest first.
  findPage(input: FindPostDraftsPageInput): Promise<readonly PostDraft[]>;
  updateCaption(input: UpdatePostDraftCaptionInput): Promise<PostDraft | null>;
  deleteById(input: FindPostDraftInput): Promise<"deleted" | "not_found">;
}

export interface UpdatePostDraftCaptionInput extends FindPostDraftInput {
  readonly caption: string;
}
