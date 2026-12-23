// The LSM tree and the hash index against a plain map and set, and what the comparison claims.
import { expect, test } from "@playwright/test";
import { SIZES, measure } from "../compare.js";
import * as H from "../hashindex.js";
import * as L from "../lsm.js";
import { below, makeRandom } from "../prng.js";

test("32 000 operations on 40 LSM trees and hash indexes: the answers of a map and a set", () => {
  const random = makeRandom(3);
  for (let run = 0; run < 40; run += 1) {
    const lsm = L.createLsm({ memory: 2 + below(random, 12), fan: 2 + below(random, 4) });
    const [map, index, set] = [new Map(), H.createHash(), new Set()];
    for (let i = 0; i < 800; i += 1) {
      const key = below(random, 300);
      if (random() < 0.7) {
        L.put(lsm, key, i);
        map.set(key, i);
      } else {
        L.remove(lsm, key);
        map.delete(key);
      }
      const ask = below(random, 320);
      const got = L.get(lsm, ask);
      if (got.found !== map.has(ask) || (got.found && got.value !== map.get(ask))) throw new Error(`run ${run}, step ${i}: key ${ask}`);
      const other = below(random, 2000);
      if (H.insert(index, other) === set.has(other)) throw new Error(`hash insert ${other}`);
      set.add(other);
      const look = below(random, 2000);
      if (H.lookup(index, look).found !== set.has(look)) throw new Error(`hash lookup ${look}`);
      if (i % 50) continue;
      const from = below(random, 200);
      const sorted = (keys, to) => [...keys].filter((x) => x >= from && x <= to).sort((a, b) => a - b).join();
      if (L.scan(lsm, from, from + 60).keys.join() !== sorted(map.keys(), from + 60)) throw new Error(`scan from ${from}`);
      if (H.range(index, from, from + 99).keys.join() !== sorted(set, from + 99)) throw new Error(`hash range from ${from}`);
    }
    expect(L.writeAmplification(lsm)).toBeGreaterThan(0.5);
  }
});

test("a Bloom filter never misses a key, and is wrong about as often as the formula says", () => {
  const keys = Array.from({ length: 5000 }, (_, i) => i * 3);
  const bits = L.createBloom(keys);
  expect(keys.every((key) => L.mayContain(bits, key))).toBe(true);
  let wrong = 0;
  for (let i = 0; i < 20_000; i += 1) if (L.mayContain(bits, i * 3 + 1)) wrong += 1;
  expect(wrong / 20_000).toBeGreaterThan(L.falseRate() / 2);
  expect(wrong / 20_000).toBeLessThan(L.falseRate() * 2);
  expect(L.falseRate()).toBeCloseTo(0.0082, 3);
});

test("the comparison: the same rows from all three, and the differences that the cards name", () => {
  for (const n of SIZES) {
    const m = measure(n);
    expect(m.same, "the same keys in the range").toBe(true);
    expect(m.hash.point).toBeLessThan(m.tree.point);
    expect(m.hash.range).toBeGreaterThan(m.tree.range * 3);
    expect(m.lsm.write).toBeLessThan(m.tree.write / 2);
    expect(m.lsm.missing, "Bloom filters save almost every read").toBeLessThan(0.1);
    for (const kind of ["tree", "hash", "lsm"]) for (const value of Object.values(m[kind])) expect(Number.isFinite(value)).toBe(true);
  }
});
