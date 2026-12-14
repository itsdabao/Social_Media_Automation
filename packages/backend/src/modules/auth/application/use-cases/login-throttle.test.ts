import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_LOGIN_THROTTLE_WINDOW_MS,
  LoginThrottle,
} from "./login-throttle.ts";

const KEY = "owner@example.test|1.1.1.1";
const START = new Date("2026-12-13T10:00:00.000Z");
const WINDOW_SECONDS = DEFAULT_LOGIN_THROTTLE_WINDOW_MS / 1000;

function after(milliseconds: number): Date {
  return new Date(START.getTime() + milliseconds);
}

function recordFailures(
  throttle: LoginThrottle,
  key: string,
  count: number,
  now: Date = START,
): void {
  for (let attempt = 0; attempt < count; attempt += 1) {
    throttle.recordFailure(key, now);
  }
}

await test("an unseen key is allowed", () => {
  const throttle = new LoginThrottle();

  assert.deepEqual(throttle.checkAttempt(KEY, START), { status: "allowed" });
});

await test("the fifth failure blocks the key for the whole window", () => {
  const throttle = new LoginThrottle();

  recordFailures(throttle, KEY, 4);
  assert.deepEqual(throttle.checkAttempt(KEY, START), { status: "allowed" });

  throttle.recordFailure(KEY, START);
  assert.deepEqual(throttle.checkAttempt(KEY, START), {
    status: "blocked",
    retryAfterSeconds: WINDOW_SECONDS,
  });
});

await test("retryAfterSeconds rounds the remaining time up", () => {
  const throttle = new LoginThrottle();
  recordFailures(throttle, KEY, 5);

  // 500 ms in, 899.5 s remain: reporting 899 would invite an early retry.
  assert.deepEqual(throttle.checkAttempt(KEY, after(500)), {
    status: "blocked",
    retryAfterSeconds: WINDOW_SECONDS,
  });
});

await test("a blocked key is allowed again once the window has passed", () => {
  const throttle = new LoginThrottle();
  recordFailures(throttle, KEY, 5);

  const justBefore = after(DEFAULT_LOGIN_THROTTLE_WINDOW_MS - 1);
  assert.equal(throttle.checkAttempt(KEY, justBefore).status, "blocked");

  const windowEnd = after(DEFAULT_LOGIN_THROTTLE_WINDOW_MS);
  assert.deepEqual(throttle.checkAttempt(KEY, windowEnd), {
    status: "allowed",
  });

  // The old failures no longer count: four new ones do not block.
  recordFailures(throttle, KEY, 4, windowEnd);
  assert.equal(throttle.checkAttempt(KEY, windowEnd).status, "allowed");
});

await test("a new failure extends the window from that failure", () => {
  const throttle = new LoginThrottle();
  const tenMinutes = 10 * 60 * 1000;

  recordFailures(throttle, KEY, 4);
  throttle.recordFailure(KEY, after(tenMinutes));

  // The first four were 15 minutes ago, but the latest was only 5 minutes ago.
  const fifteenMinutes = after(DEFAULT_LOGIN_THROTTLE_WINDOW_MS);
  assert.deepEqual(throttle.checkAttempt(KEY, fifteenMinutes), {
    status: "blocked",
    retryAfterSeconds: 10 * 60,
  });
});

await test("a successful sign-in resets the count", () => {
  const throttle = new LoginThrottle();

  recordFailures(throttle, KEY, 4);
  throttle.recordSuccess(KEY);
  recordFailures(throttle, KEY, 4);

  assert.equal(throttle.checkAttempt(KEY, START).status, "allowed");
});

await test("the same email from another IP is counted separately", () => {
  const throttle = new LoginThrottle();
  const otherIpKey = "owner@example.test|2.2.2.2";

  recordFailures(throttle, KEY, 5);

  assert.equal(throttle.checkAttempt(KEY, START).status, "blocked");
  assert.equal(throttle.checkAttempt(otherIpKey, START).status, "allowed");
});

await test("custom limits are respected", () => {
  const throttle = new LoginThrottle({ maxFailedAttempts: 2, windowMs: 1000 });

  throttle.recordFailure(KEY, START);
  assert.equal(throttle.checkAttempt(KEY, START).status, "allowed");

  throttle.recordFailure(KEY, START);
  assert.deepEqual(throttle.checkAttempt(KEY, START), {
    status: "blocked",
    retryAfterSeconds: 1,
  });
  assert.equal(throttle.checkAttempt(KEY, after(1000)).status, "allowed");
});

await test("invalid limits are rejected", () => {
  assert.throws(() => new LoginThrottle({ maxFailedAttempts: 0 }), RangeError);
  assert.throws(
    () => new LoginThrottle({ maxFailedAttempts: 1.5 }),
    RangeError,
  );
  assert.throws(() => new LoginThrottle({ windowMs: 0 }), RangeError);
  assert.throws(() => new LoginThrottle({ windowMs: 0.5 }), RangeError);
});
