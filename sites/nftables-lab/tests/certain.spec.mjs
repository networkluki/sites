// Node-only tests of when the review may be certain: logins over IPv6 when nobody remembers anybody and logins before and
// after elements time out, both from networks.json (regenerate.py: real kernels), and files where a part is not understood.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { analyse } from "../analysis.js";
import { compile } from "../compile.js";
import { evaluate } from "../engine.js";
import { EXAMPLE_IDS, exampleText } from "../examples.js";
import { findingText } from "../explain.js";
import { UI, UI_LANGS } from "../i18n.js";
import { makePacket } from "../packet.js";
import { FILES, SOLUTIONS, solve } from "./cases.mjs";

const { neighbours, timed, kernels } = JSON.parse(readFileSync(new URL("networks.json", import.meta.url), "utf8"));
const FAR6 = { iif: "eth0", admin: "2001:db8:ffff::7", port: 22 };
const V4 = { iif: "eth0", admin: "198.51.100.7", port: 22 };
const review = (text, who = V4) => {
  const model = compile(text);
  expect(model.errors, text).toEqual([]);
  return analyse(model, who);
};
const brief = (text, who) => review(text, who).findings.map((f) => `${f.code}${f.certain ? "" : "?"}`);
const file = (rules, more = "") => `flush ruleset\ntable inet f {\n${more}\tchain i {\n\t\ttype filter hook input priority 0; policy drop;\n\t\tct state established,related accept\n\t\tiif lo accept\n${rules.map((r) => `\t\t${r}\n`).join("")}\t}\n}\n`;
const SSH = "tcp dport 22 accept";
const LOGIN = /^(lockout|partialSsh|ssh(?!World))/;

