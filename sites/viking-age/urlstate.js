// What a link can carry: #r=dnieper&s=cargo&w=mixed&n=harbour&p=drag&only=1&stone=u344&q=vinland
// Everything in the hash is untrusted: each part is checked against known names, and what does not
// fit is ignored and reported. The reader's own words in runes are never in the link, and a link never
// changes anything that has been saved. A hash without "=" is a plain link to a place in the page.
import { LEGS } from "./geo-routes.js?v=655997b2db";
import { QUESTION_IDS } from "./questions.js?v=655997b2db";
import { STONE_IDS } from "./stones.js?v=655997b2db";
import { DEFAULTS, NIGHTS, PORTAGES, SHIP_IDS, WINDS } from "./voyage.js?v=655997b2db";

export const MAX_HASH = 200;
export const ROUTE_IDS = Object.freeze(Object.keys(LEGS));
export const START = Object.freeze({ voyage: DEFAULTS, only: false, stone: STONE_IDS[0], question: QUESTION_IDS[0] });
export const defaultState = () => ({ ...START, voyage: { ...DEFAULTS } });
const PARTS = [
  ["r", ROUTE_IDS, (s, v) => (s.voyage.route = v), (s) => s.voyage.route],
  ["s", SHIP_IDS, (s, v) => (s.voyage.ship = v), (s) => s.voyage.ship],
  ["w", WINDS, (s, v) => (s.voyage.wind = v), (s) => s.voyage.wind],
  ["n", NIGHTS, (s, v) => (s.voyage.night = v), (s) => s.voyage.night],
  ["p", PORTAGES, (s, v) => (s.voyage.portage = v), (s) => s.voyage.portage],
  ["only", ["0", "1"], (s, v) => (s.only = v === "1"), (s) => (s.only ? "1" : "0")],
  ["stone", STONE_IDS, (s, v) => (s.stone = v), (s) => s.stone],
  ["q", QUESTION_IDS, (s, v) => (s.question = v), (s) => s.question],
];

/** Returns { state, invalid, plain }; state is null for a plain hash and for one with nothing usable. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state: null, invalid: [], plain: true };
  if (text.length > MAX_HASH) return { state: null, invalid: ["(too long)"], plain: false };
  const params = new URLSearchParams(text);
  const invalid = [];
  const state = defaultState();
  let used = 0;
  for (const key of new Set(params.keys())) if (!PARTS.some(([k]) => k === key)) invalid.push(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  for (const [key, allowed, write] of PARTS) {
    const raw = params.get(key);
    if (raw === null) continue;
    if (allowed.includes(raw)) {
      write(state, raw);
      used += 1;
    } else invalid.push(key);
  }
  return { state: used ? state : null, invalid, plain: false };
}
/** The hash for a state; "" for the state the page starts in. */
export function formatHash(state) {
  const start = defaultState();
  const parts = PARTS.filter(([, , , read]) => read(state) !== read(start)).map(([key, , , read]) => `${key}=${read(state)}`);
  return parts.length ? `#${parts.join("&")}` : "";
}
/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
