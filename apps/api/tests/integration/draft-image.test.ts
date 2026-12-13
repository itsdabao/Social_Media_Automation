import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";
import { Logger } from "@nestjs/common";
import { MODULE_METADATA } from "@nestjs/common/constants.js";
import {
  IMAGE_UPLOAD_CONTENT_TYPE,
  MAX_UPLOAD_IMAGE_BYTES as MAX_IMAGE_BYTES,
} from "@social-media/contracts/media";
import { createApi } from "../../src/bootstrap/create-api.js";
import { AuthModule } from "../../src/modules/auth.module.js";
import {
  DatabaseConnection,
  DatabaseModule,
} from "../../src/modules/database.module.js";
import { MediaModule } from "../../src/modules/media.module.js";
import {
  StorageConnection,
  StorageModule,
} from "../../src/modules/storage.module.js";
import { PASSWORD_SESSION_SERVICE } from "../../src/presentation/http/auth/auth.controller.js";
import { UPLOAD_DRAFT_IMAGE } from "../../src/presentation/http/media/draft-image.controller.js";
import type { UploadDraftImage } from "../../src/presentation/http/media/draft-image.controller.js";

interface TestFactory {
  readonly provide: unknown;
  useFactory: () => unknown;
}

function isTestFactory(value: unknown): value is TestFactory {
  return (
    typeof value === "object" &&
    value !== null &&
    "provide" in value &&
    "useFactory" in value &&
    typeof value.useFactory === "function"
  );
}

// Replaces one provider's factory so the app starts without a database, Silo
// or real sessions.
function mockFactory(
  context: TestContext,
  module: abstract new (...args: never[]) => object,
  token: unknown,
  create: () => unknown,
): void {
  const providers: unknown = Reflect.getMetadata(
    MODULE_METADATA.PROVIDERS,
    module,
  );
  assert.ok(Array.isArray(providers));
  const factory = providers
    .filter(isTestFactory)
    .find((provider) => provider.provide === token);
  assert.ok(factory);
  context.mock.method(factory, "useFactory", create);
}

const OWNER_TOKEN = "a".repeat(43);
const OWNER_COOKIE = { Cookie: `social_media_session=${OWNER_TOKEN}` };
const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
]);

interface UploadCall {
  readonly ownerId: string;
  readonly draftId: string;
  readonly byteLength: number;
}

async function startTestApi(
  context: TestContext,
  uploadResult: Awaited<ReturnType<UploadDraftImage>>,
  uploadCalls: UploadCall[],
): Promise<string> {
  context.mock.method(Logger.prototype, "error", () => undefined);
  mockFactory(context, DatabaseModule, DatabaseConnection, () => ({
    client: null,
    onModuleDestroy: () => Promise.resolve(),
  }));
  mockFactory(context, StorageModule, StorageConnection, () => ({
    silo: null,
    onModuleDestroy: () => undefined,
  }));
  mockFactory(context, AuthModule, PASSWORD_SESSION_SERVICE, () => ({
    getUser(token: string) {
      return Promise.resolve(
        token === OWNER_TOKEN
          ? { id: "owner", email: "owner@example.test" }
          : null,
      );
    },
  }));
  mockFactory(context, MediaModule, UPLOAD_DRAFT_IMAGE, () => {
    const upload: UploadDraftImage = (input) => {
      uploadCalls.push({
        ownerId: input.ownerId,
        draftId: input.draftId,
        byteLength: input.bytes.length,
      });
      return Promise.resolve(uploadResult);
    };
    return upload;
  });

  const app = await createApi();
  context.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  return app.getUrl();
}

function uploadImage(
  baseUrl: string,
  options: {
    readonly headers?: Record<string, string>;
    readonly body?: Buffer;
  } = {},
): Promise<Response> {
  return fetch(`${baseUrl}/drafts/draft-1/image`, {
    method: "POST",
    headers: {
      "Content-Type": IMAGE_UPLOAD_CONTENT_TYPE,
      ...options.headers,
    },
    body: options.body ?? PNG_BYTES,
    signal: AbortSignal.timeout(5000),
  });
}

async function expectError(
  response: Response,
  status: number,
  code: string,
): Promise<void> {
  assert.equal(response.status, status);
  assert.deepEqual(await response.json(), { error: { code } });
}

await test("an upload passes the caller's identity and the raw bytes to the use case", async (context) => {
  const uploadCalls: UploadCall[] = [];
  const url = await startTestApi(
    context,
    {
      status: "uploaded",
      asset: {
        id: "asset-1",
        ownerId: "owner",
        draftId: "draft-1",
        storageKey: "drafts/owner/draft-1/asset-1.png",
        contentType: "image/png",
        byteSize: PNG_BYTES.length,
        createdAt: new Date(0),
      },
    },
    uploadCalls,
  );

  const response = await uploadImage(url, { headers: OWNER_COOKIE });

  assert.equal(response.status, 201);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    id: "asset-1",
    contentType: "image/png",
    byteSize: PNG_BYTES.length,
  });
  assert.deepEqual(uploadCalls, [
    { ownerId: "owner", draftId: "draft-1", byteLength: PNG_BYTES.length },
  ]);
});

