// The missions: change an example until the goal holds. The goals are asked as packets to the same engine
// as the rest of the page, so any rules that do the job count. Pure.
import { evaluate, passes } from "./engine.js?v=7b76a23bcf";
import { makePacket } from "./packet.js?v=7b76a23bcf";
import { PACKETS } from "./packets.js?v=7b76a23bcf";

const ODD = 47123;
const at = (id, more) => ({ ...PACKETS[id], ...more });
const odd4 = at("database", { dport: ODD });
const odd6 = at("database6", { dport: ODD });

/** A small question-asker for a compiled file. */
export function asker(model) {
  const ask = (input, limits = "free") => passes(evaluate(model, makePacket(input).packet, { limits, trace: false }).verdict);
  return { ask, lost: (input) => evaluate(model, makePacket(input).packet, { trace: false }).lost ?? null, pass: (...list) => list.every((p) => ask(p) === "pass"), block: (...list) => list.every((p) => ask(p) === "block") };
}
/** id, the example it starts from (null: any), and the goal ({ model, codes, tests, results }) → boolean. */
export const MISSIONS = Object.freeze(
  [
    ["broken", "broken", ({ model, pass, block }) => model.status === "ok" && pass(PACKETS.https, PACKETS.http, PACKETS.reply) && block(odd4, odd6)],
    ["moved", "lockout", ({ pass, block }) => pass(at("ssh", { dport: 2222 }), PACKETS.https) && block(PACKETS.ssh, at("sshOther", { dport: 2222 }), odd4)],
    ["replies", "replies", ({ pass, block }) => pass(PACKETS.reply, PACKETS.dns, PACKETS.loop, at("loop", { saddr: "::1", daddr: "::1" })) && block(odd4, odd6)],
    ["six", "ipv4", ({ pass, block }) => pass(PACKETS.https, PACKETS.https6, PACKETS.neighbour) && block(odd4, odd6, PACKETS.database6)],
    ["neighbour", "neighbour", ({ pass, block }) => pass(PACKETS.neighbour, at("neighbour", { icmpType: "nd-neighbor-advert" }), PACKETS.tooBig) && block(odd4, odd6)],
    ["order", "order", ({ codes, pass, block }) => !["shadowed", "never", "wrongHook", "unchecked"].some((c) => codes.has(c)) && pass(PACKETS.https, at("ssh", { saddr: "198.51.100.8" }), PACKETS.ssh) && block(at("https", { saddr: "203.0.113.200" }), at("sshOther", { saddr: "192.0.2.77" }), odd4)],
    ["list", "list", ({ codes, pass, block }) => !codes.has("listNot") && pass(PACKETS.ssh, at("ssh", { ct: "established", flags: "psh,ack" }), PACKETS.https) && block(odd4, at("xmas", { flags: "fin,psh,urg" }))],
    ["both", "twochains", ({ pass, block }) => pass(at("https", { dport: 8443 }), PACKETS.https) && block(odd4, odd6)],
    ["limit", "web", ({ ask, pass, block }) => pass(PACKETS.ssh, PACKETS.https) && ask(PACKETS.ssh, "full") === "block" && ask(at("ssh", { ct: "established", flags: "ack" }), "full") === "pass" && ask(PACKETS.https, "full") === "pass" && block(odd4)],
    ["forward", "router", ({ lost, pass, block }) => {
      const web = (dport, daddr = "10.0.0.5") => at("wanIn", { daddr, dport });
      return pass(web(443), web(80), PACKETS.lanOut) && block(web(22), web(443, "10.0.0.6"), PACKETS.wanIn) && lost(at("dnat", { dport: 8443 })) === "rerouteFwd" && lost(at("dnat", { dport: 8444 })) === null;
    }],
    ["suite", null, ({ tests, results }) => tests.length >= 6 && tests.some((t) => t.want !== "accept") && tests.some((t) => t.want === "accept") && results.every((r) => r.result === "ok")],
  ].map(([id, example, goal]) => Object.freeze({ id, example, goal })),
);
export const MISSION_IDS = Object.freeze(MISSIONS.map((m) => m.id));

/** The missions that hold now. origin: the example the text began as. */
export function solvedBy({ model, origin, codes, tests = [], results = [] }) {
  if (model.status === "error") return [];
  const context = { model, codes, tests, results, ...asker(model) };
  return MISSIONS.filter((m) => (m.example === null || m.example === origin) && m.goal(context)).map((m) => m.id);
}
