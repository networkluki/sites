// The missions: small goals for the labs. After every action a lab reports facts about itself; a
// mission is solved when its test holds. Pure; the words are in the text files.
const has = (list, x) => Array.isArray(list) && list.includes(x);
export const MISSIONS = Object.freeze([
  { id: "tall", lab: "tree", test: (f) => f.levels >= 4 },
  { id: "merge", lab: "tree", test: (f) => has(f.events, "merge") },
  { id: "warm", lab: "pages", test: (f) => f.rate >= 0.8 && f.requests >= 500 && f.frames <= 30 },
  { id: "only", lab: "index", test: (f) => f.kind === "only" },
  { id: "refused", lab: "index", test: (f) => f.kind === "seq" && f.leading === true },
  { id: "skew", lab: "txn", test: (f) => f.scenario === "skew" && f.level === "rr" && f.verdict === "happened" },
  { id: "deadlock", lab: "txn", test: (f) => f.deadlock === true },
  { id: "lose", lab: "crash", test: (f) => f.crashed === true && f.lost > 0 },
  { id: "doubt", lab: "crash", test: (f) => f.crashed === true && f.safe === true && f.unanswered > 0 },
  { id: "escape", lab: "safe", test: (f) => f.glued === 3 && f.parameter === 0 },
]);
export const MISSION_IDS = Object.freeze(MISSIONS.map((m) => m.id));
/** The missions that the facts of a lab solve. */
export const solvedBy = (lab, facts) => MISSIONS.filter((m) => m.lab === lab && m.test(facts)).map((m) => m.id);
