// The ten missions: where each is done, and when it is solved. Pure.
import { ROW_NPM } from "./build.js?v=c8717b70ed";
import { route } from "./net.js?v=c8717b70ed";
import { DOCKER, WALLS, countOn, encodeWalls, reached } from "./walls.js?v=c8717b70ed";

export const MISSIONS = Object.freeze([["alone", "sim"], ["docker", "sim"], ["five", "sim"], ["whiteout", "layers"], ["cache", "build"], ["secret", "build"], ["past", "network"], ["filter", "network"], ["oom", "limits"], ["line", "run"]].map(([id, go]) => Object.freeze({ id, go })));
export const MISSION_IDS = Object.freeze(MISSIONS.map((m) => m.id));

/**
 * Which missions are solved by what is on the page right now? s: { walls, byHand, overlay (the last event), build
 * (the last result), before (what was changed since the build before it, or null), net, limits, findings, certain (was all of the line read?), example }.
 */
export function solvedBy(s) {
  const done = [];
  const add = (id, yes) => yes && done.push(id);
  if (s.walls) {
    add("alone", s.walls.pid && s.walls.mnt);
    add("docker", s.byHand && encodeWalls(s.walls) === encodeWalls(DOCKER));
    add("five", countOn(s.walls) === 5 && reached(s.walls).length === 0 && WALLS.length === 11);
  }
  add("whiteout", s.overlay === "whiteout");
  if (s.build?.image) {
    add("cache", s.before === "code" && s.build.steps.some((step) => ROW_NPM.includes(step.line) && step.cached));
    add("secret", s.leaks === "hidden");
  }
  if (s.net?.publish === "all") {
    add("past", s.net.from === "inet4" && s.net.fw === "input" && route(s.net).open);
    add("filter", s.net.from === "inet4" && !route(s.net).open && route({ ...s.net, from: "admin" }).open);
  }
  add("oom", s.limits && s.limits.memory > 0 && s.limits.kills > 0);
  const ids = s.findings?.map((f) => f.id) ?? [];
  add("line", !s.example && ids.includes("user") && ids.includes("limits") && ids.includes("readOnly") && s.certain && !s.findings.some((f) => f.level === "danger" || f.level === "warn"));
  return done;
}
