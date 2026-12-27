import assert from "node:assert/strict";
import { test } from "node:test";
import { canTransition } from "./publication-status.ts";
import type { PublicationStatus } from "./publication-status.ts";

const ALL_STATUSES: readonly PublicationStatus[] = [
  "scheduled",
  "submitting",
  "submitted_unverified",
  "pending_approval",
  "published_confirmed",
  "rejected",
  "failed",
  "cancelled",
];

function statusesLeadingTo(target: PublicationStatus): PublicationStatus[] {
  return ALL_STATUSES.filter((status) => canTransition(status, target));
}

await test("a scheduled publication can be sent and then confirmed", () => {
  assert.equal(canTransition("scheduled", "submitting"), true);
  assert.equal(canTransition("submitting", "published_confirmed"), true);
});

await test("an uncertain submission can be resolved but never sent again", () => {
  assert.equal(canTransition("submitting", "submitted_unverified"), true);
  assert.equal(
    canTransition("submitted_unverified", "published_confirmed"),
    true,
  );
  assert.equal(canTransition("submitted_unverified", "failed"), true);
  // Only a publication that was never sent may start sending.
  assert.deepEqual(statusesLeadingTo("submitting"), ["scheduled"]);
});

await test("only a publication that was never sent can be cancelled", () => {
  assert.deepEqual(statusesLeadingTo("cancelled"), ["scheduled"]);
});

await test("a finished publication never changes status", () => {
  const endStatuses: readonly PublicationStatus[] = [
    "published_confirmed",
    "rejected",
    "failed",
    "cancelled",
  ];

  for (const from of endStatuses) {
    for (const to of ALL_STATUSES) {
      assert.equal(canTransition(from, to), false, `${from} -> ${to}`);
    }
  }
});
