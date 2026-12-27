import type { MediaAssetRepository } from "../../../media/application/ports/media-asset.repository.port.js";
import type { PostDraftRepository } from "../../../post-drafts/application/ports/post-draft.repository.port.js";
import { PublicationStorageError } from "../ports/publication.repository.port.ts";
import type {
  Publication,
  PublicationRepository,
} from "../ports/publication.repository.port.js";

export interface SchedulePublicationDependencies {
  readonly publications: Pick<
    PublicationRepository,
    "findByIdempotencyKey" | "createScheduled"
  >;
  readonly drafts: Pick<PostDraftRepository, "findById">;
  readonly assets: Pick<MediaAssetRepository, "findByDraftId">;
  readonly now: () => Date;
}

export interface SchedulePublicationInput {
  readonly ownerId: string;
  readonly draftId: string;
  readonly scheduledFor: Date;
  // Identifies one press of the schedule button. A resend of the same request
  // uses the same key; a new schedule uses a new one.
  readonly idempotencyKey: string;
}

export type SchedulePublicationResult =
  | { readonly status: "scheduled"; readonly publication: Publication }
  | {
      readonly status:
        | "idempotency_key_reused"
        | "schedule_time_not_allowed"
        | "draft_not_found"
        | "draft_image_not_supported";
    };

export async function schedulePublication(
  dependencies: SchedulePublicationDependencies,
  input: SchedulePublicationInput,
): Promise<SchedulePublicationResult> {
  // This comes before the time check: a resend that arrives after the scheduled
  // time must still learn that the first request succeeded.
  const existing = await dependencies.publications.findByIdempotencyKey(input);
  if (existing) {
    return answerRepeatedRequest(existing, input);
  }

  // Written so that an invalid date, which compares as false, is refused too.
  const isInFuture = input.scheduledFor > dependencies.now();
  if (!isInFuture) {
    return { status: "schedule_time_not_allowed" };
  }

  const draft = await dependencies.drafts.findById({
    draftId: input.draftId,
    ownerId: input.ownerId,
  });
  if (!draft) {
    return { status: "draft_not_found" };
  }

  // A publication only stores text for now. Refuse instead of silently
  // publishing the post without its image.
  const image = await dependencies.assets.findByDraftId(draft.id);
  if (image) {
    return { status: "draft_image_not_supported" };
  }

  const created = await dependencies.publications.createScheduled({
    ownerId: input.ownerId,
    draftId: draft.id,
    caption: draft.caption,
    scheduledFor: input.scheduledFor,
    idempotencyKey: input.idempotencyKey,
  });
  if (created === "draft_not_found") {
    return { status: "draft_not_found" };
  }
  if (created === "idempotency_key_taken") {
    // The same request arrived twice at once and the other one was saved first.
    const winner = await dependencies.publications.findByIdempotencyKey(input);
    if (!winner) {
      throw new PublicationStorageError("unexpected");
    }
    return answerRepeatedRequest(winner, input);
  }

  return { status: "scheduled", publication: created };
}

function answerRepeatedRequest(
  existing: Publication,
  input: SchedulePublicationInput,
): SchedulePublicationResult {
  // A deleted draft leaves no draftId to compare, so only the time decides.
  const isSameDraft =
    existing.draftId === null || existing.draftId === input.draftId;
  const isSameTime =
    existing.scheduledFor.getTime() === input.scheduledFor.getTime();

  return isSameDraft && isSameTime
    ? { status: "scheduled", publication: existing }
    : { status: "idempotency_key_reused" };
}
