import assert from "node:assert/strict";
import { test } from "node:test";
import type { PublicationStatus } from "../../domain/publication-status.js";
import type {
  ChangePublicationStatusInput,
  FindPublicationInput,
  Publication,
} from "../ports/publication.repository.port.js";
import { cancelPublication } from "./cancel-publication.ts";

const INPUT = { ownerId: "owner-1", publicationId: "publication-1" };

function makeRepository(initialStatus: PublicationStatus) {
  const stored = { status: initialStatus };
  const changes: ChangePublicationStatusInput[] = [];
  return {
    stored,
    changes,
    findById: async (
      input: FindPublicationInput,
    ): Promise<Publication | null> =>
      input.ownerId === INPUT.ownerId &&
      input.publicationId === INPUT.publicationId
        ? {
            id: INPUT.publicationId,
            ownerId: INPUT.ownerId,
            draftId: null,
            caption: "Khai trương quán",
            scheduledFor: new Date("2026-12-29T13:00:00.000Z"),
            status: stored.status,
          }
        : null,
    changeStatus: async (input: ChangePublicationStatusInput) => {
      if (stored.status !== input.from) {
        return "status_mismatch" as const;
      }
      stored.status = input.to;
      changes.push(input);
      return "changed" as const;
    },
  };
}

await test("a scheduled publication is cancelled once, however often it is asked", async () => {
  const repository = makeRepository("scheduled");

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const result = await cancelPublication(repository, INPUT);
    assert.equal(result.status, "cancelled");
    assert.equal(result.publication.status, "cancelled");
  }
  assert.equal(repository.changes.length, 1);
});

await test("a publication that may already be sent cannot be cancelled", async () => {
  for (const status of [
    "submitting",
    "submitted_unverified",
    "published_confirmed",
  ] as const) {
    const repository = makeRepository(status);
    assert.deepEqual(await cancelPublication(repository, INPUT), {
      status: "publication_not_cancellable",
    });
    assert.equal(repository.stored.status, status);
  }
});

await test("a cancel that loses to the worker or to another cancel reports what happened", async () => {
  for (const [winner, expected] of [
    ["submitting", "publication_not_cancellable"],
    ["cancelled", "cancelled"],
  ] as const) {
    const repository = makeRepository("scheduled");
    const { changeStatus } = repository;
    repository.changeStatus = async (input) => {
      repository.stored.status = winner;
      return changeStatus(input);
    };

    const result = await cancelPublication(repository, INPUT);

    assert.equal(result.status, expected);
    assert.equal(repository.stored.status, winner);
    assert.equal(repository.changes.length, 0);
  }
});

await test("another user's publication looks like a missing one", async () => {
  const repository = makeRepository("scheduled");

  assert.deepEqual(
    await cancelPublication(repository, { ...INPUT, ownerId: "owner-2" }),
    { status: "publication_not_found" },
  );
  assert.equal(repository.stored.status, "scheduled");
});
