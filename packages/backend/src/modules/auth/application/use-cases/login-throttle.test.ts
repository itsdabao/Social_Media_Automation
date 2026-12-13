import assert from "node:assert/strict";
import test from "node:test";
import { LoginThrottle } from "./login-throttle.ts";

const KEY = "owner@example.test|1.1.1.1";

function recordFailures(
  throttle: LoginThrottle,
  key: string,
  count: number,
): void {
  for (let attempt = 0; attempt < count; attempt += 1) {
    throttle.recordFailure(key);
  }
}

await test("an unseen key is not blocked", () => {
  const throttle = new LoginThrottle();

  assert.equal(throttle.isBlocked(KEY), false);
});

await test("the fifth failure blocks the key", () => {
  const throttle = new LoginThrottle();

  recordFailures(throttle, KEY, 4);
  assert.equal(throttle.isBlocked(KEY), false);

  throttle.recordFailure(KEY);
  assert.equal(throttle.isBlocked(KEY), true);
});

await test("a successful sign-in resets the count", () => {
  const throttle = new LoginThrottle();

  recordFailures(throttle, KEY, 4);
  throttle.recordSuccess(KEY);
  recordFailures(throttle, KEY, 4);

  assert.equal(throttle.isBlocked(KEY), false);
});

await test("the same email from another IP is counted separately", () => {
  const throttle = new LoginThrottle();
  const otherIpKey = "owner@example.test|2.2.2.2";

  recordFailures(throttle, KEY, 5);

  assert.equal(throttle.isBlocked(KEY), true);
  assert.equal(throttle.isBlocked(otherIpKey), false);
});

await test("a custom threshold is respected", () => {
  const throttle = new LoginThrottle(2);

  throttle.recordFailure(KEY);
  assert.equal(throttle.isBlocked(KEY), false);

  throttle.recordFailure(KEY);
  assert.equal(throttle.isBlocked(KEY), true);
});

await test("a threshold below one is rejected", () => {
  assert.throws(() => new LoginThrottle(0), RangeError);
  assert.throws(() => new LoginThrottle(1.5), RangeError);
});
