import assert from "node:assert/strict";
import test from "node:test";
import { parsePostDraftPageResponse } from "./post-drafts.js";

await test("a draft page needs valid drafts and a cursor that is text or null", () => {
  const draft = { id: "draft-1", caption: "Caption" };

  for (const nextCursor of ["next", null]) {
    const page = { drafts: [draft], nextCursor };
    assert.deepEqual(parsePostDraftPageResponse(page), page);
  }
  for (const value of [
    null,
    [draft],
    { drafts: [draft] },
    { drafts: draft, nextCursor: null },
    { drafts: [{ id: "draft-1" }], nextCursor: null },
    { drafts: [draft], nextCursor: "" },
    { drafts: [draft], nextCursor: 1 },
  ]) {
    assert.equal(parsePostDraftPageResponse(value), null);
  }
});
