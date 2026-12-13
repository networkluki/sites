// Discovery log (bestiary): which animals and places the reader has found, and the
// deepest point each vessel reached. Pure: no DOM or storage access, so Node can
// unit-test the parsing and validation of what comes back from localStorage.
import { MAX_DEPTH, clampDepth } from "./depth.js";

export const LOG_VERSION = 1;
export const MAX_RAW_LENGTH = 20_000; // far more than a full log needs
const ID_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;

// Everything that can be discovered: every creature (places such as the vent are
// creatures that stay put) and every marker card with a log id of its own.
export function buildCatalogue(creatures, markers) {
  const entries = creatures.map((c) => ({
    id: c.id,
    kind: c.still ? "place" : "animal",
    name: c.name,
    range: c.range,
    depthNote: c.depthNote,
    depth: c.from,
  }));
  const known = new Set(entries.map((e) => e.id));
  for (const m of markers) {
    if (!m.log || known.has(m.log)) continue;
    known.add(m.log);
    entries.push({ id: m.log, kind: "place", name: m.logName, depth: m.depth });
  }
  return entries.sort((a, b) => a.depth - b.depth);
}

const empty = (status) => ({ found: [], deepest: {}, status, dropped: 0 });

// Parse the stored log. Never throws. status is
//   "empty"   nothing stored
//   "ok"      everything was valid
//   "partial" valid, but some entries were unknown or invalid and were skipped
//   "corrupt" unreadable: not JSON, wrong shape or wrong version; nothing is used
export function parseLog(raw, { ids, vessels }) {
  if (raw === null || raw === undefined || raw === "") return empty("empty");
  if (typeof raw !== "string" || raw.length > MAX_RAW_LENGTH) return empty("corrupt");
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return empty("corrupt");
  }
  if (!data || typeof data !== "object" || Array.isArray(data) || data.v !== LOG_VERSION) return empty("corrupt");
  if (data.found !== undefined && !Array.isArray(data.found)) return empty("corrupt");
  if (data.deepest !== undefined && (!data.deepest || typeof data.deepest !== "object" || Array.isArray(data.deepest))) return empty("corrupt");

  const knownIds = new Set(ids);
  const knownVessels = new Set(vessels);
  let dropped = 0;
  const found = [];
  for (const id of data.found ?? []) {
    if (typeof id === "string" && ID_PATTERN.test(id) && knownIds.has(id) && !found.includes(id)) found.push(id);
    else dropped += 1;
  }
  const deepest = {};
  for (const [vessel, value] of Object.entries(data.deepest ?? {})) {
    if (knownVessels.has(vessel) && typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_DEPTH) {
      deepest[vessel] = value;
    } else {
      dropped += 1;
    }
  }
  return { found, deepest, status: dropped ? "partial" : "ok", dropped };
}

export function serializeLog({ found, deepest }) {
  const records = {};
  for (const [vessel, value] of Object.entries(deepest)) records[vessel] = Math.round(value);
  return JSON.stringify({ v: LOG_VERSION, found: [...found].sort(), deepest: records });
}

// How deep a vessel actually gets when the reader scrolls to a depth: a vessel that
// turns back or is lost never goes beyond that point.
export function vesselReach(vessel, depth) {
  return Math.min(clampDepth(depth), vessel.turnBackDepth ?? Infinity, vessel.lostDepth ?? Infinity);
}

// A new record object when the reach beats the stored record by at least a metre,
// otherwise null (nothing to save).
export function updateRecord(deepest, vesselId, reach) {
  const previous = deepest[vesselId] ?? -Infinity;
  if (!(reach >= previous + 1)) return null;
  return { ...deepest, [vesselId]: Math.round(reach) };
}
