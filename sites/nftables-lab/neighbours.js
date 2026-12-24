// How machines find each other over IPv6, as packets that the rules have to let through. Pure.
//
// Seen on real networks (Linux, see tests/): somebody who does not know the server asks a group address made from the
// end of the server's address, in a frame to a group. The question comes from a link-local address, fe80::…, or from a
// global one, and the answer goes back there. The server asks its gateway in the same way, and the answer comes from
// the address it asked for. What is known already is checked with a question straight to the address. None of this has
// a state that ct knows, and the server's own link-local address takes part as well.
import { HERE6 } from "./exposure.js?v=7b76a23bcf";

const ROUTER = "fe80::1"; // stands for every link-local address
const ASKED = "ff02::1:ff5a:3c77"; // the group of an address that the server looks for
const OWN_GROUP = "ff02::1:ff00:10"; // the group of the server's own address
const EVERYONE = "ff02::1";
const [ASK, ANSWER] = ["nd-neighbor-solicit", "nd-neighbor-advert"];

/** The messages, by name. iif: the server's interface; near: an address on the same network that is not link-local. */
export function talk(iif, near) {
  const into = (icmpType, saddr, daddr) => ({ path: "in", iif, saddr, daddr, proto: "icmpv6", icmpType, icmpCode: 0, ct: "auto" });
  const out = (icmpType, saddr, daddr) => ({ path: "out", oif: iif, saddr, daddr, proto: "icmpv6", icmpType, icmpCode: 0, ct: "auto" });
  return {
    ndAskLink: into(ASK, ROUTER, OWN_GROUP),
    ndAskNear: into(ASK, near, OWN_GROUP),
    ndCheckLink: into(ASK, ROUTER, HERE6),
    ndCheckNear: into(ASK, near, HERE6),
    ndReplyLink: into(ANSWER, ROUTER, HERE6),
    ndReplyNear: into(ANSWER, near, HERE6),
    ndTaken: into(ASK, "::", OWN_GROUP), // somebody wants to know whether the address is taken
    ndOutAsk: out(ASK, HERE6, ASKED),
    ndOutCheckLink: out(ASK, HERE6, ROUTER),
    ndOutCheckNear: out(ASK, HERE6, near),
    ndOutReplyLink: out(ANSWER, HERE6, ROUTER),
    ndOutReplyNear: out(ANSWER, HERE6, near),
    ndOutTaken: out(ANSWER, HERE6, EVERYONE),
  };
}
/** For each message the field with the server's own address and the one with the other's, and what they may hold. */
export const TALK_LOOSE = {
  ndAskLink: ["daddr", "saddr", { own: "group", other: "link" }], ndAskNear: ["daddr", "saddr", { own: "group", other: "global" }],
  ndCheckLink: ["daddr", "saddr", { other: "link" }], ndCheckNear: ["daddr", "saddr", { other: "global" }],
  ndReplyLink: ["daddr", "saddr", { other: "link" }], ndReplyNear: ["daddr", "saddr", { other: "global" }],
  ndTaken: ["daddr", null, { own: "group" }],
  ndOutAsk: ["saddr", "daddr", { other: "group" }],
  ndOutCheckLink: ["saddr", "daddr", { other: "link" }], ndOutCheckNear: ["saddr", "daddr", { other: "global" }],
  ndOutReplyLink: ["saddr", "daddr", { other: "link" }], ndOutReplyNear: ["saddr", "daddr", { other: "global" }], ndOutTaken: ["saddr"],
};

// The messages that a login needs when nobody remembers anybody: from a neighbour with each kind of address.
// Without the first two nobody finds the server. Without the others the server finds nobody, but a neighbour that asks
// for the server is then known for a while.
const NEEDED = [["ndAskLink", "ndAskNear"], ["ndOutReplyLink", "ndOutReplyNear"], ["ndOutAsk", "ndOutAsk"], ["ndReplyLink", "ndReplyNear"]];
/** The text under "near" in text.js for messages that never get through. */
export const without = (names) => (names.some((name) => ["ndAskLink", "ndOutReplyLink"].includes(name)) ? "unfound" : "blind");
const CHECKS = ["ndCheckLink", "ndCheckNear", "ndOutCheckLink", "ndOutCheckNear"];
const TAKEN = ["ndTaken", "ndOutTaken"];

/**
 * What the rules do to the messages. state(name) is the state of one of them, as judge gives it. Returns
 *   shut    messages that never get through, whichever address the neighbour has
 *   parts   which others are stopped, as keys of near.* in text.js, the worst first; stop is the first message of them
 *   first   the message to show, or null if everything gets through
 *   sure    is it certain that some never get through?
 *   part    the key for that message, or null
 */
export function neighbours(state) {
  const shut = NEEDED.filter((pair) => pair.every((name) => state(name) === "blocked")).map(([name]) => name);
  const rest = NEEDED.filter(([name]) => !shut.includes(name));
  const groups = [
    // The question to the group never arrives, but one straight to the address does.
    ["group", shut.includes("ndAskLink") && state("ndCheckLink") !== "blocked" ? ["ndAskLink"] : []],
    ["link", rest.map(([link]) => link)],
    ["near", rest.map(([, near]) => near)],
    ["check", shut.length ? [] : CHECKS],
    ["taken", shut.length ? [] : TAKEN],
  ];
  const stopped = groups.map(([key, names]) => ({ key, name: names.find((name) => state(name) === "blocked") })).filter(({ name }) => name);
  const doubt = (names) => names.filter((name) => state(name) !== "ok" && state(name) !== "blocked").map((name) => ({ key: "some", name }));
  // What a login needs goes first, also where the page cannot tell.
  const needed = stopped.filter(({ key }) => !["check", "taken"].includes(key));
  const [worst] = shut.length ? [{ key: without(shut), name: shut[0] }] : [...needed, ...doubt(NEEDED.flat()), ...stopped, ...doubt(Object.keys(TALK_LOOSE))];
  return { shut, parts: stopped.map(({ key }) => key), stop: stopped[0]?.name ?? null, first: worst?.name ?? null, sure: shut.length > 0, part: worst?.key ?? null };
}
