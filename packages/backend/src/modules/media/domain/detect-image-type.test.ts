import assert from "node:assert/strict";
import { test } from "node:test";
import { detectImageType } from "./detect-image-type.ts";

test("detects JPEG and PNG from their leading bytes", () => {
  const jpegBytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);
  const pngBytes = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
  ]);

  assert.equal(detectImageType(jpegBytes), "image/jpeg");
  assert.equal(detectImageType(pngBytes), "image/png");
});

test("rejects other content, including a truncated signature", () => {
  const textBytes = new TextEncoder().encode("<html></html>");
  const truncatedJpegBytes = Uint8Array.from([0xff, 0xd8]);

  assert.equal(detectImageType(textBytes), null);
  assert.equal(detectImageType(truncatedJpegBytes), null);
  assert.equal(detectImageType(new Uint8Array()), null);
});
