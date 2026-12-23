// The challenges: which scene each belongs to. Whether one is solved is decided in the scene files.
const ROWS = [
  ["water", "build"], ["ethanol", "build"], ["ether", "build"], ["triple", "build"], ["ring", "build"],
  ["propane", "balance"], ["own", "balance"],
  ["halfway", "ph"], ["endpoint", "ph"], ["thin", "ph"],
  ["fast", "rate"],
  ["flat", "soda"], ["fizz", "soda"],
  ["melting", "heat"], ["steam", "heat"],
];
export const CHALLENGES = Object.freeze(ROWS.map(([id, scene]) => Object.freeze({ id, scene })));
export const CHALLENGE_IDS = Object.freeze(CHALLENGES.map((c) => c.id));
