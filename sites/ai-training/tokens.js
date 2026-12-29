// A real tokenizer (byte pair encoding): start with single bytes, then keep joining the pair that is most
// common in the text. Large language models are built on the same idea, with far more text and pairs.
import { dice } from "./dice.js?v=9c951987c2";

export const BYTES = 256; // the vocabulary before anything has been joined
export const STOP = 46; // the full stop. Real models have a special token that means "I am finished".
export const SIZE = 6; // numbers per token
const encoder = new TextEncoder();
/** Words keep the space before them, so " cat" and "cat" are different tokens, as in real models. */
const chunks = (text) => text.match(/\s?[\p{L}\p{M}]+|\s?\p{N}+|\s?[^\s\p{L}\p{M}\p{N}]+|\s+/gu) ?? [];
const joined = (list, a, b, id) => {
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    if (list[i] === a && list[i + 1] === b) {
      out.push(id);
      i += 1;
    } else out.push(list[i]);
  }
  return out;
};
/** The pairs to join, in order. Pair number n becomes token 256 + n. */
export function learnPairs(sentences, most) {
  let words = sentences.flatMap((s) => chunks(s)).map((w) => [...encoder.encode(w)]);
  const pairs = [];
  while (pairs.length < most) {
    const count = new Map();
    for (const w of words) for (let i = 1; i < w.length; i += 1) {
      const key = w[i - 1] * 65536 + w[i];
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    let [best, n] = [0, 1]; // a pair that only occurs once is not worth a token
    for (const [key, v] of count) if (v > n) [best, n] = [key, v];
    if (!best) break;
    const pair = [Math.floor(best / 65536), best % 65536];
    words = words.map((w) => joined(w, ...pair, BYTES + pairs.length));
    pairs.push(pair);
  }
  return pairs;
}
/** Text to token numbers. */
export const encode = (text, pairs) => chunks(text).flatMap((chunk) => pairs.reduce((w, [a, b], n) => (w.length > 1 ? joined(w, a, b, BYTES + n) : w), [...encoder.encode(chunk)]));
export const bytesOf = (id, pairs) => (id < BYTES ? [id] : pairs[id - BYTES].flatMap((x) => bytesOf(x, pairs)));
/** Token numbers back to text. */
export const decode = (ids, pairs) => new TextDecoder().decode(new Uint8Array(ids.flatMap((id) => bytesOf(id, pairs))));
/** A token as it is shown: a dot for the space, and the byte number when it is only part of a character. */
export function show(id, pairs) {
  const bytes = bytesOf(id, pairs);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes)).replace(/\s/g, "·");
  } catch {
    return bytes.map((b) => b.toString(16).toUpperCase()).join(" ");
  }
}
/**
 * What came next in the texts it has read? It looks for the longest run of the last tokens that it
 * recognises, but only among the tokens that fit in the window.
 */
export function guessNext(streams, ids, window) {
  const seen = ids.slice(-window);
  for (let n = seen.length; n >= 0; n -= 1) {
    const tail = seen.slice(seen.length - n);
    const count = new Map();
    let all = 0;
    for (const s of streams) for (let i = n; i < s.length; i += 1) {
      if (!tail.every((id, k) => s[i - n + k] === id)) continue;
      count.set(s[i], (count.get(s[i]) ?? 0) + 1);
      all += 1;
    }
    if (all) return { used: n, list: [...count].map(([id, v]) => [id, v / all]).sort((a, b) => b[1] - a[1] || a[0] - b[0]) };
  }
  return { used: 0, list: [] };
}
export function pickFrom(list, chance) {
  let left = chance;
  for (const [id, p] of list) {
    left -= p;
    if (left < 0) return id;
  }
  return list.at(-1)[0];
}
/**
 * A list of numbers for every token, made from its neighbours (random indexing). Tokens that stand in
 * similar places get similar lists. In a real model the lists are learned together with everything else.
 */
export function vectors(streams) {
  const mark = (id, side) => {
    const random = dice(id * 2 + side + 1);
    return Array.from({ length: SIZE }, () => random() * 2 - 1);
  };
  const sums = new Map();
  for (const s of streams) s.forEach((id, i) => {
    const row = sums.get(id) ?? Array(SIZE).fill(0);
    for (const [j, side] of [[i - 1, 0], [i + 1, 1]]) if (j >= 0 && j < s.length) mark(s[j], side).forEach((v, k) => { row[k] += v; });
    sums.set(id, row);
  });
  return new Map([...sums].map(([id, row]) => {
    const top = Math.max(...row.map(Math.abs)) || 1;
    return [id, row.map((v) => v / top)];
  }));
}
