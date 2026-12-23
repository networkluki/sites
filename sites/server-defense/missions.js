// The missions: each is solved when its test is true for the state of the page. Pure.
import { GUESSER, SLOW } from "./scenarios.js?v=9f23131f69";
import { isDone, shares } from "./sim.js?v=9f23131f69";

// A mission about all the traffic needs a whole run with the same settings.
const whole = (sim) => isDone(sim) && !sim.mixed;
const all = (sim) => whole(sim) && shares(sim).legit === 1;
const perSource = (config) => config.rules.some((r) => r.limit && r.limit.by !== "all" && (r.verdict === "accept" || r.limit.over));

/** id, what its button opens ({ scenario, preset, f2b } or "lab"), and the test ({ sim, config, lab }) → boolean. */
export const MISSIONS = Object.freeze(
  [
    ["welcome", { scenario: "visitors", preset: "open" }, ({ sim, config }) => sim.scenario === "visitors" && all(sim) && config.policy === "drop"],
    ["ban", { scenario: "ssh", preset: "web" }, ({ sim }) => sim.facts.has(`ban:${GUESSER}`)],
    ["return", { scenario: "ssh", preset: "web" }, ({ sim }) => sim.facts.has("returned")],
    ["slow", { scenario: "ssh", preset: "web" }, ({ sim }) => sim.facts.has(`ban:${SLOW}`)],
    ["neighbour", { scenario: "ipv6", preset: "nond" }, ({ sim, config }) => sim.scenario === "ipv6" && all(sim) && config.policy === "drop"],
    ["flood", { scenario: "flood", preset: "web" }, ({ sim }) => sim.scenario === "flood" && all(sim) && shares(sim).hostile >= 0.8],
    ["crowd", { scenario: "dflood", preset: "persource" }, ({ sim, config }) => sim.scenario === "dflood" && whole(sim) && perSource(config) && shares(sim).hostile < 0.2],
    ["proxy", { scenario: "proxy", preset: "web" }, ({ sim }) => sim.scenario === "proxy" && all(sim) && sim.facts.has("edge")],
    ["self", { scenario: "admin", preset: "web" }, ({ sim }) => sim.scenario === "admin" && all(sim) && sim.f2b.sshd],
    ["monitor", { scenario: "monitor", preset: "web" }, ({ sim }) => sim.scenario === "monitor" && all(sim) && sim.f2b.apache],
    ["chains", { scenario: "scan", preset: "twochains" }, ({ sim }) => sim.facts.has("twochains")],
    ["rollback", "lab", ({ lab }) => lab.facts.has("survived") && lab.facts.has("rollback")],
    ["safe", "lab", ({ lab }) => lab.facts.has("safe")],
  ].map(([id, go, test]) => Object.freeze({ id, go, test })),
);
export const MISSION_IDS = Object.freeze(MISSIONS.map((m) => m.id));
export const solvedBy = (context) => MISSIONS.filter((m) => m.test(context)).map((m) => m.id);
