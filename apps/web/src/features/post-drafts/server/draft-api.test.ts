import assert from "node:assert/strict";
import { test } from "node:test";
import { SESSION_COOKIE_NAME } from "@social-media/contracts/auth";
import { readPostDrafts, submitPostDraft } from "./draft-api.ts";

const SESSION_TOKEN = "a".repeat(43);

await test("a missing session or invalid caption never calls the draft API", async (context) => {
  const fetchMock = context.mock.method(globalThis, "fetch");

  assert.deepEqual(await readPostDrafts(undefined), {
    status: "unauthenticated",
  });
  assert.equal(await submitPostDraft(undefined, "Caption"), "unauthenticated");
  assert.equal(await submitPostDraft(SESSION_TOKEN, "  "), "invalid_caption");
  assert.equal(fetchMock.mock.callCount(), 0);
});

await test("a save forwards the session and a reload reads the persisted draft", async (context) => {
  const drafts: { id: string; caption: string }[] = [];
  context.mock.method(globalThis, "fetch", (url: URL, options: RequestInit) => {
    assert.equal(url.pathname, "/drafts");
    assert.equal(
      new Headers(options.headers).get("cookie"),
      `${SESSION_COOKIE_NAME}=${SESSION_TOKEN}`,
    );
    assert.equal(options.cache, "no-store");
    if (options.method === "POST") {
      assert.equal(options.body, JSON.stringify({ caption: "Caption" }));
      const draft = { id: "draft-1", caption: "Caption" };
      drafts.push(draft);
      return Promise.resolve(Response.json(draft, { status: 201 }));
    }
    return Promise.resolve(Response.json({ drafts, nextCursor: null }));
  });

  assert.deepEqual(await readPostDrafts(SESSION_TOKEN), {
    status: "loaded",
    page: { drafts: [], nextCursor: null },
  });
  assert.equal(await submitPostDraft(SESSION_TOKEN, "  Caption  "), "saved");
  assert.deepEqual(await readPostDrafts(SESSION_TOKEN), {
    status: "loaded",
    page: {
      drafts: [{ id: "draft-1", caption: "Caption" }],
      nextCursor: null,
    },
  });
});

await test("loading more sends the cursor back unchanged", async (context) => {
  const cursor = "a+b/c&d=e";
  const page = { drafts: [], nextCursor: null };
  const fetchMock = context.mock.method(globalThis, "fetch", (url: URL) => {
    assert.equal(url.searchParams.get("cursor"), cursor);
    return Promise.resolve(Response.json(page));
  });

  assert.deepEqual(await readPostDrafts(SESSION_TOKEN, cursor), {
    status: "loaded",
    page,
  });
  assert.equal(fetchMock.mock.callCount(), 1);
});

await test("an unconfirmed save makes a single attempt and reports uncertainty", async (context) => {
  const fetchMock = context.mock.method(globalThis, "fetch", () =>
    Promise.reject(new Error("Connection closed after sending the request")),
  );

  assert.equal(await submitPostDraft(SESSION_TOKEN, "Caption"), "uncertain");
  assert.equal(fetchMock.mock.callCount(), 1);
});

await test("the workspace distinguishes an expired session from malformed data", async (context) => {
  const fetchMock = context.mock.method(globalThis, "fetch", () =>
    Promise.resolve(
      Response.json({ error: { code: "unauthenticated" } }, { status: 401 }),
    ),
  );

  assert.equal(
    await submitPostDraft(SESSION_TOKEN, "Caption"),
    "unauthenticated",
  );
  assert.deepEqual(await readPostDrafts(SESSION_TOKEN), {
    status: "unauthenticated",
  });

  fetchMock.mock.mockImplementation(() =>
    Promise.resolve(
      Response.json({ drafts: [{ caption: "Missing ID" }], nextCursor: null }),
    ),
  );
  assert.deepEqual(await readPostDrafts(SESSION_TOKEN), {
    status: "unavailable",
  });
});
