import { Buffer } from "node:buffer";
import { crc32, deflateRawSync } from "node:zlib";
import { expect, test } from "vitest";
import { readZip } from "../scripts/zip.mjs";

// Build a tiny ZIP independent of the package step and of any system tools.
function archive(method = 0) {
  const name = Buffer.from("a"),
    data = Buffer.from("CircuitPilot");
  const packed = method === 8 ? deflateRawSync(data) : data;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(method, 8);
  local.writeUInt32LE(crc32(data), 14);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50);
  local.copy(central, 6, 4, 30);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12);
  end.writeUInt32LE(local.length + name.length + packed.length, 16);
  return Buffer.concat([local, name, packed, central, name, end]);
}
test("Node inspector supports stored and deflated ZIP payloads", () => {
  for (const method of [0, 8])
    expect(readZip(archive(method)).get("a").toString()).toBe("CircuitPilot");
});
test("Node inspector rejects truncated headers, corruption, unsafe offsets and unsupported methods", () => {
  const zip = archive();
  for (const length of [0, 21, zip.length - 1])
    expect(() => readZip(zip.subarray(0, length))).toThrow("Invalid VSIX");
  for (const offset of [
    0,
    30,
    31,
    zip.length - 6,
    zip.length - 22,
    zip.length - 23,
    zip.length - 27,
  ]) {
    const bad = Buffer.from(zip);
    bad[offset] ^= 0xff;
    expect(() => readZip(bad)).toThrow("Invalid VSIX");
  }
  expect(() => readZip(archive(99))).toThrow("unsupported");
  const oversized = archive(8);
  oversized.writeUInt32LE(5000001, oversized.length - 22 - 47 + 24);
  expect(() => readZip(oversized)).toThrow("expanded size");
});
