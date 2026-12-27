import { canTransition } from "../../domain/publication-status.ts";
import type {
  FindPublicationInput,
  Publication,
  PublicationRepository,
} from "../ports/publication.repository.port.js";

export type CancelPublicationResult =
  | { readonly status: "cancelled"; readonly publication: Publication }
  | {
      readonly status: "publication_not_found" | "publication_not_cancellable";
    };

export async function cancelPublication(
  repository: Pick<PublicationRepository, "findById" | "changeStatus">,
  input: FindPublicationInput,
): Promise<CancelPublicationResult> {
  const publication = await repository.findById(input);
  if (!publication) {
    return { status: "publication_not_found" };
  }
  if (!canTransition(publication.status, "cancelled")) {
    return answerWithoutChange(publication);
  }

  const change = await repository.changeStatus({
    ...input,
    from: publication.status,
    to: "cancelled",
  });
  if (change === "changed") {
    return {
      status: "cancelled",
      publication: { ...publication, status: "cancelled" },
    };
  }

  // Something else changed it after the read above: either another cancel, or
  // the worker that started sending it. The current status tells which.
  const latest = await repository.findById(input);
  return latest
    ? answerWithoutChange(latest)
    : { status: "publication_not_found" };
}

// Cancelling twice succeeds, because the caller already has what it asked for.
function answerWithoutChange(
  publication: Publication,
): CancelPublicationResult {
  return publication.status === "cancelled"
    ? { status: "cancelled", publication }
    : { status: "publication_not_cancellable" };
}
