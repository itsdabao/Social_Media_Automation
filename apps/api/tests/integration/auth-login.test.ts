import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";
import { setTimeout } from "node:timers/promises";
import { MODULE_METADATA } from "@nestjs/common/constants.js";
import type { PasswordSessionService } from "@social-media/backend/auth";
import { createApi } from "../../src/bootstrap/create-api.js";
import { AuthModule } from "../../src/modules/auth.module.js";
import {
  DatabaseConnection,
  DatabaseModule,
} from "../../src/modules/database.module.js";
import {
  StorageConnection,
  StorageModule,
} from "../../src/modules/storage.module.js";
import { PASSWORD_SESSION_SERVICE } from "../../src/presentation/http/auth/auth.controller.js";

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
// or real password hashing.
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

const EMAIL = "owner@example.test";
const RIGHT_PASSWORD = "right-password";
const WRONG_PASSWORD = "wrong-password";
const WINDOW_SECONDS = 15 * 60;
const PASSWORD_CHECK_MS = 50;

interface LoginCall {
  readonly email: string;
  readonly password: string;
}

async function startTestApi(
  context: TestContext,
  loginCalls: LoginCall[],
): Promise<string> {
  mockFactory(context, DatabaseModule, DatabaseConnection, () => ({
    client: null,
    onModuleDestroy: () => Promise.resolve(),
  }));
  mockFactory(context, StorageModule, StorageConnection, () => ({
    silo: null,
    onModuleDestroy: () => undefined,
  }));
  mockFactory(context, AuthModule, PASSWORD_SESSION_SERVICE, () => {
    const login: PasswordSessionService["login"] = async (
      email,
      password,
      now,
    ) => {
      loginCalls.push({ email, password });
      // Like the real password hash, the check takes a while, so parallel
      // requests overlap while it runs.
      await setTimeout(PASSWORD_CHECK_MS);
      if (password !== RIGHT_PASSWORD) {
        return null;
      }

      return {
        user: { id: "owner", email },
        token: "a".repeat(43),
        expiresAt: new Date(now.getTime() + 60_000),
      };
    };
    return { login };
  });

  const app = await createApi();
  context.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  return app.getUrl();
}

// Calls like the web server does: from this machine, with the browser's
// address in X-Forwarded-For.
function login(
  baseUrl: string,
  password: string,
  browserAddress: string,
): Promise<Response> {
  return fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": browserAddress,
    },
    body: JSON.stringify({ email: EMAIL, password }),
    signal: AbortSignal.timeout(5000),
  });
}

async function failLogins(
  baseUrl: string,
  count: number,
  browserAddress: string,
): Promise<void> {
  for (let attempt = 0; attempt < count; attempt += 1) {
    const response = await login(baseUrl, WRONG_PASSWORD, browserAddress);
    assert.equal(response.status, 401);
    await response.body?.cancel();
  }
}

await test("the sixth attempt after five wrong passwords is refused with Retry-After", async (context) => {
  const loginCalls: LoginCall[] = [];
  const url = await startTestApi(context, loginCalls);

  await failLogins(url, 5, "1.2.3.4");
  const blocked = await login(url, RIGHT_PASSWORD, "1.2.3.4");

  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), String(WINDOW_SECONDS));
  assert.deepEqual(await blocked.json(), {
    error: {
      code: "too_many_login_attempts",
      retryAfterSeconds: WINDOW_SECONDS,
    },
  });
  // Even the right password is not checked: the block skips the slow hash.
  assert.equal(loginCalls.length, 5);
});

await test("another browser address can still sign in to the same account", async (context) => {
  const url = await startTestApi(context, []);

  await failLogins(url, 5, "1.2.3.4");
  const otherBrowser = await login(url, RIGHT_PASSWORD, "5.6.7.8");

  assert.equal(otherBrowser.status, 200);
  await otherBrowser.body?.cancel();
});

await test("a successful sign-in clears earlier failures", async (context) => {
  const url = await startTestApi(context, []);

  await failLogins(url, 4, "1.2.3.4");
  const success = await login(url, RIGHT_PASSWORD, "1.2.3.4");
  assert.equal(success.status, 200);
  await success.body?.cancel();

  // Four more failures would block if the earlier four still counted.
  await failLogins(url, 4, "1.2.3.4");
  const afterward = await login(url, RIGHT_PASSWORD, "1.2.3.4");
  assert.equal(afterward.status, 200);
  await afterward.body?.cancel();
});

await test("parallel wrong passwords cannot all slip past the limit", async (context) => {
  const url = await startTestApi(context, []);

  const responses = await Promise.all(
    Array.from({ length: 8 }, () => login(url, WRONG_PASSWORD, "1.2.3.4")),
  );
  const statuses = responses.map((response) => response.status);
  for (const response of responses) {
    await response.body?.cancel();
  }

  assert.equal(statuses.filter((status) => status === 401).length, 5);
  assert.equal(statuses.filter((status) => status === 429).length, 3);
});