test.describe("neighbours: logins over IPv6 with empty memories", () => {
  // far: through a router with a link-local address; global: the router has a global one too; near: the admin is on the network.
  test("sshOk means that all three logins got in, and a certain warning that one of them did not", () => {
    const seen = {};
    for (const { text, got, kernel } of neighbours) {
      const { findings } = review(text, FAR6);
      const said = findings.filter((f) => LOGIN.test(f.code));
      const where = `Linux ${kernel}: ${got.join()} got in\n${said.map((f) => `${f.code} ${f.certain}`)}\n${text}`;
      expect(said.length, where).toBeGreaterThan(0);
      for (const f of said) {
        seen[`${f.code}${f.certain ? "" : "?"}`] = (seen[`${f.code}${f.certain ? "" : "?"}`] ?? 0) + 1;
        if (f.code === "sshOk" || f.code === "sshTaken") expect(got, where).toHaveLength(3);
        if (!f.certain) continue;
        if (f.code === "lockout") expect(got.filter((way) => way !== "near"), where).toEqual([]); // near is another address than the review's
        if (f.code === "sshNeighbour") expect(got.length, where).toBeLessThan(3);
      }
      const lost = findings.find((f) => f.code === "noNeighbour" && f.certain);
      if (lost) expect(got.length, where).toBeLessThan(3);
    }
    expect(neighbours.length).toBeGreaterThan(60);
    for (const word of ["sshOk", "sshNeighbour", "sshNeighbour?"]) expect(seen[word], word).toBeGreaterThan(3);
    expect(kernels.length).toBeGreaterThan(1);
  });

  test("questions to a group, in frames to a group, and answers from global addresses count", () => {
    const nd = "icmpv6 type { nd-neighbor-solicit, nd-neighbor-advert, nd-router-advert } accept";
    const all = "meta l4proto { icmp, ipv6-icmp } accept";
    expect(brief(file([nd, SSH]), FAR6)).toContain("sshOk");
    for (const stop of ["meta pkttype { broadcast, multicast } drop", "meta pkttype != host drop", "ip6 daddr ff00::/8 drop", "ip6 daddr ff02::1:ff00:0/104 drop"]) {
      const said = brief(file([stop, nd, SSH]), FAR6);
      expect(said, stop).toEqual(expect.arrayContaining(["sshNeighbour", "noNeighbour"]));
      expect(said, stop).not.toContain("sshOk");
      expect(brief(file([nd, stop, SSH]), FAR6), stop).toContain("sshOk");
      expect(brief(file([stop, nd, SSH]), V4), stop).toContain("sshOk"); // IPv4 asks with ARP, which is not in inet
    }
    for (const only of ["ip6 saddr fe80::/10", "ip6 saddr { fe80::/10, 2001:db8::/32 }", "ip6 saddr 2000::/3", "ip6 daddr 2000::/3"]) {
      const said = brief(file([`${only} ${nd}`, SSH]), FAR6);
      expect(said, only).not.toContain("sshOk");
      expect(said.some((c) => /^sshNeighbour/.test(c)), only).toBe(true);
    }
    expect(brief(file(["ip6 saddr { fe80::/10, 2000::/3, :: } " + nd, SSH]), FAR6)).toContain("sshOk");
    // One message and one kind of neighbour only: a router with a global address does not find the server.
    for (const [from, part] of [["2000::/3", "near"], ["fe80::/10", "link"]]) {
      const { findings } = review(file([`ip6 saddr ${from} ip6 daddr ff00::/8 icmpv6 type nd-neighbor-solicit drop`, nd, SSH]), FAR6);
      expect(findings.find((f) => f.code === "sshNeighbour"), part).toMatchObject({ certain: false, args: { parts: [part] } });
      expect(findings.find((f) => f.code === "someNeighbours"), part).toMatchObject({ certain: true, line: 7, args: { parts: [part] } });
    }
    // Two warnings with a line each: some addresses are stopped at one, the check for taken addresses at the other.
    const { findings } = review(file([`ip6 saddr 2a00::/16 ${nd.replace("accept", "drop")}`, `ip6 saddr :: ${nd.replace("accept", "drop")}`, nd, SSH]), FAR6);
    expect(findings.find((f) => f.code === "sshNeighbour")).toMatchObject({ certain: false, line: 7, args: { parts: ["some"] } });
    expect(findings.find((f) => f.code === "someNeighbours")).toMatchObject({ certain: true, line: 8, args: { parts: ["taken"] } });
    // Answers go out as well: from the server, to the group when nobody asked, and to both kinds of address.
    const out = (rule) => file([all, SSH]).replace(/\}\n$/, `\tchain o {\n\t\ttype filter hook output priority 0; policy drop;\n\t\tct state established,related accept\n\t\t${rule}\n\t}\n}\n`);
    expect(brief(out("meta l4proto ipv6-icmp accept"), FAR6)).toContain("sshOk");
    for (const rule of ["ip6 daddr fe80::/10 meta l4proto ipv6-icmp accept", "ip6 daddr ff02::/16 meta l4proto ipv6-icmp accept", "icmpv6 type nd-neighbor-solicit accept", "icmpv6 type nd-neighbor-advert accept"]) expect(brief(out(rule), FAR6), rule).not.toContain("sshOk");
    for (const rule of ["icmpv6 type nd-neighbor-solicit accept", "icmpv6 type nd-neighbor-advert accept"]) expect(brief(out(rule), FAR6), rule).toEqual(expect.arrayContaining(["sshNeighbour", "noNeighbourOut"]));
    expect(brief(`${file([SSH])}table arp a {\n\tchain i {\n\t\ttype filter hook input priority 0; policy drop;\n\t}\n}\n`, V4)).not.toContain("sshOk");
  });
});

