// The missions: a prepared network, sometimes an attack, and goals that are tried out for real.
import { patchLink, patchNode, nodeById } from "./net.js?v=f20a57e8e7";
import { makePreset } from "./presets.js?v=f20a57e8e7";
import { reach } from "./review.js?v=f20a57e8e7";

const dropRules = (net, fw, test) => patchNode(net, fw, { fw: { ...nodeById(net, fw).fw, rules: nodeById(net, fw).fw.rules.filter((r) => !test(r)) } });
const office = ["pc1", "pc2", "pc3"];
const everyone = (net, to, svc) => office.every((id) => nodeById(net, id) && reach(net, id, to, svc));
const nobody = (net, to, svc) => office.every((id) => !nodeById(net, id) || !reach(net, id, to, svc));
const has = (net, ...ids) => ids.every((id) => nodeById(net, id));
const infected = (sim, id) => Boolean(sim.hosts[id]?.infected);

/** hold: how many simulated seconds in a row every goal must be met. */
export const MISSIONS = Object.freeze([
  { id: "ping", attacks: [], hold: 0, tab: "packet",
    make: () => makePreset("home"),
    goals: [
      ["sent", ({ tests }) => tests.some((t) => t.ok && t.from === "pc1" && t.to === "cloud")],
      ["blocked", ({ tests }) => tests.some((t) => t.result === "private" && t.from === "attacker")],
    ] },
  { id: "open", attacks: [], hold: 3, tab: "firewall",
    make: () => dropRules(makePreset("company"), "fw1", (r) => r.dst === "host:web"),
    goals: [
      ["web", ({ net }) => has(net, "web") && reach(net, "visitor", "web", "https")],
      ["noSsh", ({ net }) => !reach(net, "attacker", "web", "ssh")],
      ["noDb", ({ net }) => !reach(net, "attacker", "db", "db")],
    ] },
  { id: "cable", attacks: [], hold: 3, tab: "device",
    make: () => ({ ...patchLink(makePreset("company"), "l7", { up: false, cut: true }), routing: "static" }),
    goals: [
      ["files", ({ net }) => has(net, "files") && everyone(net, "files", "smb")],
      ["shop", ({ net }) => has(net, "web", "db") && reach(net, "web", "db", "db")],
    ] },
  { id: "login", attacks: ["login"], hold: 20, tab: "firewall",
    make: () => makePreset("company"),
    goals: [
      ["safe", ({ sim }) => !sim.hosts.web?.broken],
      ["closed", ({ net }) => has(net, "web") && (nodeById(net, "web").keysOnly || !reach(net, "attacker", "web", "ssh"))],
      ["web", ({ net }) => has(net, "web") && reach(net, "visitor", "web", "https")],
    ] },
  { id: "httpflood", attacks: ["httpflood"], hold: 10, tab: "firewall",
    make: () => makePreset("company"),
    goals: [["served", ({ last }) => Boolean(last) && last.availability >= 0.95]] },
  { id: "pipeflood", attacks: ["pipeflood"], hold: 10, tab: "attack",
    make: () => makePreset("company"),
    goals: [["served", ({ last }) => Boolean(last) && last.availability >= 0.95]] },
  { id: "worm", attacks: ["worm"], hold: 30, tab: "firewall",
    make: () => makePreset("company"),
    goals: [
      ["backupClosed", ({ net }) => has(net, "backup") && nobody(net, "backup", "smb")],
      ["backupClean", ({ sim }) => !infected(sim, "backup")],
      ["files", ({ net, sim }) => has(net, "files") && !infected(sim, "files") && everyone(net, "files", "smb")],
    ] },
  { id: "theft", attacks: ["theft"], hold: 15, tab: "firewall",
    make: () => makePreset("company"),
    goals: [
      ["noLeak", ({ net }) => has(net, "web") && !reach(net, "web", "attacker", "https")],
      ["web", ({ net }) => has(net, "web") && reach(net, "visitor", "web", "https")],
      ["shop", ({ net }) => has(net, "web", "db") && reach(net, "web", "db", "db")],
    ] },
]);
export const missionById = (id) => MISSIONS.find((m) => m.id === id);
export const checkGoals = (mission, ctx) => mission.goals.map(([id, test]) => ({ id, ok: Boolean(test(ctx)) }));
