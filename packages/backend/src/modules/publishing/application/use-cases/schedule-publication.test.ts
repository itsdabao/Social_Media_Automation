import assert from "node:assert/strict";
import { test } from "node:test";
import type { MediaAsset } from "../../../media/application/ports/media-asset.repository.port.js";
import type {
  CreateScheduledPublicationInput,
  FindPublicationByKeyInput,
  Publication,
} from "../ports/publication.repository.port.js";
import { schedulePublication } from "./schedule-publication.ts";
import type { SchedulePublicationInput } from "./schedule-publication.ts";

const NOW = new Date("2026-12-28T12:05:00.000Z");
const TOMORROW = new Date("2026-12-29T13:00:00.000Z");
const REQUEST: SchedulePublicationInput = {
  ownerId: "owner-1",
  draftId: "draft-1",
  scheduledFor: TOMORROW,
  idempotencyKey: "key-1",
};
const IMAGE: MediaAsset = {
  id: "asset-1",
  ownerId: "owner-1",
  draftId: "draft-1",
  storageKey: "image-key",
  contentType: "image/png",
  byteSize: 9,
  createdAt: NOW,
};

function setUp(options: { image?: MediaAsset } = {}) {
  const saved: (Publication & { idempotencyKey: string })[] = [];
  const draft = {
    id: "draft-1",
    ownerId: "owner-1",
    caption: "Khai trương quán",
    createdAt: NOW,
    updatedAt: NOW,
  };
  const clock = { now: NOW };
  const findSaved = (key: FindPublicationByKeyInput) =>
    saved.find(
      (row) =>
        row.ownerId === key.ownerId &&
        row.idempotencyKey === key.idempotencyKey,
    ) ?? null;

  return {
    saved,
    clock,
    dependencies: {
      now: () => clock.now,
      drafts: {
        findById: async (input: { ownerId: string; draftId: string }) =>
          input.ownerId === draft.ownerId && input.draftId === draft.id
            ? draft
            : null,
      },
      assets: { findByDraftId: async () => options.image ?? null },
      publications: {
        findByIdempotencyKey: async (key: FindPublicationByKeyInput) =>
          findSaved(key),
        // Checks and saves without awaiting in between, so like the unique
        // constraint it lets only one of two simultaneous requests through.
        createScheduled: async (input: CreateScheduledPublicationInput) => {
          if (findSaved(input)) {
            return "idempotency_key_taken" as const;
          }
          const row = {
            ...input,
            id: `publication-${saved.length + 1}`,
            status: "scheduled" as const,
          };
          saved.push(row);
          return row;
        },
      },
    },
  };
}

await test("scheduling copies the draft caption into a new publication", async () => {
  const { dependencies, saved } = setUp();

  const result = await schedulePublication(dependencies, REQUEST);

  assert.equal(result.status, "scheduled");
  assert.equal(result.publication.caption, "Khai trương quán");
  assert.equal(result.publication.scheduledFor, TOMORROW);
  assert.equal(saved.length, 1);
});

await test("a resend returns the first publication, even after its time passed", async () => {
  const { dependencies, saved, clock } = setUp();
  const first = await schedulePublication(dependencies, REQUEST);
  clock.now = new Date(TOMORROW.getTime() + 60_000);

  assert.deepEqual(await schedulePublication(dependencies, REQUEST), first);
  assert.equal(saved.length, 1);
});

await test("two identical requests at the same moment save one publication", async () => {
  const { dependencies, saved } = setUp();
  let earlyLookups = 0;
  const { findByIdempotencyKey } = dependencies.publications;
  // Both requests look the key up before either one has saved.
  dependencies.publications.findByIdempotencyKey = async (key) =>
    earlyLookups++ < 2 ? null : findByIdempotencyKey(key);

  const [first, second] = await Promise.all([
    schedulePublication(dependencies, REQUEST),
    schedulePublication(dependencies, REQUEST),
  ]);

  assert.equal(first.status, "scheduled");
  assert.deepEqual(second, first);
  assert.equal(saved.length, 1);
});

await test("a used key with another time or draft is refused", async () => {
  const { dependencies, saved } = setUp();
  await schedulePublication(dependencies, REQUEST);

  for (const change of [
    { scheduledFor: new Date("2026-12-29T14:00:00.000Z") },
    { draftId: "draft-2" },
  ]) {
    assert.deepEqual(
      await schedulePublication(dependencies, { ...REQUEST, ...change }),
      { status: "idempotency_key_reused" },
    );
  }
  assert.equal(saved.length, 1);
});

await test("a draft can be scheduled again with a new key", async () => {
  const { dependencies, saved } = setUp();
  await schedulePublication(dependencies, REQUEST);

  const result = await schedulePublication(dependencies, {
    ...REQUEST,
    idempotencyKey: "key-2",
  });

  assert.equal(result.status, "scheduled");
  assert.equal(saved.length, 2);
});

await test("a refused request saves nothing", async () => {
  const { dependencies, saved } = setUp();

  for (const scheduledFor of [NOW, new Date(0), new Date("invalid")]) {
    assert.deepEqual(
      await schedulePublication(dependencies, { ...REQUEST, scheduledFor }),
      { status: "schedule_time_not_allowed" },
    );
  }
  for (const change of [{ draftId: "missing" }, { ownerId: "owner-2" }]) {
    assert.deepEqual(
      await schedulePublication(dependencies, { ...REQUEST, ...change }),
      { status: "draft_not_found" },
    );
  }
  assert.equal(saved.length, 0);

  const withImage = setUp({ image: IMAGE });
  assert.deepEqual(await schedulePublication(withImage.dependencies, REQUEST), {
    status: "draft_image_not_supported",
  });
  assert.equal(withImage.saved.length, 0);
});
