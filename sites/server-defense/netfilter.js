// A model of the part of netfilter that the page shows: the hooks a packet passes on its way to a
// local socket, connection tracking, nft sets with timeouts and token-bucket limits. Pure and
// deterministic; time is given in seconds. Checked against a real kernel (tests/nft-replay.json).
//
// A packet: { proto: "tcp" | "udp" | "icmp" | "icmpv6", src, dst, sport, dport, flags, icmp, iif }.
// flags: "S" (SYN), "A" (ACK, with or without data) or "F" (FIN+ACK) for TCP; icmp: "echo", "ns", "na", "ra".
import { addr, contains, net64, parseNet } from "./addr.js?v=37851ccf2d";
import { EARLY, LATER, TEMP_SECONDS } from "./rules.js?v=37851ccf2d";

const NS = 1e9;
const PER_NS = { second: NS, minute: 60 * NS, hour: 3600 * NS };
const DYNAMIC_NS = 60 * NS; // "timeout 1m" of the sets for limits per source
const ND = ["ns", "na", "ra"];
const MAX_BUCKETS = 65535;

/** An empty kernel: no connections, and the given rule set loaded at time `now`. */
export function makeKernel(config, now = 0) {
  const kernel = { connections: new Map(), config: null };
  loadRules(kernel, config, now);
  return kernel;
}
/** `nft -f`: everything in the table is replaced at once. Counters, limits and timed elements start over; connections stay. */
export function loadRules(kernel, config, now = 0) {
  kernel.config = config;
  const nets = (list) => list.map(parseNet);
  kernel.nets = { admin: nets(config.admin), block: nets(config.block) };
  kernel.temp = new Map(); // address → time it expires
  kernel.limits = config.rules.map((rule) => (rule.limit ? (rule.limit.by === "all" ? newBucket(rule.limit, now * NS) : new Map()) : null));
  kernel.hits = { prerouting: EARLY.rules.map(() => 0), input: config.rules.map(() => 0), later: LATER.rules.map(() => 0), policy: 0 };
}

// --- Limits: the same arithmetic as the kernel's nft_limit (a bucket counted in nanoseconds) -------------
const cost = (limit) => Math.floor(PER_NS[limit.per] / limit.n);
const newBucket = (limit, now) => ({ tokens: cost(limit) * limit.burst, last: now });
/** Takes one packet from the bucket. True if the limit expression matches ("over" turns it round). */
export function takeToken(bucket, limit, now) {
  const price = cost(limit);
  const tokens = Math.min(price * limit.burst, bucket.tokens + Math.max(0, now - bucket.last));
  bucket.last = now;
  const within = tokens >= price;
  bucket.tokens = within ? tokens - price : tokens;
  return within !== limit.over;
}
function limitMatches(kernel, rule, index, packet, now) {
  const time = Math.round(now * NS);
  if (rule.limit.by === "all") return takeToken(kernel.limits[index], rule.limit, time);
  // One bucket for each source: an element of a dynamic set, forgotten after a minute without packets.
  const buckets = kernel.limits[index];
  const key = rule.limit.by === "ip6" ? net64(packet.src) : packet.src;
  let bucket = buckets.get(key);
  if (!bucket || time >= bucket.last + DYNAMIC_NS) {
    if (!bucket && buckets.size >= MAX_BUCKETS) return false; // a full set takes no new element: no match
    bucket = newBucket(rule.limit, time);
    buckets.set(key, bucket);
  }
  return takeToken(bucket, rule.limit, time);
}

// --- Sets --------------------------------------------------------------------------------------------------
/** `nft add element … { address }` in temp4/temp6. An element that is there already keeps its old expiry. */
export function addTemp(kernel, address, now, seconds = TEMP_SECONDS) {
  if ((kernel.temp.get(address) ?? -Infinity) > now) return;
  kernel.temp.set(address, now + seconds);
}
export const tempLeft = (kernel, now) => [...kernel.temp].filter(([, end]) => end > now).map(([a, end]) => [a, end - now]);
function inSet(kernel, name, source, now) {
  const a = addr(source);
  if (a.fam !== Number(name.at(-1))) return false;
  if (name.startsWith("temp")) return (kernel.temp.get(source) ?? -Infinity) > now;
  return kernel.nets[name.slice(0, -1)].some((net) => contains(net, a));
}

