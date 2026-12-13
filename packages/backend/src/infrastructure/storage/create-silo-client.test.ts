import assert from "node:assert/strict";
import { test } from "node:test";
import { readSiloConfig } from "./create-silo-client.ts";

const COMPLETE_ENVIRONMENT = {
  SILO_ENDPOINT: "http://127.0.0.1:29000",
  SILO_ACCESS_KEY: "local-admin",
  SILO_SECRET_KEY: "secret",
  SILO_BUCKET: "media",
};

test("returns the Silo settings when all four are set", () => {
  assert.deepEqual(readSiloConfig(COMPLETE_ENVIRONMENT), {
    endpoint: "http://127.0.0.1:29000",
    accessKey: "local-admin",
    secretKey: "secret",
    bucket: "media",
  });
});

test("returns null when a setting is missing or blank", () => {
  assert.equal(
    readSiloConfig({ ...COMPLETE_ENVIRONMENT, SILO_BUCKET: " " }),
    null,
  );
  assert.equal(readSiloConfig({}), null);
});

test("returns null when the endpoint is not a URL", () => {
  assert.equal(
    readSiloConfig({ ...COMPLETE_ENVIRONMENT, SILO_ENDPOINT: "not a url" }),
    null,
  );
});
