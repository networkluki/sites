// The challenges. Those with a test are solved when it is true for the lab; the others are reported by
// their own part of the page. Pure.
import { CRUST, arcGrowth, orogen, overridingKind } from "./tectonics.js?v=7074266cf0";

const has = (world, id) => world.log.some((e) => e.id === id);
export const CHALLENGES = Object.freeze(
  [
    // id, where its button goes, the lab's start there, and the test
    ["ocean", "lab", "rift", (w) => w.best.width >= 1000 && w.best.opened >= 1000],
    ["volcano", "lab", "margin", (w) => w.slab !== null && overridingKind(w) === "continent" && arcGrowth(w) >= 0.2],
    ["deep", "lab", "ocean", (w) => w.best.quake > 300],
    ["roof", "lab", "sea", (w) => w.shortening > 0 && orogen(w.shortening).thick >= CRUST.max - 1e-9],
    ["wilson", "lab", "rift", (w) => has(w, "cycle")],
    ["slide", "lab", "rift", (w) => w.offset >= 300],
    ["old", "lab", "rift", (w) => w.best.oldest >= 100],
    ["times", "continents", null, null],
    ["epicentre", "waves", null, null],
    ["hawaii", "hotspot", null, null],
  ].map(([id, place, start, test]) => Object.freeze({ id, place, start, test })),
);
export const CHALLENGE_IDS = Object.freeze(CHALLENGES.map((c) => c.id));
export const solvedBy = (world) => CHALLENGES.filter((c) => c.test?.(world)).map((c) => c.id);

export const NEAR_ENOUGH = 25; // km from the epicentre
/** Has the visitor been in Pangaea and in a future at least 50 million years ahead? */
export const seenBoth = (times) => times.some((t) => t <= -200) && times.some((t) => t >= 50);
