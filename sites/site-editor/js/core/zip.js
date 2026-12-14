// A small zip writer and reader (PKWARE APPNOTE 6.3): stored or deflated entries, UTF-8
// names, CRC-32 checked on read. Deflate uses CompressionStream / DecompressionStream
// ("deflate-raw"), with stored entries as the fallback. The reader enforces limits on entry
// count, per-file and total size, and compression ratio, and rejects unsafe paths.

import { sanitizePath } from "./paths.js";

export const ZIP_LIMITS = {
  maxEntries: 1000,
  maxFileBytes: 5 * 1024 * 1024,
  maxTotalBytes: 20 * 1024 * 1024,
  maxRatio: 100,
  ratioMinBytes: 256 * 1024,
  maxArchiveBytes: 20 * 1024 * 1024,
};

export class ZipError extends Error {}

let CRC_TABLE = null;

function crcTable() {
  if (CRC_TABLE) return CRC_TABLE;
  CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    CRC_TABLE[n] = c >>> 0;
  }
  return CRC_TABLE;
}

/** CRC-32 (ISO-HDLC, as used by zip and PNG). */
export function crc32(bytes, seed = 0) {
  const table = crcTable();
  let c = (seed ^ 0xffffffff) >>> 0;
  for (let i = 0; i < bytes.length; i += 1) c = table[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const encoder = new TextEncoder();

export function toBytes(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return encoder.encode(String(data ?? ""));
}

function dosDateTime(date) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date(1980, 0, 1);
  const year = Math.min(Math.max(d.getFullYear(), 1980), 2107);
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const day = ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time: time & 0xffff, day: day & 0xffff };
}

async function streamThrough(bytes, stream) {
  const writer = stream.writable.getWriter();
  const chunks = [];
  let total = 0;
  const reading = (async () => {
    const reader = stream.readable.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
  })();
  await writer.write(bytes);
  await writer.close();
  await reading;
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

export function canDeflate() {
  try {
    return typeof CompressionStream === "function" && Boolean(new CompressionStream("deflate-raw"));
  } catch {
    return false;
  }
}

/**
 * Build a zip archive. entries: [{ path, data (string|Uint8Array|ArrayBuffer), date? }].
 * options.compress: try deflate when available (falls back to stored per entry).
 */
export async function createZip(entries, options = {}) {
  const compress = options.compress !== false && canDeflate();
  const date = options.date || new Date();
  const seen = new Set();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const entry of entries) {
    const checked = sanitizePath(entry.path);
    if (!checked.ok) throw new ZipError(`Invalid path "${entry.path}": ${checked.error}`);
    if (seen.has(checked.path)) throw new ZipError(`Duplicate path ${checked.path}`);
    seen.add(checked.path);
    const name = encoder.encode(checked.path);
    const raw = toBytes(entry.data);
    const crc = crc32(raw);
    let method = 0;
    let body = raw;
    if (compress && raw.length > 64) {
      const deflated = await streamThrough(raw, new CompressionStream("deflate-raw"));
      if (deflated.length < raw.length) { method = 8; body = deflated; }
    }
    const { time, day } = dosDateTime(entry.date || date);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // version needed
    local.setUint16(6, 0x0800, true); // UTF-8 names
    local.setUint16(8, method, true);
    local.setUint16(10, time, true);
    local.setUint16(12, day, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, body.length, true);
    local.setUint32(22, raw.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, body);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 0x0314, true); // made by: Unix, spec 2.0
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, method, true);
    cd.setUint16(12, time, true);
    cd.setUint16(14, day, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, body.length, true);
    cd.setUint32(24, raw.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint16(30, 0, true);
    cd.setUint16(32, 0, true);
    cd.setUint16(34, 0, true);
    cd.setUint16(36, 0, true);
    cd.setUint32(38, (0o100644 << 16) >>> 0, true); // regular file, rw-r--r--
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + body.length;
  }
  const cdStart = offset;
  let cdSize = 0;
  for (const c of central) cdSize += c.length;
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, seen.size, true);
  end.setUint16(10, seen.size, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, cdStart, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  let total = 0;
  for (const p of all) total += p.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of all) { out.set(p, pos); pos += p.length; }
  return out;
}

