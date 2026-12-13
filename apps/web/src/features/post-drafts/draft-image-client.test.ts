import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_UPLOAD_IMAGE_BYTES } from "@social-media/contracts/media";
import {
  describeTooLargeImage,
  formatMegabytes,
  requestDraftImageUpload,
} from "./draft-image-client.ts";

function createFile(type: string, size: number): File {
  return new File([new Uint8Array(size)], "photo", { type });
}

await test("a wrong type or oversized file is refused without a request", async (context) => {
  const fetchMock = context.mock.method(globalThis, "fetch");
  const signal = new AbortController().signal;

  assert.equal(
    await requestDraftImageUpload(
      "draft-1",
      createFile("image/gif", 4),
      signal,
    ),
    "unsupported_type",
  );
  assert.equal(
    await requestDraftImageUpload(
      "draft-1",
      createFile("image/png", MAX_UPLOAD_IMAGE_BYTES + 1),
      signal,
    ),
    "too_large",
  );
  assert.equal(fetchMock.mock.callCount(), 0);
});

await test("the file is posted to the web route and the outcome is read from the reply", async (context) => {
  const file = createFile("image/png", 4);
  const signal = new AbortController().signal;
  context.mock.method(
    globalThis,
    "fetch",
    (url: string, options: RequestInit) => {
      assert.equal(url, "/api/drafts/draft-1/image");
      assert.equal(options.method, "POST");
      assert.equal(options.body, file);
      assert.equal(options.signal, signal);
      return Promise.resolve(
        Response.json({ outcome: "uploaded" }, { status: 201 }),
      );
    },
  );

  assert.equal(
    await requestDraftImageUpload("draft-1", file, signal),
    "uploaded",
  );
});

await test("an unreadable reply or a network failure is uncertain, not a success", async (context) => {
  const file = createFile("image/jpeg", 4);
  const signal = new AbortController().signal;

  context.mock.method(globalThis, "fetch", () =>
    Promise.resolve(
      new Response("<html>gateway error</html>", { status: 502 }),
    ),
  );
  assert.equal(
    await requestDraftImageUpload("draft-1", file, signal),
    "uncertain",
  );
  context.mock.restoreAll();

  context.mock.method(globalThis, "fetch", () =>
    Promise.reject(new TypeError("fetch failed")),
  );
  assert.equal(
    await requestDraftImageUpload("draft-1", file, signal),
    "uncertain",
  );
});

await test("sizes are shown in MB, rounded up so an oversized file never reads as the limit", () => {
  const megabyte = 1024 * 1024;

  assert.equal(formatMegabytes(25 * megabyte), "25 MB");
  assert.equal(formatMegabytes(MAX_UPLOAD_IMAGE_BYTES), "10 MB");
  assert.equal(formatMegabytes(10.5 * megabyte), "10,5 MB");
  // One byte over the limit must not display as "10 MB".
  assert.equal(formatMegabytes(MAX_UPLOAD_IMAGE_BYTES + 1), "10,1 MB");
});

await test("the too-large message names the file size and the limit", () => {
  assert.equal(
    describeTooLargeImage(25 * 1024 * 1024),
    "Ảnh 25 MB, vượt giới hạn 10 MB.",
  );
});
