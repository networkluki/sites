// The pretend world: rooms, scenes, servers, how it starts and what it uses.
export const ROOMS = ["kitchen", "living", "bedroom", "office"];
export const HEAT = { least: 15, most: 25 };
const all = (value) => Object.fromEntries(ROOMS.map((r) => [r, value]));

export const newWorld = () => ({
  home: { lights: { ...all(false), living: true }, dim: all(100), locked: true, alarm: false, heat: 20 },
  servers: { web: { state: "ok" }, database: { state: "full" }, backup: { state: "failed" } },
  timers: [], // { id, end, seconds, label }
  notes: [], // { text, done }
  facts: [], // { key, value }
  routines: [], // { say, text, lang }: what the person taught
  jobs: [], // { id, at, text, lang }: orders for later
  name: "", level: 1, style: "plain", next: 1,
  // The rest is never saved.
  past: [], // the home as it was before each change, for "undo"
  log: [], // { at, code, why }
  wait: null, // actions that need a yes
  asked: "", // the sentence that led to that question
  ask: null, // an action that lacks a detail
  last: null, // { raw, list, why }: what was done most recently
  spot: null, // the room that was talked about most recently
  game: null, // { n, tries }
  watch: null, // when the stopwatch was started
});
/** The states that each server can be in, the healthy one first. */
export const STATES = { web: ["ok", "down"], database: ["ok", "full"], backup: ["ok", "failed"] };

export const SCENES = {
  night: { lights: all(false), locked: true, alarm: true, heat: 18 },
  morning: { lights: { kitchen: true }, dim: { kitchen: 100 }, heat: 20 },
  away: { lights: all(false), locked: true, alarm: true, heat: 17 },
  back: { lights: { living: true, kitchen: true }, dim: { living: 100, kitchen: 100 }, heat: 20 },
  film: { lights: { kitchen: false, living: true, office: false }, dim: { living: 15 } },
};
export function change(w, { lights, dim, ...rest }) {
  Object.assign(w.home, rest);
  Object.assign(w.home.lights, lights);
  Object.assign(w.home.dim, dim);
}
export const MOST_PAST = 10;
/** Runs f and remembers the home as it was, if f changed it. */
export function remembering(w, f) {
  const before = structuredClone(w.home);
  const result = f();
  if (JSON.stringify(before) !== JSON.stringify(w.home)) w.past = [...w.past, before].slice(-MOST_PAST);
  return result;
}
/** Made-up figures: a lamp takes at most 10 W, each degree over 10 takes 90 W and each server that is up takes 40 W. */
export const watts = ({ home, servers }) => Math.round(ROOMS.reduce((sum, r) => sum + (home.lights[r] ? home.dim[r] / 10 : 0), 0) + (home.heat - 10) * 90 + Object.values(servers).filter((x) => x.state !== "down").length * 40);
