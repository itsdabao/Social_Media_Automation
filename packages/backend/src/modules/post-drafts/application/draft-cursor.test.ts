import assert from "node:assert/strict";
import test from "node:test";
import { decodeDraftCursor, encodeDraftCursor } from "./draft-cursor.ts";

const CREATED_AT = "2026-11-03T05:21:00.123Z";
const ID = "480bad75-bcd3-4ce4-a946-bcc17609ef58";

function encodeText(text: string): string {
  return Buffer.from(text, "utf8").toString("base64url");
}

function encodeJson(value: unknown): string {
  return encodeText(JSON.stringify(value));
}

await test("a cursor survives encoding and decoding, including milliseconds", () => {
  const cursor = { createdAt: new Date(CREATED_AT), id: ID };

  assert.deepEqual(decodeDraftCursor(encodeDraftCursor(cursor)), cursor);
});

await test("an encoded cursor needs no escaping in a URL", () => {
  const encoded = encodeDraftCursor({
    createdAt: new Date(CREATED_AT),
    id: ID,
  });

  assert.equal(encodeURIComponent(encoded), encoded);
});

await test("text that does not decode to a JSON object is refused", () => {
  const invalidTexts = [
    "",
    "!!!",
    encodeText("not json"),
    encodeJson(null),
    encodeJson("text"),
    encodeJson([CREATED_AT, ID]),
  ];

  for (const text of invalidTexts) {
    assert.equal(decodeDraftCursor(text), null, `accepted: ${text}`);
  }
});

await test("a cursor longer than any real one is refused", () => {
  // Valid apart from its length, so only the length check can refuse it.
  const text = encodeJson({
    createdAt: CREATED_AT,
    id: ID,
    padding: "x".repeat(300),
  });

  assert.equal(decodeDraftCursor(text), null);
});

await test("missing or invalid fields are refused", () => {
  const invalidPayloads = [
    { id: ID },
    { createdAt: CREATED_AT },
    { createdAt: "yesterday", id: ID },
    { createdAt: 1_793_683_260_123, id: ID },
    // Not a real day: Date would silently move it to March 2.
    { createdAt: "2026-02-30T00:00:00.000Z", id: ID },
    { createdAt: CREATED_AT, id: "draft-1" },
    { createdAt: CREATED_AT, id: 42 },
  ];

  for (const payload of invalidPayloads) {
    const text = encodeJson(payload);
    assert.equal(
      decodeDraftCursor(text),
      null,
      `accepted: ${JSON.stringify(payload)}`,
    );
  }
});
