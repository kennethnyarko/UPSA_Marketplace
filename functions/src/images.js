const { check, ready } = require("./common");
const { crc32 } = require("node:zlib");

// Check container boundaries without expanding untrusted compressed pixels.
function pngStructure(bytes) {
  if (bytes.length < 45 || bytes.subarray(0,16).toString("hex") !== "89504e470d0a1a0a0000000d49484452" ||
      !bytes.readUInt32BE(16) || !bytes.readUInt32BE(20)) return false;
  let pixels = false;
  let dataStarted = false;
  let dataEnded = false;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const size = bytes.readUInt32BE(offset);
    const end = offset + 8 + size;
    if (end + 4 > bytes.length || crc32(bytes.subarray(offset + 4,end)) !== bytes.readUInt32BE(end)) return false;
    const kind = bytes.toString("latin1", offset + 4, offset + 8);
    if (kind === "IHDR" && offset !== 8) return false;
    if (kind === "IDAT") {
      if (dataEnded) return false;
      dataStarted = true;
      if (size) pixels = true;
    } else if (dataStarted) {
      dataEnded = true;
    }
    if (kind === "IEND") return pixels && !size && end + 4 === bytes.length;
    offset = end + 4;
  }
  return false;
}
function jpegStructure(bytes) {
  if (bytes.length < 30 || bytes.readUInt16BE(0) !== 0xffd8 ||
      bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return false;
  let frame = false;
  for (let offset = 2; offset + 4 < bytes.length;) {
    if (bytes[offset++] !== 0xff) return false;
    while (bytes[offset] === 0xff) offset++;
    if (offset + 3 > bytes.length) return false;
    const marker = bytes[offset++];
    const size = bytes.readUInt16BE(offset);
    if (size < 2 || offset + size > bytes.length - 2) return false;
    if ([0xc0,0xc1,0xc2].includes(marker)) {
      frame = size >= 11 && bytes.readUInt16BE(offset + 3) > 0 && bytes.readUInt16BE(offset + 5) > 0;
    }
    if (marker === 0xda) return frame && size >= 8 && offset + size < bytes.length - 2;
    offset += size;
  }
  return false;
}

const max = 5 * 1024 * 1024;
function decode(image) {
  check(typeof image === "string" && image.length <= Math.ceil(max / 3) * 4);
  const bytes = Buffer.from(image, "base64");
  check(bytes.length <= max && bytes.toString("base64") === image);
  const jpeg = jpegStructure(bytes);
  const png = pngStructure(bytes);
  check(jpeg || png);
  return { bytes, contentType: jpeg ? "image/jpeg" : "image/png" };
}
async function save(file, image) {
  const { bytes, contentType } = decode(image);
  await file.save(bytes, { resumable: false, metadata: { contentType, cacheControl: "private,no-store" },
    preconditionOpts: { ifGenerationMatch: 0 } });
}
async function read(file) {
  const [metadata] = await file.getMetadata();
  ready(Number(metadata.size) <= max);
  const [data] = await file.download();
  const image = data.toString("base64");
  const { contentType } = decode(image);
  ready(metadata.contentType === contentType);
  return { image, contentType };
}
async function remove(file) {
  await file.delete({ ignoreNotFound: true });
}
module.exports = { decode, save, read, remove };
