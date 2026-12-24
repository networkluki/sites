// Node-only tests of the pure modules. What the page says about a file is compared with what nft said
// (nft-check.json), and its verdicts with the trace of real packets in two kernels (kernel-traces.json).
// Then: never a guess, hostile input, the review, the missions, storage, links and the texts.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { format6, formatAddress, parse4, parse6, parseAddress } from "../addr.js";
import { SEVERITIES, analyse, deadRules } from "../analysis.js";
import { compareRules, difference, groups, interesting } from "../compare.js";
import { compile } from "../compile.js";
import { LIMITS, MAX_STEPS, evaluate, passes } from "../engine.js";
import { DEFAULT_EXAMPLE, EXAMPLE_IDS, exampleOf, exampleText } from "../examples.js";
import { errorText, findingText, reasonText } from "../explain.js";
import { ODD_PORT, PROBE_DEFAULTS, openPorts, wideOpen } from "../exposure.js";
import { FIXES } from "../fixes.js";
import { fill, hiddenLines, visible } from "../format.js";
import { TERMS, searchTerms } from "../glossary.js";
import { UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { MAX_INPUT, tokenize } from "../lexer.js";
import { login, whoIs } from "../login.js";
import { ERRORS, FINDINGS, REASONS } from "../messages.js";
import { MISSIONS, MISSION_IDS, solvedBy } from "../missions.js";
import { CT_CHOICES, PATHS, describePacket, makePacket, packetKey, stateOf } from "../packet.js";
import { PACKETS, PACKET_IDS, STANDARD, replyTo } from "../packets.js";
import { MAX_ELEMENTS, MAX_ERRORS, MAX_RULES } from "../parser.js";
import { QUESTIONS } from "../quiz.js";
import { SCRIPT_KEYS, cksum, rollout, textNumber, tryScript } from "../rollout.js";
import { SOURCES, isSafeUrl } from "../sources.js";
import { KEYS, NS, formatOwn, formatProgress, parseOwn, parseProgress, readSettings, score } from "../storage.js";
import { MAX_IMPORT, MAX_TESTS, exportTests, importTests, judge, readTest, runTests, tally } from "../suite.js";
import { ROWS } from "../text.js";
import { decider, lineMarks, traceGroups, verdictText } from "../trace.js";
import { MAX_HASH, defaultState, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { FILES, FIX_SETTINGS, STATEMENTS, fixText, siteTexts, solve, statementText } from "./cases.mjs";
import { missing, startServer } from "./server.mjs";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const json = (name) => JSON.parse(read(`tests/${name}`));
const packetOf = (input) => {
  const { packet, errors } = makePacket(input);
  expect(errors, JSON.stringify(input)).toEqual([]);
  return packet;
};
const input = (rules, { policy = "drop", fam = "inet", hook = "input", priority = "0", more = "" } = {}) => `table ${fam} t {\n${more}\tchain c {\n\t\ttype filter hook ${hook} priority ${priority}; policy ${policy};\n\t\t${rules}\n\t}\n}\n`;
const verdict = (text, packet, options) => evaluate(typeof text === "string" ? compile(text) : text, packetOf(packet), options).verdict;
/** Seeded random numbers, so that a failure can be repeated. */
function random(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, below: (n) => Math.floor(next() * n), pick: (list) => list[Math.floor(next() * list.length)] };
}
const THERE = ["lo", "eth0", "eth1", "wan", "lan", "wg0", "docker0"]; // the interfaces when nft was asked
const { groups: CHECKED, nft: NFT } = json("nft-check.json");

test.describe("reading files: compared with nft", () => {
  test("no file that nft loads is called wrong, and none that nft refuses is called right", () => {
    let n = 0;
    const partial = { accepted: 0, refused: 0 };
    for (const [name, group] of Object.entries(CHECKED)) {
      for (const [what, list] of Object.entries(group)) {
        for (const text of list) {
          const model = compile(text);
          n += 1;
          if (model.status === "partial") partial[what] += 1;
          if (what === "accepted") expect(model.status, `${name}: nft ${NFT} loads this, the page finds ${JSON.stringify(model.errors[0])}\n${text}`).not.toBe("error");
          // The page says by name what must already be on the server: tables, and interfaces for iif and oif. And it
          // forgives a missing line break at the very end: it says so in the first step, and adds it when it copies.
          else if (text.endsWith("\n") && !model.needs.length && [...model.interfaces.keys()].every((n) => THERE.includes(n))) expect(model.status, `${name}: nft ${NFT} refuses this\n${text}`).not.toBe("ok");
          for (const e of model.errors) {
            const lines = text.split("\n");
            expect(e.line, text).toBeGreaterThanOrEqual(1);
            expect(e.line, text).toBeLessThanOrEqual(lines.length + 1);
            expect(e.col, text).toBeGreaterThanOrEqual(1);
          }
        }
      }
    }
    expect(n).toBeGreaterThan(4500);
    // "Not understood" is honest, but it must stay the exception.
    expect(partial.accepted / Object.values(CHECKED).reduce((sum, g) => sum + g.accepted.length, 0)).toBeLessThan(0.25);
  });

  test("statements that nft takes are not called wrong, and glued words are read as nft reads them", () => {
    for (const [what, list] of Object.entries(STATEMENTS)) {
      for (const line of list) {
        const text = statementText(line);
        expect(CHECKED.order[what], `${line}: run tests/regenerate.py`).toContain(text);
        if (what === "accepted") expect(compile(text).errors, line).toEqual([]);
        else expect(compile(text).status, line).toBe("error");
      }
    }
  });

  test("maps to objects, an element for everything else, and tables put to sleep or woken: never called an error", () => {
    const { accepted, refused } = CHECKED.site;
    for (const [name, text] of Object.entries(FILES)) {
      expect([...accepted, ...refused], `${name}: run tests/regenerate.py`).toContain(text);
      expect(compile(text).errors, name).toEqual([]);
    }
    expect(["asleep", "woken", "wokenByRule", "stillAsleep", "putToSleep", "everythingElse", "everythingElseAccept"].map((name) => compile(FILES[name]).status)).toEqual(Array(7).fill("ok"));
    const web = { ...PACKETS.https, dport: 80 };
    expect(["asleep", "woken", "wokenByRule", "stillAsleep", "putToSleep"].map((name) => verdict(FILES[name], web))).toEqual(["accept", "drop", "drop", "accept", "accept"]);
    // The kernel does not take every such file: the page does not promise that it loads.
    const twice = compile(`${FILES.woken}${FILES.asleep.replace("flush ruleset\n", "").replace(/\tchain[^]*?\n\t\}\n/, "")}`);
    expect(twice.status).toBe("partial");
    expect(twice.notes.map((n) => n.reason)).toContain("dormantTurn");
  });

  test("a name that an included file, or the server, may define is not called an error", () => {
    const body = (text) => `\tchain c {\n\t\ttype filter hook input priority 0;\n\t\t${text}\n\t}\n`;
    const uses = { "tcp dport $SSH accept": "variable", "ip saddr @banned drop": "noSet", "jump extra": "noChain", "counter name hits": "noObject" };
    for (const [text, code] of Object.entries(uses)) {
      const alone = `flush ruleset\ntable inet t {\n${body(text)}}\n`;
      expect(compile(alone).errors, text).toMatchObject([{ code, line: 5 }]);
      expect(compile(`include "/etc/names.nft"\n${alone}`).status, text).toBe("partial");
      const after = compile(alone.replace("table inet", 'include "/etc/names.nft"\ntable inet'));
      expect([after.status, after.errors], text).toEqual(["partial", []]);
      // After the rule it is too late, except inside the same table.
      expect(compile(`${alone}include "/etc/names.nft"\n`).errors.map((e) => e.code), text).toEqual([code]);
      const inside = compile(`flush ruleset\ntable inet t {\n${body(text)}\tinclude "/etc/names.nft"\n}\n`);
      expect(inside.errors.map((e) => e.code), text).toEqual(code === "variable" ? [code] : []);
      // Without a flush the table may exist on the server, with more in it than the text shows.
      if (code !== "variable") expect(compile(alone.replace("flush ruleset\n", "")).status, text).toBe("partial");
    }
    // A name that only a later block defines: every nft that was tried refuses it.
    expect(compile(`flush ruleset\ntable inet t {\n${body("jump x")}}\ntable inet t {\n\tchain x {\n\t}\n}\n`).errors).toMatchObject([{ code: "noChain", line: 5 }]);
    expect(compile(`flush ruleset\ntable inet t {\n${body("jump x")}\tchain x {\n\t}\n}\n`).errors).toEqual([]);
  });

  test("variables that double at every level, and long lists, are cut off in time", () => {
    const levels = (n) => `define a0 = { 1, 2 }\n${Array.from({ length: n }, (_, i) => `define a${i + 1} = { $a${i}, $a${i} }`).join("\n")}\n${input(`tcp dport $a${n} accept`)}`;
    for (const n of [18, 26, 60, 400]) {
      const start = performance.now();
      const model = compile(levels(n));
      const { findings } = analyse(model, {});
      expect(performance.now() - start, String(n)).toBeLessThan(3000);
      expect([model.errors, model.taint.map((x) => x.reason)], String(n)).toEqual([[], [expect.stringMatching(/^too(ManyElements|Deep)$/)]]);
      expect(findings[0].code, String(n)).toBe("partialSsh");
    }
    expect(compile(levels(4)).errors).toEqual([]);
    // A real block list: thousands of addresses and hundreds of rules.
    const list = Array.from({ length: 9000 }, (_, i) => `10.${i >> 8}.${i & 255}.7`).join(", ");
    const big = compile(`flush ruleset\n${input(`ip saddr @blocked drop\n${Array.from({ length: 1500 }, (_, i) => `tcp dport ${i + 1000} accept`).join("\n")}`, { more: `\tset blocked {\n\t\ttype ipv4_addr\n\t\telements = { ${list} }\n\t}\n` })}`);
    expect(big.status).toBe("ok");
    const start = performance.now();
    analyse(big, {});
    expect(performance.now() - start).toBeLessThan(8000);
  });

  test("the examples and every suggested line are in the files that nft has loaded", () => {
    const loaded = new Set(CHECKED.site.accepted);
    const refused = new Set(CHECKED.site.refused);
    expect(siteTexts().every((text) => loaded.has(text) || refused.has(text)), "run tests/regenerate.py").toBe(true);
    for (const id of EXAMPLE_IDS) for (const lang of UI_LANGS) expect((id === "broken" ? refused : loaded).has(exampleText(id, lang)), `${id} ${lang}`).toBe(true);
    for (const id of Object.keys(FIXES)) for (const settings of FIX_SETTINGS) expect(loaded.has(fixText(id, settings)), `${id}: run tests/regenerate.py`).toBe(true);
  });

  test("the examples pass nft -c here too (where nft can be run in its own namespace)", () => {
    const run = (text) => execFileSync("unshare", ["-rn", "sh", "-c", "cat | nft -c -f -"], { input: text, stdio: ["pipe", "pipe", "pipe"], timeout: 10_000 });
    let usable = true;
    try {
      run("table inet x\n");
    } catch {
      usable = false;
    }
    test.skip(!usable, "nft or a network namespace is not available here");
    for (const id of EXAMPLE_IDS) {
      if (id === "broken") expect(() => run(exampleText(id, "en"))).toThrow(/Error/);
      else for (const lang of UI_LANGS) run(exampleText(id, lang));
    }
  });
});

test.describe("verdicts: compared with real packets in the kernel", () => {
  const { cases, keys, kernels } = json("kernel-traces.json");
  const unpack = (list) => Object.fromEntries(keys.map((k, i) => [k, list[i]]).filter(([, v]) => v !== null && v !== undefined));

  test("the same verdict, the same rules, and unknown only where the kernel's answer is among the possible ones", () => {
    const seen = { packets: 0, unknown: 0, rules: 0, six: 0, pass: 0, block: 0 };
    for (const c of cases) {
      const model = compile(c.text);
      expect(model.status, c.text).not.toBe("error");
      for (const [list, end, rules] of c.packets) {
        const packet = packetOf(unpack(list));
        const result = evaluate(model, packet, c.limits ? { limits: c.limits } : {});
        const where = `Linux ${c.kernel}, ${JSON.stringify(unpack(list))}\n${c.text}`;
        seen.packets += 1;
        seen[end] += 1;
        if (packet.fam === 6) seen.six += 1;
        if (result.verdict === "unknown") {
          seen.unknown += 1;
          expect(result.possible.map(passes), where).toContain(end);
        } else expect(passes(result.verdict), where).toBe(end);
        // Where order or a part of the file is not known, the rules cannot be compared one by one.
        if (model.taint.length || result.lost || result.unsure.some((u) => u.reason === "order")) continue;
        const key = (rule) => `${rule.chain.table.name} ${rule.chain.name} ${rule.chain.rules.indexOf(rule)}`;
        const events = result.events.filter((e) => e.t === "rule" && e.r !== "no");
        const possible = new Set(events.map((e) => key(e.rule)));
        for (const rule of rules) expect(possible.has(rule), `the kernel matched ${rule}. ${where}`).toBe(true);
        for (const e of events) if (e.r === "yes" && !e.cond) expect(rules.includes(key(e.rule)), `the page matched ${key(e.rule)}. ${where}`).toBe(true);
        seen.rules += rules.length;
      }
    }
    expect(kernels.length).toBe(2);
    expect(seen.packets).toBeGreaterThan(2500);
    expect(seen.six).toBeGreaterThan(800);
    expect(seen.rules).toBeGreaterThan(1200);
    expect(Math.min(seen.pass, seen.block)).toBeGreaterThan(500);
    expect(seen.unknown / seen.packets).toBeLessThan(0.08);
  });

  test("a rule that is said never to do anything matched no packet in the kernel", () => {
    let dead = 0;
    for (const c of cases) {
      const model = compile(c.text);
      if (model.taint.length) continue;
      const names = new Set(deadRules(model).dead.map(({ rule }) => `${rule.chain.table.name} ${rule.chain.name} ${rule.chain.rules.indexOf(rule)}`));
      dead += names.size;
      for (const [list, , rules] of c.packets) for (const rule of rules) expect(names.has(rule), `${rule} matched ${JSON.stringify(unpack(list))}\n${c.text}`).toBe(false);
    }
    expect(dead).toBeGreaterThan(200);
  });

  test("where the page gives up on a complicated file, it says so and calls no living rule dead", () => {
    const rules = Array.from({ length: 1500 }, (_, i) => `ip saddr 10.${i >> 8}.${i & 255}.0/24 tcp dport ${1000 + i} drop`);
    const model = compile(input([...rules, "tcp dport 443 accept"].join("\n")));
    const { dead, tired } = deadRules(model);
    expect(tired).toBe(true);
    expect(dead.map((d) => d.rule.text)).toEqual([]);
  });

  test("a dead rule can be taken away without any packet noticing", () => {
    let tried = 0;
    for (const c of cases.slice(0, 80)) {
      const model = compile(c.text);
      if (model.taint.length) continue;
      const lines = c.text.split("\n");
      const { dead } = deadRules(model);
      if (!dead.length) continue;
      for (const { rule } of dead) for (let n = rule.line; n <= rule.endLine; n += 1) lines[n - 1] = "";
      const without = compile(lines.join("\n"));
      if (without.status === "error") continue;
      for (const [list] of c.packets) {
        const p = packetOf(unpack(list));
        expect(evaluate(without, p).possible, `${JSON.stringify(unpack(list))}\n${c.text}`).toEqual(evaluate(model, p).possible);
        tried += 1;
      }
    }
    expect(tried).toBeGreaterThan(500);
  });
});

test.describe("never a guess", () => {
  const STRANGE = ["ct expiration 30s drop", 'osf name "Linux" drop', "fib saddr . iif oif missing drop", "socket transparent 1 accept", ["tcp option maxseg size 1-500 drop", "meta l4proto tcp drop"], "numgen random mod 2 0 accept", "meta length > 1400 drop", "@th,0,16 443 drop", ["ip dscp cs1 accept", "meta nfproto ipv4 accept"], "meta skuid 1000 accept", "ct count over 5 drop"];

  test("a line that is not understood makes every answer that depends on it unknown, whatever it would have done", () => {
    const rng = random(11);
    const packets = PACKET_IDS.map((name) => [name, packetOf(PACKETS[name])]);
    let compared = 0;
    for (const id of EXAMPLE_IDS.filter((x) => compile(exampleText(x, "en")).status === "ok")) {
      const lines = exampleText(id, "en").split("\n");
      // Before a rule, or first in a chain that has none.
      const { rules, bases } = compile(exampleText(id, "en"));
      const places = rules.length ? rules.map((r) => r.line - 1) : bases.map((c) => c.line + 1);
      for (const line of STRANGE) {
        // The second text is the most that the line can do: for IPv4 only, for TCP only, or its verdict.
        const [strange, most] = Array.isArray(line) ? line : [line, line.split(" ").at(-1)];
        const at = rng.pick(places);
        const put = (text) => compile([...lines.slice(0, at), text, ...lines.slice(at)].join("\n"));
        const model = put(strange);
        expect(["partial", ...(strange.startsWith("ct count") ? ["ok"] : [])], `${id}: ${strange}`).toContain(model.status); // "ct count" is read, but never computed
        if (model.status === "partial") expect(model.notes.some((n) => n.line === at + 1), strange).toBe(true);
        const [yes, no] = [put(most), put("counter")];
        for (const [name, p] of packets) {
          const unsure = evaluate(model, p);
          const real = [...evaluate(yes, p).possible, ...evaluate(no, p).possible];
          const missed = real.filter((v) => !unsure.possible.includes(v));
          if (missed.length) throw new Error(`${id}, ${name}: ${strange} on line ${at + 1}: ${missed} is not among ${unsure.possible}`);
          // "Blocked" is the word for drop or reject, when the page cannot say which.
          if (unsure.verdict !== "unknown" && real.some((v) => passes(v) !== passes(unsure.verdict))) throw new Error(`${id}, ${name}: ${strange} on line ${at + 1}: ${unsure.verdict}, but ${real}`);
          compared += 1;
        }
      }
    }
    expect(compared).toBeGreaterThan(1500);
  });

  test("files that lean on something else are said to: includes, other families, sets that are not in the text", () => {
    const https = PACKETS.https;
    for (const text of ['include "/etc/nftables.d/*.nft"\n' + input("tcp dport 443 accept"), `${input("tcp dport 443 accept")}table bridge b {\n\tchain f {\n\t\ttype filter hook prerouting priority 0; policy drop;\n\t}\n}\n`]) {
      expect(compile(text).status).toBe("partial");
      expect(verdict(text, https)).toBe("unknown");
    }
    expect(verdict("add rule inet filter input tcp dport 443 accept\n", https)).toBe("unknown");
    expect(compile(`flush table inet other\n${input("accept")}`).needs).toMatchObject([{ fam: "inet", name: "other", line: 1 }]);
    expect(verdict("table inet t {\n", https)).toBe("error");
    // A chain with nothing in it decides nothing; without any chain there is nothing to say.
    expect(verdict("\n", https)).toBe("accept");
    expect(evaluate(compile("\n"), packetOf(https)).chains).toEqual([]);
  });

  test("states before connection tracking, and nat for the other IP version (both found with the kernel)", () => {
    const ns = PACKETS.neighbour;
    const early = (state) => input(`ct state ${state} drop`, { hook: "prerouting", priority: "-300", policy: "accept" });
    expect([verdict(early("untracked"), ns), verdict(early("invalid"), ns)]).toEqual(["accept", "drop"]);
    const later = (state) => input(`ct state ${state} drop`, { policy: "accept" });
    expect([verdict(later("untracked"), ns), verdict(later("invalid"), ns)]).toEqual(["drop", "accept"]);
    expect(verdict(early("untracked"), { ...PACKETS.https, ct: "untracked" })).toBe("unknown");
    expect(verdict(`table inet t {\n\tchain n {\n\t\ttype filter hook prerouting priority -300;\n\t\tnotrack\n\t}\n\tchain c {\n\t\ttype filter hook prerouting priority -290;\n\t\tct state untracked drop\n\t}\n}\n`, ns)).toBe("drop");
    // "dnat ip" starts connection tracking for IPv4 only, so IPv6 packets may never see this chain.
    const nat = `table inet t {\n\tchain o {\n\t\ttype nat hook output priority -100;\n\t\ttcp dport 443 drop\n\t\ttcp dport 80 dnat ip to 10.0.0.1\n\t}\n}\n`;
    const out = (daddr, saddr) => ({ ...PACKETS.out, daddr, saddr });
    expect(verdict(nat, out("203.0.113.77", "192.0.2.10"))).toBe("drop");
    expect(verdict(nat, out("2001:db8::77", "2001:db8:1::10"))).toBe("unknown");
    expect(verdict(nat.replace("}\n}", "}\n\tchain x {\n\t\tct state new\n\t}\n}"), out("2001:db8::77", "2001:db8:1::10"))).toBe("drop");
    // The last address of a network may be its broadcast address.
    const kind = input("meta pkttype broadcast drop", { policy: "accept" });
    expect(["192.0.2.10", "192.0.2.63", "192.0.2.255", "255.255.255.255"].map((daddr) => verdict(kind, { ...PACKETS.dns, daddr }))).toEqual(["accept", "unknown", "unknown", "drop"]);
  });

  test("a word that nft turns into a number is not taken for the name of an interface", () => {
    // nft 1.0.9 loads the list and stores protocol number 6 instead of the name.
    expect(compile(input("iifname { eth0, tcp } drop"))).toMatchObject({ status: "partial", notes: [{ reason: "nameWord" }] });
    expect(compile(input("iifname tcp drop")).errors[0].code).toBe("textWord");
    expect(compile(input('iifname { eth0, "tcp" } drop')).status).toBe("ok");
    expect(compile(input("log prefix group")).errors[0].code).toBe("textWord");
  });

  test("a limit in bytes that is smaller than a packet can be, or too large for the kernel (both found with the kernel)", () => {
    const at = (rule, limits) => verdict(input(rule), PACKETS.https, { limits });
    for (const rule of ["limit rate 10 bytes/second accept", "limit rate 1 kbytes/second burst 62 kbytes accept", "limit rate over 10 bytes/second drop\n\t\taccept"]) {
      expect(at(rule, "free"), rule).toBe("unknown");
      expect(at(rule, "full"), rule).toBe("drop");
    }
    expect(at("limit rate 1 kbytes/second burst 64 kbytes accept", "free")).toBe("accept");
    expect(at("limit rate 1 mbytes/second accept", "free")).toBe("accept");
    // An hour is 3.6e12 nanoseconds, and 2^64 / 3.6e12 is 5 124 095.6.
    for (const [rule, status] of [["limit rate 5124095 bytes/hour", "ok"], ["limit rate 5124096 bytes/hour", "partial"], ["limit rate 10 mbytes/hour", "partial"], ["limit rate 10 mbytes/second", "ok"]]) expect(compile(input(`${rule} accept`)).status, rule).toBe(status);
    expect(at("limit rate 10 mbytes/hour accept", "free")).toBe("unknown");
  });

  test("a line that is not understood inside a long list, or in a set, gives no faults on other lines", () => {
    const many = Array.from({ length: 900 }, (_, i) => `10.0.${i >> 8}.${i & 255}`).join(", ");
    const rule = compile(input(`ip saddr { ${many}, 192.0.2.1 limit rate 1/second } drop\n\t\ttcp dport 443 accept`));
    expect([rule.status, rule.errors, rule.rules.length]).toEqual(["partial", [], 2]);
    const set = compile(`table inet t {\n\tset s {\n\t\ttype ipv4_addr\n\t\tflags dynamic\n\t\telements = { 192.0.2.1 limit rate 1/second }\n\t}\n\tchain c {\n\t\ttype filter hook input priority 0;\n\t\tip saddr @s drop\n\t}\n}\n`);
    expect([set.status, set.errors, set.rules.length]).toEqual(["partial", [], 1]);
    expect(set.notes.map((n) => n.line)).toContain(5);
  });

  test("a helper or a counter with a name must be in the table", () => {
    const helper = '\tct helper f {\n\t\ttype "ftp" protocol tcp;\n\t}\n';
    const file = (objects, rule) => `flush ruleset\ntable inet t {\n${objects}\tchain c {\n\t\ttype filter hook prerouting priority 0;\n\t\t${rule}\n\t}\n}\n`;
    expect(compile(file("", 'tcp dport 21 ct helper set "f"')).errors).toMatchObject([{ code: "noObject", line: 5 }]);
    expect(compile(file(helper, 'tcp dport 21 ct helper set "f"')).errors).toEqual([]);
    expect(compile(file("\tcounter f {\n\t\trate 1/second\n\t}\n", "counter name f")).status).toBe("error");
  });

  test("two != about neighbouring fields: nft 1.0.9 and 1.1.1 load different rules, so one that fails settles nothing", () => {
    const at = (rule, sport, dport) => verdict(input(`${rule} drop`, { policy: "accept" }), { ...PACKETS.https, sport, dport });
    for (const rule of ["tcp sport != 22 tcp dport != 80", "tcp dport != 80 counter tcp sport != 22"]) expect([at(rule, 22, 80), at(rule, 22, 81), at(rule, 23, 80), at(rule, 23, 81)], rule).toEqual(["accept", "unknown", "unknown", "drop"]);
    for (const rule of ["tcp sport != { 22, 23 } tcp dport != 80", "tcp sport != 22 tcp dport != 80-81", "tcp dport != 80 tcp dport != 443"]) expect(at(rule, 22, 80), rule).toBe("accept");
    expect(at("tcp sport != { 22, 23 } tcp dport != 80", 22, 81)).toBe("accept");
    expect(at("tcp dport != 80 tcp dport != 443", 1, 443)).toBe("accept");
    expect(analyse(compile(input("tcp sport != 22 tcp dport != 80 accept")), {}).findings.map((f) => f.args.reason)).toContain("joined");
  });

  test("rate limits: free, used up, or either", () => {
    const under = input("tcp dport 22 limit rate 3/minute accept");
    const over = input("tcp dport 22 limit rate over 3/minute drop", { policy: "accept" });
    expect(LIMITS.map((limits) => verdict(under, PACKETS.ssh, { limits }))).toEqual(["accept", "drop", "unknown"]);
    expect(LIMITS.map((limits) => verdict(over, PACKETS.ssh, { limits }))).toEqual(["accept", "drop", "unknown"]);
  });
});

test.describe("hostile input", () => {
  const TEXTS = [
    "", " ", "\n", "\0", "\ufeff", "{".repeat(5000), "}".repeat(5000), "((((".repeat(3000), "\\\n".repeat(2000), '"'.repeat(999), "$".repeat(4000), "define A = $A\n", "define a = { $a, $a }\n",
    "table inet __proto__ {\n\tset constructor { type ipv4_addr; }\n\tchain toString {\n\t\ttype filter hook input priority 0;\n\t\tip saddr @constructor drop\n\t\tjump hasOwnProperty\n\t}\n\tchain hasOwnProperty {\n\t\taccept\n\t}\n}\n",
    "define __proto__ = 1\ndefine constructor = 2\ntable inet t {\n}\n", "table inet t {\n\tchain c {\n\t\ttcp dport $__proto__ drop\n\t}\n}\n",
    `table inet t {\n\tchain c {\n\t\tlog prefix "<img src=x onerror=alert(1)>"\n\t\tcomment "\u202e</script><script>alert(1)</script>"\n\t}\n}\n`,
    `table inet t {\n\tset s {\n\t\ttype inet_service\n\t\telements = { ${"1,".repeat(30000)} }\n\t}\n}\n`, `table inet t { chain c { tcp dport ${"{ ".repeat(3000)} 1`, `ip saddr ${"1.".repeat(40000)}`, `table inet t { chain c { ${"a . ".repeat(20000)} b } }`, `table inet t { chain c { meta mark ${"& 1 ".repeat(20000)} } }`,
    `${"a".repeat(MAX_INPUT)}`, "a".repeat(MAX_INPUT + 1), "0x".repeat(50000), `${"1:".repeat(60000)}`, "::".repeat(50000), `table inet t {\n${"chain c { type filter hook input priority 0; }\n".repeat(3000)}}\n`, "\t".repeat(MAX_INPUT - 1), `#${"x".repeat(MAX_INPUT - 2)}\n`,
  ];
  /** Every text the page would show for a file, all at once: expect() for each of them takes too long. */
  const everything = (text) => {
    const model = compile(text);
    expect(["ok", "partial", "error"]).toContain(model.status);
    const result = evaluate(model, packetOf(PACKETS.https));
    const review = analyse(model, {});
    lineMarks(result);
    rollout(text, {}, UI.en.say);
    const shown = [];
    for (const lang of UI_LANGS) {
      shown.push(...model.errors.map((e) => errorText(e, lang, UI[lang])), ...model.notes.map((n) => reasonText(n, lang)), verdictText(result, lang, UI[lang]));
      if (result.verdict !== "error") shown.push(...traceGroups(result, lang, UI[lang]).groups.flatMap((g) => g.rows.map((r) => r.note)));
      shown.push(...review.findings.flatMap((f) => Object.values(findingText(f, lang, UI[lang]))));
    }
    const wrong = shown.find((line) => typeof line !== "string" || /undefined|\{\w+\}|NaN/.test(line));
    if (wrong !== undefined) throw new Error(`${wrong}\n${text.slice(0, 2000)}`);
    return model;
  };

  test("nothing throws and nothing takes long, whatever is pasted", () => {
    for (const text of TEXTS) {
      const start = performance.now();
      everything(text);
      expect(performance.now() - start, JSON.stringify(text.slice(0, 60))).toBeLessThan(3000);
    }
    for (const bad of [null, undefined, 5, {}, []]) expect(() => compile(bad)).not.toThrow();
    // The page's own limits are not errors in the file: nft has none of them.
    const long = compile(`${input("accept")}${"# a\n".repeat(MAX_INPUT / 4)}`);
    expect([long.status, long.errors, long.taint.map((x) => x.reason)]).toEqual(["partial", [], ["tooLong"]]);
  });

  // FUZZ=20000 tries more files.
  test("files with words mixed up at random: no exception, no unfilled text, in time", () => {
    const count = Number(process.env.FUZZ || 1000);
    test.setTimeout(30_000 + count * 20);
    const rng = random(2026);
    const base = [...EXAMPLE_IDS.map((id) => exampleText(id, "en")), ...CHECKED.written.accepted];
    const vocabulary = [...new Set(base.flatMap((t) => tokenize(t).tokens.filter((k) => k.t !== "end").map((k) => t.slice(k.s, k.e))))];
    const odd = ["\0", "\u202e", "__proto__", "9".repeat(40), "-1", "0x", "1.2.3", "::", "*", '"', "'", "\\", "{", "}", "/", "%", "é", "\r"];
    let slowest = 0;
    for (let i = 0; i < count; i += 1) {
      const t = rng.pick(base);
      const parts = tokenize(t).tokens.filter((k) => k.t !== "end").map((k) => t.slice(k.s, k.e));
      for (let k = 1 + rng.below(4); k > 0; k -= 1) {
        const at = rng.below(parts.length + 1);
        const what = rng.next();
        if (what < 0.3) parts.splice(at, 1);
        else if (what < 0.8) parts.splice(at, rng.below(2), rng.pick(vocabulary));
        else parts.splice(at, 0, rng.pick(odd));
      }
      const start = performance.now();
      everything(parts.join(" "));
      slowest = Math.max(slowest, performance.now() - start);
    }
    expect(slowest).toBeLessThan(2000);
  });

  test("the limits: size, rules, elements, chains in a ring and thousands of ways through", () => {
    const many = (n, line) => input(Array.from({ length: n }, (_, i) => line(i)).join("\n"));
    const stopped = (text) => (({ status, errors, taint }) => [status, errors, taint.map((x) => x.reason)])(compile(text));
    expect(stopped(many(MAX_RULES + 5, () => "accept"))).toEqual(["partial", [], ["tooManyRules"]]);
    expect(stopped(`define A = { ${Array.from({ length: MAX_ELEMENTS + 5 }, (_, i) => i % 10).join(",")} }\n${input("tcp dport $A accept")}`)).toEqual(["partial", [], ["tooManyElements"]]);
    expect(compile(`${"x\n".repeat(200)}`).errors.length).toBeLessThanOrEqual(MAX_ERRORS);
    const chains = (n, body) => `table inet t {\n${Array.from({ length: n }, (_, i) => `chain c${i} {\n${i === 0 ? "type filter hook input priority 0;\n" : ""}${body(i)}\n}`).join("\n")}\n}\n`;
    expect(compile(chains(3, (i) => `jump c${(i % 2) + 1}`)).errors[0].code).toBe("loop");
    expect(compile(chains(20, (i) => (i < 19 ? `jump c${i + 1}` : ""))).errors[0].code).toBe("deep");
    // 10^13 ways through: the page gives up and says so.
    const start = performance.now();
    const wide = everything(chains(14, (i) => (i < 13 ? `jump c${i + 1}\n`.repeat(10) : "counter")));
    const result = evaluate(wide, packetOf(PACKETS.https));
    expect(result.steps).toBeLessThanOrEqual(MAX_STEPS + 100);
    expect(result.verdict).toBe("unknown");
    expect(performance.now() - start).toBeLessThan(4000);
  });

  test("invisible and reversing characters are shown, and found", () => {
    expect(visible("a\u202eb\0c")).not.toMatch(/[\u0000\u202e]/);
    expect(visible("x".repeat(500), 80).length).toBeLessThan(90);
    expect(hiddenLines("a\nb\u202ec\nd\u200b\n")).toEqual([2, 3]);
  });
});

test.describe("the review", () => {
  const codes = (text, settings = {}) => analyse(compile(text), settings).findings.map((f) => f.code);
  const GOOD = 'ct state established,related accept\n\t\tiifname "lo" accept\n\t\tmeta l4proto { icmp, ipv6-icmp } accept\n\t\ttcp dport { 22, 443 } accept';

  test("flush ruleset with a family clears that family only, and the review says no more than that", () => {
    const text = (flush) => `${flush}\n${input(GOOD)}`;
    expect(codes(text("flush ruleset"))).toContain("flush");
    for (const fam of ["inet", "ip"]) {
      const f = analyse(compile(text(`flush ruleset ${fam}`)), {}).findings.find((x) => x.code === "flushFamily");
      expect(f).toMatchObject({ severity: "warn", line: 1, args: { fam } });
      expect(codes(text(`flush ruleset ${fam}`))).not.toContain("flush");
      for (const lang of UI_LANGS) expect(findingText(f, lang, UI[lang]).title).toContain(`flush ruleset ${fam}`);
    }
    expect(compile(text("flush ruleset ip")).flush).toBeFalsy();
    // Only the tables that are cleared are empty before the text: with ip cleared, table inet t may have more in it.
    expect(codes(text("flush ruleset ip"))).toContain("noFlush");
    expect(codes(text("flush ruleset inet"))).not.toContain("noFlush");
  });

  test("IPv6: neighbours, router advertisements and DHCPv6 each have a finding of their own", () => {
    const with6 = (...types) => input(GOOD.replace("meta l4proto { icmp, ipv6-icmp } accept", types.length ? `icmpv6 type { ${types.join(", ")} } accept` : "ip protocol icmp accept"));
    const all = ["nd-neighbor-solicit", "nd-neighbor-advert", "nd-router-advert"];
    const find = (text, code, admin = "2001:db8:9::7") => analyse(compile(text), { admin }).findings.find((f) => f.code === code);
    expect(find(with6(...all), "sshOk")).toMatchObject({ certain: true });
    for (const lost of [[all[1], all[2]], [all[0], all[2]], []]) {
      expect(find(with6(...lost), "sshOk"), lost.join()).toBe(undefined);
      expect(find(with6(...lost), "sshNeighbour"), lost.join()).toMatchObject({ severity: "danger", certain: true, fix: "neighbour" });
      expect(find(with6(...lost), "sshOk", "198.51.100.7"), lost.join()).toMatchObject({ certain: true }); // IPv4 has ARP
    }
    expect(find(with6(all[0], all[1]), "noRouterAdvert")).toMatchObject({ severity: "warn", certain: true });
    expect(find(with6(...all), "noRouterAdvert")).toBe(undefined);
    expect(find(with6(...all), "noDhcp6")).toMatchObject({ severity: "warn", fix: "dhcp6" });
    expect(find(with6(...all), "noDhcp6", "198.51.100.7")).toMatchObject({ severity: "info" });
    expect(find(with6(...all).replace("tcp dport", `${FIXES.dhcp6.code({}, {})}\n\t\ttcp dport`), "noDhcp6")).toBe(undefined);
    for (const lang of UI_LANGS) expect(findingText(find(with6(all[0], all[1]), "noRouterAdvert"), lang, UI[lang]).why).toMatch(lang === "en" ? /time.*restart/ : /tiden.*omstart/);
  });

  test("a careful file gives nothing serious, and each fault gives its own finding on its own line", () => {
    expect(analyse(compile(exampleText("web", "en")), {}).findings).toMatchObject([{ code: "sshOk", severity: "info", certain: true, args: { port: 22, admin: "198.51.100.7" } }, { code: "noDhcp6", severity: "info", certain: true, fix: "dhcp6" }]);
    const serious = (rules, options) => analyse(compile(input(rules, options)), {}).findings.filter((f) => f.severity === "danger").map((f) => f.code);
    expect(serious(GOOD)).toEqual([]);
    const lines = GOOD.split("\n\t\t");
    const without = (i) => lines.filter((_, k) => k !== i).join("\n\t\t");
    expect(serious(without(0))).toContain("noEstablished");
    expect(serious(without(1))).toEqual(["noLoopback"]);
    expect(serious(without(2))).toEqual(["noNeighbour"]);
    expect(serious(without(3))).toEqual(["lockout"]);
    expect(serious(GOOD, { policy: "accept" })).toEqual(["openInput"]);
    expect(serious(GOOD, { fam: "ip" }).length).toBeGreaterThan(0); // not IPv4's business: icmpv6 in table ip
    const four = GOOD.replace("{ icmp, ipv6-icmp }", "icmp");
    expect(serious(four, { fam: "ip" })).toEqual(["openInput6"]);
  });

  test("every kind of finding turns up where it should", () => {
    const wanted = {
      shadowed: input("tcp dport 1-1000 accept\n\t\ttcp dport 443 drop"),
      never: input("ip saddr 10.0.0.1 ip saddr 10.0.0.2 accept"),
      exactList: input("ct state == established,related accept"),
      wrongHook: input('oifname "eth0" accept'),
      listNot: input("ct state != established,related drop\n\t\taccept"),
      statusExact: input("ct status dnat accept".replace("ct status", "ct status ==")),
      overlapSet: input("tcp dport { 22, 22 } accept"),
      unusedSet: input("accept", { more: "\tset s {\n\t\ttype ipv4_addr\n\t}\n" }),
      emptySet: input("ip saddr @s drop", { more: "\tset s {\n\t\ttype ipv4_addr\n\t}\n" }),
      unusedChain: input("accept", { more: "\tchain x {\n\t\tdrop\n\t}\n" }),
      unusedDefine: `define X = 22\n${input("accept")}`,
      flush: `flush ruleset\n${input(GOOD)}`,
      noFlush: input(GOOD),
      needs: `delete table inet other\n${input(GOOD)}`,
      needsInterface: input("iif wan0 accept"),
      samePriority: `${input(GOOD)}${input(GOOD).replace("inet t", "inet u")}`,
      acceptNotFinal: `${input(GOOD)}${input(GOOD, { priority: "10" }).replace("inet t", "inet u")}`,
      noInput: "table inet t {\n\tchain c {\n\t\ttype filter hook forward priority 0; policy drop;\n\t}\n}\n",
      noTooBig: input('ct state established accept\n\t\tiifname "lo" accept\n\t\tct state related drop\n\t\ticmpv6 type { nd-neighbor-solicit, nd-neighbor-advert, nd-router-advert } accept'),
      noRouterAdvert: input(`${GOOD.replace("meta l4proto { icmp, ipv6-icmp }", "icmpv6 type { nd-neighbor-solicit, nd-neighbor-advert }")}`),
      noNeighbourOut: `${input(GOOD)}table inet o {\n\tchain o {\n\t\ttype filter hook output priority 0; policy drop;\n\t\tct state established,new accept\n\t}\n}\n`,
      outputShut: `${input(GOOD)}table inet o {\n\tchain o {\n\t\ttype filter hook output priority 0; policy drop;\n\t\tct state established accept\n\t}\n}\n`,
      openInput6: `table ip a {\n\tchain c {\n\t\ttype filter hook input priority 0; policy drop;\n\t}\n}\ntable ip6 b {\n\tchain c {\n\t\ttype filter hook input priority 0; policy accept;\n\t}\n}\n`,
      openMaybe: input("meta length 60 accept"),
      sshWorld: input(GOOD),
      version: input("accept", { more: "\tset s {\n\t\ttypeof ct expiration\n\t}\n" }),
    };
    for (const [code, text] of Object.entries(wanted)) {
      const model = compile(text);
      if (code === "version") continue;
      expect(model.status, `${code}: ${JSON.stringify(model.errors[0])}`).not.toBe("error");
      expect(codes(text), `${code}\n${text}`).toContain(code);
    }
    for (const table of Object.values(FINDINGS)) for (const code of Object.keys(wanted)) expect(table[code], code).toBeTruthy();
    for (const id of EXAMPLE_IDS) for (const f of analyse(compile(exampleText(id, "en")), {}).findings) expect(SEVERITIES, f.code).toContain(f.severity);
  });

  test("what each faulty example is there to show is found", () => {
    const has = { lockout: "lockout", replies: "noEstablished", ipv4: "openInput6", neighbour: "noNeighbour", order: "shadowed", list: "listNot", twochains: "acceptNotFinal" };
    for (const [id, code] of Object.entries(has)) {
      const settings = id === "lockout" ? { admin: "203.0.113.5" } : {};
      expect(codes(exampleText(id, "en"), settings), id).toContain(code);
    }
    expect(compile(exampleText("broken", "sv")).errors.map((e) => e.code)).toEqual(["policy", "statement", "listNoSet", "address", "noChain"]);
    expect(compile(exampleText("unknown", "en")).status).toBe("partial");
  });

  test("the lockout check follows the login: the first packet, the next ones and the answers", () => {
    const step = (text) => analyse(compile(text), {}).findings.find((f) => f.code === "lockout")?.args.step ?? null;
    expect(step(input("tcp dport 443 accept"))).toBe("in");
    expect(step(input("tcp dport 22 ct state new accept"))).toBe("more");
    expect(step(`${input("tcp dport 22 accept")}table inet o {\n\tchain o {\n\t\ttype filter hook output priority 0; policy drop;\n\t}\n}\n`)).toBe("back");
    expect(step(input("tcp dport 22 accept"))).toBe(null);
    const mine = input("ip saddr 192.0.2.99 tcp dport 2222 accept");
    expect(codes(mine, { admin: "192.0.2.99", port: 2222 })).not.toContain("lockout");
    expect(codes(mine, { admin: "192.0.2.98", port: 2222 })).toContain("lockout");
  });

  test("the list of open ports is exact at every edge", () => {
    const model = compile(input("tcp dport { 22, 80-443, 8000-8100 } accept\n\t\ttcp dport 100-200 drop\n\t\tudp dport 53 accept\n\t\tip saddr 10.0.0.0/8 accept", { fam: "inet" }).replace("80-443", "80-99, 201-443"));
    expect(openPorts(model, {}).ranges.filter((r) => r.fam === 4 && r.kind === "pass").map((r) => `${r.proto} ${r.from}-${r.to}`)).toEqual(["tcp 22-22", "tcp 80-99", "tcp 201-443", "tcp 8000-8100", "udp 53-53"]);
    for (const p of [21, 22, 23, 79, 80, 99, 100, 200, 201, 443, 444, 7999, 8000, 8100, 8101]) {
      const [open, named] = ["pass", "named"].map((kind) => openPorts(model, {}).ranges.some((r) => r.kind === kind && r.fam === 4 && r.proto === "tcp" && r.from <= p && p <= r.to));
      expect(named, String(p)).toBe(!open && (p < 100 || p > 200)); // the addresses in 10.0.0.0/8 reach the rest
      expect(open, String(p)).toBe(verdict(model, { ...PACKETS.https, dport: p }) === "accept");
    }
    expect(ODD_PORT).toBeGreaterThan(1024);
  });

  test("the list of open ports: masks, hundreds of ports, and rules that name addresses", () => {
    const list = (rules, more) => openPorts(compile(input(rules, { more })), {});
    const tcp4 = ({ ranges }) => ranges.filter((r) => r.fam === 4 && r.proto === "tcp").map((r) => `${r.kind} ${r.from}-${r.to}`);
    expect(tcp4(list("tcp dport & 0xff00 == 0x1f00 accept"))).toEqual(["pass 7936-8191"]);
    const odd = list("tcp dport & 1 == 1 accept");
    expect(tcp4(odd).slice(0, 3)).toEqual(["pass 1-1", "pass 3-3", "pass 5-5"]);
    expect(odd.upTo).toBeLessThan(65535); // the page stops, and says where
    // More ports than are ever tried: the last one must not be forgotten without a word.
    const many = list(`${Array.from({ length: 2500 }, (_, i) => `tcp dport ${i * 20 + 1} drop`).join("\n")}\ntcp dport 60000 accept`);
    expect(tcp4(many).includes("pass 60000-60000") || many.upTo < 60000).toBe(true);
    // The server may have the address a rule names. A stranger is one that no rule names.
    expect(tcp4(list("ip daddr 198.51.100.4 tcp dport { 22, 443 } accept\n\t\ttcp dport 80 accept"))).toEqual(["some 22-22", "pass 80-80", "some 443-443"]);
    expect(tcp4(list("ip saddr 203.0.113.0/24 tcp dport 22 accept\n\t\ttcp dport 80 accept"))).toEqual(["named 22-22", "pass 80-80"]);
    expect(list("ip saddr 0.0.0.0/1 accept\n\t\tip saddr 128.0.0.0/1 drop")).toMatchObject({ strangers: false, ranges: [] });
    const own = analyse(compile(input(`${GOOD.replace("tcp dport { 22, 443 }", "ip daddr 198.51.100.4 tcp dport { 22, 443 }")}`)), {});
    expect(own.login).toMatchObject({ state: "unsure", split: "address" });
    expect(own.findings.find((f) => f.code === "lockout")).toMatchObject({ severity: "warn", certain: false, args: { reason: { reason: "splitAddress" } } });
    expect(analyse(compile(input(GOOD)), {}).login).toMatchObject({ state: "ok", split: null });
  });
});

// A stranger is not honest. Each knock is a packet from outside to a port that no rule is meant to open: an ordinary
// one, and ones with a source port, TCP flags, IPv6 headers or a frame that the sender has chosen to get through.
test.describe("strangers: compared with the kernel", () => {
  const { cases } = json("strangers.json");
  const PORT = 47123;
  const DOORS = ["openInput", "openInput6", "openUdp", "openSport", "openFlags", "openHeader", "noIpv6", "noIpv4"];

  test("what the review says about a closed port is true for every packet a sender can choose", () => {
    const seen = {};
    for (const { text, got } of cases) {
      const model = compile(text);
      const { findings, open } = analyse(model, {});
      for (const [kind, { in: through, kernel }] of Object.entries(got)) {
        const [proto, fam] = [kind.slice(0, 3), Number(kind[3])];
        const said = open.ranges.find((r) => r.proto === proto && r.fam === fam && r.from <= PORT && PORT <= r.to) ?? { kind: "closed" };
        const word = said.choose ?? said.kind;
        const where = `Linux ${kernel}, ${kind}: ${word}, but these came in: ${through.join(", ")}\n${text}`;
        const chosen = (what) => through.filter((k) => k.startsWith(`${what} `));
        seen[word] = (seen[word] ?? 0) + 1;
        if (word === "closed") expect(through, where).toEqual([]);
        if (word === "unknown") expect(text, where).toMatch(/ip6 nexthdr (!= )?44\b/); // the only thing here that the page leaves open
        if (word === "pass") expect(through, where).toContain("plain");
        if (["sport", "flags", "header", "group"].includes(word)) expect(through, where).not.toContain("plain");
        if (word === "sport") for (const p of [0, 53, 80, 123, 443]) expect(through.includes(`sport ${p}`), `${p} ${where}`).toBe(said.sports.some(([a, b]) => a <= p && p <= b));
        if (word === "flags") expect(chosen("flag").length, where).toBeGreaterThan(0);
        if (word === "header") expect(chosen("header").length, where).toBeGreaterThan(0);
        if (word === "group") expect(through.filter((k) => ["group", "broadcast"].includes(k)).length, where).toBeGreaterThan(0);
        if (through.length && ["pass", "sport", "flags", "header"].includes(word) && said.to - said.from > 1000) expect(findings.filter((f) => f.severity === "danger" && DOORS.includes(f.code)).length, where).toBeGreaterThan(0);
      }
    }
    for (const word of ["closed", "pass", "sport", "flags", "header", "group"]) expect(seen[word], word).toBeGreaterThan(1);
  });

  const KNOWN = "ct state established,related accept";
  const door = (rules, code, options) => analyse(compile(input(`${KNOWN}\n\t\t${rules}`, options)), {}).findings.find((f) => f.code === code);

  test("a rule about the source port is a door to every port: its line, its ports and what to write instead", () => {
    expect(door("udp sport 53 accept", "openSport")).toMatchObject({ severity: "danger", certain: true, line: 5, fix: "replies", args: { sports: [[53, 53]], proto: "UDP", n: 65536 } });
    expect(door("tcp sport 443 accept", "openSport").args).toMatchObject({ sports: [[443, 443]], proto: "TCP" });
    expect(door("tcp sport 1-1023 accept", "openSport").args.sports).toEqual([[1, 1023]]);
    expect(door("tcp sport 0 accept", "openSport").args.sports).toEqual([[0, 0]]);
    expect(door("ct state established tcp sport 443 accept", "openSport")).toBe(undefined);
    expect(door("udp sport 67 udp dport 68 accept", "openSport")).toBe(undefined); // one port, as for DHCP
    expect(FIXES.replies.code({}, {})).toContain("ct state established,related accept");
    for (const lang of UI_LANGS) {
      const { title, why } = findingText(door("udp sport 53 accept", "openSport"), lang, UI[lang]);
      expect(`${title} ${why}`).toMatch(/\b53\b/);
      expect(`${title} ${why}`).not.toMatch(/\{|undefined/);
    }
  });

  test("flags, headers, frames and very large networks are doors too", () => {
    expect(door("tcp flags == syn drop\n\t\tudp dport 0-65535 drop", "openFlags", { policy: "accept" })).toMatchObject({ severity: "danger", fix: "flagMask", line: 3 });
    expect(door("tcp flags & (fin | syn | rst | ack) == syn drop", "openFlags", { policy: "accept" })).toBe(undefined);
    expect(door("ip6 nexthdr { tcp, udp } drop\n\t\tip protocol { tcp, udp } drop", "openHeader", { policy: "accept" })).toMatchObject({ severity: "danger", fix: "l4proto" });
    expect(door("meta l4proto { tcp, udp } drop", "openHeader", { policy: "accept" })).toBe(undefined);
    expect(door("ct state new tcp dport 0-65535 drop", "openUdp", { policy: "accept" })).toMatchObject({ severity: "danger" });
    for (const net of ["ip saddr 0.0.0.0/1", "ip saddr 1.0.0.0-126.255.255.255", "ip6 saddr 2000::/4"]) expect(door(`${net} accept`, "openWide"), net).toMatchObject({ severity: "danger" });
    // Ranges that hold every public address name nobody: then the page has a stranger, and says so in plain words.
    expect(door("ip6 saddr 2000::/3 accept", "openInput6")).toMatchObject({ severity: "danger", certain: true });
    for (const net of ["ip saddr 0.0.0.0/0", "ip saddr { 0.0.0.0/1, 128.0.0.0/1 }", "ip saddr { 1.0.0.0-9.255.255.255, 11.0.0.0-223.255.255.255 }"]) {
      expect(door(`${net} accept`, "openInput"), net).toMatchObject({ severity: "danger", certain: true });
      const { open } = analyse(compile(input(`${net} tcp dport 80 accept`)), {});
      expect(open.strangers, net).toBe(true);
      expect(open.ranges.filter((r) => r.kind === "pass" && r.from === 80), net).toHaveLength(1);
    }
    for (const net of ["ip saddr 10.0.0.0/8", "ip saddr 8.8.0.0/16", "ip6 saddr 2001:db8::/32"]) expect(door(`${net} accept`, "openWide"), net).toBe(undefined);
    expect(wideOpen(compile(input("ip saddr 0.0.0.0/1 accept")), {})).toMatchObject({ fam: 4, proto: "tcp" });
  });
});

// Lock-outs: the review follows the login through every chain, and says so when it cannot.
test.describe("the login", () => {
  const LO = 'iifname "lo" accept';
  const KNOWN = "ct state established,related accept";
  const chain = (type, hook, priority, policy, ...rules) => `\tchain ${hook} {\n\t\ttype ${type} hook ${hook} priority ${priority}; policy ${policy};\n${rules.map((r) => `\t\t${r}\n`).join("")}\t}\n`;
  const file = (...chains) => `flush ruleset\ntable inet t {\n${chains.join("")}}\n`;
  const about = ["partialSsh", "lockout", "sshStall", "sshLimited", "sshOk"];
  const says = (text, settings = {}) => analyse(compile(text), settings).findings.filter((f) => about.includes(f.code));
  const brief = (text, settings) => says(text, settings).map((f) => `${f.code}${f.certain ? "" : "?"}`);

  test("something that is not understood: always said first, with its line, and what the rest does with SSH", () => {
    const shut = file(chain("filter", "input", 0, "drop", LO));
    const open = file(chain("filter", "input", 0, "drop", LO, KNOWN, "tcp dport 22 accept"));
    const lines = shut.split("\n").length;
    for (const [what, more] of Object.entries({
      include: 'include "/etc/nftables.d/extra.nft"\n',
      bridge: "table bridge b {\n\tchain c {\n\t\ttype filter hook input priority 0; policy drop;\n\t}\n}\n",
      netdev: 'table netdev n {\n\tchain c {\n\t\ttype filter hook ingress device "eth0" priority 0; policy drop;\n\t}\n}\n',
      replace: "replace rule inet t input handle 2 drop\n",
      rename: "rename chain inet t input other\n",
    })) {
      for (const [text, state] of [[shut, "blocked"], [open, "ok"]]) {
        const { findings } = analyse(compile(text + more), {});
        expect(findings[0], what).toMatchObject({ code: "partialSsh", severity: "danger", certain: false, args: { state } });
        expect(findings[0].line, what).toBeGreaterThanOrEqual(text === shut ? lines : lines + 2);
        expect(findings.map((f) => f.code), what).not.toContain("sshOk");
        expect(findings.some((f) => f.code === "lockout"), what).toBe(state === "blocked");
        expect(findings.filter((f) => f.code === "lockout").every((f) => !f.certain), what).toBe(true);
        for (const lang of UI_LANGS) {
          const { title, why } = findingText(findings[0], lang, UI[lang]);
          expect(title, what).toContain(String(findings[0].line));
          expect(why, what).toContain(fill(UI[lang].readable[state], { admin: "198.51.100.7", port: 22, iif: "eth0" }));
        }
      }
    }
    // Before the rules, alone, and inside a chain, which such a file can also close with a } of its own.
    expect(brief('include "/etc/x.nft"\n')).toEqual(["partialSsh?"]);
    expect(brief(`include "/etc/x.nft"\n${open}`)[0]).toBe("partialSsh?");
    expect(brief(file(chain("filter", "input", 0, "drop", 'include "/etc/x.nft"', "tcp dport 22 accept")))).toEqual(["partialSsh?", "lockout?"]);
  });

  // One direction without tracking: the kernel has then seen half of the login. connections.json has many such logins.
  test("a login that tracking sees only half of is never said to work because of ct state", () => {
    const raw = (hook, rule) => chain("filter", hook, -300, "accept", rule);
    const accepted = chain("filter", "input", 0, "drop", LO, KNOWN, "tcp dport 22 accept");
    const once = chain("filter", "input", 0, "drop", LO, KNOWN, "tcp dport 22 ct state new accept");
    expect(brief(file(once))).toEqual(["sshOk"]);
    for (const half of [raw("prerouting", "tcp dport 22 notrack"), raw("output", "tcp sport 22 notrack")]) {
      expect(brief(file(half, once)), half).not.toContain("sshOk");
      expect(brief(file(half, accepted)), half).toEqual(["sshOk"]);
      expect(brief(file(half, accepted, chain("filter", "output", 0, "drop", LO, "ct state established accept"))), half).not.toContain("sshOk");
    }
    // Before tracking there is no state, no mark and no status to ask about.
    const early = (rule) => brief(file(chain("filter", "prerouting", -300, "drop", rule)));
    expect(early("ct state new,established accept")[0]).not.toBe("sshOk");
    expect(early("ct mark 0 accept")[0]).not.toBe("sshOk");
  });

  test("a limit that also counts open sessions makes them hang", () => {
    const stalls = (...rules) => brief(file(chain("filter", "input", 0, "drop", ...rules)));
    const sets = "\tset m {\n\t\ttype ipv4_addr\n\t\tflags dynamic,timeout\n\t\ttimeout 1m\n\t}\n";
    const over = "tcp dport 22 limit rate over 10/minute drop";
    expect(stalls(over, KNOWN, "tcp dport 22 accept")).toEqual(["sshStall"]);
    expect(stalls(KNOWN, over, "tcp dport 22 accept")).toEqual(["sshLimited"]);
    expect(stalls("tcp dport 22 limit rate 10/minute accept")).toEqual(["sshStall"]);
    expect(stalls(KNOWN, "tcp dport 22 limit rate 10/minute accept")).toEqual(["sshLimited"]);
    expect(brief(file(sets, chain("filter", "input", 0, "drop", "add @m { ip saddr limit rate over 10/minute } drop", KNOWN, "tcp dport 22 accept")))).toEqual(["sshStall"]);
    // The answers count too, unless it is only the answer to the first packet.
    expect(brief(file(chain("filter", "input", 0, "drop", KNOWN, "tcp dport 22 accept"), chain("filter", "output", 0, "accept", "tcp flags syn limit rate over 5/minute drop")))).toEqual(["sshLimited"]);
    expect(brief(file(chain("filter", "input", 0, "drop", KNOWN, "tcp dport 22 accept"), chain("filter", "output", 0, "accept", "limit rate over 5/minute drop")))).toEqual(["sshStall"]);
    // Only the packets after the first ones meet what the session itself has put in a set.
    expect(brief(file(sets, chain("filter", "input", 0, "drop", "ct state established ip saddr @m drop", "ct state established add @m { ip saddr } accept", "tcp dport 22 accept")))).toEqual(["lockout?"]);
    // A set that a rule fills with the reader's own address.
    const ban = "\tset ban {\n\t\ttype ipv4_addr\n\t\tflags dynamic,timeout\n\t\ttimeout 1h\n\t}\n";
    expect(brief(file(ban, chain("filter", "input", 0, "drop", "ip saddr @ban drop", KNOWN, "tcp dport 22 add @ban { ip saddr } accept")))).toEqual(["lockout?"]);
  });

  test("a lock-out in any chain is found, and the suggestion is for that chain", () => {
    const list = [
      [chain("filter", "output", 0, "drop", "tcp dport { 80, 443 } accept", "udp dport 53 accept"), "back", { fix: "established", hook: "output" }],
      [chain("filter", "prerouting", -300, "accept", "tcp dport 22 drop"), "in", { fix: "ssh", hook: "prerouting" }],
      [chain("filter", "postrouting", 0, "drop", "udp dport 53 accept"), "back", { fix: "established", hook: "postrouting" }],
      [chain("filter", "output", -300, "drop", "tcp dport 80 accept"), "back", { fix: "sshBack", hook: "output" }],
      [chain("filter", "input", 0, "drop", LO), "in", { fix: "ssh", hook: "input" }],
      [chain("filter", "input", 0, "drop", "ct state new tcp dport 22 accept"), "more", { fix: "established", hook: "input" }],
    ];
    for (const [text, step, { fix, hook }] of list) {
      let now = file(text);
      const [first] = says(now);
      expect(first, now).toMatchObject({ code: "lockout", certain: true, severity: "danger", fix, place: { name: hook, hook }, args: { step } });
      // The suggested line, first in the chain that is named, lets the login through.
      for (let i = 0; i < 3 && says(now)[0].fix; i += 1) {
        const [f] = says(now);
        const lines = now.split("\n");
        lines.splice(f.place.line + 1, 0, `\t\t${FIXES[f.fix].code({}, f.args, f.with)}`);
        now = lines.join("\n");
      }
      expect(brief(now), now).toEqual(["sshOk"]);
    }
    // If it is not certain, the first chain where the doubt begins is named.
    const doubt = file(chain("filter", "prerouting", -150, "drop", "meta length 60 accept"), chain("filter", "input", 0, "drop", "meta length 60 accept"));
    expect(says(doubt)[0]).toMatchObject({ code: "lockout", certain: false, severity: "warn", place: { hook: "prerouting" } });
    expect(brief(file(chain("filter", "forward", 0, "drop")))).toEqual(["sshOk"]);
    expect(brief("flush ruleset\ntable inet t {\n}\n")).toEqual([]);
  });

  test("address translation: applied where it is certain, and never a definite answer where it is not", () => {
    const redirect = file(chain("nat", "prerouting", -100, "accept", "tcp dport 2222 redirect to :22"), chain("filter", "input", 0, "drop", KNOWN, "tcp dport 22 accept"));
    expect(brief(redirect, { port: 2222 })).toEqual(["sshOk"]);
    const strict = file(chain("nat", "prerouting", -100, "accept", "tcp dport 2222 redirect to :22"), chain("filter", "input", 0, "drop", "tcp dport 2222 accept"));
    expect(says(strict, { port: 2222 })[0]).toMatchObject({ code: "lockout", certain: true, fix: "ssh", with: { port: 22, from: true } });
    const known = { ct: "established", flags: "ack" };
    const masquerade = file(chain("nat", "postrouting", 100, "accept", 'oifname "eth0" masquerade'), chain("filter", "forward", 0, "drop", "ip daddr 10.0.0.20 drop", KNOWN));
    const answer = { path: "fwd", iif: "eth0", oif: "eth1", saddr: "203.0.113.77", daddr: "192.0.2.10", proto: "tcp", sport: 443, dport: 40000, ...known };
    expect(verdict(masquerade, answer)).toBe("unknown");
    expect(verdict(masquerade.replace("ip daddr 10.0.0.20 drop\n", "\n"), answer)).toBe("accept");
    const dnat = file(chain("nat", "prerouting", -100, "accept", "tcp dport 8080 dnat ip to 10.0.0.5:80"), chain("filter", "forward", 0, "drop", "ip daddr 10.0.0.0/24 ct state established,related accept"));
    const later = { path: "fwd", iif: "eth0", oif: "eth1", saddr: "203.0.113.77", daddr: "192.0.2.10", proto: "tcp", sport: 40000, dport: 8080, ...known };
    expect(evaluate(compile(dnat), packetOf(later)).possible).toContain("accept");
    expect(verdict(dnat, later)).not.toBe("drop");
    // Nothing is translated in forward, not even in a chain that runs late: the answer still has the address behind.
    const late = file(chain("nat", "prerouting", -100, "accept", "tcp dport 8080 dnat ip to 10.0.0.5:80"), chain("filter", "forward", 200, "drop", "ip saddr 10.0.0.5 tcp sport 80 ct state established accept"));
    expect(verdict(late, { ...later, iif: "eth1", oif: "eth0", saddr: "10.0.0.5", daddr: "203.0.113.77", sport: 80, dport: 40000 })).toBe("accept");
  });

  test("the suggestion of the other checks is for the chain that stops the packets", () => {
    const at = (text, code) => analyse(compile(text), {}).findings.find((f) => f.code === code);
    const good = chain("filter", "input", 0, "drop", LO, KNOWN, "meta l4proto ipv6-icmp accept", "tcp dport 22 accept");
    expect(at(file(good, chain("filter", "output", 0, "drop", KNOWN)), "noLoopback")).toMatchObject({ fix: "loopbackOut", place: { hook: "output" } });
    expect(at(file(good, chain("filter", "output", 0, "drop", KNOWN)), "noNeighbourOut")).toMatchObject({ fix: "neighbourOut", place: { hook: "output" } });
    expect(at(file(good, chain("filter", "prerouting", -150, "drop", "tcp dport 22 accept")), "noEstablished")).toMatchObject({ fix: "established", place: { hook: "prerouting" } });
  });

  test("who gets in is judged for IPv4 and IPv6 apart, and also when another hook than input decides", () => {
    const codes = (text) => analyse(compile(text), {}).findings.filter((f) => /^(open|no)(Input|Input6|Ipv4|Ipv6|Maybe)$/.test(f.code)).map((f) => `${f.code}${f.certain ? "" : "?"}`);
    const body = (hook, policy, ...more) => chain("filter", hook, 0, policy, LO, KNOWN, "tcp dport 22 accept", ...more);
    const one = (fam, text) => `table ${fam} t {\n${text}}\n`;
    expect(codes(one("inet", body("input", "drop")))).toEqual([]);
    expect(codes(one("ip6", body("input", "drop")))).toEqual(["noIpv4"]);
    expect(codes(one("ip", body("input", "drop")))).toEqual(["openInput6"]);
    expect(codes(one("ip", body("input", "accept")) + one("ip6", body("input", "drop")))).toEqual(["openInput"]);
    expect(codes(one("inet", body("input", "drop", "ip6 hoplimit 3 accept")))).toEqual(["openMaybe?"]);
    expect(codes(one("inet", body("input", "drop", "ip ttl 3 accept")))).toEqual(["openMaybe?"]);
    expect(codes(one("inet", body("prerouting", "drop")))).toEqual([]);
    expect(codes(one("inet", body("prerouting", "accept")))).toEqual(["noInput"]);
    expect(codes(one("inet", body("output", "drop")))).toEqual(["noInput"]);
    expect(codes(one("ip", body("prerouting", "drop")))).toEqual(["openInput6"]);
  });

  test("a review that stops early says which checks are missing, and never that all is well", () => {
    const text = file(chain("filter", "input", 0, "drop", LO, KNOWN, "tcp dport 22 accept", ...Array.from({ length: 300 }, (_, i) => `ip saddr 10.${i % 200}.0.0/16 tcp dport ${i + 100} accept`)));
    const all = analyse(compile(text), {});
    expect(all.unchecked).toEqual([]);
    const cut = analyse(compile(text), {}, { rules: 5, ranges: 50 });
    expect(cut.unchecked.length).toBeGreaterThan(1);
    const said = cut.findings.find((f) => f.code === "unchecked");
    expect(said.args.topics).toEqual(cut.unchecked);
    expect(cut.findings.map((f) => f.code)).not.toContain("sshOk");
    for (const lang of UI_LANGS) for (const topic of cut.unchecked) expect(findingText(said, lang, UI[lang]).why).toContain(UI[lang].topics[topic]);
  });
});

test.describe("connections: compared with the kernel", () => {
  const { logins, answers, kernels } = json("connections.json");
  const lost = (pair) => Boolean(pair) && pair[0] > pair[1];

  // Each case is a real login: a TCP client talks to a listening socket. works: data came through both ways. The
  // pairs are [sent, came through]: news and newsBack for many new logins and the answers to them; more, back and data
  // for the open session: many packets from the client, the answers to those, and data from the server.
  test("what the review says about SSH is what a real login does", () => {
    const seen = {};
    for (const { text, saddr, daddr, port, sport, got, kernel } of logins) {
      const model = compile(text);
      const { findings } = analyse(model, { iif: "eth0", admin: saddr, port });
      const said = findings.find((f) => ["lockout", "sshStall", "sshLimited", "sshOk", "sshNeighbour"].includes(f.code));
      const where = `Linux ${kernel}, ${saddr}:${sport} to ${daddr}:${port}, ${JSON.stringify(got)}\n${text}`;
      expect(said ?? model.bases.length === 0, where).toBeTruthy();
      const hangs = [got.more, got.back, got.data].some(lost);
      const slowed = lost(got.news) || lost(got.newsBack);
      const word = !said ? "nothing" : `${said.code}${said.certain ? "" : "?"}`;
      seen[word] = (seen[word] ?? 0) + 1;
      // The network of the test already knows the addresses, so this login works as long as nothing is asked again.
      if (word === "sshNeighbour") expect([got.works, daddr.includes(":")], where).toEqual([true, true]);
      if (word === "sshOk" || word === "nothing") expect([got.works, hangs, slowed], where).toEqual([true, false, false]);
      if (word === "lockout") expect(got.works, where).toBe(false);
      if (word === "sshStall") expect(got.works && !hangs, where).toBe(false); // a very small limit stops the login itself
      if (word === "sshLimited") expect([got.works, hangs, slowed], where).toEqual([true, false, true]);
      // The steps one by one: the first packet, the answers, the packets after that.
      const { steps, split } = login(model, whoIs({ admin: saddr, port }, PROBE_DEFAULTS));
      if (split) continue;
      if (steps.in.state === "ok") expect([got.syn, lost(got.news)], where).toEqual([true, false]);
      if (steps.in.state === "blocked") expect([got.syn, got.news[1]], where).toEqual([false, 0]);
      if (got.syn && steps.back?.state === "ok") expect(got.answer, where).toBe(true);
      if (got.syn && steps.back?.state === "blocked") expect(got.works, where).toBe(false);
    }
    expect(logins.length).toBeGreaterThan(400);
    for (const word of ["sshOk", "lockout", "sshStall", "sshLimited", "lockout?"]) expect(seen[word], word).toBeGreaterThan(9);
    expect(kernels.length).toBeGreaterThan(1);
  });

  // Some of the rule sets above were mended in this way, and then the login worked in the kernel too.
  test("the suggestions, one after the other, let the login through", () => {
    let mended = 0;
    for (const { text, saddr, port } of logins) {
      const settings = { iif: "eth0", admin: saddr, port };
      const next = (now) => analyse(compile(now), settings).findings.find((f) => ["lockout", "sshStall"].includes(f.code));
      let now = text;
      let left = 9;
      for (let f = next(now); f?.fix; f = next(now)) {
        const lines = now.split("\n");
        lines.splice(f.place.line + 1, 0, `\t\t${FIXES[f.fix].code(settings, f.args, f.with)}`);
        now = lines.join("\n");
        expect(compile(now).errors, now).toEqual([]);
        left -= 1;
        expect(left, now).toBeGreaterThan(0);
        if (!next(now)) mended += 1;
      }
    }
    expect(mended).toBeGreaterThan(100);
  });

  // The first packet of each connection went through the rules, so its translation is real. Then the kernel traced an
  // answer and a later packet.
  test("answers and later packets of translated connections: never a wrong verdict, never a wrong rule", () => {
    let translated = 0;
    let definite = 0;
    let all = 0;
    const flags = { 16: "ack", 18: "syn,ack" };
    for (const { text, first, got, kernel } of answers) {
      const model = compile(text);
      for (const [i, p] of first.entries()) {
        if (!got[i]) continue;
        const [[saddr, daddr, sport, dport], back, more] = got[i];
        const way = { in: { path: "out", oif: p.iif }, out: { path: "in", iif: p.oif }, fwd: { path: "fwd", iif: p.oif, oif: p.iif } }[p.path];
        const proto = p.proto === 6 ? "tcp" : "udp";
        const moved = saddr !== p.daddr || daddr !== p.saddr || sport !== p.dport || dport !== p.sport;
        for (const [real, packet] of [[back, { ...way, saddr, daddr, sport, dport, flags: flags[18] }], [more, { ...p, flags: flags[16] }]]) {
          if (!real) continue;
          const result = evaluate(model, packetOf({ ...packet, proto, ct: "established" }));
          const where = `Linux ${kernel}, ${JSON.stringify(packet)}\n${text}`;
          all += 1;
          translated += moved;
          if (result.verdict === "unknown") expect(result.possible.map(passes), where).toContain(real[0]);
          else expect(passes(result.verdict), where).toBe(real[0]);
          definite += result.verdict !== "unknown";
          if (result.lost || result.unsure.some((u) => u.reason === "order")) continue;
          const rules = result.events.filter((e) => e.t === "rule" && e.r !== "no");
          const name = (e) => `${e.rule.chain.table.name} ${e.rule.chain.name} ${e.rule.chain.rules.indexOf(e.rule)}`;
          for (const e of rules) if (e.r === "yes" && !e.cond) expect(real[1], where).toContain(name(e));
          for (const r of real[1]) expect(rules.map(name), where).toContain(r);
        }
      }
    }
    expect(all).toBeGreaterThan(600);
    expect(translated).toBeGreaterThan(200);
    expect(definite / all).toBeGreaterThan(0.6);
  });
});

test.describe("packets, tests and comparison", () => {
  test("addresses are read and written as they should be", () => {
    for (const [text, back] of [["::", "::"], ["2001:DB8:0:0:1:0:0:1", "2001:db8::1:0:0:1"], ["::ffff:192.0.2.1", "::ffff:192.0.2.1"], ["1:0:0:2:0:0:0:3", "1:0:0:2::3"], ["fe80::1", "fe80::1"]]) expect(format6(parse6(text)), text).toBe(back);
    for (const bad of ["1::2::3", ":1", "1:2:3:4:5:6:7", "12345::", "::1.2.3", "1.2.3.4.5", "256.1.1.1", "01.2.3.4", "", " ", "::1%lo"]) expect(parseAddress(bad), bad).toBe(null);
    expect(parse4("255.255.255.255")).toBe(4294967295);
    expect(formatAddress(4, 0)).toBe("0.0.0.0");
  });
  test("a packet from outside is checked field by field, and survives a round trip", () => {
    for (const id of PACKET_IDS) {
      const p = packetOf(PACKETS[id]);
      expect(packetKey(packetOf(describePacket(p))), id).toBe(packetKey(p));
    }
    const wrong = (more) => makePacket({ ...PACKETS.https, ...more }).errors;
    expect(wrong({ saddr: "x" })).toEqual(["saddr"]);
    expect(wrong({ saddr: "::1" })).toEqual(["family"]);
    expect(wrong({ dport: 70000 })).toEqual(["dport"]);
    expect(wrong({ dport: "1e3" })).toEqual(["dport"]);
    expect(wrong({ iif: "lo" })).toEqual(["iifLo"]);
    expect(wrong({ iif: "a".repeat(16) })).toEqual(["iif"]);
    expect(wrong({ path: "__proto__", ct: "x", flags: "syn,zzz", mark: "0xfffffffff" }).sort()).toEqual(["ct", "flags", "mark", "path"]);
    expect(wrong({ proto: "icmpv6", icmpType: "echo-request" })).toEqual(["icmpFamily"]);
    for (const bad of [null, 5, "x", []]) expect(makePacket(bad).packet).toBe(null);
    expect(PATHS.length * CT_CHOICES.length).toBe(24);
    expect(["syn", "ack", "fin", "syn,fin", ""].map((flags) => stateOf(packetOf({ ...PACKETS.https, flags, ct: "auto" })))).toEqual(["new", "new", "invalid", "invalid", "invalid"]);
    expect(describePacket(replyTo(packetOf(PACKETS.https)))).toMatchObject({ path: "out", oif: "eth0", saddr: "192.0.2.10", daddr: "203.0.113.77", sport: 443, dport: 51000, flags: "syn,ack", ct: "established" });
    expect(replyTo(packetOf(PACKETS.xmas))).toBe(null);
  });
  test("the list of tests: judged, saved, and read back only when it is in order", () => {
    const list = STANDARD.map((s) => readTest({ name: UI.sv.packets[s.id], want: s.want, packet: s.packet }));
    const results = runTests(list, compile(exampleText("web", "en")));
    expect(tally(results)).toEqual({ ok: 12, fail: 0, unknown: 0, total: 12 });
    expect(tally(runTests(list, compile(exampleText("replies", "en")))).fail).toBeGreaterThan(2);
    const back = importTests(exportTests(list));
    expect(back).toMatchObject({ error: null, bad: 0 });
    expect(back.tests).toEqual(list);
    const file = (tests, more = {}) => JSON.stringify({ format: "nftables-lab-tests", version: 1, tests, ...more });
    expect(importTests("{").error).toBe("json");
    expect(importTests("[]").error).toBe("format");
    expect(importTests(file([], { version: 2 })).error).toBe("format");
    expect(importTests("x".repeat(MAX_IMPORT + 1)).error).toBe("size");
    expect(importTests(file(Array(MAX_TESTS + 1).fill(null))).error).toBe("many");
    const mixed = importTests(file([null, 5, { want: "accept" }, { want: "maybe", packet: PACKETS.https }, { name: { a: 1 }, want: "block", packet: PACKETS.https }, { name: "n".repeat(500), want: "drop", packet: PACKETS.https }]));
    expect([mixed.bad, mixed.tests.map((x) => x.name.length)]).toEqual([4, [0, 80]]);
    expect(importTests('{"__proto__":{"format":"nftables-lab-tests"},"tests":[]}').error).toBe("format");
    expect([judge("reject", "block"), judge("reject", "drop"), judge("blocked", "drop"), judge("blocked", "accept"), judge("unknown", "accept"), judge("error", "block")]).toEqual(["ok", "fail", "unknown", "fail", "unknown", "unknown"]);
  });
  test("comparing: the same rules differ in nothing, and one changed port is found at both edges", () => {
    for (const id of ["web", "router", "order"]) {
      const m = compile(exampleText(id, "en"));
      const same = compareRules(m, compile(exampleText(id, "sv")));
      expect(same.changed, id).toEqual([]);
      expect(same.tried).toBeGreaterThan(100);
    }
    const [a, b] = ["8000-8010", "8000-8011"].map((r) => compile(input(`tcp dport ${r} accept`)));
    const { changed } = compareRules(a, b);
    expect(changed.length).toBeGreaterThan(0);
    for (const c of changed) expect([c.packet.dport, c.before, c.after]).toEqual([8011, "drop", "accept"]);
    expect(groups(changed).reduce((n, g) => n + g.items.length, 0)).toBe(changed.length);
    expect(interesting([a, b], {}).length).toBeLessThan(6000);
  });
  test("comparing and testing also look at used-up limits", () => {
    const old = compile(`flush ruleset\n${input("ct state established,related accept\n\t\ttcp dport 22 accept")}`);
    const now = compile(`flush ruleset\n${input("tcp dport 22 limit rate over 10/minute drop\n\t\tct state established,related accept\n\t\ttcp dport 22 accept")}`);
    const session = packetOf({ ...PACKETS.ssh, ct: "established", flags: "ack" });
    expect(difference(old, now, session)).toMatchObject({ before: "accept", after: "drop", limits: "full" });
    expect(difference(old, now, session, { limits: "full" })).toMatchObject({ limits: "full" });
    expect(difference(old, old, session)).toBe(null);
    expect(difference(now, now, session)).toBe(null);
    expect(compareRules(old, now, []).changed.length).toBeGreaterThan(0);
    const tests = [readTest({ name: "", want: "accept", packet: PACKETS.ssh }), readTest({ name: "", want: "block", packet: PACKETS.database })];
    expect(runTests(tests, now)).toEqual([{ verdict: "accept", result: "ok", other: { limits: "full", verdict: "drop" } }, { verdict: "drop", result: "ok", other: null }]);
    expect(runTests(tests, now, { limits: "full" })[0]).toEqual({ verdict: "drop", result: "fail", other: { limits: "free", verdict: "accept" } });
  });

  test("a file that is not fully understood: no chain is said to have decided", () => {
    const model = compile(`${input('iifname "lo" accept')}include "/etc/nftables.d/extra.nft"\n`);
    const result = evaluate(model, packetOf(PACKETS.ssh));
    expect(result.verdict).toBe("unknown");
    expect(result.chains.map((c) => c.decided)).toEqual([null]);
    expect([...lineMarks(result).values()].map((m) => m.mark)).not.toContain("drop");
    expect(traceGroups(result, "en", UI.en).groups[0].rows.at(-1)).toMatchObject({ kind: "policy", mark: "?" });
  });

  test("the trace names the line that decides, in the order of the chains", () => {
    const t = UI.en;
    const model = compile(exampleText("twochains", "en"));
    const result = evaluate(model, packetOf({ ...PACKETS.https, dport: 8443 }));
    const by = decider(result);
    expect(result.verdict).toBe("drop");
    expect(lineMarks(result).get(by.line).mark).toBe("drop");
    const { groups: found } = traceGroups(result, "en", t);
    expect(found.length).toBe(2);
    expect(found[0].chain.base.priority).toBeLessThan(found[1].chain.base.priority);
    expect(verdictText(result, "en", t)).toContain(String(by.line));
  });
});

test.describe("missions, rollout, storage and links", () => {
  const solved = (text, origin, more = {}) => {
    const model = compile(text);
    return solvedBy({ model, origin, codes: new Set(analyse(model, {}).findings.map((f) => f.code)), ...more });
  };

  test("no mission is solved at the start, and each has a solution that nft loads", () => {
    const loaded = new Set(CHECKED.site.accepted);
    for (const id of EXAMPLE_IDS) for (const lang of UI_LANGS) expect(solved(exampleText(id, lang), id), id).toEqual([]);
    for (const m of MISSIONS.filter((x) => x.example)) {
      for (const lang of UI_LANGS) {
        expect(solved(solve(m.id, lang), m.example), m.id).toEqual([m.id]);
        expect(loaded.has(solve(m.id, lang)), m.id).toBe(true);
      }
    }
    const list = STANDARD.map((s) => readTest({ name: "", want: s.want, packet: s.packet }));
    const model = compile(exampleText("web", "en"));
    expect(solvedBy({ model, origin: "web", codes: new Set(), tests: list, results: runTests(list, model) })).toEqual(["suite"]);
    expect(MISSION_IDS.length).toBeGreaterThanOrEqual(10);
  });

  test("the rollout: five short steps around one script, which checks itself", () => {
    const text = exampleText("web", "en");
    for (const lang of UI_LANGS) {
      const t = UI[lang];
      const steps = rollout(text, { port: 2222 }, t.say);
      expect(steps.map((s) => s.id)).toEqual(["install", "try", "login", "keep", "back"]);
      for (const s of steps) expect(t.steps[s.id].name && t.steps[s.id].why && t.where[s.where], s.id).toBeTruthy();
      expect(steps[1].lines).toEqual([`sh /root/nft-try.sh try ${textNumber(text)}`]);
      expect(steps[2].lines.every((l) => l.includes("ControlPath=none -p 2222"))).toBe(true);
      expect(t.steps.login.why).toMatch(/-4.*-6/);
      // Every message exists, and none can end the double quotes, start a command or be changed by an interactive shell.
      const words = Object.entries(t.say);
      expect([...SCRIPT_KEYS].filter((k) => k !== "SUM").sort()).toEqual(words.map(([k]) => k).sort());
      for (const [k, v] of words) expect(v, k).not.toMatch(k.startsWith("c") && /^c[A-Z]/.test(k) ? /["`\\!\n]/ : /["`\\!$\n]/);
      const script = tryScript(t.say);
      expect(steps[0].lines.join("\n")).toContain(script.trimEnd());
      // No tabs (they would complete file names), and no exclamation mark that bash would replace with an old command.
      expect(script).not.toMatch(/\t|![^ =]/);
      expect(script).not.toMatch(/@\w+@/);
      const [sum, size] = script.split("\n")[2].match(/"(\d+) (\d+)"/).slice(1).map(Number);
      expect(cksum(script.split("\n").slice(3).join("\n"))).toEqual({ sum, size });
    }
    // Same code in both languages, and nothing from the reader's text in it.
    const code = (lang) => tryScript(Object.fromEntries(Object.keys(UI[lang].say).map((k) => [k, k]))).split("\n");
    expect(code("sv")).toEqual(code("en"));
    expect(rollout("$(reboot)", { port: "1; reboot" }, UI.en.say).map((s) => s.lines.join("\n")).join("\n")).not.toContain("reboot)");
    // What cksum says about the same bytes (POSIX), and a line break more or less does not matter.
    expect([cksum(""), cksum("å\n"), cksum("flush ruleset\n")]).toEqual([{ sum: 4294967295, size: 0 }, { sum: 511563430, size: 3 }, { sum: 3363672857, size: 14 }]);
    expect(textNumber("a b\r\n")).toBe(textNumber("a b"));
    expect(textNumber("a b")).not.toBe(textNumber("a c"));
    // Spaces and empty lines may change on the way. A line break that is lost may not: a comment would swallow the next line.
    expect(textNumber("\ta  b\n\n\tc \n")).toBe(textNumber("a b\nc\n"));
    expect(textNumber("# a\nb\n")).not.toBe(textNumber("# a b\n"));
  });

  // The script with stand-ins for nft and systemd, in a folder of its own.
  const TABLE = (port, name = "filter") => `table inet ${name} {\n\tchain input {\n\t\ttype filter hook input priority filter; policy drop;\n\t\ttcp dport ${port} accept\n\t}\n}\n`;
  const OLD = `flush ruleset\n${TABLE(22)}`;
  const NEW = `flush ruleset\n${TABLE("{ 22, 443 }")}`;
  const server = (name, conf, running) => startServer(test.info().outputPath(name), UI.en.say, conf, running);
  test.describe("the rollout script", () => {
    test.skip(missing(), "needs Linux and its usual commands");
    test.setTimeout(120_000);

    test("the new rules are kept only by a new login, and are then the ones of the next start", async () => {
      const s = server("kept", OLD);
      const old = s.rules();
      expect(s.say()).toBe(`${UI.en.say.idle}\n`);
      expect(s.say("keep")).toContain(UI.en.say.notWaiting);
      expect(s.say("try")).toContain(UI.en.say.noText);
      s.write("root/new.nft", NEW);
      expect(s.say(`try ${textNumber(`${NEW} `) + 1}`)).toContain(UI.en.say.otherText);
      expect(await s.login(`try ${textNumber(NEW)}`)).toMatch(/^OK/);
      expect(s.timer()).toBe(true);
      const now = s.rules();
      expect(now).toContain("443");
      // A login that is as old as the rules, the console, and a login from the server itself prove nothing.
      expect(await s.login("keep")).toContain(UI.en.say.notNew);
      expect(s.say("keep")).toContain(UI.en.say.notSsh);
      await s.wait(1200);
      expect(await s.login("keep", "192.0.2.1")).toContain(UI.en.say.itself);
      expect([s.read("etc/nftables.conf"), s.timer()]).toEqual([OLD, true]);
      // Edited after try, and never tried: the copy is what counts.
      s.write("root/new.nft", TABLE(1));
      const kept = await s.login("keep");
      expect(kept).toContain(UI.en.say.kept);
      expect(kept).toContain(UI.en.say.textChanged);
      expect([s.read("etc/nftables.conf"), s.timer(), s.saved().length, s.leftover()]).toEqual([NEW, false, 1, []]);
      s.fire();
      expect(s.rules()).toBe(now);
      // Back, and forth again: this time the service was off, so keep has to switch it on.
      expect(s.say("back")).toBe(`${UI.en.say.undone}\n`);
      expect([s.rules(), s.read("etc/nftables.conf"), existsSync(s.at("enabled"))]).toEqual([old, OLD, false]);
      s.write("root/new.nft", NEW);
      expect(s.say("try")).toMatch(/^OK/);
      await s.wait(1200);
      expect(await s.login("keep")).toContain(UI.en.say.kept);
      // What another program adds after that goes with back, so back names it.
      s.write("main/t/inet other", "\t\tof another program\n");
      expect(s.say("back")).toBe(`${UI.en.say.undone}\n${UI.en.say.lost} table inet other\n`);
      expect(s.rules()).toBe(old);
      expect(s.say("try")).toMatch(/^OK/);
      await s.wait(1200);
      expect(await s.login("keep")).toContain(UI.en.say.kept);
      // As if keep had been cut off before the service was on: nothing says that the rules are loaded at the next start.
      rmSync(s.at("enabled"));
      expect(s.say()).toContain(UI.en.say.notEnabled);
      expect(s.say()).not.toContain(UI.en.say.kept);
      expect(s.say("keep")).toBe(`${UI.en.say.kept}\n`);
      expect(existsSync(s.at("enabled"))).toBe(true);
      expect(s.restart()).toBe(now);
      s.stop();
    });

    test("a new try after keep says that back can no longer undo that keep", async () => {
      const s = server("forgets", OLD);
      s.write("root/new.nft", NEW);
      expect(s.say("try")).not.toContain(UI.en.say.forgets);
      await s.wait(1200);
      expect(await s.login("keep")).toContain(UI.en.say.kept);
      s.write("root/new.nft", "nonsense\n");
      const again = s.say("try");
      expect(again).toContain(UI.en.say.forgets);
      expect(again).toContain(UI.en.say.refused);
      expect(s.say("back")).toContain(UI.en.say.nothing);
      expect(s.read("root/nftables.conf-old")).toBe(OLD);
      s.stop();
    });

    test("whatever is repeated, skipped or too late, the old rules come back and nothing is saved", async () => {
      const s = server("undone", OLD);
      const old = s.rules();
      const same = () => [s.rules(), s.read("etc/nftables.conf"), s.timer()];
      s.write("root/new.nft", NEW);
      expect(s.say("try")).toMatch(/^OK/);
      // Starting over while the timer runs must not make the new rules the ones to go back to.
      expect(s.say("try")).toContain(UI.en.say.waiting);
      s.fire();
      expect(same()).toEqual([old, OLD, false]);
      await s.wait(1200);
      expect(await s.login("keep")).toContain(UI.en.say.notWaiting);
      expect(s.say("back")).toContain(UI.en.say.nothing);
      expect(same()).toEqual([old, OLD, false]);
      // Without a timer nothing is loaded.
      s.write("notimer", "");
      expect(s.say("try")).toContain(UI.en.say.noTimer);
      expect(same()).toEqual([old, OLD, false]);
      // Every cut, and a part that is lost, is noticed before anything happens.
      for (const at of [90, 400, 900, 3000, 7000, s.script.length - 9]) {
        for (const text of [s.script.slice(0, at), s.script.slice(0, at) + s.script.slice(at + 9)]) {
          s.install(text);
          for (const word of ["try", "keep", "back"]) expect(s.say(word)).not.toMatch(/^OK/);
          expect([...same(), existsSync(s.at("run/nft-try/waiting"))]).toEqual([old, OLD, false, false]);
        }
      }
      s.stop();
    });

    test("a login proves nothing for rules, files or includes that have changed since", async () => {
      const conf = `${OLD}include "ETC/nftables.d/*.nft"\n`;
      const s = server("changed", conf.replace("ETC", test.info().outputPath("changed/etc")));
      const file = s.read("etc/nftables.conf");
      s.write("root/new.nft", TABLE(8080, "mine"));
      for (const [change, word, back] of [
        [() => s.write("main/t/inet filter", "\t\tby hand\n"), "rulesChanged"],
        // A table of another program may be what lets the login in, and it is not there at the next start.
        [() => s.write("main/t/inet other", TABLE(9, "other")), "rulesChanged"],
        [() => s.write("etc/nftables.d/late.nft", TABLE(25, "late")), "startChanged", () => rmSync(s.at("etc/nftables.d/late.nft"))],
        [() => s.write("etc/nftables.conf", `${file}# mine\n`), "confChanged", () => s.write("etc/nftables.conf", file)],
      ]) {
        expect(s.say("try"), word).toMatch(/^OK/);
        await s.wait(1200);
        change();
        expect(await s.login("keep"), word).toContain(UI.en.say[word]);
        back?.();
        expect(s.say("back"), word).toContain(UI.en.say.undone);
        expect(s.read("etc/nftables.conf"), word).toBe(file);
      }
      s.stop();
    });

    test("a text that does not clear everything is tried and saved as the end of the whole file", async () => {
      // The rules that run let ssh in, but the file does not: the login must not be proved by a rule that is lost.
      const s = server("part", `flush ruleset\n${TABLE(80)}`, `flush ruleset\n${TABLE("{ 22, 80 }")}`);
      s.write("etc/nftables.d/old.nft", TABLE(1));
      s.write("root/new.nft", TABLE(443));
      const before = s.rules();
      expect(s.say("try")).toBe(`${UI.en.say.goes}\n  table inet filter\n${UI.en.say.no} ${UI.en.say.anyway}\n`);
      expect([s.rules(), s.timer()]).toEqual([before, false]);
      const out = s.say("try anyway");
      expect(out).toContain(UI.en.say.added);
      expect(out).toContain(`${UI.en.say.gone} table inet filter`);
      expect(out).toMatch(/there: 9$/m);
      expect(s.rules()).not.toMatch(/22/);
      expect(s.rules()).toMatch(/80[^]*443/);
      const now = s.rules();
      await s.wait(1200);
      expect(await s.login("keep")).toContain(UI.en.say.kept);
      expect(s.read("etc/nftables.conf")).toBe(`flush ruleset\n${TABLE(80)}\n${TABLE(443)}`); // no line that reads a whole folder
      expect(s.restart()).toBe(now);
      // Once more: the same text is not added twice.
      expect(s.say("try")).toContain(UI.en.say.there);
      expect(s.rules()).toBe(now);
      s.stop();
      // What the text does decides, not a word in it.
      const c = server("mention", `flush ruleset\n${TABLE(80)}`);
      c.write("root/new.nft", `# There is no flush ruleset here.\n${TABLE(443)}`);
      expect(c.say("try")).toContain(UI.en.say.added);
      expect(c.rules()).toMatch(/80[^]*443/);
      c.stop();
    });

    test("a file that the next start could not load is never loaded, and never saved", async () => {
      const s = server("refused", OLD);
      const old = s.rules();
      s.write("enabled", "");
      s.write("root/more.nft", TABLE(25, "more"));
      for (const [text, word] of [[`include "${s.at("etc")}/nftables.conf"\n`, "refused"], [`flush ruleset\ninclude "${s.at("etc")}/nftables.conf"\n`, "refused"], ["flush ruleset\ntable inet t {\n\tsyntax\n}\n", "refused"], ["flush ruleset\ntable inet t {\n\tiif nosuch0\n}\n", "byName"]]) {
        s.write("root/new.nft", text);
        expect(s.say("try"), text).toContain(UI.en.say[word]);
        expect([s.rules(), s.read("etc/nftables.conf"), s.timer()], text).toEqual([old, OLD, false]);
      }
      // The file cannot be written: said plainly, and the old rules are back after the three minutes.
      s.write("root/new.nft", NEW);
      expect(s.say("try")).toMatch(/^OK/);
      await s.wait(1200);
      mkdirSync(s.at("etc/nftables.conf.nft-try"));
      expect(await s.login("keep")).toContain(UI.en.say.notWritten);
      expect([s.read("etc/nftables.conf"), s.timer()]).toEqual([OLD, true]);
      s.fire();
      expect(s.restart()).toBe(old);
      s.stop();
    });

    test("tables of other programs, and access that ends by itself, are listed first; only the word anyway goes on", async () => {
      const mine = TABLE("{ 22, 443 }");
      const ban = TABLE("{ 22 } drop", "f2b-table");
      const s = server("others", OLD, `${OLD}${ban}`);
      const old = s.rules();
      s.write("enabled", "");
      s.write("bin/systemctl", s.read("bin/systemctl").replace('case "$*" in', 'case "$*" in\n  "is-active fail2ban") exit 0;;'));
      const stopped = (out) => {
        expect(out).toMatch(/^NOT OK.*anyway/m);
        expect([s.rules(), s.read("etc/nftables.conf"), s.timer(), existsSync(s.at("run/nft-try/waiting"))]).toEqual([old, OLD, false, false]);
      };
      for (const text of [mine, `flush ruleset\n${mine}`]) {
        s.write("root/new.nft", text);
        for (const word of ["try", `try ${textNumber(text)}`]) {
          const out = s.say(word);
          expect(out).toContain(`${UI.en.say.goes}\n  table inet f2b-table\n`);
          expect(out).not.toContain("table inet filter"); // that one the file gives
          stopped(out);
        }
      }
      // The number of another text, and words that mean nothing, do not count as a yes.
      expect(s.say("try 1 anyway")).toContain(UI.en.say.otherText);
      for (const word of ["try yes", "try anywayy", "try 12x", 'try ""', "try any way"]) expect(s.say(word), word).toContain(UI.en.say.usage);
      expect(s.rules()).toBe(old);
      const out = s.say(`try ${textNumber(s.read("root/new.nft"))} anyway`);
      expect(out).toMatch(/^OK/);
      expect(out).toContain(`${UI.en.say.gone} table inet f2b-table`);
      expect(out).toContain(UI.en.say.pause);
      expect(s.rules()).not.toContain("f2b-table");
      expect(s.say("back")).toContain(UI.en.say.undone);
      expect(s.rules()).toBe(old);

      // A set with a time, as nft lists it, and rules that go by the clock or by a quota.
      const timed = server("ends", OLD);
      const inner = (line) => `flush ruleset\ntable inet filter {\n\tset adm {\n\t\ttype ipv4_addr\n\t\tflags timeout\n\t\telements = { 198.51.100.7${line === "" ? " timeout 5m expires 4m59s" : ""} }\n\t}\n\tchain input {\n\t\ttcp dport 22 ${line} accept\n\t}\n}\n`;
      for (const [line, shown] of [["", "inet filter: set adm"], ['meta hour "08:00"-"17:00"', "inet filter: tcp dport 22 meta hour"], ["quota 25 mbytes", "inet filter: tcp dport 22 quota"]]) {
        timed.write("root/new.nft", inner(line));
        const out = timed.say("try");
        expect(out, line).toContain(`${UI.en.say.fades}\n  ${shown}`);
        expect(out, line).toMatch(/^NOT OK.*anyway/m);
        expect(timed.timer(), line).toBe(false);
      }
      timed.write("root/new.nft", inner("counter"));
      expect(timed.say("try")).toMatch(/^OK/);
      timed.say("back");
      timed.write("root/new.nft", inner(""));
      expect(timed.say("try anyway")).toMatch(/^OK/);
      await timed.wait(1200);
      expect(await timed.login("keep")).toContain(`${UI.en.say.fades}\n  inet filter: set adm`);
      s.stop();
      timed.stop();
    });

    test("rules that nft cannot put back: iptables does it, and without iptables nothing is loaded", async () => {
      const xt = `flush ruleset\ntable ip filter {\n\tchain INPUT {\n\t\tcounter accept\n\t}\n}\n${TABLE(22)}`;
      const s = server("iptables", OLD, xt);
      // Made by iptables: nft lists it, but cannot read its own list.
      s.write("main/t/ip filter", s.read("main/t/ip filter").replace("counter accept", 'xt match "recent" counter drop'));
      const old = s.rules();
      s.write("root/new.nft", NEW);
      expect(s.say("try anyway")).toContain(`${UI.en.say.gone} table ip filter`);
      expect(s.rules()).not.toContain("xt match");
      s.fire();
      expect(s.rules()).toBe(old);
      s.write("bin/iptables-nft-restore", "#!/bin/sh\nexit 1\n");
      expect(s.say("try anyway")).toContain(UI.en.say.noWay);
      expect([s.rules(), s.timer()]).toEqual([old, false]);
      s.stop();
    });
  });

  test("what is stored is checked: progress, and the reader's own text", () => {
    const [q] = QUESTIONS;
    const good = formatProgress({ answers: { [q.id]: 1 }, solved: ["six"] });
    expect(parseProgress(good)).toEqual({ status: "ok", progress: { answers: { [q.id]: 1 }, solved: ["six"] } });
    expect(parseProgress(null).status).toBe("none");
    for (const bad of ["", "{", "[]", '{"v":2}', '{"v":1,"answers":[],"solved":[]}', "x".repeat(5000)]) expect(parseProgress(bad).status, bad.slice(0, 20)).toBe("corrupt");
    expect(parseProgress(JSON.stringify({ v: 1, answers: { [q.id]: 99, zz: 1, __proto__: 1 }, solved: ["zz", 5] })).progress).toEqual({ answers: {}, solved: [] });
    const own = { text: "table inet t\n", old: "x", origin: "web", settings: { iif: "wan0", admin: "192.0.2.4", port: 2222 }, packet: packetOf(PACKETS.ssh6 ?? PACKETS.https6), tests: [readTest({ name: "a", want: "block", packet: PACKETS.https })] };
    expect(parseOwn(formatOwn(own)).own).toEqual(own);
    for (const bad of ["{", '{"v":1}', '{"v":1,"text":5,"tests":[]}', JSON.stringify({ v: 1, text: "a".repeat(MAX_INPUT + 1), tests: [] })]) expect(parseOwn(bad).status).toBe("corrupt");
    expect(readSettings({ iif: 5, admin: "x".repeat(100), port: "abc" })).toEqual({ iif: "", admin: "", port: 22 });
    expect(score({ [q.id]: q.answer })).toEqual({ answered: 1, correct: 1, total: QUESTIONS.length });
    for (const key of Object.values(KEYS)) expect(key.startsWith(`${NS}.`)).toBe(true);
    expect(NS).toBe("sites.nftables-lab");
  });

  test("links carry names of ready-made things only", () => {
    for (const example of EXAMPLE_IDS) for (const packet of ["https", "ssh"]) for (const limits of LIMITS) {
      const state = { example, packet, limits, old: example === "web" ? null : "web" };
      const hash = formatHash(state);
      expect(parseHash(hash).state ?? defaultState()).toEqual(state);
      expect(hash.length).toBeLessThan(MAX_HASH);
      expect(hash).toMatch(/^(#[\w=&-]+)?$/);
    }
    expect(parseHash("#e=nope&p=https&zz=1&l=%00")).toMatchObject({ state: { example: DEFAULT_EXAMPLE, packet: "https", limits: "free" }, invalid: ["e", "zz", "l"] });
    expect(parseHash(`#e=${"a".repeat(400)}`).state).toBe(null);
    expect(parseHash("#quiz")).toMatchObject({ plain: true, state: null });
    expect([plainTarget("#quiz"), plainTarget("#<script>"), plainTarget("")]).toEqual(["quiz", null, null]);
  });
});

test.describe("texts and code", () => {
  const paths = (value, at = "") => (value !== null && typeof value === "object" ? Object.entries(value).flatMap(([k, v]) => paths(v, `${at}.${k}`)) : [[at, value]]);
  const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
  test("Swedish and English have the same keys, the same places to fill in, and no empty text", () => {
    for (const [name, table] of Object.entries({ UI, ERRORS, REASONS, FINDINGS })) {
      const [en, sv] = [paths(table.en), paths(table.sv)];
      expect(sv.map(([k]) => k), name).toEqual(en.map(([k]) => k));
      en.forEach(([k, text], i) => {
        expect(text.trim() && sv[i][1].trim(), `${name}${k}`).toBeTruthy();
        expect(holes(sv[i][1]), `${name}${k}`).toEqual(holes(text));
      });
    }
    const rows = ROWS.map(([key]) => key);
    expect(rows.filter((k, i) => rows.indexOf(k) !== i), "a key that is written twice").toEqual([]);
    const html = read("index.html");
    const keys = [...html.matchAll(/data-i18n(?:-label|-title)?="([\w.]+)"/g)].map(([, key]) => key);
    expect(keys.length).toBeGreaterThan(80);
    for (const key of keys) expect(typeof key.split(".").reduce((at, part) => at?.[part], UI.en), key).toBe("string");
  });
  test("every id that the code can return has words", () => {
    for (const t of Object.values(UI)) {
      expect(Object.keys(t.examples)).toEqual([...EXAMPLE_IDS]);
      expect(Object.keys(t.packets).sort()).toEqual([...PACKET_IDS].sort());
      expect(Object.keys(t.missions)).toEqual([...MISSION_IDS]);
      expect(Object.keys(t.limitNames)).toEqual([...LIMITS]);
      for (const s of rollout(exampleText("web", "en"), {}, t.say)) expect(t.steps[s.id].name && t.steps[s.id].why && t.where[s.where]).toBeTruthy();
    }
    const code = ["parser.js", "compile.js", "lexer.js"].map(read).join("\n");
    for (const [, name] of code.matchAll(/(?:\bbad\(|\.fail\(|report\(\{ code: )"(\w+)"/g)) expect(ERRORS.en[name], name).toBeTruthy();
    for (const [, name] of code.matchAll(/(?:unclear\(|beyond\(|reason: )"(\w+)"/g)) expect(REASONS.en[name], name).toBeTruthy();
    for (const [, name] of read("engine.js").matchAll(/(?:doubt\(|natReason = |return )"((?:nat|no|reroute|order|steps|rule|opaque)\w*)"/g)) if (!["no", "nat"].includes(name)) expect(REASONS.en[name], name).toBeTruthy();
    for (const [, name] of `${read("analysis.js")}${read("app.js")}`.matchAll(/(?:\badd\(|code: )"(\w+)"/g)) expect(FINDINGS.en[name], name).toBeTruthy();
  });
  test("quiz, glossary and sources are complete", () => {
    expect(QUESTIONS.length).toBe(12);
    for (const q of QUESTIONS) {
      expect(q.en.options.length).toBe(q.sv.options.length);
      expect(q.answer).toBeLessThan(q.en.options.length);
      expect(SOURCES.map((s) => s.id)).toContain(q.src);
    }
    expect(new Set(QUESTIONS.map((q) => q.answer)).size).toBe(3);
    expect(TERMS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(TERMS.map((x) => x.id)).size).toBe(TERMS.length);
    expect(searchTerms("CONNTRACK", "en").length).toBeGreaterThan(0);
    expect(searchTerms("zzzz", "sv")).toEqual([]);
    for (const s of SOURCES) {
      expect(isSafeUrl(s.url), s.url).toBe(true);
      expect(UI.en.how[s.how] && UI.sv.how[s.how]).toBeTruthy();
    }
    for (const bad of ["javascript:alert(1)", "http://example.org", "https://a:b@example.org", "x"]) expect(isSafeUrl(bad)).toBe(false);
    expect(EXAMPLE_IDS.length).toBeGreaterThanOrEqual(8);
    expect(exampleOf(exampleText("web", "sv"))).toBe("web");
    expect(PROBE_DEFAULTS.port).toBe(22);
  });
  test("one version token everywhere, and the code keeps to the rules of the content policy", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(60);
    expect(refs.filter((r) => r.token !== token), "run: node sites/nftables-lab/tests/version.mjs --write").toEqual([]);
    for (const file of assetFiles().filter((n) => n.endsWith(".js"))) {
      expect(read(file), file).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|fetch\(|XMLHttpRequest|WebSocket|sendBeacon/);
      expect(read(file), file).not.toMatch(/\.style\.(?!setProperty)/);
    }
    const html = read("index.html");
    expect(html).toContain("default-src 'self'");
    expect(html).not.toMatch(/\sstyle=|<style|\son\w+=/);
  });
  test("the browser's language is used until one is chosen", () => {
    expect(pickUiLang(null, ["fr", "sv-FI"])).toBe("sv");
    expect(pickUiLang("en", ["sv"])).toBe("en");
    expect(pickUiLang("xx", null)).toBe("en");
    expect(fill("{a} {b}", { a: "{b}" })).toBe("{b} {b}");
  });
});