async function inflateLimited(body, expected, limit) {
  if (typeof DecompressionStream !== "function") throw new ZipError("This browser cannot read compressed zip entries.");
  const stream = new DecompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const chunks = [];
  let total = 0;
  const writing = writer.write(body).then(() => writer.close()).catch(() => {});
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > expected || total > limit) {
        await reader.cancel().catch(() => {});
        throw new ZipError("An entry is larger than its header says (possible zip bomb).");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof ZipError) throw error;
    throw new ZipError("A compressed entry is damaged.");
  }
  await writing;
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

const decoder = new TextDecoder("utf-8", { fatal: false });

/**
 * Read a zip archive. Returns [{ path, data: Uint8Array }]. Directory entries are skipped.
 * Throws ZipError when a limit is exceeded or the archive is malformed.
 */
export async function readZip(input, limits = {}) {
  const L = { ...ZIP_LIMITS, ...limits };
  const bytes = toBytes(input);
  if (bytes.length > L.maxArchiveBytes) throw new ZipError(`The zip file is larger than ${Math.round(L.maxArchiveBytes / 1048576)} MB.`);
  if (bytes.length < 22) throw new ZipError("This is not a zip file.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new ZipError("This is not a zip file (no end-of-archive record).");
  const count = view.getUint16(eocd + 10, true);
  const cdSize = view.getUint32(eocd + 12, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  if (count === 0xffff || cdOffset === 0xffffffff) throw new ZipError("Zip64 archives are not supported.");
  if (count > L.maxEntries) throw new ZipError(`The zip has more than ${L.maxEntries} entries.`);
  if (cdOffset + cdSize > eocd) throw new ZipError("The zip directory is damaged.");
  const out = [];
  const seen = new Set();
  let total = 0;
  let p = cdOffset;
  for (let n = 0; n < count; n += 1) {
    if (p + 46 > eocd || view.getUint32(p, true) !== 0x02014b50) throw new ZipError("The zip directory is damaged.");
    const flags = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    const crc = view.getUint32(p + 16, true);
    const compSize = view.getUint32(p + 20, true);
    const size = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localOffset = view.getUint32(p + 42, true);
    const rawName = bytes.subarray(p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    const name = decoder.decode(rawName);
    if (name.endsWith("/")) continue; // directory
    if (flags & 1) throw new ZipError(`${name} is encrypted.`);
    if (name.startsWith("__MACOSX/") || /(^|\/)\.DS_Store$/.test(name)) continue;
    const checked = sanitizePath(name);
    if (!checked.ok) throw new ZipError(`Unsafe path in zip: "${name}" (${checked.error})`);
    if (seen.has(checked.path)) throw new ZipError(`Duplicate path in zip: ${checked.path}`);
    seen.add(checked.path);
    if (size > L.maxFileBytes) throw new ZipError(`${checked.path} is larger than ${Math.round(L.maxFileBytes / 1048576)} MB.`);
    total += size;
    if (total > L.maxTotalBytes) throw new ZipError(`The unpacked files are larger than ${Math.round(L.maxTotalBytes / 1048576)} MB in total.`);
    if (size > L.ratioMinBytes && size / Math.max(compSize, 1) > L.maxRatio) throw new ZipError(`${checked.path} is compressed more than ${L.maxRatio}:1 (possible zip bomb).`);
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) throw new ZipError(`The entry for ${checked.path} is damaged.`);
    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    if (start + compSize > bytes.length) throw new ZipError(`The entry for ${checked.path} is truncated.`);
    const body = bytes.subarray(start, start + compSize);
    let data;
    if (method === 0) {
      if (compSize !== size) throw new ZipError(`The entry for ${checked.path} is damaged.`);
      data = body.slice();
    } else if (method === 8) {
      data = await inflateLimited(body, size, L.maxFileBytes);
      if (data.length !== size) throw new ZipError(`The entry for ${checked.path} has the wrong size.`);
    } else {
      throw new ZipError(`${checked.path} uses an unsupported compression method (${method}).`);
    }
    if (crc32(data) !== crc) throw new ZipError(`The checksum of ${checked.path} does not match.`);
    out.push({ path: checked.path, data });
  }
  return out;
}