await test("an upload without a session, or from a browser origin, never reaches the use case", async (context) => {
  const uploadCalls: UploadCall[] = [];
  const url = await startTestApi(
    context,
    { status: "draft_not_found" },
    uploadCalls,
  );

  const noSession = await uploadImage(url);
  assert.equal(noSession.status, 401);
  await noSession.body?.cancel();

  await expectError(
    await uploadImage(url, {
      headers: { ...OWNER_COOKIE, Origin: "https://example.test" },
    }),
    403,
    "origin_not_allowed",
  );
  assert.deepEqual(uploadCalls, []);
});

await test("a body that is not raw image bytes is rejected before the use case", async (context) => {
  const uploadCalls: UploadCall[] = [];
  const url = await startTestApi(
    context,
    { status: "draft_not_found" },
    uploadCalls,
  );

  await expectError(
    await uploadImage(url, {
      headers: { ...OWNER_COOKIE, "Content-Type": "application/json" },
      body: Buffer.from("{}"),
    }),
    415,
    "unsupported_type",
  );
  assert.deepEqual(uploadCalls, []);
});

await test("each use case outcome maps to its stable status and error code", async (context) => {
  const outcomes = [
    { status: "draft_not_found", http: 404, code: "draft_not_found" },
    { status: "unsupported_type", http: 415, code: "unsupported_type" },
    { status: "already_attached", http: 409, code: "image_already_attached" },
    {
      status: "storage_unavailable",
      http: 503,
      code: "media_storage_unavailable",
    },
  ] as const;

  for (const outcome of outcomes) {
    await context.test(outcome.status, async (subContext) => {
      const url = await startTestApi(
        subContext,
        { status: outcome.status },
        [],
      );

      await expectError(
        await uploadImage(url, { headers: OWNER_COOKIE }),
        outcome.http,
        outcome.code,
      );
    });
  }
});

// One byte over the limit, so the body parser rejects it before the route.
function oversizedBody(): Buffer {
  return Buffer.alloc(MAX_IMAGE_BYTES + 1);
}

// Sends the bytes without Content-Length, as a browser stream upload would.
function chunkedBody(bytes: Buffer): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

await test("a too_large use case outcome reports the limit and the image size", async (context) => {
  const url = await startTestApi(context, { status: "too_large" }, []);

  const response = await uploadImage(url, { headers: OWNER_COOKIE });

  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), {
    error: {
      code: "too_large",
      maxBytes: MAX_IMAGE_BYTES,
      actualBytes: PNG_BYTES.length,
    },
  });
});

await test("an oversized upload with Content-Length is refused with its declared size", async (context) => {
  const uploadCalls: UploadCall[] = [];
  const url = await startTestApi(
    context,
    { status: "draft_not_found" },
    uploadCalls,
  );

  const response = await uploadImage(url, {
    headers: OWNER_COOKIE,
    body: oversizedBody(),
  });

  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), {
    error: {
      code: "too_large",
      maxBytes: MAX_IMAGE_BYTES,
      actualBytes: MAX_IMAGE_BYTES + 1,
    },
  });
  assert.deepEqual(uploadCalls, []);
});

await test("an oversized chunked upload reports only the limit, because its size is unknown", async (context) => {
  const uploadCalls: UploadCall[] = [];
  const url = await startTestApi(
    context,
    { status: "draft_not_found" },
    uploadCalls,
  );

  const response = await fetch(`${url}/drafts/draft-1/image`, {
    method: "POST",
    headers: { "Content-Type": IMAGE_UPLOAD_CONTENT_TYPE, ...OWNER_COOKIE },
    body: chunkedBody(oversizedBody()),
    duplex: "half",
    signal: AbortSignal.timeout(5000),
  });

  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), {
    error: { code: "too_large", maxBytes: MAX_IMAGE_BYTES },
  });
  assert.deepEqual(uploadCalls, []);
});

await test("an oversized body on another route keeps Nest's default 413 response", async (context) => {
  const url = await startTestApi(context, { status: "draft_not_found" }, []);

  // The JSON parser's default limit is 100 KB.
  const response = await fetch(`${url}/drafts`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...OWNER_COOKIE },
    body: JSON.stringify({ caption: "x".repeat(200 * 1024) }),
    signal: AbortSignal.timeout(5000),
  });

  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), {
    statusCode: 413,
    message: "request entity too large",
  });
});
