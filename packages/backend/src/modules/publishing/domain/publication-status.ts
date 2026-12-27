export type PublicationStatus =
  | "scheduled"
  | "submitting"
  | "submitted_unverified"
  | "pending_approval"
  | "published_confirmed"
  | "rejected"
  | "failed"
  | "cancelled";

// Each status lists the statuses it may move to. An empty list is an end state.
const ALLOWED_TRANSITIONS: Readonly<
  Record<PublicationStatus, readonly PublicationStatus[]>
> = {
  // Cancelling is only certain before anything is sent. "failed" covers a
  // publication that can no longer be sent, such as after access was revoked.
  scheduled: ["submitting", "cancelled", "failed"],
  submitting: [
    "submitted_unverified",
    "pending_approval",
    "published_confirmed",
    "rejected",
    "failed",
  ],
  // The post may already be live, so going back to "submitting" could publish
  // it twice. Ask the platform what happened instead.
  submitted_unverified: [
    "pending_approval",
    "published_confirmed",
    "rejected",
    "failed",
  ],
  pending_approval: ["published_confirmed", "rejected", "failed"],
  published_confirmed: [],
  rejected: [],
  failed: [],
  cancelled: [],
};

export function canTransition(
  from: PublicationStatus,
  to: PublicationStatus,
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}