test.describe("what changes by itself is never certain", () => {
  test("logins before and after elements time out are what the review says", () => {
    const seen = {};
    for (const { text, got, kernel } of timed) {
      const { findings, login } = review(text, { iif: "eth0", admin: "10.0.0.2", port: 22 });
      const ends = findings.find((f) => f.code === "sshEnds");
      const where = `Linux ${kernel}: ${JSON.stringify(got)}, page: ${login.state} ${ends?.args.rest}\n${text}`;
      const word = ends ? `${login.state} ${ends.args.rest}` : login.state;
      seen[word] = (seen[word] ?? 0) + 1;
      if (login.state === "ok") expect(got, where).toEqual({ first: true, later: true, open: true });
      if (login.state === "blocked") expect([got.first, got.later], where).toEqual([false, false]);
      if (login.state !== "ends") continue;
      expect([got.first, got.later], where).toEqual([true, false]);
      expect(ends, where).toBeTruthy();
      if (ends.args.rest !== "some") expect(got.open, where).toBe(ends.args.rest === "new");
    }
    expect(timed.length).toBeGreaterThan(90);
    for (const word of ["ok", "blocked", "unsure", "ends new", "ends all"]) expect(seen[word], word).toBeGreaterThan(0);
  });

  test("elements with a time, a time for the whole set, and a map with verdicts: a warning, and the time in words", () => {
    const set = (body) => `\tset adm {\n\t\ttype ipv4_addr\n${body.map((b) => `\t\t${b}\n`).join("")}\t}\n`;
    const use = "ip saddr @adm tcp dport 22 accept";
    const ways = {
      element: [set(["flags timeout", "elements = { 198.51.100.7 timeout 5m }"]), use],
      expires: [set(["flags timeout", "elements = { 198.51.100.7 timeout 1h expires 5m }"]), use],
      whole: [set(["timeout 5m", "elements = { 198.51.100.7 }"]), use],
      map: ["\tmap m {\n\t\ttype inet_service : verdict\n\t\tflags timeout\n\t\telements = { 22 timeout 5m : accept }\n\t}\n", "tcp dport vmap @m"],
    };
    for (const [name, [more, rule]] of Object.entries(ways)) {
      const text = file([rule], more);
      const { findings } = review(text);
      expect(findings.map((f) => f.code), name).not.toContain("sshOk");
      expect(findings.find((f) => f.code === "sshEnds"), name).toMatchObject({ severity: "danger", certain: true });
      expect(findings.map((f) => f.code), name).toContain("timedSet");
      for (const lang of UI_LANGS) {
        const { title, why } = findingText(findings.find((f) => f.code === "sshEnds"), lang, UI[lang]);
        expect(`${title} ${why}`, name).toMatch(/\b5m\b/);
      }
    }
    expect(brief(file([use], set(["elements = { 198.51.100.7 }"])))).toContain("sshOk");
    expect(brief(file([use], set(["flags timeout", "elements = { 198.51.100.7 }"])))).toContain("sshOk");
    // The other way: what is shut now may open by itself.
    const shut = file(["tcp dport @shut drop", "accept"], "\tset shut {\n\t\ttype inet_service\n\t\tflags timeout\n\t\telements = { 8080 timeout 5m, 22 timeout 5m }\n\t}\n");
    const { findings, open } = review(shut);
    expect(open.ranges.find((r) => r.proto === "tcp" && r.fam === 4 && r.from <= 8080 && r.to >= 8080)).toMatchObject({ kind: "unknown" });
    expect(findings.find((f) => f.code === "lockout")).toMatchObject({ certain: false });
  });

  test("time, traffic and counters: neither open nor shut for certain", () => {
    const more = "\tquota q {\n\t\tover 25 mbytes\n\t}\n\tlimit l {\n\t\trate 5/minute\n\t}\n\tset dyn {\n\t\ttype ipv4_addr\n\t\tflags dynamic,timeout\n\t\ttimeout 1h\n\t}\n";
    const conditions = ['meta hour "08:00"-"17:00"', 'meta day "Monday"', "meta time > 1700000000", "quota until 500 mbytes", "quota over 500 mbytes", 'quota name "q"', 'limit name "l"', "ct count 3", "ct count over 3", "last used never", "ct packets > 100", "ct bytes > 1000", "ct expiration > 30s", "numgen inc mod 2 0", "limit rate 10 kbytes/second"];
    for (const c of conditions) {
      const states = [file([`tcp dport 22 ${c} accept`], more), file([`tcp dport 22 ${c} drop`, SSH], more)].map((text) => {
        const { findings, login } = review(text);
        expect(findings.filter((f) => LOGIN.test(f.code) && f.certain), text).toEqual([]);
        return login.state;
      });
      expect(states, c).toEqual(["unsure", "unsure"]);
      const { open } = review(file([`tcp dport 80 ${c} drop`, "tcp dport 80 accept"], more));
      expect(open.ranges.filter((r) => r.proto === "tcp" && r.from <= 80 && r.to >= 80).map((r) => r.kind), c).toEqual(["unknown", "unknown"]);
    }
    // A stranger can fill the set, and then the rule no longer stops anybody.
    const { open } = review(file(["tcp dport 80 add @dyn { ip saddr } drop", "tcp dport 80 accept"], more));
    expect(open.ranges.find((r) => r.proto === "tcp" && r.fam === 4 && r.from <= 80 && r.to >= 80)).toMatchObject({ kind: "unknown" });
  });
});

