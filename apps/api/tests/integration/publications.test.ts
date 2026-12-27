import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";
import { Logger } from "@nestjs/common";
import { MODULE_METADATA } from "@nestjs/common/constants.js";
import { createApi } from "../../src/bootstrap/create-api.js";
import { AuthModule } from "../../src/modules/auth.module.js";
import {
  DatabaseConnection,
  DatabaseModule,
} from "../../src/modules/database.module.js";
import { PublishingModule } from "../../src/modules/publishing.module.js";
import { PASSWORD_SESSION_SERVICE } from "../../src/presentation/http/auth/auth.controller.js";
import {
  CANCEL_PUBLICATION,
  SCHEDULE_PUBLICATION,
} from "../../src/presentation/http/publishing/publications.controller.js";
import type {
  CancelPublication,
  SchedulePublication,
} from "../../src/presentation/http/publishing/publications.controller.js";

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

// Replaces one provider's factory so the app starts without a database or
// real sessions.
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
const REQUEST = {
  draftId: "00000000-0000-4000-8000-000000000001",
  scheduledFor: "2026-12-29T20:00:00+07:00",
  idempotencyKey: "00000000-0000-4000-8000-00000000000a",
};
const PUBLICATION = {
  id: "publication-1",
  ownerId: "owner",
  draftId: REQUEST.draftId,
  caption: "Khai trương quán",
  scheduledFor: new Date("2026-12-29T13:00:00.000Z"),
  status: "scheduled",
} as const;
const PUBLICATION_RESPONSE = {
  id: "publication-1",
  draftId: REQUEST.draftId,
  caption: "Khai trương quán",
  scheduledFor: "2026-12-29T13:00:00.000Z",
  status: "scheduled",
};

async function startTestApi(
  context: TestContext,
  useCases: {
    readonly schedule?: SchedulePublication;
    readonly cancel?: CancelPublication;
  } = {},
): Promise<string> {
  context.mock.method(Logger.prototype, "error", () => undefined);
  mockFactory(context, DatabaseModule, DatabaseConnection, () => ({
    client: null,
    onModuleDestroy: () => Promise.resolve(),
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
  const { schedule, cancel } = useCases;
  if (schedule) {
    mockFactory(
      context,
      PublishingModule,
      SCHEDULE_PUBLICATION,
      () => schedule,
    );
  }

  if (cancel) {
    mockFactory(context, PublishingModule, CANCEL_PUBLICATION, () => cancel);
  }

  const app = await createApi();
  context.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  return app.getUrl();
}

function post(
  url: string,
  body: unknown,
  headers: Record<string, string> = OWNER_COOKIE,
): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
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

await test("scheduling uses the session's user, never one from the body", async (context) => {
  const schedule = context.mock.fn<SchedulePublication>(() =>
    Promise.resolve({ status: "scheduled", publication: PUBLICATION }),
  );
  const url = await startTestApi(context, { schedule });

  const response = await post(`${url}/publications`, {
    ...REQUEST,
    ownerId: "someone-else",
  });

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), PUBLICATION_RESPONSE);
  assert.deepEqual(schedule.mock.calls[0]?.arguments, [
    {
      ...REQUEST,
      ownerId: "owner",
      scheduledFor: PUBLICATION.scheduledFor,
    },
  ]);
});

await test("a request without a session or with a bad body is not scheduled", async (context) => {
  const schedule = context.mock.fn<SchedulePublication>();
  const url = `${await startTestApi(context, { schedule })}/publications`;

  await expectError(await post(url, REQUEST, {}), 401, "unauthenticated");
  await expectError(
    await post(url, REQUEST, { ...OWNER_COOKIE, Origin: "http://localhost" }),
    403,
    "origin_not_allowed",
  );
  await expectError(
    await post(url, { ...REQUEST, scheduledFor: "2026-12-29T20:00:00" }),
    400,
    "invalid_schedule_request",
  );
  assert.equal(schedule.mock.callCount(), 0);
});

await test("each schedule refusal maps to its status and code", async (context) => {
  for (const [code, status] of [
    ["draft_not_found", 404],
    ["idempotency_key_reused", 409],
    ["schedule_time_not_allowed", 422],
    ["draft_image_not_supported", 422],
  ] as const) {
    await context.test(code, async (subtest) => {
      const url = await startTestApi(subtest, {
        schedule: () => Promise.resolve({ status: code }),
      });
      await expectError(
        await post(`${url}/publications`, REQUEST),
        status,
        code,
      );
    });
  }
});

await test("cancelling uses the session's user and maps each result", async (context) => {
  const cancelled = { ...PUBLICATION, status: "cancelled" } as const;
  const cancel = context.mock.fn<CancelPublication>(() =>
    Promise.resolve({ status: "cancelled", publication: cancelled }),
  );
  const baseUrl = await startTestApi(context, { cancel });
  const url = `${baseUrl}/publications/publication-1/cancel`;

  await expectError(await post(url, {}, {}), 401, "unauthenticated");
  assert.equal(cancel.mock.callCount(), 0);

  const response = await post(url, { ownerId: "someone-else" });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ...PUBLICATION_RESPONSE,
    status: "cancelled",
  });
  assert.deepEqual(cancel.mock.calls[0]?.arguments, [
    { ownerId: "owner", publicationId: "publication-1" },
  ]);

  for (const [code, status] of [
    ["publication_not_found", 404],
    ["publication_not_cancellable", 409],
  ] as const) {
    cancel.mock.mockImplementation(() => Promise.resolve({ status: code }));
    await expectError(await post(url, {}), status, code);
  }
});

await test("publication routes return a stable error when storage is unavailable", async (context) => {
  const url = await startTestApi(context);

  await expectError(
    await post(`${url}/publications`, REQUEST),
    503,
    "database_unavailable",
  );
  await expectError(
    await post(`${url}/publications/publication-1/cancel`, {}),
    503,
    "database_unavailable",
  );
});
