import { test } from "node:test";
import assert from "node:assert/strict";
import { crc32 } from "node:zlib";
import { decode } from "../../functions/src/images.js";
import { expiry } from "../../functions/src/verification/index.js";
import { Timestamp } from "../../functions/src/common.js";

const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");

test("Accept a 5 MiB PNG, reject oversized, damaged and truncated input", () => {
  // A synthetic ancillary chunk pads the single pixel to the boundary.
  const chunk = Buffer.alloc(5 * 1024 * 1024 - pixel.length);
  chunk.writeUInt32BE(chunk.length - 12);
  chunk.write("teSt", 4);
  chunk.writeUInt32BE(crc32(chunk.subarray(4,-4)), chunk.length - 4);
  const padded = Buffer.concat([pixel.subarray(0,33),chunk,pixel.subarray(33)]);
  assert.equal(decode(padded.toString("base64")).contentType,"image/png");
  const damaged = Buffer.from(pixel);
  damaged[45] ^= 1;
  for (const input of [Buffer.concat([padded,Buffer.alloc(1)]), damaged, pixel.subarray(0,28),
    Buffer.from("ffd8ffda0008ffd9", "hex")]) {
    assert.throws(() => decode(input.toString("base64")), { code: "invalid-argument" });
  }
});

test("Audit expiry clamps leap day to the end of February", () => {
  const date = Timestamp.fromDate(new Date("2024-02-29T12:00:00Z"));
  assert.equal(expiry(date).toDate().toISOString(),"2025-02-28T12:00:00.000Z");
});
