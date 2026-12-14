import assert from "node:assert/strict";
import { test } from "node:test";
import { describeLoginRetry, readRetryAfterSeconds } from "./login-retry.ts";

await test("Retry-After in whole seconds is read", () => {
  assert.equal(readRetryAfterSeconds("900"), 900);
  assert.equal(readRetryAfterSeconds("1"), 1);
});

await test("a missing, zero or malformed Retry-After is ignored", () => {
  assert.equal(readRetryAfterSeconds(null), null);
  assert.equal(readRetryAfterSeconds("0"), null);
  assert.equal(readRetryAfterSeconds("-5"), null);
  assert.equal(readRetryAfterSeconds("1.5"), null);
  assert.equal(readRetryAfterSeconds("Wed, 16 Dec 2026 04:00:00 GMT"), null);
});

await test("the wait is shown in whole minutes, rounded up", () => {
  assert.equal(
    describeLoginRetry(900),
    "Bạn đã nhập sai quá nhiều lần. Thử lại sau 15 phút.",
  );
  // 61 seconds left: "1 phút" would send the user back too early.
  assert.equal(
    describeLoginRetry(61),
    "Bạn đã nhập sai quá nhiều lần. Thử lại sau 2 phút.",
  );
});

await test("an unknown wait still tells the user why", () => {
  assert.equal(
    describeLoginRetry(null),
    "Bạn đã nhập sai quá nhiều lần. Thử lại sau ít phút.",
  );
});
