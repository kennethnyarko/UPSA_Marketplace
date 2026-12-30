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

test("PNG requires one header and consecutive image-data chunks", () => {
  function chunk(kind, data) {
    const result = Buffer.alloc(data.length + 12);
    result.writeUInt32BE(data.length);
    result.write(kind, 4);
    data.copy(result, 8);
    result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4);
    return result;
  }
  const header = pixel.subarray(0, 33);
  const data = pixel.subarray(41, -16);
  const first = chunk("IDAT", data.subarray(0, 5));
  const last = chunk("IDAT", data.subarray(5));
  const note = chunk("tEXt", Buffer.from("Source\0Synthetic"));
  const image = (...parts) => Buffer.concat([header, ...parts, pixel.subarray(-12)]).toString("base64");
  assert.equal(decode(image(note, first, last)).contentType, "image/png");
  for (const invalid of [image(header.subarray(8), first, last), image(first, note, last)]) {
    assert.throws(() => decode(invalid), { code: "invalid-argument" });
  }
});

test("Audit expiry clamps leap day to the end of February", () => {
  const date = Timestamp.fromDate(new Date("2024-02-29T12:00:00Z"));
  assert.equal(expiry(date).toDate().toISOString(),"2025-02-28T12:00:00.000Z");
});

test("JPEG requires matching frame and scan components and a single final end marker", () => {
  // Synthetic 1x1 grayscale pixel encoded by Java ImageIO.
  const jpeg = Buffer.from("/9j/4AAQSkZJRgABAgAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/APn+v//Z", "base64");
  assert.equal(decode(jpeg.toString("base64")).contentType, "image/jpeg");
  const badFrame = Buffer.from(jpeg);
  badFrame[jpeg.indexOf(Buffer.from("ffc0", "hex")) + 9] = 0;
  const badScan = Buffer.from(jpeg);
  badScan[jpeg.indexOf(Buffer.from("ffda", "hex")) + 5] = 9;
  for (const bytes of [badFrame, badScan, Buffer.concat([jpeg, jpeg])]) {
    assert.throws(() => decode(bytes.toString("base64")), { code: "invalid-argument" });
  }
});
