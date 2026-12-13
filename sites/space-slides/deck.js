// A deck of slides derived from one seed. Pure module.
import { FACTS, METHODS } from "./facts.js";
import { createRng, deriveSeed, formatSeed, parseSeed } from "./rng.js";
import { KINDS, sceneParams } from "./scenes.js";

export const PICTURE_COUNT = 10;
export const DECK_LENGTH = PICTURE_COUNT + 1; // plus the sources slide
const MAX_HASH_LENGTH = 64;

/** The order of picture kinds: every kind once, plus extras never next to a twin. */
export function deckKinds(deckSeed) {
  const rng = createRng(deriveSeed(deckSeed, "deck-order"));
  const kinds = rng.shuffle(KINDS);
  const extras = rng.shuffle(KINDS);
  while (kinds.length < PICTURE_COUNT) {
    const extra = extras.pop();
    const spots = [];
    for (let p = 0; p <= kinds.length; p += 1) {
      if (kinds[p - 1] !== extra && kinds[p] !== extra) spots.push(p);
    }
    kinds.splice(rng.pick(spots), 0, extra);
  }
  return kinds;
}

export function buildDeck(deckSeed) {
  const rng = createRng(deriveSeed(deckSeed, "deck-facts"));
  const used = new Map();
  const slides = deckKinds(deckSeed).map((kind, index) => {
    const seed = deriveSeed(deckSeed, "slide", index);
    const params = sceneParams(kind, seed);
    const facts = FACTS[kind];
    const taken = used.get(kind) ?? [];
    let choice = rng.int(0, facts.length - 1);
    while (taken.includes(choice) && taken.length < facts.length) choice = (choice + 1) % facts.length;
    taken.push(choice);
    used.set(kind, taken);
    return {
      type: "picture",
      index,
      number: index + 1,
      kind,
      seed,
      title: params.label,
      params,
      fact: facts[choice],
      method: METHODS[kind],
    };
  });
  slides.push({ type: "sources", index: PICTURE_COUNT, number: DECK_LENGTH, kind: "sources", seed: null, title: "Sources" });
  return { seed: deckSeed, slides };
}

export function formatHash(slideNumber, deckSeed) {
  return `#slide=${slideNumber}&seed=${formatSeed(deckSeed)}`;
}

/**
 * Parse a location hash such as "#slide=3&seed=1a2b3c4d". Fails closed: any
 * unknown key, duplicate, malformed or out-of-range value makes it invalid.
 * Returns { status: "empty" }, { status: "ok", slide, seed } or
 * { status: "invalid", reason }.
 */
export function parseHash(hash, deckLength = DECK_LENGTH) {
  if (typeof hash !== "string") return { status: "invalid", reason: "not text" };
  const body = hash.startsWith("#") ? hash.slice(1) : hash;
  if (body === "") return { status: "empty" };
  if (body.length > MAX_HASH_LENGTH) return { status: "invalid", reason: "too long" };
  const values = new Map();
  for (const part of body.split("&")) {
    const match = /^(slide|seed)=([0-9A-Za-z]*)$/.exec(part);
    if (!match) return { status: "invalid", reason: `unexpected part "${part.slice(0, 20)}"` };
    if (values.has(match[1])) return { status: "invalid", reason: `"${match[1]}" given twice` };
    values.set(match[1], match[2]);
  }
  if (!values.has("seed")) return { status: "invalid", reason: "no seed" };
  const seed = parseSeed(values.get("seed"));
  if (seed === null) return { status: "invalid", reason: "the seed must be 8 hexadecimal digits" };
  let slide = 1;
  if (values.has("slide")) {
    const raw = values.get("slide");
    if (!/^[1-9][0-9]{0,2}$/.test(raw)) return { status: "invalid", reason: "the slide must be a whole number" };
    slide = Number(raw);
    if (slide > deckLength) return { status: "invalid", reason: `there are only ${deckLength} slides` };
  }
  return { status: "ok", slide, seed };
}
