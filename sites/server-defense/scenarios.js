// The traffic: every scenario is a list of events made from a seed. All addresses are from the
// ranges reserved for documentation. Pure.
//
// An event: { t, c, kind, role, src, …}. c is the connection it belongs to (null for single packets).
// kind: "syn" opens a TCP connection; "req" is a web request, "auth" a login attempt and "data" a
// key press in a session, all inside a connection; "ping", "nd" and "probe" are single packets.
import { makeRandom } from "./prng.js?v=9f23131f69";

export const SERVER4 = "198.51.100.10";
export const SERVER6 = "2001:db8:10::10";
export const ADMIN4 = "192.0.2.10";
export const MONITOR = "192.0.2.50";
export const PROXY = "192.0.2.80";
export const GUESSER = "203.0.113.200";
export const SLOW = "203.0.113.202";
export const SCANNER = "203.0.113.210";
export const FLOODER = "203.0.113.220";
export const CLIENT_BAD = "203.0.113.66";
export const SCANNER6 = "2001:db8:bad::7";
export const HOST = "www.example.org";
/** Paths that the access rule on the page denies. */
export const PROBES = Object.freeze(["/wp-login.php", "/xmlrpc.php", "/.env", "/.git/config"]);
const PAGES = ["/", "/about", "/news", "/contact", "/img/logo.svg"];

/** Who is friend and who is foe. The server cannot see this; it is only used for the score. */
export const HOSTILE = Object.freeze(["guesser", "slow", "scanner", "flooder", "bot"]);
export const isHostile = (role) => HOSTILE.includes(role);
/** A job with a wrong password: neither a friend to let in nor an attacker. */
export const isNeutral = (role) => role === "backup";

function builder(seed) {
  const random = makeRandom(seed);
  const events = [];
  let connections = 0;
  const between = (a, b) => a + random() * (b - a);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const add = (t, event) => events.push({ t: Math.round(t * 1000) / 1000, n: events.length, ...event });
  const sport = () => 32768 + Math.floor(random() * 28000);
  const self = {
    between,
    pick,
    /** A TCP connection to port `port`, followed by the parts [[seconds later, {kind, …}], …]. */
    connect(t, role, src, port, parts, more = {}) {
      const c = (connections += 1);
      const base = { c, role, src, port, sport: sport(), ...more };
      add(t, { ...base, kind: "syn" });
      for (const [later, part] of parts) add(t + later, { ...base, ...part });
    },
    get(t, role, src, path, more = {}) {
      self.connect(t, role, src, 443, [[0.05, { kind: "req", path, host: HOST, ...(more.via ? { client: more.client } : {}) }]], more);
    },
    guess(t, role, src, user = "root") {
      self.connect(t, role, src, 22, [[0.5, { kind: "auth", user, ok: false }]]);
    },
    single(t, role, src, event) {
      add(t, { c: null, role, src, sport: sport(), ...event });
    },
    visitor: () => `203.0.113.${Math.floor(between(16, 120))}`,
    /** Ordinary visitors, on average `gap` seconds apart. */
    visitors(from, to, gap, source = self.visitor) {
      for (let t = from + between(0, gap); t < to; t += between(0.4, 1.6) * gap) self.get(t, "visitor", source(), pick(PAGES));
    },
    done: (end) => ({ events: events.sort((a, b) => a.t - b.t || a.n - b.n), end }),
  };
  return self;
}