test.describe("packets of a connection are not alike", () => {
  // The answer to the first packet, plain acknowledgements and packets with data differ in flags, and rules may see that.
  const chains = (input, output) => {
    const chain = (hook, rules) => (rules ? `\tchain ${hook} {\n\t\ttype filter hook ${hook} priority 0; policy drop;\n\t\tmeta l4proto udp accept\n${rules.map((r) => `\t\t${r}\n`).join("")}\t}\n` : "");
    return `flush ruleset\ntable ip t {\n${chain("input", input)}${chain("output", output)}}\n`;
  };
  const about = (text, topic) => review(text).findings.filter((f) => ["noEstablished", "outputShut"].includes(f.code) || f.args.topics?.includes(topic)).map((f) => [f.code, f.certain, f.line, f.args.reason?.reason]);
  const DATA = "tcp flags & psh == psh accept";
  const OPENING = "tcp flags & (syn | ack) == (syn | ack) accept";
  const ACK = "tcp flags & (syn | ack | psh) == ack accept";

  test("answers to the server's own connections: each kind can be stopped by itself", () => {
    expect(about(chains([OPENING, ACK, DATA]), "reply")).toEqual([]);
    for (const rules of [[ACK, DATA], [OPENING, ACK], [OPENING]]) expect(about(chains(rules), "reply"), rules.join("; ")).toEqual([["noEstablished", true, 4, undefined]]);
    expect(about(chains([OPENING, DATA]), "reply")).toEqual([["maybeStopped", false, 4, "onlyData"]]);
    expect(about(chains(["tcp flags & psh == psh drop", "ct state established accept"]), "reply")).toEqual([["noEstablished", true, 6, undefined]]);
  });

  test("the server's own packets after the first one", () => {
    const first = "tcp flags & (syn | ack) == syn accept";
    expect(about(chains(null, [first, ACK, DATA]), "out")).toEqual([]);
    expect(about(chains(null, [first, ACK]), "out")).toEqual([["outputShut", true, 4, undefined]]);
    expect(about(chains(null, [first, DATA]), "out")).toEqual([["maybeStopped", false, 4, "onlyData"]]);
  });

  test("a login where only packets with data get through may work, so it is neither shut out nor let in for certain", () => {
    for (const text of [chains(["tcp dport 22 tcp flags syn accept", DATA]), chains(null, ["tcp sport 22 tcp flags & syn == syn accept", DATA])]) {
      const f = review(text).findings.find((x) => LOGIN.test(x.code));
      expect([f.code, f.certain, f.args.reason?.reason], text).toEqual(["lockout", false, "onlyData"]);
      for (const lang of UI_LANGS) expect(findingText(f, lang, UI[lang]).why).toContain({ sv: "hänga sig", en: "hang" }[lang]);
    }
  });
});

