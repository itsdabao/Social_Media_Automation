import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  FindPostDraftsPageInput,
  PostDraft,
} from "../ports/post-draft.repository.port.js";
import { listPostDrafts } from "./list-post-drafts.ts";

const OWNER_ID = "owner-1";
const CREATED_AT = new Date("2026-12-25T10:00:00.000Z");

// Every draft shares one createdAt, so only the id separates them.
function makeDrafts(count: number): PostDraft[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `00000000-0000-4000-8000-00000000000${count - index}`,
    ownerId: OWNER_ID,
    caption: `Draft ${count - index}`,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  }));
}

function makeRepository(drafts: readonly PostDraft[]) {
  const requests: FindPostDraftsPageInput[] = [];
  return {
    requests,
    findPage: async (input: FindPostDraftsPageInput) => {
      requests.push(input);
      const { after } = input;
      const start = after
        ? drafts.findIndex((draft) => draft.id === after.id) + 1
        : 0;
      return drafts.slice(start, start + input.maxDrafts);
    },
  };
}

await test("following nextCursor reads every draft once and then stops", async () => {
  const drafts = makeDrafts(5);
  const repository = makeRepository(drafts);
  const pages: string[][] = [];

  let cursor: string | null | undefined;
  while (cursor !== null) {
    const result = await listPostDrafts(repository, {
      ownerId: OWNER_ID,
      pageSize: 2,
      ...(cursor === undefined ? {} : { cursor }),
    });
    assert.equal(result.status, "listed");
    pages.push(result.drafts.map((draft) => draft.id));
    cursor = result.nextCursor;
  }

  assert.deepEqual(
    pages.map((page) => page.length),
    [2, 2, 1],
  );
  assert.deepEqual(
    pages.flat(),
    drafts.map((draft) => draft.id),
  );
});

await test("a last page that is exactly full does not promise another page", async () => {
  const repository = makeRepository(makeDrafts(2));

  const result = await listPostDrafts(repository, {
    ownerId: OWNER_ID,
    pageSize: 2,
  });

  assert.equal(result.status, "listed");
  assert.equal(result.drafts.length, 2);
  assert.equal(result.nextCursor, null);
  assert.equal(repository.requests[0]?.maxDrafts, 3);
});

await test("an invalid cursor is refused before reading storage", async () => {
  const repository = makeRepository(makeDrafts(1));

  assert.deepEqual(
    await listPostDrafts(repository, {
      ownerId: OWNER_ID,
      pageSize: 2,
      cursor: "not-a-cursor",
    }),
    { status: "invalid_cursor" },
  );
  assert.equal(repository.requests.length, 0);
});
