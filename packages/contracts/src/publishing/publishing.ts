export type PublicationStatus =
  | "scheduled"
  | "submitting"
  | "submitted_unverified"
  | "pending_approval"
  | "published_confirmed"
  | "rejected"
  | "failed"
  | "cancelled";

export interface SchedulePublicationRequest {
  readonly draftId: string;
  // Sent as text with an explicit offset, such as 2026-12-29T20:00:00+07:00.
  readonly scheduledFor: Date;
  readonly idempotencyKey: string;
}

export interface PublicationResponse {
  readonly id: string;
  // Null after the draft it was copied from is deleted.
  readonly draftId: string | null;
  readonly caption: string;
  // ISO 8601 in UTC.
  readonly scheduledFor: string;
  readonly status: PublicationStatus;
}

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;
// The offset is required: "20:00" alone does not say in which country.
const DATE_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/u;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function parseDateTime(value: unknown): Date | null {
  if (typeof value !== "string") {
    return null;
  }

  const match = DATE_TIME_PATTERN.exec(value);
  const date = new Date(value);
  if (!match || Number.isNaN(date.getTime())) {
    return null;
  }

  // Date silently turns February 30 into March 2. Day 0 of the following month
  // is the last day of this one.
  const [, year, month, day] = match;
  const lastDayOfMonth = new Date(
    Date.UTC(Number(year), Number(month), 0),
  ).getUTCDate();

  return Number(day) <= lastDayOfMonth ? date : null;
}

export function parseSchedulePublicationRequest(
  input: unknown,
): SchedulePublicationRequest | null {
  if (typeof input !== "object" || input === null) {
    return null;
  }
  if (!("draftId" in input) || !isUuid(input.draftId)) {
    return null;
  }
  if (!("idempotencyKey" in input) || !isUuid(input.idempotencyKey)) {
    return null;
  }

  const scheduledFor =
    "scheduledFor" in input ? parseDateTime(input.scheduledFor) : null;
  if (!scheduledFor) {
    return null;
  }

  return {
    draftId: input.draftId,
    scheduledFor,
    idempotencyKey: input.idempotencyKey,
  };
}
