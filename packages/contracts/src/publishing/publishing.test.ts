import assert from "node:assert/strict";
import test from "node:test";
import { parseSchedulePublicationRequest } from "./publishing.js";

const REQUEST = {
  draftId: "00000000-0000-4000-8000-000000000001",
  scheduledFor: "2026-12-29T20:00:00+07:00",
  idempotencyKey: "00000000-0000-4000-8000-00000000000a",
};

await test("a schedule time is read with its own offset", () => {
  assert.deepEqual(parseSchedulePublicationRequest(REQUEST), {
    ...REQUEST,
    scheduledFor: new Date("2026-12-29T13:00:00.000Z"),
  });
  // February 29 exists in a leap year.
  assert.ok(
    parseSchedulePublicationRequest({
      ...REQUEST,
      scheduledFor: "2028-02-29T20:00:00Z",
    }),
  );
});

await test("a schedule request with a missing or unclear value is refused", () => {
  for (const scheduledFor of [
    "2026-12-29T20:00:00",
    "2026-12-29",
    "2026-02-30T20:00:00Z",
    "2026-13-01T20:00:00Z",
    "2026-12-29T25:00:00Z",
    "tối mai",
    1798549200000,
    undefined,
  ]) {
    assert.equal(
      parseSchedulePublicationRequest({ ...REQUEST, scheduledFor }),
      null,
      String(scheduledFor),
    );
  }
  for (const value of [
    null,
    "text",
    {},
    { ...REQUEST, draftId: "draft-1" },
    { ...REQUEST, idempotencyKey: "" },
  ]) {
    assert.equal(parseSchedulePublicationRequest(value), null);
  }
});
