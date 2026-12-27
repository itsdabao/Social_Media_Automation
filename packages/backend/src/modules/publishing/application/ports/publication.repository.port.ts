import type { PublicationStatus } from "../../domain/publication-status.js";

export class PublicationStorageError extends Error {
  readonly kind: "unavailable" | "unexpected";

  constructor(kind: "unavailable" | "unexpected") {
    super(kind);
    this.kind = kind;
  }
}

export interface Publication {
  readonly id: string;
  readonly ownerId: string;
  // Null after the draft it was copied from is deleted.
  readonly draftId: string | null;
  readonly caption: string;
  readonly scheduledFor: Date;
  readonly status: PublicationStatus;
}

export interface FindPublicationByKeyInput {
  readonly ownerId: string;
  readonly idempotencyKey: string;
}

export interface CreateScheduledPublicationInput {
  readonly ownerId: string;
  readonly draftId: string;
  readonly caption: string;
  readonly scheduledFor: Date;
  readonly idempotencyKey: string;
}

export interface FindPublicationInput {
  readonly ownerId: string;
  readonly publicationId: string;
}

export interface ChangePublicationStatusInput extends FindPublicationInput {
  readonly from: PublicationStatus;
  readonly to: PublicationStatus;
}

export interface PublicationRepository {
  findById(input: FindPublicationInput): Promise<Publication | null>;

  findByIdempotencyKey(
    input: FindPublicationByKeyInput,
  ): Promise<Publication | null>;
  // Saves the publication, its first history event and its outbox message
  // together: either all three exist afterwards or none do. The string results
  // report a request that lost a race after the caller's own checks passed.
  createScheduled(
    input: CreateScheduledPublicationInput,
  ): Promise<Publication | "idempotency_key_taken" | "draft_not_found">;
  // Changes the status and records the event only while the stored status is
  // still `from`, so of two competing changes exactly one succeeds. The caller
  // checks beforehand that the move is allowed.
  changeStatus(
    input: ChangePublicationStatusInput,
  ): Promise<"changed" | "status_mismatch">;
}
