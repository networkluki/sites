// A small least-recently-used cache with a byte budget. Pure module.

export class LruCache {
  constructor(maxBytes) {
    this.maxBytes = maxBytes;
    this.bytes = 0;
    this.map = new Map();
  }

  get(key) {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    // Re-insert to mark as most recently used.
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  has(key) {
    return this.map.has(key);
  }

  set(key, value, bytes) {
    if (this.map.has(key)) {
      this.bytes -= this.map.get(key).bytes;
      this.map.delete(key);
    }
    if (bytes > this.maxBytes) return false;
    this.map.set(key, { value, bytes });
    this.bytes += bytes;
    for (const [oldKey, entry] of this.map) {
      if (this.bytes <= this.maxBytes) break;
      this.map.delete(oldKey);
      this.bytes -= entry.bytes;
    }
    return true;
  }

  get size() {
    return this.map.size;
  }

  clear() {
    this.map.clear();
    this.bytes = 0;
  }
}
