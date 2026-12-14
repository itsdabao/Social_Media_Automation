import assert from "node:assert/strict";
import { test } from "node:test";
import { readClientAddress } from "./client-address.ts";

await test("a single address is returned as is", () => {
  assert.equal(readClientAddress("1.2.3.4"), "1.2.3.4");
});

await test("in a chain, only the last address counts", () => {
  // The client wrote 9.9.9.9; the proxy in front appended the real address.
  assert.equal(readClientAddress("9.9.9.9, 1.2.3.4"), "1.2.3.4");
});

await test("IPv6 addresses are accepted", () => {
  assert.equal(readClientAddress("::1"), "::1");
  assert.equal(readClientAddress("2001:db8::7"), "2001:db8::7");
});

await test("a last entry that is not an address is ignored", () => {
  assert.equal(readClientAddress("1.2.3.4, not-an-ip"), null);
  assert.equal(readClientAddress(""), null);
  assert.equal(readClientAddress("1.2.3.4,"), null);
});

await test("a missing header gives no address", () => {
  assert.equal(readClientAddress(null), null);
});