const MAKERS = {
  visitors(b) {
    b.visitors(0, 180, 6);
    for (const t of [20, 90, 150]) b.single(t, "visitor", b.visitor(), { kind: "ping" });
    return b.done(180);
  },
  ssh(b) {
    // One fast guesser, one slow one that stays under the default limits, the admin and a few visitors.
    for (let t = 5; t < 1800; t += b.between(13, 17)) b.guess(t, "guesser", GUESSER, b.pick(["root", "root", "root", "test"]));
    for (let t = 20; t < 1800; t += 240) b.guess(t, "slow", SLOW);
    b.connect(200, "admin", ADMIN4, 22, [[2, { kind: "auth", user: "admin", ok: false }], [6, { kind: "auth", user: "admin", ok: true }], [30, { kind: "data" }], [400, { kind: "data" }], [1200, { kind: "data" }]]);
    b.visitors(0, 1800, 120);
    return b.done(1800);
  },
  scan(b) {
    b.visitors(0, 120, 7);
    let t = 10;
    for (let round = 0; round < 6; round += 1) {
      for (const path of [...PROBES, "/old-backup.zip"]) b.get((t += b.between(1.5, 2.5)), "scanner", SCANNER, path);
      b.single(t + 0.7, "scanner", SCANNER, { kind: "probe", proto: "tcp", port: [8080, 3306, 5432, 6379, 9200, 8443][round], flags: "S" });
      b.single(t + 0.9, "scanner", SCANNER, { kind: "probe", proto: "tcp", port: 443, flags: "F" });
    }
    return b.done(120);
  },
  flood(b) {
    b.visitors(0, 14, 0.5);
    for (let t = 2; t < 12; t += b.between(0.02, 0.03)) b.get(t, "flooder", FLOODER, "/");
    return b.done(14);
  },
  dflood(b) {
    b.visitors(0, 14, 0.5);
    for (let i = 0; i < 160; i += 1) {
      const src = i < 95 ? `203.0.113.${130 + i}` : `198.51.100.${35 + i}`;
      for (let k = 0; k < 3; k += 1) b.get(b.between(2, 12), "bot", src, "/");
    }
    return b.done(14);
  },
  admin(b) {
    // The admin is logged in. At the same time a forgotten backup job at the same address fails to log in.
    b.connect(1, "admin", ADMIN4, 22, [[1, { kind: "auth", user: "admin", ok: true }], ...Array.from({ length: 28 }, (_, i) => [10 + i * 10, { kind: "data" }])]);
    for (let i = 0; i < 6; i += 1) b.guess(60 + i * 12, "backup", ADMIN4, "backup");
    b.visitors(0, 290, 20);
    return b.done(290);
  },
  ipv6(b) {
    const router = "fe80::1";
    for (let t = 1; t < 150; t += 30) b.single(t, "router", router, { kind: "nd", icmp: "ns" });
    b.single(3, "router", router, { kind: "nd", icmp: "ra" });
    b.visitors(4, 150, 6, () => `2001:db8:b:${Math.floor(b.between(1, 60)).toString(16)}::1`);
    b.single(50, "visitor", "2001:db8:b:7::1", { kind: "ping" });
    for (let i = 0; i < 14; i += 1) b.get(30 + i * 4, "scanner", SCANNER6, PROBES[i % PROBES.length]);
    return b.done(150);
  },
  proxy(b) {
    const through = (t, role, client, path) => b.get(t, role, PROXY, path, { via: true, client });
    for (let t = 2; t < 180; t += b.between(3, 7)) through(t, "visitor", b.visitor(), b.pick(PAGES));
    for (let i = 0; i < 40; i += 1) through(20 + i * 3.7, "scanner", CLIENT_BAD, PROBES[i % PROBES.length]);
    return b.done(180);
  },
  monitor(b) {
    for (let t = 2; t < 600; t += 30) {
      b.single(t, "monitor", MONITOR, { kind: "ping" });
      b.get(t + 1, "monitor", MONITOR, "/");
      b.get(t + 2, "monitor", MONITOR, "/server-status");
    }
    b.visitors(0, 600, 40);
    return b.done(600);
  },
};
export const SCENARIOS = Object.freeze(Object.keys(MAKERS));
export const isScenario = (id) => SCENARIOS.includes(id);
export const MAX_SEED = 999;
export const isSeed = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_SEED;

export function makeTraffic(scenario, seed) {
  if (!isScenario(scenario) || !isSeed(seed)) throw new RangeError("unknown traffic");
  return MAKERS[scenario](builder(seed * 7919 + SCENARIOS.indexOf(scenario)));
}
