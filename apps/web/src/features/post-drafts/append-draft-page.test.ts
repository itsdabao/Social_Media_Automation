import assert from "node:assert/strict";
import { test } from "node:test";
import { appendDraftPage } from "./append-draft-page.ts";

const newest = { id: "draft-3", caption: "3" };
const middle = { id: "draft-2", caption: "2" };
const oldest = { id: "draft-1", caption: "1" };

await test("the next page goes below the visible drafts and moves the cursor", () => {
  assert.deepEqual(
    appendDraftPage(
      { drafts: [newest, middle], nextCursor: "after-2" },
      "after-2",
      { drafts: [oldest], nextCursor: null },
    ),
    { drafts: [newest, middle, oldest], nextCursor: null },
  );
});

await test("a page requested before the list was refreshed is dropped", () => {
  const refreshed = { drafts: [newest], nextCursor: "after-3" };

  assert.equal(
    appendDraftPage(refreshed, "after-2", {
      drafts: [oldest],
      nextCursor: null,
    }),
    refreshed,
  );
});
