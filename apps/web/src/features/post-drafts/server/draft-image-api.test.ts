import assert from "node:assert/strict";
import { test } from "node:test";
import { SESSION_COOKIE_NAME } from "@social-media/contracts/auth";
import { MAX_UPLOAD_IMAGE_BYTES } from "@social-media/contracts/media";
import { submitDraftImage } from "./draft-image-api.ts";

const SESSION_TOKEN = "a".repeat(43);
const IMAGE_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer;

await test("a missing session or an oversized image never calls the API", async (context) => {
  const fetchMock = context.mock.method(globalThis, "fetch");

  assert.equal(
    await submitDraftImage(undefined, "draft-1", IMAGE_BYTES),
    "unauthenticated",
  );
  assert.equal(
    await submitDraftImage(
      SESSION_TOKEN,
      "draft-1",
      new ArrayBuffer(MAX_UPLOAD_IMAGE_BYTES + 1),
    ),
    "too_large",
  );
  assert.equal(fetchMock.mock.callCount(), 0);
});

await test("an upload forwards the session cookie and the raw bytes once", async (context) => {
  const fetchMock = context.mock.method(
    globalThis,
    "fetch",
    (url: URL, options: RequestInit) => {
      assert.equal(url.pathname, "/drafts/draft%2F1/image");
      assert.equal(options.method, "POST");
      assert.equal(options.body, IMAGE_BYTES);
      const headers = new Headers(options.headers);
      assert.equal(
        headers.get("cookie"),
        `${SESSION_COOKIE_NAME}=${SESSION_TOKEN}`,
      );
      assert.equal(headers.get("content-type"), "application/octet-stream");
      return Promise.resolve(
        Response.json(
          { id: "asset-1", contentType: "image/png", byteSize: 4 },
          { status: 201 },
        ),
      );
    },
  );

  assert.equal(
    await submitDraftImage(SESSION_TOKEN, "draft/1", IMAGE_BYTES),
    "uploaded",
  );
  assert.equal(fetchMock.mock.callCount(), 1);
});

await test("API errors map to outcomes the page can explain", async (context) => {
  const cases = [
    { status: 401, code: "unauthenticated", outcome: "unauthenticated" },
    { status: 404, code: "draft_not_found", outcome: "draft_not_found" },
    { status: 415, code: "unsupported_type", outcome: "unsupported_type" },
    { status: 413, code: "too_large", outcome: "too_large" },
    {
      status: 409,
      code: "image_already_attached",
      outcome: "image_already_attached",
    },
    {
      status: 503,
      code: "media_storage_unavailable",
      outcome: "unavailable",
    },
    { status: 503, code: "database_unavailable", outcome: "unavailable" },
    { status: 500, code: "media_storage_failed", outcome: "uncertain" },
    { status: 500, code: "a_code_from_a_newer_api", outcome: "uncertain" },
  ] as const;

  for (const testCase of cases) {
    context.mock.method(globalThis, "fetch", () =>
      Promise.resolve(
        Response.json(
          { error: { code: testCase.code } },
          { status: testCase.status },
        ),
      ),
    );

    assert.equal(
      await submitDraftImage(SESSION_TOKEN, "draft-1", IMAGE_BYTES),
      testCase.outcome,
      `${testCase.status} ${testCase.code}`,
    );
    context.mock.restoreAll();
  }
});

await test("a connection failure after sending is reported as uncertain, without retrying", async (context) => {
  const fetchMock = context.mock.method(globalThis, "fetch", () =>
    Promise.reject(new Error("Connection closed after sending the request")),
  );

  assert.equal(
    await submitDraftImage(SESSION_TOKEN, "draft-1", IMAGE_BYTES),
    "uncertain",
  );
  assert.equal(fetchMock.mock.callCount(), 1);
});
