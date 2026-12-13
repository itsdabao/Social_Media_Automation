import assert from "node:assert/strict";
import test from "node:test";
import {
  parseMediaUploadErrorCode,
  parseMediaUploadResponse,
} from "./media.js";

await test("an upload response needs an id, a known image type and a positive whole size", () => {
  const validResponse = {
    id: "asset-1",
    contentType: "image/png",
    byteSize: 9,
  };

  assert.deepEqual(parseMediaUploadResponse(validResponse), validResponse);
  for (const value of [
    null,
    "asset-1",
    { ...validResponse, id: "" },
    { ...validResponse, contentType: "image/gif" },
    { ...validResponse, byteSize: 0 },
    { ...validResponse, byteSize: 1.5 },
    { ...validResponse, byteSize: "9" },
  ]) {
    assert.equal(parseMediaUploadResponse(value), null);
  }
});

await test("an error payload yields a code only when this version knows it", () => {
  assert.equal(
    parseMediaUploadErrorCode({ error: { code: "too_large" } }),
    "too_large",
  );
  for (const value of [
    null,
    {},
    { error: null },
    { error: {} },
    { error: { code: "something_new" } },
    { error: { code: 413 } },
  ]) {
    assert.equal(parseMediaUploadErrorCode(value), null);
  }
});
