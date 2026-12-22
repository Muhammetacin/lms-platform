import assert from "node:assert/strict";
import { crc32, inflateRawSync } from "node:zlib";

/** Small zip reader for tests: follows the central directory and checks every checksum. */
export function readZip(archive: Buffer): Map<string, Buffer> {
  const end = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(end >= 0, "the archive has an end record");
  const files = new Map<string, Buffer>();
  let position = archive.readUInt32LE(end + 16);
  for (let index = 0; index < archive.readUInt16LE(end + 10); index += 1) {
    assert.equal(archive.readUInt32LE(position), 0x02014b50);
    const size = archive.readUInt32LE(position + 20);
    const nameLength = archive.readUInt16LE(position + 28);
    const name = archive.toString("utf8", position + 46, position + 46 + nameLength);
    const local = archive.readUInt32LE(position + 42);
    assert.equal(archive.readUInt32LE(local), 0x04034b50);
    const start = local + 30 + archive.readUInt16LE(local + 26) + archive.readUInt16LE(local + 28);
    const body = archive.subarray(start, start + size);
    const data = archive.readUInt16LE(position + 10) === 8 ? inflateRawSync(body) : Buffer.from(body);
    assert.equal(crc32(data), archive.readUInt32LE(position + 16), name);
    assert.equal(files.has(name), false, `${name} occurs once`);
    files.set(name, data);
    position += 46 + nameLength + archive.readUInt16LE(position + 30) + archive.readUInt16LE(position + 32);
  }
  return files;
}
