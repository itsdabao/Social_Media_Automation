import assert from "node:assert/strict";
import { test } from "node:test";
import { createSiloConnection } from "../../../../infrastructure/storage/create-silo-client.ts";
import { MediaStorageError } from "../../application/ports/media-storage.port.ts";
import { SiloMediaStorage } from "./silo-media-storage.ts";

const FAKE_SILO_CONFIG = {
  endpoint: "http://127.0.0.1:29000",
  accessKey: "test-access",
  secretKey: "test-secret",
  bucket: "media",
};

const PUT_INPUT = {
  key: "drafts/owner-1/draft-1/asset-1.png",
  bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
  contentType: "image/png",
} as const;

// Replaces the network call at the first step of the SDK pipeline, so no
// request leaves the test process.
function createStorage(
  handleRequest: (input: unknown) => void,
): SiloMediaStorage {
  const silo = createSiloConnection(FAKE_SILO_CONFIG);

  silo.client.middlewareStack.add(
    () => async (args) => {
      handleRequest(args.input);
      return { output: { $metadata: {} } };
    },
    { step: "initialize", name: "fakeSiloTransport" },
  );

  return new SiloMediaStorage(silo);
}

test("sends the object to the configured bucket with its content type", async () => {
  const sentInputs: unknown[] = [];
  const storage = createStorage((input) => {
    sentInputs.push(input);
  });

  await storage.put(PUT_INPUT);

  assert.equal(sentInputs.length, 1);
  assert.deepEqual(sentInputs[0], {
    Bucket: "media",
    Key: PUT_INPUT.key,
    Body: PUT_INPUT.bytes,
    ContentType: "image/png",
  });
});

test("rejects with MediaStorageError when Silo fails, hiding the vendor message", async () => {
  const storage = createStorage(() => {
    throw new Error("connect ECONNREFUSED 127.0.0.1:29000 secret-detail");
  });

  await assert.rejects(storage.put(PUT_INPUT), (error: unknown) => {
    assert.ok(error instanceof MediaStorageError);
    assert.equal(error.kind, "unavailable");
    assert.equal(error.message.includes("secret-detail"), false);
    return true;
  });
});
