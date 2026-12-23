// The line-up in the URL hash, for example #s=human,tyrannosaurus.o.m-350,stegosaurus.t&size=high&h=160
//   s: the items in order; .o the old picture, .t turned round, .m moved, in centimetres
//   size: low or high in the range; h: the person's height in cm; f=0: without feathers
// The hash is untrusted: every part is checked against the known names and limits. A hash without "=" is a
// plain link to a place in the page.
import { CHANGED } from "./animals.js?v=f4486934cb";
import { ITEM_IDS, MAX_ITEMS, MOVE_LIMIT, SHARE_IDS, cleanState, makeItem, startState } from "./lineup.js?v=f4486934cb";
import { HUMAN } from "./props.js?v=f4486934cb";

export const MAX_HASH = 600;
function parseItem(text) {
  const [id, ...flags] = text.split(".");
  if (!ITEM_IDS.includes(id) || flags.length > 3) return null;
  const item = makeItem(id);
  for (const flag of flags) {
    if (flag === "o" && CHANGED.includes(id)) item.old = true;
    else if (flag === "t") item.turned = true;
    else if (/^m-?\d{1,5}$/.test(flag) && Math.abs(Number(flag.slice(1))) <= MOVE_LIMIT * 100) item.move = Number(flag.slice(1)) / 100;
    else return null;
  }
  return item;
}
/** { state, invalid, plain }: state is null for a plain hash and for one with nothing usable. */
export function parseHash(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  if (!text.includes("=")) return { state: null, invalid: [], plain: true };
  if (text.length > MAX_HASH) return { state: null, invalid: ["(too long)"], plain: false };
  const params = new URLSearchParams(text);
  const invalid = [];
  const state = startState();
  let used = 0;
  for (const key of new Set(params.keys())) if (!["s", "size", "h", "f"].includes(key)) invalid.push(key.replace(/[^\w-]/g, "?").slice(0, 12) || "?");
  if (params.has("s")) {
    const parts = params.get("s").split(",");
    const items = parts.map(parseItem);
    const seen = new Set();
    const good = items.filter((i) => i && !seen.has(i.id) && seen.add(i.id));
    if (good.length !== parts.length || good.length > MAX_ITEMS) invalid.push("s");
    if (good.length) { state.items = good.slice(0, MAX_ITEMS); used += 1; }
  }
  if (params.has("size")) { if (SHARE_IDS.includes(params.get("size"))) { state.size = params.get("size"); used += 1; } else invalid.push("size"); }
  if (params.has("h")) {
    const h = /^\d{2,3}$/.test(params.get("h")) ? Number(params.get("h")) : 0;
    if (h >= HUMAN.min && h <= HUMAN.max) { state.human = h; used += 1; } else invalid.push("h");
  }
  if (params.has("f")) { if (["0", "1"].includes(params.get("f"))) { state.feathers = params.get("f") === "1"; used += 1; } else invalid.push("f"); }
  return { state: used ? cleanState(state) : null, invalid, plain: false };
}
/** The hash for a line-up. */
export function formatHash(state) {
  const item = (i) => [i.id, i.old ? "o" : null, i.turned ? "t" : null, i.move ? `m${Math.round(i.move * 100)}` : null].filter(Boolean).join(".");
  const start = startState();
  const parts = [`s=${state.items.map(item).join(",")}`];
  if (state.size !== start.size) parts.push(`size=${state.size}`);
  if (state.human !== start.human) parts.push(`h=${state.human}`);
  if (state.feathers !== start.feathers) parts.push(`f=${state.feathers ? 1 : 0}`);
  return `#${parts.join("&")}`;
}
/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id, else null. */
export function plainTarget(hash) {
  const text = typeof hash === "string" ? hash.replace(/^#/, "") : "";
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