// --- Connection tracking ---------------------------------------------------------------------------------------
const tuple = (p) => `${p.proto} ${p.src} ${p.sport ?? 0} ${p.dst} ${p.dport ?? 0}`;
/** What `ct state` says about a packet: "new", "established", "invalid" or "untracked". */
export function ctState(kernel, p) {
  if (p.proto === "icmpv6" && ND.includes(p.icmp)) return "untracked";
  if (kernel.connections.has(tuple(p))) return kernel.connections.get(tuple(p)).replied ? "established" : "new";
  // A lone ACK opens an entry (nf_conntrack_tcp_loose is on by default); a lone FIN or RST does not.
  if (p.proto === "tcp" && p.flags === "F") return "invalid";
  return "new";
}
const MAX_CONNECTIONS = 50000;
/** An accepted packet confirms its entry; the server's answer makes the connection established. */
function confirm(kernel, p, state, answered) {
  if (state !== "new" && state !== "established") return;
  const old = kernel.connections.get(tuple(p));
  if (!old && kernel.connections.size >= MAX_CONNECTIONS) kernel.connections.delete(kernel.connections.keys().next().value);
  kernel.connections.set(tuple(p), { replied: Boolean(old?.replied || answered) });
}
export const forget = (kernel, p) => kernel.connections.delete(tuple(p));

// --- Rules ----------------------------------------------------------------------------------------------------------
/** The first part of a rule that a packet does not fit, in the order of the text; null if all fit. */
function mismatch(kernel, rule, index, p, state, now) {
  if (rule.iif === "lo" && p.iif !== "lo") return "iif";
  if (rule.proto !== "any" && rule.proto !== p.proto) return rule.ports.length ? "ports" : rule.icmp !== "any" ? "icmp" : "proto";
  if (rule.ports.length && !rule.ports.some(([a, b]) => p.dport >= a && p.dport <= b)) return "ports";
  if (rule.icmp === "echo" && p.icmp !== "echo") return "icmp";
  if (rule.icmp === "nd" && !ND.includes(p.icmp)) return "icmp";
  if (rule.src !== "any" && !inSet(kernel, rule.src, p.src, now)) return "src";
  if (rule.ct !== "any" && rule.ct !== state) return "ct";
  if (rule.limit) {
    if (rule.limit.by !== "all" && (rule.limit.by === "ip6") !== p.src.includes(":")) return "family";
    if (!limitMatches(kernel, rule, index, p, now)) return "limit";
  }
  return null;
}

/** One base chain: first match with a verdict wins, otherwise the policy. */
function runChain(kernel, chain, rules, policy, p, state, now) {
  const seen = [];
  for (const [i, rule] of rules.entries()) {
    const why = mismatch(kernel, rule, i, p, state, now);
    seen.push({ rule: i, why });
    if (why !== null) continue;
    kernel.hits[chain][i] += 1;
    if (rule.verdict !== "none") return { chain, rules: seen, by: i, verdict: rule.verdict };
  }
  if (chain === "input") kernel.hits.policy += 1;
  return { chain, rules: seen, by: "policy", verdict: policy };
}

/**
 * Sends one packet through the base chains in order of hook and priority. bans(packet) stands for the
 * chain that fail2ban makes (priority -1, before "filter"): it returns the name of the set that
 * rejects the packet, or null; leave it out when there is no such chain.
 * Returns { state, chains, verdict: "accept" | "drop" | "reject" }.
 */
export function filterPacket(kernel, p, now, { bans = null, answered = true } = {}) {
  const { config } = kernel;
  const chains = [];
  const state = ctState(kernel, p);
  const done = (verdict) => ({ state, chains, verdict });
  if (config.early) {
    const result = runChain(kernel, "prerouting", EARLY.rules, "accept", p, null, now);
    chains.push(result);
    if (result.verdict !== "accept") return done(result.verdict);
  }
  if (bans) {
    const set = bans(p);
    chains.push({ chain: "f2b", rules: [], by: set ?? "policy", verdict: set ? "reject" : "accept" });
    if (set) return done("reject");
  }
  for (const [name, rules, policy] of [["input", config.rules, config.policy], ...(config.later ? [["later", LATER.rules, "accept"]] : [])]) {
    const result = runChain(kernel, name, rules, policy, p, state, now);
    chains.push(result);
    if (result.verdict !== "accept") return done(result.verdict);
  }
  confirm(kernel, p, state, answered);
  return done("accept");
}