test.describe("a part that is not understood", () => {
  const D = "\tchain D {\n\t\ttcp dport 80 accept\n\t}\n";
  const A = "\tset a {\n\t\ttype ipv4_addr\n\t\telements = { 192.0.2.7 }\n\t}\n";
  const about = (text) => review(text).findings.filter((f) => f.certain && ["unusedChain", "unusedSet", "emptySet", "unusedDefine"].includes(f.code)).map((f) => `${f.code} ${f.args.name}`);

  test("names in it count as used, and a set that cannot be read is not called empty", () => {
    const used = {
      jump: file(["fib daddr type local counter jump D"], D),
      map: file(["fib daddr type vmap { local : jump D }"], D),
      variable: `define GO = { local : jump D }\n${file(["fib daddr type vmap $GO"], D)}`,
      set: file(["ct original ip saddr @a accept"], A),
      behind: file(["fib daddr type local ip saddr @a accept"], A),
      marks: file(["meta mark set ip saddr map @g"], "\tmap g {\n\t\ttype ipv4_addr : mark\n\t\telements = { 192.0.2.7 : 1 }\n\t}\n"),
      addresses: file(["ether saddr @e accept"], "\tset e {\n\t\ttype ether_addr\n\t\telements = { 00:11:22:33:44:55 }\n\t}\n"),
      added: `${file([], D)}add rule inet f i fib daddr type local jump D\n`,
      element: `${file(["ether saddr vmap @v"], `${D}\tmap v {\n\t\ttype ether_addr : verdict\n\t}\n`)}add element inet f v { 00:11:22:33:44:55 : jump D }\n`,
      included: file([SSH, 'include "/etc/x.nft"'], `${D}${A}`),
    };
    for (const [name, text] of Object.entries(used)) expect(about(text), name).toEqual([]);
    expect(about(file([SSH], `${D}${A}`)).sort()).toEqual(["unusedChain D", "unusedSet a"]);
    expect(about(file(["ip saddr @b accept"], "\tset b {\n\t\ttype ipv4_addr\n\t}\n"))).toEqual(["emptySet b"]);
  });

  // The rule of the page: "certain" is true for the file whatever the unread part does. So hiding a condition behind one that
  // may hold or not, or hiding how a rule goes on, can take certain findings away, never add one that was false for the file.
  test("hiding any part of any file adds no certain finding that was false before", () => {
    const texts = { ...FILES, ...Object.fromEntries([...EXAMPLE_IDS.map((id) => [id, exampleText(id, "en")]), ...Object.keys(SOLUTIONS).map((id) => [`solved ${id}`, solve(id, "en")])]) };
    // These follow from openInput, noNeighbour and so on, and are only written out when that is no longer certain.
    const follows = { openSport: "openInput", openFlags: "openInput", openWide: "openInput", openUdp: "openInput", openGroup: "openInput", someNeighbours: "noNeighbour", openIpv4: "openInput", openIpv6: "openInput" };
    const dead = ["shadowed", "never"];
    const named = ["unusedChain", "unusedSet", "unusedDefine", "emptySet"];
    let tried = 0;
    for (const [name, text] of Object.entries(texts)) {
      const model = compile(text);
      if (model.status !== "ok") continue;
      for (const who of [V4, FAR6]) {
        const before = analyse(model, who).findings.filter((f) => f.certain);
        const known = new Set(before.flatMap((f) => [f.code, `${f.code} ${f.args.name ?? f.line}`]));
        for (const rule of model.rules) for (const [i, s] of rule.stmts.entries()) {
          if (s.s === undefined) continue;
          const end = rule.stmts[i + 1]?.s;
          const changes = [`${text.slice(0, s.s)}fib daddr type != blackhole ${text.slice(s.s)}`];
          if (s.op === "match" && end) changes.push(`${text.slice(0, s.s)}fib daddr type local ${text.slice(end)}`);
          for (const [k, changed] of changes.entries()) {
            tried += 1;
            const after = compile(changed);
            expect(after.errors, `${name}\n${changed}`).toEqual([]);
            for (const f of analyse(after, who).findings) {
              if (!f.certain || f.code === "version") continue;
              if (k && named.includes(f.code) && text.slice(s.s, end).includes(f.args.name)) continue; // the name went away with the condition
              const key = named.includes(f.code) || dead.includes(f.code) ? `${f.code} ${f.args.name ?? f.line}` : f.code;
              const other = dead.includes(f.code) ? `${dead.find((d) => d !== f.code)} ${f.line}` : follows[f.code];
              expect(known.has(key) || known.has(other), `${name}: ${key} is new\n${changed}`).toBe(true);
            }
          }
        }
      }
    }
    expect(tried).toBeGreaterThan(500);
  });

  test("a place where another file is read in may close the chain: nothing after it is certain", () => {
    const text = file(['include "/etc/x.nft"', SSH]);
    const { packet } = makePacket({ path: "in", iif: "eth0", saddr: "203.0.113.9", daddr: "192.0.2.10", proto: "tcp", sport: 50000, dport: 22, flags: "syn", ct: "new" });
    expect(evaluate(compile(text), packet).verdict).toBe("unknown");
    expect(review(text).findings.filter((f) => LOGIN.test(f.code) && f.certain)).toEqual([]);
  });
});
