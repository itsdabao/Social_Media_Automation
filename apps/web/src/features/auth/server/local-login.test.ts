import assert from "node:assert/strict";
import test from "node:test";
import { readLocalLoginCredentials } from "./local-login.ts";

const ENABLED_ENVIRONMENT = {
  LOCAL_LOGIN_ENABLED: "true",
  LOCAL_AUTH_EMAIL: "local-admin@example.test",
  LOCAL_AUTH_PASSWORD: "test-password",
};

await test("local login requires the explicit flag and a loopback web origin", () => {
  assert.deepEqual(readLocalLoginCredentials(ENABLED_ENVIRONMENT), {
    email: "local-admin@example.test",
    password: "test-password",
  });
  assert.equal(
    readLocalLoginCredentials({
      ...ENABLED_ENVIRONMENT,
      LOCAL_LOGIN_ENABLED: "",
    }),
    null,
  );
  assert.equal(
    readLocalLoginCredentials({
      ...ENABLED_ENVIRONMENT,
      WEB_AUTH_ORIGIN: "https://social.example.com",
    }),
    null,
  );
  assert.equal(
    readLocalLoginCredentials({
      ...ENABLED_ENVIRONMENT,
      LOCAL_AUTH_PASSWORD: "",
    }),
    null,
  );
});
