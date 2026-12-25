/**
 * Marks the last draft a caller has seen. The next page holds the drafts that
 * sort after it. `id` breaks the tie when two drafts share a `createdAt`.
 */
export interface DraftCursor {
  readonly createdAt: Date;
  readonly id: string;
}

// An encoded cursor is about 120 characters. Longer input is refused before
// any decoding work.
const MAX_ENCODED_CURSOR_LENGTH = 256;
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;

// Base64url only makes the cursor safe to put in a URL. It hides nothing, so
// a cursor must never carry private data or decide what a caller may read.
export function encodeDraftCursor(cursor: DraftCursor): string {
  const json = JSON.stringify({
    createdAt: cursor.createdAt.toISOString(),
    id: cursor.id,
  });
  return Buffer.from(json, "utf8").toString("base64url");
}

// The text comes from the client, so every step may fail. Returns null for
// anything encodeDraftCursor could not have produced.
export function decodeDraftCursor(text: string): DraftCursor | null {
  if (text === "" || text.length > MAX_ENCODED_CURSOR_LENGTH) {
    return null;
  }

  const payload = parseJson(Buffer.from(text, "base64url").toString("utf8"));
  if (typeof payload !== "object" || payload === null) {
    return null;
  }
  if (!("createdAt" in payload) || !("id" in payload)) {
    return null;
  }

  const createdAt = parseIsoDate(payload.createdAt);
  if (createdAt === null || !isUuid(payload.id)) {
    return null;
  }

  return { createdAt, id: payload.id };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== "string") {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  // Date accepts other formats and turns February 30 into March 2. Only the
  // exact text toISOString() writes is a cursor we produced.
  return date.toISOString() === value ? date : null;
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}
