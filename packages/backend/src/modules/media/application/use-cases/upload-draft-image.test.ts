import assert from "node:assert/strict";
import { test } from "node:test";
import type { PostDraft } from "../../../post-drafts/application/ports/post-draft.repository.port.js";
import { MAX_IMAGE_BYTES } from "../../domain/image-rules.ts";
import type {
  CreateMediaAssetInput,
  MediaAsset,
  MediaAssetRepository,
} from "../ports/media-asset.repository.port.js";
import { MediaStorageError } from "../ports/media-storage.port.ts";
import type {
  MediaStorage,
  PutMediaInput,
} from "../ports/media-storage.port.js";
import { uploadDraftImage } from "./upload-draft-image.ts";
import type { UploadDraftImageDependencies } from "./upload-draft-image.ts";

const OWNER_ID = "owner-1";
const DRAFT_ID = "draft-1";
const ASSET_ID = "asset-1";
const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
]);

const DRAFT: PostDraft = {
  id: DRAFT_ID,
  ownerId: OWNER_ID,
  caption: "Caption",
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

interface Harness {
  readonly dependencies: UploadDraftImageDependencies;
  // Ordered record of side effects, to assert "object first, row second".
  readonly calls: string[];
  readonly storedObjects: PutMediaInput[];
  readonly createdAssets: CreateMediaAssetInput[];
}

interface HarnessOptions {
  readonly hasDraft?: boolean;
  readonly existingAsset?: MediaAsset;
  readonly storage?: MediaStorage;
  readonly createResult?: "already_attached";
}

function createHarness(options: HarnessOptions = {}): Harness {
  const calls: string[] = [];
  const storedObjects: PutMediaInput[] = [];
  const createdAssets: CreateMediaAssetInput[] = [];

  const storage: MediaStorage = options.storage ?? {
    put(input) {
      calls.push("storage.put");
      storedObjects.push(input);
      return Promise.resolve();
    },
  };

  const assets: MediaAssetRepository = {
    findByDraftId() {
      return Promise.resolve(options.existingAsset ?? null);
    },
    create(input) {
      calls.push("assets.create");
      createdAssets.push(input);
      if (options.createResult) {
        return Promise.resolve(options.createResult);
      }
      return Promise.resolve({ ...input, createdAt: new Date(0) });
    },
  };

  return {
    dependencies: {
      drafts: {
        findById(input) {
          const isOwnDraft =
            input.draftId === DRAFT_ID && input.ownerId === OWNER_ID;
          const hasDraft = options.hasDraft ?? true;
          return Promise.resolve(hasDraft && isOwnDraft ? DRAFT : null);
        },
      },
      assets,
      storage,
      createAssetId: () => ASSET_ID,
    },
    calls,
    storedObjects,
    createdAssets,
  };
}

const UPLOAD_INPUT = { ownerId: OWNER_ID, draftId: DRAFT_ID, bytes: PNG_BYTES };

test("stores the object, then records the asset, for an owned draft", async () => {
  const harness = createHarness();

  const result = await uploadDraftImage(harness.dependencies, UPLOAD_INPUT);

  assert.equal(result.status, "uploaded");
  assert.deepEqual(harness.calls, ["storage.put", "assets.create"]);
  assert.equal(
    harness.storedObjects[0]?.key,
    "drafts/owner-1/draft-1/asset-1.png",
  );
  assert.equal(harness.createdAssets[0]?.contentType, "image/png");
  assert.equal(harness.createdAssets[0]?.byteSize, PNG_BYTES.length);
});

test("does nothing when the draft is missing or belongs to someone else", async () => {
  const missingDraft = createHarness({ hasDraft: false });
  const otherOwner = createHarness();

  assert.deepEqual(
    await uploadDraftImage(missingDraft.dependencies, UPLOAD_INPUT),
    { status: "draft_not_found" },
  );
  assert.deepEqual(
    await uploadDraftImage(otherOwner.dependencies, {
      ...UPLOAD_INPUT,
      ownerId: "someone-else",
    }),
    { status: "draft_not_found" },
  );
  assert.deepEqual(missingDraft.calls, []);
  assert.deepEqual(otherOwner.calls, []);
});

test("rejects bytes that are not a JPEG or PNG, whatever the caller claims", async () => {
  const harness = createHarness();

  const result = await uploadDraftImage(harness.dependencies, {
    ...UPLOAD_INPUT,
    bytes: Buffer.from("<html>not an image</html>"),
  });

  assert.deepEqual(result, { status: "unsupported_type" });
  assert.deepEqual(harness.calls, []);
});

test("rejects an image over the size limit before storing it", async () => {
  const harness = createHarness();
  const oversizedBytes = Buffer.concat([
    PNG_BYTES,
    Buffer.alloc(MAX_IMAGE_BYTES),
  ]);

  const result = await uploadDraftImage(harness.dependencies, {
    ...UPLOAD_INPUT,
    bytes: oversizedBytes,
  });

  assert.deepEqual(result, { status: "too_large" });
  assert.deepEqual(harness.calls, []);
});

test("refuses a second image without writing an object", async () => {
  const existingAsset: MediaAsset = {
    id: "older-asset",
    ownerId: OWNER_ID,
    draftId: DRAFT_ID,
    storageKey: "drafts/owner-1/draft-1/older-asset.png",
    contentType: "image/png",
    byteSize: 10,
    createdAt: new Date(0),
  };
  const harness = createHarness({ existingAsset });

  const result = await uploadDraftImage(harness.dependencies, UPLOAD_INPUT);

  assert.deepEqual(result, { status: "already_attached" });
  assert.deepEqual(harness.calls, []);
});

test("reports already_attached when a concurrent upload won the race", async () => {
  const harness = createHarness({ createResult: "already_attached" });

  const result = await uploadDraftImage(harness.dependencies, UPLOAD_INPUT);

  assert.deepEqual(result, { status: "already_attached" });
  assert.deepEqual(harness.calls, ["storage.put", "assets.create"]);
});

test("records no asset when object storage fails", async () => {
  const harness = createHarness({
    storage: {
      put() {
        return Promise.reject(new MediaStorageError("unavailable"));
      },
    },
  });

  const result = await uploadDraftImage(harness.dependencies, UPLOAD_INPUT);

  assert.deepEqual(result, { status: "storage_unavailable" });
  assert.deepEqual(harness.calls, []);
});

test("does not hide an unexpected storage failure", async () => {
  const harness = createHarness({
    storage: {
      put() {
        return Promise.reject(new TypeError("programming error"));
      },
    },
  });

  await assert.rejects(
    uploadDraftImage(harness.dependencies, UPLOAD_INPUT),
    TypeError,
  );
  assert.deepEqual(harness.calls, []);
});
