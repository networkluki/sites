// Node-only tests of the pure modules. The model of nftables and of fail2ban is replayed against
// recordings from the real programs (nft-replay.json, f2b-replay.json, f2b-table.txt); after that
// come the scenarios, the lab, the missions, hostile addresses and storage, and the texts.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { MAX_LIST, addr, contains, formatNet, isExample, net64, parseList, parseNet } from "../addr.js";
import { STEPS, STEP_IDS } from "../checklist.js";
import { FRAME_CAP_MS, INTERVAL_MS, MAX_PER_FRAME, SPEEDS, advance, parseSpeed, travelTime } from "../clock.js";
import { changeRules } from "../editor.js";
import { DEFAULTS, JAILS, JAIL_PORTS, addFailure, f2bTable, isBanned, jailLocal, makeJail, pyRound, service, setName } from "../fail2ban.js";
import { clock, fill, percent } from "../format.js";
import { TERMS, searchTerms } from "../glossary.js";
import { UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { COMMANDS, FILE_IDS, SAFE_ORDER, TIMER_SECONDS, TYPO_OUTPUT, act, canType, chooseFile, fileText, isLockedOut, makeLab } from "../lab.js";
import { MISSIONS, MISSION_IDS, solvedBy } from "../missions.js";
import { addTemp, ctState, filterPacket, loadRules, makeKernel, takeToken, tempLeft } from "../netfilter.js";
import { marksOf } from "../pipeline.js";
import { QUESTIONS } from "../quiz.js";
import { CT, ICMP_TYPES, MAX_RULES, PRESETS, PRESET_IDS, PROTOS, SRC, VERDICTS, checkLimit, decodeRule, encodeRule, formatPorts, makeRule, parsePorts, presetOf, rulesetLines, rulesetText, ruleText } from "../rules.js";
import { ADMIN4, CLIENT_BAD, FLOODER, GUESSER, MONITOR, PROXY, SCENARIOS, SERVER4, SLOW, isHostile, makeTraffic } from "../scenarios.js";
import { CAPACITY, DEFAULT_F2B, DEFAULT_WEB, STAGES, blockForNow, isDone, localJails, makeSim, nextPacket, runToEnd, setF2b, setRules, shares } from "../sim.js";
import { SOURCES, SOURCE_IDS, isSafeUrl } from "../sources.js";
import { KEYS, NS, emptyProgress, formatFlag, formatProgress, parseFlag, parseProgress, score } from "../storage.js";
import { eventTexts, timelineRows } from "../timeline.js";
import { headText, hitLines, summaryText } from "../trace.js";
import { MAX_HASH, defaultState, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const R = makeRule;
const config = (rules, more = {}) => ({ policy: "drop", rules, early: false, later: false, admin: ["192.0.2.10", "2001:db8:a::/64"], block: ["203.0.113.192/27"], ...more });
const tcp = (src, dport, flags = "S", sport = 40000) => ({ proto: "tcp", src, dst: SERVER4, sport, dport, flags, iif: "eth0" });
const sim = (scenario, preset = "web", f2b = {}, web = {}, seed = 1) => makeSim({ scenario, seed, config: typeof preset === "string" ? PRESETS[preset] : preset, f2b: { ...DEFAULT_F2B, ...f2b }, web: { ...DEFAULT_WEB, ...web } });
const finished = (...args) => {
  const s = sim(...args);
  runToEnd(s);
  return s;
};

test.describe("nftables: compared with a real kernel", () => {
  const { cases } = JSON.parse(read("tests/nft-replay.json"));

  test("every recorded packet meets the same chains, rules and verdicts", () => {
    let packets = 0;
    const verdicts = new Set();
    for (const c of cases) {
      const kernel = makeKernel({ ...c.config, rules: c.config.rules.map(decodeRule) }, 0);
      for (const [address, seconds] of c.temp) addTemp(kernel, address, 0, seconds);
      const local = Object.keys(c.bans).length > 0;
      const setOf = (p) => {
        const jail = JAILS.find((j) => p.proto === "tcp" && JAIL_PORTS[j].includes(p.dport) && c.bans[j]?.includes(p.src));
        return jail ? setName(jail, p.src) : null;
      };
      c.packets.forEach(([proto, src, sport, dport, last, iif, at], i) => {
        const p = { proto, src, dst: "", sport, dport, iif, ...(proto.startsWith("icmp") ? { icmp: last } : { flags: last }) };
        const result = filterPacket(kernel, p, at, { bans: local ? setOf : null });
        // The recording has "drop" for a rejected packet too.
        const seen = result.chains.map((ch) => [ch.chain, ch.rules.filter((r) => r.why === null).map((r) => r.rule), ch.by, ch.verdict === "reject" ? "drop" : ch.verdict]);
        expect(seen, `${c.name}, packet ${i}`).toEqual(c.seen[i]);
        verdicts.add(result.verdict);
        packets += 1;
      });
    }
    expect(packets).toBe(1562);
    expect(cases.length).toBe(83);
    expect([...verdicts].sort()).toEqual(["accept", "drop", "reject"]);
  });

  test("every ready-made rule set, lab file and hard combination passes nft -c (where nft can be run in its own namespace)", () => {
    const run = (text) => execFileSync("unshare", ["-rn", "sh", "-c", "cat | nft -c -f -"], { input: text, stdio: ["pipe", "pipe", "pipe"], timeout: 10_000 });
    let usable = true;
    try {
      run("table inet x\n");
    } catch {
      usable = false;
    }
    test.skip(!usable, "nft or a network namespace is not available here");
    const texts = PRESET_IDS.map((id) => rulesetText(PRESETS[id]));
    const all = config([R({ src: "temp4", verdict: "drop" }), R({ src: "temp6", verdict: "drop" }), ...PRESETS.persource.rules.slice(0, 15)], { early: true, later: true });
    texts.push(rulesetText(all, [["203.0.113.200", 540.2], ["2001:db8:bad::7", 0.2]]));
    // Every allowed combination of the main fields, a chain of rules at a time.
    const rules = [];
    for (const proto of PROTOS) for (const src of SRC) for (const ct of CT) for (const icmp of ICMP_TYPES) for (const by of ["all", "ip", "ip6"]) rules.push(R({ proto, src, ct, icmp, ports: [22, [8000, 8100]], counter: true, verdict: VERDICTS[rules.length % 4], limit: { n: 3, per: "minute", over: rules.length % 2 === 0, by } }));
    for (let i = 0; i < rules.length; i += 400) texts.push(rulesetText(config(rules.slice(i, i + 400), { early: true, later: true })));
    for (const text of texts) run(text);
    for (const file of FILE_IDS.filter((f) => f !== "typo")) run(fileText(file));
    expect(() => run(fileText("typo"))).toThrow(/syntax error, unexpected string/);
  });
});

test.describe("nftables: the rules one at a time", () => {
  const verdict = (cfg, p, now = 0, kernel = makeKernel(cfg)) => filterPacket(kernel, p, now);

  test("the first match with a verdict wins, a rule without one goes on, and the policy comes last", () => {
    const accept = R({ proto: "tcp", ports: [22] });
    const drop = R({ proto: "tcp", ports: [22], verdict: "drop" });
    expect(verdict(config([accept, drop]), tcp("203.0.113.5", 22)).verdict).toBe("accept");
    expect(verdict(config([drop, accept]), tcp("203.0.113.5", 22)).verdict).toBe("drop");
    const counted = verdict(config([R({ verdict: "none" }), accept]), tcp("203.0.113.5", 22));
    expect(counted.chains[0].rules.map((r) => r.why)).toEqual([null, null]);
    expect(counted.chains[0].by).toBe(1);
    for (const policy of ["accept", "drop"]) {
      const result = verdict(config([accept], { policy }), tcp("203.0.113.5", 80));
      expect(result).toMatchObject({ verdict: policy, chains: [{ by: "policy", rules: [{ rule: 0, why: "ports" }] }] });
    }
  });

  test("accept ends one chain only: a later base chain, or fail2ban's before it, can still stop the packet", () => {
    const cfg = config([R({ proto: "tcp", ports: [443] })], { later: true });
    const bad = verdict(cfg, tcp("203.0.113.200", 443));
    expect(bad.chains.map((c) => [c.chain, c.verdict])).toEqual([["input", "accept"], ["later", "drop"]]);
    expect(verdict(cfg, tcp("203.0.113.5", 443)).verdict).toBe("accept");
    const kernel = makeKernel(cfg);
    const banned = filterPacket(kernel, tcp("203.0.113.5", 443), 0, { bans: () => "addr-set-sshd" });
    expect(banned.chains.map((c) => c.chain)).toEqual(["f2b"]);
    expect(banned.verdict).toBe("reject");
    const early = verdict(config([], { early: true, policy: "accept" }), tcp("203.0.113.200", 443));
    expect(early.chains.map((c) => c.chain)).toEqual(["prerouting"]);
  });

  test("ct state: new, established after an answer, invalid for a stray FIN, untracked for neighbour discovery; a load keeps connections", () => {
    const kernel = makeKernel(PRESETS.web);
    expect(ctState(kernel, tcp("192.0.2.10", 22))).toBe("new");
    filterPacket(kernel, tcp("192.0.2.10", 22), 0);
    expect(ctState(kernel, tcp("192.0.2.10", 22, "A"))).toBe("established");
    expect(ctState(kernel, tcp("192.0.2.10", 22, "A", 41000))).toBe("new"); // nf_conntrack_tcp_loose
    expect(ctState(kernel, tcp("192.0.2.10", 22, "F", 42000))).toBe("invalid");
    expect(ctState(kernel, { proto: "icmpv6", icmp: "ns", src: "fe80::1", iif: "eth0" })).toBe("untracked");
    loadRules(kernel, PRESETS.nossh, 1);
    expect(filterPacket(kernel, tcp("192.0.2.10", 22, "A"), 2).verdict).toBe("accept");
    expect(filterPacket(kernel, tcp("192.0.2.10", 22, "S", 43000), 2).verdict).toBe("drop");
    // A dropped packet leaves no connection behind.
    expect(ctState(kernel, tcp("192.0.2.10", 22, "A", 43000))).toBe("new");
    expect(kernel.connections.size).toBe(1);
  });

  test("a set with a timeout: stops until exactly the last second, and a second add does not make it longer", () => {
    const kernel = makeKernel(config([R({ src: "temp4", verdict: "drop" })], { policy: "accept" }));
    addTemp(kernel, "203.0.113.5", 0);
    const at = (t) => filterPacket(kernel, tcp("203.0.113.5", 443), t).verdict;
    expect([at(0), at(599.9), at(600), at(700)]).toEqual(["drop", "drop", "accept", "accept"]);
    addTemp(kernel, "203.0.113.5", 700);
    addTemp(kernel, "203.0.113.5", 900);
    expect(tempLeft(kernel, 900)).toEqual([["203.0.113.5", 400]]);
    expect(at(1300)).toBe("accept");
  });

  test("limit: the bucket holds the burst, fills at the rate, and 'over' is the exact opposite", () => {
    const limit = checkLimit({ n: 5, per: "second", burst: 10, over: false, by: "all" });
    for (const over of [false, true]) {
      const kernel = makeKernel(config([R({ limit: { ...limit, over } })]));
      const within = (t) => (filterPacket(kernel, tcp("203.0.113.5", 80, "S", 1000 + Math.random() * 1e4), t).verdict === "accept") !== over;
      expect(Array.from({ length: 30 }, () => within(0)).filter(Boolean).length, `over ${over}`).toBe(10);
      expect(Array.from({ length: 30 }, () => within(1)).filter(Boolean).length).toBe(5);
      expect(Array.from({ length: 30 }, () => within(100)).filter(Boolean).length).toBe(10);
    }
    const bucket = { tokens: 0, last: 5e9 };
    expect(takeToken(bucket, limit, 1e9), "a clock that goes backwards gives nothing").toBe(false);
  });

  test("a limit per address keeps the sources apart; IPv6 sources share a bucket per /64", () => {
    const kernel = makeKernel(config([R({ limit: { n: 1, per: "minute", burst: 2, by: "ip" } }), R({ limit: { n: 1, per: "minute", burst: 2, by: "ip6" } })]));
    const ok = (src, sport) => filterPacket(kernel, tcp(src, 443, "S", sport), 0).verdict === "accept";
    expect([1, 2, 3].map((i) => ok("203.0.113.5", i))).toEqual([true, true, false]);
    expect(ok("203.0.113.6", 1)).toBe(true);
    expect([1, 2, 3].map((i) => ok(`2001:db8:b:1::${i}`, i))).toEqual([true, true, false]);
    expect(ok("2001:db8:b:2::1", 1)).toBe(true);
  });
});

test.describe("rules as text", () => {
  test("ports, parts that make no sense together, and the coded form", () => {
    expect(formatPorts(parsePorts("443, 22 80,8000-8100 8050-8200"))).toBe("22, 80, 443, 8000-8200");
    expect(parsePorts("")).toEqual([]);
    for (const bad of ["0", "65536", "9-1", "ssh", "1,2,3,4,5,6,7,8,9", "-5", "22;80"]) expect(parsePorts(bad), bad).toBeNull();
    expect(R({ proto: "icmp", ports: [22] }).ports).toEqual([]);
    expect(R({ proto: "icmp", icmp: "nd" }).icmp).toBe("any");
    expect(R({ proto: "icmpv6", src: "admin4" }).src).toBe("any");
    expect(R({ verdict: "none", counter: false }).counter).toBe(true);
    for (const id of PRESET_IDS) {
      expect(presetOf({ ...PRESETS[id] })).toBe(id);
      for (const rule of PRESETS[id].rules) expect(decodeRule(encodeRule(rule))).toEqual(rule);
    }
    for (const bad of ["", "0.1.22.0.0.0..0", "0.1.22.0.0.0..0.9", "0.1.022.0.0.0..0.0", "0.3.22.0.0.0..0.0", "0.1.22.0.0.0.u0s5a.0.0", "0.1.22.0.0.0.u99999s5a.0.0", "<b>", "0.1.22.0.0.0..0.0\n"]) expect(decodeRule(bad), bad).toBeNull();
  });
  test("the file replaces only its own table, declares every set it uses and marks the line of every rule", () => {
    for (const id of PRESET_IDS) {
      const text = rulesetText(PRESETS[id]);
      expect(text.startsWith("#!/usr/sbin/nft -f\ntable inet filter\ndelete table inet filter\n")).toBe(true);
      expect(text).not.toContain("flush ruleset");
      for (const [, name] of text.matchAll(/@(\w+)/g)) expect(text, `${id}: ${name}`).toContain(`set ${name} {`);
      const lines = rulesetLines(PRESETS[id]);
      PRESETS[id].rules.forEach((rule, i) => expect(lines.find((l) => l.rule === `input:${i}`).text.trim()).toBe(ruleText(rule, i)));
    }
  });
  test("moving, adding and removing rules", () => {
    const { rules } = PRESETS.web;
    expect(changeRules(rules, "up", 0)).toEqual({ rules: [...rules], focus: 0 });
    expect(changeRules(rules, "down", rules.length - 1).focus).toBe(rules.length - 1);
    const moved = changeRules(rules, "down", 0);
    expect(moved.rules.slice(0, 2)).toEqual([rules[1], rules[0]]);
    expect(moved.focus).toBe(1);
    expect(changeRules(rules, "remove", 2).rules).toEqual(rules.filter((_, i) => i !== 2));
    const added = changeRules(rules, "add", null);
    expect(added.rules.at(-1).verdict).toBe("none"); // the counter stays last
    expect(added.focus).toBe(rules.length - 1);
    let full = [];
    for (let i = 0; i < 40; i += 1) ({ rules: full } = changeRules(full, "add", null));
    expect(full.length).toBe(MAX_RULES);
  });
  test("addresses: networks, groups and what is refused", () => {
    expect(formatNet(parseNet("2001:DB8:0:0:1::1"))).toBe("2001:db8::1:0:0:1");
    expect(net64("2001:db8:b:7::1")).toBe("2001:db8:b:7::/64");
    expect(contains(parseNet("203.0.113.192/27"), addr("203.0.113.223"))).toBe(true);
    expect(contains(parseNet("203.0.113.192/27"), addr("203.0.113.224"))).toBe(false);
    for (const real of ["8.8.8.8", "1.1.1.1", "2606:4700::1", "0.0.0.0/0", "::/0"]) expect(isExample(parseNet(real)), real).toBe(false);
    for (const bad of ["300.1.1.1", "1.2.3", "10.0.0.0/33", "2001:db8::1::2", "a", "10.0.0.1 or 1", "8.8.8.8"]) expect(parseList(bad).ok, bad).toBe(false);
    expect(parseList("192.0.2.1, 10.0.0.0/8\n2001:db8::1").list).toEqual(["192.0.2.1", "10.0.0.0/8", "2001:db8::1"]);
    expect(parseList(Array.from({ length: MAX_LIST + 1 }, (_, i) => `10.0.0.${i}`).join()).ok).toBe(false);
  });
});

test.describe("fail2ban: compared with the real 1.0.2", () => {
  test("every recorded log line gives the same count and the same bans", () => {
    const { cases } = JSON.parse(read("tests/f2b-replay.json"));
    let events = 0;
    let bans = 0;
    for (const c of cases) {
      const jails = Object.fromEntries(JAILS.map((name) => [name, makeJail(name, c.cfg)]));
      c.events.forEach(([t, name, ip], i) => {
        for (const jail of Object.values(jails)) service(jail, t);
        if (addFailure(jails[name], ip, t).ban) bans += 1;
        const ban = jails[name].bans.get(ip);
        expect([jails[name].failures.get(ip)?.n ?? 0, ban ? [ban.start, ban.length, ban.count] : null], `${c.name}, event ${i}`).toEqual(c.seen[i]);
        events += 1;
      });
    }
    expect([cases.length, events, bans]).toEqual([48, 2439, 289]);
  });
  test("the table that its nftables action makes is the recorded one", () => {
    const jail = (name, ips) => ({ name, bans: new Map(ips.map((ip) => [ip, {}])), history: new Map(ips.map((ip) => [ip, 1])) });
    const text = read("tests/f2b-table.txt");
    const ips = (name) => [...text.matchAll(new RegExp(`set addr6?-set-${name} \\{[^}]*?elements = \\{ ([^}]*) \\}`, "g"))].flatMap((m) => m[1].split(",").map((x) => x.trim()));
    const jails = ["sshd", "apache-auth"].map((name) => jail(name, ips(name))).filter((j) => j.bans.size);
    expect(jails.length).toBeGreaterThan(0);
    expect(f2bTable(jails)).toBe(text);
    expect(f2bTable([jail("sshd", [])])).toBe("");
  });
});

test.describe("fail2ban: the limits", () => {
  const jail = (more = {}) => makeJail("sshd", { ...DEFAULTS, increment: false, ignore: ["127.0.0.0/8", "192.0.2.10"], ...more });
  const fail = (j, times, ip = "203.0.113.5") => times.map((t) => (service(j, t), addFailure(j, ip, t)));

  test("the defaults are those of jail.conf: 5 failures in 10 minutes give 10 minutes", () => {
    expect(DEFAULTS).toEqual({ maxretry: 5, findtime: 600, bantime: 600 });
    const j = jail();
    const results = fail(j, [0, 10, 20, 30, 40]);
    expect(results.map((r) => Boolean(r.ban))).toEqual([false, false, false, false, true]);
    expect(isBanned(j, "203.0.113.5")).toBe(true);
    expect(service(j, 640)).toEqual([]); // the very last second
    expect(service(j, 641)).toEqual(["203.0.113.5"]);
    expect(isBanned(j, "203.0.113.5")).toBe(false);
  });
  test("findtime is a rate, not a strict window", () => {
    const every = (gap, n = 60) => fail(jail(), Array.from({ length: n }, (_, i) => i * gap)).some((r) => r.ban);
    expect([every(150), every(170), every(175), every(240)]).toEqual([true, true, false, false]);
    // Three failures in 720 s make 2.5 in 600 s, which Python rounds to 2; the new one makes 3.
    expect(fail(jail(), [0, 300, 600, 720]).map((r) => r.count)).toEqual([1, 2, 3, 3]);
    expect([0.5, 1.5, 2.5, 3.49].map(pyRound)).toEqual([0, 2, 2, 3]); // rounds halves to even, like Python
  });
  test("ignoreip is never counted; bantime.increment doubles and needs fewer failures", () => {
    const j = jail({ increment: true });
    expect(fail(j, [0, 1, 2, 3, 4, 5, 6], "192.0.2.10").every((r) => r.ignored && !r.ban)).toBe(true);
    const lengths = [];
    let t = 0;
    for (let i = 0; i < 4; i += 1) {
      let ban = null;
      while (!ban) ({ ban } = fail(j, [(t += 1)])[0]);
      lengths.push(ban.length);
      t = ban.start + ban.length + 1;
    }
    expect(lengths).toEqual([600, 1200, 2400, 4800]);
  });
  test("jail.local has the settings, and says how the proxy is asked", () => {
    const text = jailLocal({ config: { maxretry: 3, findtime: 3600, bantime: 60, increment: true, ignore: [MONITOR] }, jails: { sshd: true, "apache-auth": false }, edge: true });
    for (const line of ["maxretry = 3", "findtime = 1h", "bantime = 1m", "bantime.increment = true", `ignoreip = 127.0.0.1/8 ::1 ${MONITOR}`, "banaction = nftables", "action = proxy-block"]) expect(text).toContain(`${line}\n`);
    expect(text).toMatch(/\[apache-auth\]\nenabled = false/);
  });
});

test.describe("scenarios", () => {
  test("the same seed gives the same traffic; all addresses are reserved for examples", () => {
    for (const id of SCENARIOS) {
      const a = makeTraffic(id, 7);
      expect(makeTraffic(id, 7)).toEqual(a);
      expect(makeTraffic(id, 8)).not.toEqual(a);
      expect(a.events.every((e, i) => i === 0 || a.events[i - 1].t <= e.t)).toBe(true);
      for (const e of a.events) expect(e.src === "fe80::1" || isExample(parseNet(e.src)), e.src).toBe(true);
    }
    expect(() => makeTraffic("nope", 1)).toThrow(RangeError);
    expect(() => makeTraffic("ssh", 0)).toThrow(RangeError);
  });
  test("in every scenario and rule set the counts agree and nothing is lost", () => {
    for (const id of SCENARIOS) for (const preset of PRESET_IDS) for (const seed of [1, 42]) {
      const s = finished(id, preset, {}, {}, seed);
      const { legit, hostile, spared } = shares(s);
      for (const share of [legit, hostile, spared]) if (share !== null) expect(share >= 0 && share <= 1).toBe(true);
      const friends = s.traffic.events.filter((e) => !["syn", "nd"].includes(e.kind) && !isHostile(e.role) && e.role !== "backup").length;
      expect(s.score.legit, `${id} ${preset}`).toBe(friends);
      expect(isDone(s) && s.records.length <= 60).toBe(true);
      expect(nextPacket(s)).toBeNull();
      for (const r of s.records) expect(r.path.every((x) => STAGES.includes(x)) && r.end !== null).toBe(true);
    }
  });
  test("policy accept serves everybody; forgotten rules shut the right ones out", () => {
    expect(shares(finished("visitors", "open")).legit).toBe(1);
    expect(shares(finished("visitors", "web")).legit).toBe(1);
    expect(shares(finished("ipv6", "nond")).legit).toBe(0);
    expect(shares(finished("ipv6", "web")).legit).toBe(1);
    expect(shares(finished("visitors", "nossh")).legit).toBe(1);
    // Without an SSH rule the admin's session cannot open, though the visitors are served.
    expect(shares(finished("admin", "nossh")).legit).toBeLessThan(0.5);
  });
  test("SSH guessing: the fast one is banned and comes back after the ban, the slow one only with a longer findtime", () => {
    const s = finished("ssh");
    expect(s.facts.has(`ban:${GUESSER}`) && s.facts.has("returned")).toBe(true);
    expect(s.facts.has(`ban:${SLOW}`)).toBe(false);
    expect(s.facts.has(`ban:${ADMIN4}`)).toBe(false);
    expect(finished("ssh", "web", { findtime: 3600 }).facts.has(`ban:${SLOW}`)).toBe(true);
    expect(finished("ssh", "web", { sshd: false }).marks.bans).toEqual([]);
    expect(shares(finished("ssh", "adminssh"))).toMatchObject({ legit: 1, hostile: 1 });
  });
  test("a flood from one address is stopped per address; one from many is not", () => {
    const one = finished("flood", "persource");
    expect(shares(one).legit).toBe(1);
    expect(shares(one).hostile).toBeGreaterThan(0.8);
    expect(shares(one).spared).toBeGreaterThan(0.7);
    expect(shares(finished("flood", "web")).legit).toBeLessThan(0.8); // Apache is full
    expect(shares(finished("dflood", "persource")).hostile).toBeLessThan(0.05);
    expect(shares(finished("dflood", "global")).legit).toBeLessThan(0.8); // one limit for all hits friends too
    expect(one.marks.bans).toEqual([]); // ordinary requests match no filter
    expect(CAPACITY).toBeGreaterThan(0);
  });
  test("behind a proxy: the ban hits everyone, then nobody, and works only at the proxy", () => {
    const naive = finished("proxy");
    expect(naive.facts.has(`ban:${PROXY}`)).toBe(true);
    expect(shares(naive).legit).toBeLessThan(0.5);
    const real = finished("proxy", "web", {}, { remoteip: true });
    expect(real.facts.has(`ban:${CLIENT_BAD}`)).toBe(true);
    expect(shares(real)).toMatchObject({ legit: 1, hostile: 0 }); // nftables never sees that address
    const edge = finished("proxy", "web", { edge: true }, { remoteip: true });
    expect(edge.facts.has("edge") && !edge.facts.has(`ban:${PROXY}`)).toBe(true);
    expect(shares(edge).legit).toBe(1);
    expect(shares(edge).hostile).toBeGreaterThan(0.5);
    expect(localJails(edge).map((j) => j.name)).toEqual(["sshd"]);
  });
  test("friendly fire: the admin's own session is cut by a ban, monitoring too, and ignoreip helps", () => {
    expect(shares(finished("admin")).legit).toBeLessThan(0.7);
    expect(shares(finished("admin", "web", { ignore: ["admin"] })).legit).toBe(1);
    expect(shares(finished("monitor")).legit).toBeLessThan(1);
    expect(shares(finished("monitor", "web", { ignore: ["monitor"] })).legit).toBe(1);
  });
  test("blocking one address for ten minutes, and settings changed on the way", () => {
    const s = sim("flood", config([R({ src: "temp4", verdict: "drop" }), ...PRESETS.web.rules]));
    let r = nextPacket(s);
    while (r.event.src !== FLOODER) r = nextPacket(s);
    blockForNow(s, FLOODER);
    runToEnd(s);
    expect(shares(s).hostile).toBeGreaterThan(0.95);
    expect(shares(s).legit).toBe(1);
    const m = sim("ssh");
    expect(m.mixed).toBe(false);
    setRules(m, PRESETS.open);
    expect(m.mixed).toBe(false); // nothing was sent yet
    nextPacket(m);
    setRules(m, PRESETS.web);
    expect(m.mixed).toBe(true);
    for (let i = 0; i < 24; i += 1) nextPacket(m);
    expect(isBanned(m.jails.sshd, GUESSER)).toBe(true);
    setF2b(m, { ...DEFAULT_F2B, sshd: false });
    expect(isBanned(m.jails.sshd, GUESSER)).toBe(false);
  });
  test("log lines look like the real ones, and carry the address that the program knows", () => {
    const logs = (s) => {
      const out = [];
      for (let r = nextPacket(s); r; r = nextPacket(s)) out.push(...r.logs);
      return out;
    };
    const ssh = logs(sim("ssh")).filter((l) => l.file === "journal").map((l) => l.text);
    expect(ssh.some((x) => /^Jan 12 \d\d:\d\d:\d\d srv sshd\[\d+\]: Failed password for root from 203\.0\.113\.200 port \d+ ssh2$/.test(x))).toBe(true);
    const web = (web_) => logs(sim("proxy", "web", { apache: false }, web_)).filter((l) => l.file === "error.log").map((l) => l.text);
    expect(web({})[0]).toMatch(/\[authz_core:error\] \[pid \d+:tid \d+\] \[client 192\.0\.2\.80:\d+\] AH01630: client denied by server configuration: \/var\/www\/html\//);
    expect(web({ remoteip: true })[0]).toContain("[client 203.0.113.66:0] AH01630"); // mod_remoteip leaves no port
    expect(logs(sim("scan", "web", {}, { deny: false })).some((l) => l.file === "error.log")).toBe(false); // a 404 is only in access.log
  });
  test("the trace, the marks and the timeline tell what happened", () => {
    const s = sim("scan", "twochains");
    const t = UI.en;
    let stopped = null;
    for (let r = nextPacket(s); r; r = nextPacket(s)) {
      expect(headText(r, t)).not.toMatch(/undefined|\{|NaN/);
      if (r.stop === "later") stopped ??= r;
    }
    expect(hitLines(stopped)).toEqual(new Set([`input:7`, "later:0"]));
    expect(marksOf(stopped).at(-1)).toEqual(["later", "stop"]);
    const g = finished("ssh");
    const rows = timelineRows(g.marks);
    expect(rows.map((r) => r.ip)).toEqual([GUESSER, SLOW, ADMIN4]);
    expect(rows[0].bans.length).toBeGreaterThan(1);
    expect(eventTexts(g.marks, t).length).toBe(6);
    for (const lang of UI_LANGS) expect(summaryText(g, lang, UI[lang])).not.toMatch(/undefined|\{|NaN/);
  });
});

test.describe("the lab", () => {
  const after = (file, ...actions) => {
    const lab = makeLab(file);
    for (const a of actions) act(lab, a);
    return lab;
  };
  const last = (lab) => lab.log.at(-1).result;

  test("without the SSH rule the open session lives and a new login fails; the timer brings the old rules back", () => {
    const lab = after("nossh", "backup", "arm", "load");
    expect([last(lab), canType(lab)]).toEqual(["loadOk", true]);
    act(lab, "test");
    expect([last(lab), canType(lab), isLockedOut(lab)]).toEqual(["loginFails", true, false]);
    act(lab, "wait");
    expect([last(lab), lab.loaded]).toEqual(["rolledBack", "old"]);
    act(lab, "test");
    expect(last(lab)).toBe("loginOk");
    expect(solvedBy({ sim: sim("visitors"), config: PRESETS.web, lab })).toEqual(["rollback"]);
  });
  test("without 'established' the session dies too, and without a timer nobody helps", () => {
    const cut = after("noest", "load");
    expect([last(cut), canType(cut)]).toEqual(["loadCutForGood", false]);
    for (const a of ["check", "cancel", "save"]) expect((act(cut, a), last(cut))).toBe("noSession");
    act(cut, "test");
    act(cut, "wait");
    expect([last(cut), isLockedOut(cut)]).toEqual(["waitedLocked", true]);
    const saved = after("noest", "backup", "arm", "load");
    expect(last(saved)).toBe("loadCut");
    act(saved, "wait");
    expect(canType(saved)).toBe(true);
  });
  test("a file with an error changes nothing; the safe order is only safe in full", () => {
    const typo = after("typo", "check", "load");
    expect(typo.log.map((e) => e.result)).toEqual(["checkBad", "loadBad"]);
    expect(typo.loaded).toBe("old");
    expect(TYPO_OUTPUT).toContain(":26:");
    expect(fileText("typo").split("\n")[25]).toContain("dprot");
    const good = after("good", ...SAFE_ORDER);
    expect([last(good), good.facts.has("safe")]).toEqual(["saveSafe", true]);
    for (const skip of SAFE_ORDER.slice(0, -1)) {
      const lab = after("good", ...SAFE_ORDER.filter((a) => a !== skip));
      expect(lab.facts.has("safe"), `without ${skip}`).toBe(false);
    }
    expect(last(after("good", "arm"))).toBe("armNoFile");
    expect(last(after("nossh", "load", "backup"))).toBe("backupLate");
    const switched = after("nossh", "check");
    chooseFile(switched, "good");
    for (const a of SAFE_ORDER.slice(1)) act(switched, a);
    expect(switched.facts.has("safe"), "the other file was checked").toBe(false);
  });
  test("the commands check, save, load and restore only this table", () => {
    expect(COMMANDS.check).toBe("nft -c -f /root/new.nft");
    expect(COMMANDS.backup).toContain("delete table inet filter");
    expect(COMMANDS.arm).toContain(`--on-active=${TIMER_SECONDS / 60}min`);
    expect(COMMANDS.arm).toContain("AccuracySec=1s");
    expect(Object.values(COMMANDS).join()).not.toContain("flush ruleset");
  });
});

test.describe("missions", () => {
  const lab = makeLab();
  const solvedAfter = (scenario, cfg, f2b, web) => {
    const c = typeof cfg === "string" ? PRESETS[cfg] : cfg;
    return solvedBy({ sim: finished(scenario, c, f2b, web), config: c, lab });
  };
  test("each can be solved, and is not solved by what its button opens (except by just sending)", () => {
    const ways = {
      welcome: ["visitors", "web"], ban: ["ssh", "web"], return: ["ssh", "web"], slow: ["ssh", "web", { maxretry: 2 }], neighbour: ["ipv6", "web"], flood: ["flood", "persource"],
      crowd: ["dflood", "persource"], proxy: ["proxy", "web", { edge: true }, { remoteip: true }], self: ["admin", "web", { ignore: ["admin"] }], monitor: ["monitor", "web", { ignore: ["monitor"] }], chains: ["scan", "twochains"],
    };
    for (const [id, way] of Object.entries(ways)) expect(solvedAfter(...way), id).toContain(id);
    const easy = ["ban", "return", "crowd", "chains"]; // "send the traffic and look"
    for (const m of MISSIONS.filter((x) => x.go !== "lab")) expect(solvedAfter(m.go.scenario, m.go.preset).includes(m.id), m.id).toBe(easy.includes(m.id));
    expect([...Object.keys(ways), "rollback", "safe"].sort()).toEqual([...MISSION_IDS].sort());
    expect(MISSIONS.length).toBeGreaterThanOrEqual(8);
  });
  test("nothing is solved before the traffic, after half a run or after a change of settings on the way", () => {
    const s = sim("visitors");
    const context = { sim: s, config: PRESETS.web, lab };
    expect(solvedBy(context)).toEqual([]);
    nextPacket(s);
    expect(solvedBy(context)).toEqual([]);
    setRules(s, PRESETS.open);
    runToEnd(s);
    expect(shares(s).legit).toBe(1);
    expect(solvedBy(context)).toEqual([]);
  });
});

test.describe("the address, storage and the clock with hostile input", () => {
  test("every state survives the address", () => {
    expect(formatHash(defaultState())).toBe("");
    const own = config([R({ src: "temp4", verdict: "drop" }), R({ proto: "tcp", ports: [22, [8000, 8100]], ct: "new", limit: { n: 3, per: "minute", burst: 7, over: true, by: "ip" }, counter: true, verdict: "reject" })], { policy: "accept", early: true, later: true, admin: ["10.0.0.0/8"], block: [] });
    const states = [
      { ...defaultState(), scenario: "proxy", seed: 999, f2b: { ...DEFAULT_F2B, maxretry: 20, findtime: 60, bantime: 43200, sshd: false, increment: true, edge: true, ignore: ["admin", "proxy"] }, web: { deny: false, remoteip: true } },
      { ...defaultState(), config: own },
      { ...defaultState(), config: config([], { admin: [], block: [] }) },
      ...PRESET_IDS.map((id) => ({ ...defaultState(), config: PRESETS[id] })),
    ];
    for (const state of states) {
      const hash = formatHash(state);
      expect(hash.length).toBeLessThan(MAX_HASH);
      if (hash) expect(parseHash(hash), hash).toEqual({ state, invalid: [], plain: false });
    }
    // The longest rule set there can be still fits.
    const long = { ...defaultState(), config: config(Array.from({ length: MAX_RULES }, () => R({ proto: "tcp", ports: [[11111, 11112], [22222, 22223], [33333, 33334], [44444, 44445]], src: "admin4", ct: "new", limit: { n: 10000, per: "minute", burst: 10000, over: true, by: "ip" }, counter: true, verdict: "reject" }))) };
    expect(parseHash(formatHash(long)).state).toEqual(long);
  });
  test("bad parts are ignored one by one and reported; half a rule set is none", () => {
    expect(parseHash("#quiz")).toEqual({ state: null, invalid: [], plain: true });
    for (const s of ["", "nope", "__proto__", "constructor", "<img src=x>"]) expect(parseHash(`#s=${encodeURIComponent(s)}`)).toMatchObject({ state: null, invalid: ["s"] });
    const r = parseHash("#s=ssh&n=1000&f=0.600.600.1100&ig=toString&w=2&x1<b>=1&d=d&r=0.1.22.0.0.0..0.0,bad");
    expect(r.state).toEqual(defaultState());
    expect(r.invalid).toEqual(["x1?b?", "n", "r", "f", "ig", "w"]);
    expect(parseHash("#s=ssh&d=d&a=8.8.8.8").invalid).toEqual(["a"]);
    expect(parseHash("#s=ssh&d=d&a=192.0.2.1,constructor&r=").state.config).toEqual(PRESETS.web);
    expect(parseHash(`#s=ssh&d=d&r=${Array(25).fill("0.0..0.0.0..0.0").join(",")}`).invalid).toEqual(["r"]);
    expect(parseHash(`#s=ssh&${"a".repeat(MAX_HASH)}`).state).toBeNull();
    for (const x of [null, undefined, 5, {}]) expect(parseHash(x).plain).toBe(true);
    expect([plainTarget("#quiz"), plainTarget("#<b>"), plainTarget("#s=1"), plainTarget(null)]).toEqual(["quiz", null, null, null]);
  });
  test("stored progress", () => {
    expect(parseProgress(null).status).toBe("none");
    const ok = { answers: { q1: 1, q2: 0 }, solved: ["ban"], steps: ["keys"] };
    expect(parseProgress(formatProgress(ok))).toEqual({ status: "ok", progress: ok });
    expect(parseProgress('{"v":1,"answers":{"q1":9,"q2":"1","zz":1},"solved":["ban","nope",3],"steps":["__proto__"]}').progress).toEqual({ answers: {}, solved: ["ban"], steps: [] });
    for (const bad of ["", "{", "null", "[]", "5", '{"v":2}', '{"v":1,"answers":[],"solved":[],"steps":[]}', '{"v":1,"answers":{},"solved":[]}', "x".repeat(9000), 7]) expect(parseProgress(bad), String(bad).slice(0, 20)).toEqual({ status: "corrupt", progress: emptyProgress() });
    expect(score({ q1: 1, q3: 1 })).toEqual({ answered: 2, correct: 1, total: 10 });
    for (const key of Object.values(KEYS)) expect(key.startsWith(`${NS}.`)).toBe(true);
    expect([parseFlag("1", false), parseFlag("x", true), formatFlag(false)]).toEqual([true, true, "0"]);
  });
  test("the clock sends an even stream, whatever the frames are like", () => {
    for (const speed of SPEEDS) for (const dt of [4, 16.7, 60, 199]) {
      let rest = 0;
      let count = 0;
      let time = 0;
      while (time < 20_000) {
        const r = advance(rest, dt, speed);
        ({ rest } = r);
        count += r.count;
        time += dt;
      }
      expect(Math.abs(count - (time / INTERVAL_MS) * speed), `${speed}x at ${dt} ms`).toBeLessThanOrEqual(1);
    }
    expect(advance(0, 1e9, 20).count).toBeLessThanOrEqual(MAX_PER_FRAME);
    expect(advance(0, 1e9, 1).rest).toBeCloseTo(FRAME_CAP_MS);
    for (const bad of [NaN, -5, "5", null, Infinity]) expect(advance(0, bad, 1)).toEqual({ count: 0, rest: 0 });
    expect(() => advance(0, 1, 3)).toThrow(RangeError);
    expect([parseSpeed("20"), parseSpeed("20.0"), parseSpeed(null), parseSpeed(1)]).toEqual([20, null, null, null]);
    for (const speed of SPEEDS) expect(travelTime(speed)).toBeGreaterThan(200);
  });
  test("numbers and times as text", () => {
    expect([clock(0), clock(61.9), clock(86400), clock(NaN)]).toEqual(["03:14:00", "03:15:01", "03:14:00", "03:14:00"]);
    expect([percent(1, "en"), percent(0.999, "en"), percent(0.5, "sv"), percent(null, "en")]).toEqual(["100%", "99%", "50\u00a0%", "–"]);
    expect(fill("{a} {b}", { a: "{b}" })).toBe("{b} {b}");
  });
});

test.describe("texts and code", () => {
  const paths = (value, at = "") => (value !== null && typeof value === "object" ? Object.entries(value).flatMap(([k, v]) => paths(v, `${at}.${k}`)) : [[at, value]]);
  test("Swedish and English have the same keys, the same places to fill in, and no empty text", () => {
    const [en, sv] = [paths(UI.en), paths(UI.sv)];
    expect(sv.map(([k]) => k)).toEqual(en.map(([k]) => k));
    const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
    en.forEach(([k, text], i) => {
      expect(text.trim() && sv[i][1].trim(), k).toBeTruthy();
      expect(holes(sv[i][1]), k).toEqual(holes(text));
    });
    const html = read("index.html");
    for (const [, key] of html.matchAll(/data-i18n(?:-label)?="(\w+)"/g)) expect(typeof UI.en[key], key).toBe("string");
  });
  test("every id that the model can return has words", () => {
    for (const t of Object.values(UI)) {
      expect(Object.keys(t.scenarios)).toEqual([...SCENARIOS]);
      expect(Object.keys(t.presets)).toEqual([...PRESET_IDS]);
      expect(Object.keys(t.missions)).toEqual([...MISSION_IDS]);
      expect(Object.keys(t.stageText)).toEqual([...STAGES]);
      expect(Object.keys(t.stageNames)).toEqual([...STAGES]);
      for (const id of SCENARIOS) for (const e of makeTraffic(id, 3).events) expect(t.roles[e.role], e.role).toBeTruthy();
    }
    for (const [, result] of read("lab.js").matchAll(/note\(lab, [\w"]+, "(\w+)"/g)) expect(UI.en.lab[result], result).toBeTruthy();
    for (const [, end] of read("sim.js").matchAll(/(?:return|record\.end =|stopAt\("\w+",) "(\w+)"/g)) expect(UI.en.ends[end], end).toBeTruthy();
  });
  test("quiz, glossary, checklist and sources are complete", () => {
    expect(QUESTIONS.length).toBe(10);
    for (const q of QUESTIONS) {
      expect(q.en.options.length).toBe(q.sv.options.length);
      expect(q.answer).toBeLessThan(q.en.options.length);
      expect(SOURCE_IDS).toContain(q.src);
    }
    expect(new Set(QUESTIONS.map((q) => q.answer)).size).toBe(3);
    expect(TERMS.length).toBeGreaterThanOrEqual(25);
    expect(new Set(TERMS.map((x) => x.id)).size).toBe(TERMS.length);
    expect(searchTerms("CONNTRACK", "en").length).toBeGreaterThan(0);
    expect(searchTerms("zzzz", "sv")).toEqual([]);
    expect(STEPS.length).toBeGreaterThanOrEqual(8);
    for (const s of STEPS) for (const id of s.src) expect(SOURCE_IDS, s.id).toContain(id);
    expect(new Set(STEP_IDS).size).toBe(STEPS.length);
    for (const s of SOURCES) {
      expect(isSafeUrl(s.url), s.url).toBe(true);
      expect(UI.en.how[s.how] && UI.sv.how[s.how]).toBeTruthy();
    }
    for (const bad of ["javascript:alert(1)", "http://example.org", "https://a:b@example.org", "x"]) expect(isSafeUrl(bad)).toBe(false);
  });
  test("every address written on the page is reserved for examples, private or the machine itself", () => {
    const files = [...assetFiles(), "index.html"];
    for (const file of files) {
      const text = read(file);
      for (const [ip] of text.matchAll(/(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/g)) expect(ip.startsWith("127.") || isExample(parseNet(ip)), `${file}: ${ip}`).toBe(true);
      for (const [ip] of text.matchAll(/\b2[0-9a-f]{3}:[0-9a-f:]+/g)) expect(ip.startsWith("2001:db8:"), `${file}: ${ip}`).toBe(true);
    }
  });
  test("one version token everywhere, and the code keeps to the rules of the content policy", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(20);
    expect(refs.filter((r) => r.token !== token), "run: node sites/server-defense/tests/version.mjs --write").toEqual([]);
    for (const file of assetFiles().filter((n) => n.endsWith(".js"))) {
      const code = read(file);
      expect(code, file).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\.style\b|fetch\(|XMLHttpRequest|WebSocket/);
    }
    const html = read("index.html");
    expect(html).toContain("default-src 'self'");
    expect(html).not.toMatch(/\sstyle=|<style|\son\w+=/);
  });
  test("the browser's language is used until one is chosen", () => {
    expect(pickUiLang(null, ["fr", "sv-FI"])).toBe("sv");
    expect(pickUiLang("en", ["sv"])).toBe("en");
    expect(pickUiLang("xx", null)).toBe("en");
  });
});
