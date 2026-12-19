import { crc32, inflateRawSync } from "node:zlib";

// Small, single-disk VSIX archives only. No extraction, encryption or ZIP64.
const maxEntry = 5_000_000;
export const maxArchive = 16_000_000;
function check(ok, why) {
  if (!ok) throw Error("Invalid VSIX ZIP: " + why);
}

export function readZip(bytes) {
  check(bytes.length >= 22 && bytes.length <= maxArchive, "archive size");
  const u16 = (at) => bytes.readUInt16LE(at);
  const u32 = (at) => bytes.readUInt32LE(at);
  let end = bytes.length - 22;
  const limit = Math.max(0, end - 65535);
  while (
    end >= limit &&
    (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)
  )
    end--;
  check(end >= limit, "end of central directory");
  const count = u16(end + 10);
  check(
    u32(end + 4) === 0 && u16(end + 8) === count && count > 0 && count <= 64,
    "disk or entry count",
  );
  const central = u32(end + 16);
  check(central + u32(end + 12) === end, "directory bounds");

  const entries = new Map();
  const spans = [];
  let cursor = central,
    total = 0;
  for (let i = 0; i < count; i++) {
    check(cursor + 46 <= end && u32(cursor) === 0x02014b50, "central header");
    const flags = u16(cursor + 8),
      method = u16(cursor + 10),
      crc = u32(cursor + 16);
    const packed = u32(cursor + 20),
      size = u32(cursor + 24),
      length = u16(cursor + 28);
    const local = u32(cursor + 42);
    check(
      u16(cursor + 34) === 0 &&
        (flags & ~0x080e) === 0 &&
        (method === 0 || method === 8),
      "unsupported encoding",
    );
    total += size;
    check(size <= maxEntry && total <= maxArchive, "expanded size");
    const next = cursor + 46 + length + u16(cursor + 30) + u16(cursor + 32);
    check(length && next <= end, "directory record");
    const raw = bytes.subarray(cursor + 46, cursor + 46 + length);
    const name = raw.toString("utf8");
    check(
      Buffer.from(name).equals(raw) && !entries.has(name),
      "invalid or duplicate name",
    );
    check(local + 30 <= central && u32(local) === 0x04034b50, "local header");
    const data = local + 30 + u16(local + 26) + u16(local + 28);
    let stop = data + packed;
    check(
      stop <= central &&
        u16(local + 6) === flags &&
        u16(local + 8) === method &&
        raw.equals(bytes.subarray(local + 30, local + 30 + u16(local + 26))),
      "inconsistent local header",
    );
    if (flags & 8) {
      check(stop + 12 <= central, "truncated descriptor");
      const descriptor = stop + (u32(stop) === 0x08074b50 ? 4 : 0);
      stop = descriptor + 12;
      check(
        stop <= central &&
          bytes
            .subarray(descriptor, stop)
            .equals(bytes.subarray(cursor + 16, cursor + 28)),
        "bad descriptor",
      );
    } else {
      check(
        bytes
          .subarray(local + 14, local + 26)
          .equals(bytes.subarray(cursor + 16, cursor + 28)),
        "inconsistent sizes or CRC",
      );
    }
    spans.push([local, stop]);
    const compressed = bytes.subarray(data, data + packed);
    let content = compressed;
    if (method === 8) {
      const result = inflateRawSync(compressed, {
        maxOutputLength: Math.max(1, size),
        info: true,
      });
      check(result.engine.bytesWritten === packed, "trailing compressed data");
      content = result.buffer;
    }
    check(
      content.length === size && crc32(content) === crc,
      "content size or CRC",
    );
    entries.set(name, content);
    cursor = next;
  }
  check(cursor === end, "unexpected directory data");
  let offset = 0;
  for (const [start, stop] of spans.sort((a, b) => a[0] - b[0])) {
    check(start === offset, "overlapping or unlisted entry");
    offset = stop;
  }
  check(offset === central, "unlisted local data");
  return entries;
}
