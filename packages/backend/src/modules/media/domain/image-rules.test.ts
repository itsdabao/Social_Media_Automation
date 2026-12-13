import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_IMAGE_BYTES,
  buildDraftImageKey,
  isImageWithinSizeLimit,
} from "./image-rules.ts";

test("accepts sizes from 1 byte up to the limit only", () => {
  assert.equal(isImageWithinSizeLimit(0), false);
  assert.equal(isImageWithinSizeLimit(1), true);
  assert.equal(isImageWithinSizeLimit(MAX_IMAGE_BYTES), true);
  assert.equal(isImageWithinSizeLimit(MAX_IMAGE_BYTES + 1), false);
});

test("builds a key from owner, draft, asset and file extension", () => {
  const baseInput = {
    ownerId: "owner-1",
    draftId: "draft-1",
    assetId: "asset-1",
  };

  assert.equal(
    buildDraftImageKey({ ...baseInput, contentType: "image/jpeg" }),
    "drafts/owner-1/draft-1/asset-1.jpg",
  );
  assert.equal(
    buildDraftImageKey({ ...baseInput, contentType: "image/png" }),
    "drafts/owner-1/draft-1/asset-1.png",
  );
});
