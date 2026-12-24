// The shareable part of the page as text after "#". Pure. Addresses are untrusted: only values from the lists
// below are let in. A pasted run line is never part of it.
import { RECIPE_IDS } from "./build.js?v=c8717b70ed";
import { CPU, LOADS, MEMORY, PIDS } from "./limits.js?v=c8717b70ed";
import { BACKENDS, FIREWALLS, FROM, PUBLISH } from "./net.js?v=c8717b70ed";
import { NONE, VIEWS, decodeWalls, encodeWalls } from "./walls.js?v=c8717b70ed";

export const MAX_HASH = 300;
export const defaultState = () => ({ walls: NONE, view: "ps", publish: "all", from: "inet4", fw: "none", backend: "iptables", recipe: "slow", ignore: false, load: "leak", memory: 128, cpu: 0.5, pids: 100 });

const pick = (list) => ({ read: (text) => (list.map(String).includes(text) ? list[list.map(String).indexOf(text)] : undefined), write: String });
const FIELDS = {
  w: ["walls", { read: (text) => decodeWalls(text) ?? undefined, write: encodeWalls }],
  v: ["view", pick(VIEWS)],
  p: ["publish", pick(PUBLISH)],
  f: ["from", pick(FROM)],
  fw: ["fw", pick(FIREWALLS)],
  b: ["backend", pick(BACKENDS)],
  r: ["recipe", pick(RECIPE_IDS)],
  i: ["ignore", { read: (text) => (text === "1" ? true : text === "0" ? false : undefined), write: (value) => (value ? "1" : "0") }],
  l: ["load", pick(LOADS)],
  m: ["memory", pick(MEMORY)],
  c: ["cpu", pick(CPU)],
  n: ["pids", pick(PIDS)],
};
/** The parts of the page that may be named alone after "#". */
export const TARGETS = Object.freeze(["sim", "commands", "layers", "build", "network", "limits", "risks", "run", "missions", "quiz", "glossary", "model", "more", "sources"]);
export const plainTarget = (hash) => {
  const name = String(hash ?? "").replace(/^#/, "");
  return TARGETS.includes(name) || /^(src|g|quiz)-[a-z0-9]{1,20}$/.test(name) ? name : null;
};

/** { state, invalid, plain }: plain is the name of a part of the page, invalid is true if something had to be dropped. */
export function parseHash(hash) {
  const text = String(hash ?? "").replace(/^#/, "");
  const state = defaultState();
  if (!text) return { state, invalid: false, plain: null };
  const plain = plainTarget(text);
  if (plain) return { state, invalid: false, plain };
  if (text.length > MAX_HASH || !text.includes("=")) return { state, invalid: true, plain: null };
  let invalid = false;
  for (const part of text.split("&")) {
    const cut = part.indexOf("=");
    const field = cut > 0 && Object.hasOwn(FIELDS, part.slice(0, cut)) ? FIELDS[part.slice(0, cut)] : null;
    const value = field?.[1].read(part.slice(cut + 1));
    if (value === undefined) invalid = true;
    else state[field[0]] = value;
  }
  return { state, invalid, plain: null };
}
/** Only what differs from the start is written; "w" is always there, so that the text is never mistaken for a part's name. */
export function formatHash(state) {
  const start = defaultState();
  return Object.entries(FIELDS).filter(([key, [name, kind]]) => key === "w" || kind.write(state[name]) !== kind.write(start[name])).map(([key, [name, kind]]) => `${key}=${kind.write(state[name])}`).join("&");
}
