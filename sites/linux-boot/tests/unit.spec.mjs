// The page's own modules in Node: the boot model, the faults and repairs, the dependency engine and
// the fstab reader (also against what systemd 255 answered, tests/fixtures.json), the other readers,
// the security table, missions, storage, the address, both languages, version tokens and static rules.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { KINDS, MAX_EVENTS, STAGES, buildBoot, shownAt, stageAt, stageStates } from "../boot.js";
import { FRAME_CAP_MS, LONG_WAIT_MS, SPEEDS, advance, frameTime, hurry, parseSpeed } from "../clock.js";
import { CMDLINE_SAMPLES, explainCmdline, splitCmdline } from "../cmdline.js";
import { DIRECTIVES, SAMPLES, SAMPLE_IDS, explainUnit } from "../directives.js";
import { FAULTS, FAULT_IDS, FAULT_NAMES, adapt, applies, faultStage, getFault } from "../faults.js";
import { brief, clock, fill } from "../format.js";
import { FSTAB_SAMPLES, effectText, explainFstab, unescape, unitName } from "../fstab.js";
import { TERMS, searchTerms } from "../glossary.js";
import { layout } from "../graph.js";
import { UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { DEFAULTS, FLAGS, OPTIONS, allowed, chrootSteps, facts, normalize } from "../machine.js";
import { MISSIONS, checkMission } from "../missions.js";
import { QUESTIONS } from "../quiz.js";
import { CHROOT_NOTES, repairOf } from "../repairs.js";
import { ATTACK_IDS, DEFENCES, DEFENCE_IDS, HOWTO, PCRS, assess, cleanSet } from "../security.js";
import { SOURCES, SOURCE_IDS, isSafeUrl } from "../sources.js";
import { STAGE_NAMES, stageInfo } from "../stages.js";
import { KEYS, NS, emptyProgress, formatProgress, parseFlag, parseProgress, score } from "../storage.js";
import { PRESETS, PRESET_IDS, getPreset } from "../unit-presets.js";
import { LIMITS, addRelation, criticalChain, parseTime, parseUnits, planStart, relationsOf, runPlan } from "../units.js";
import { defaultState, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const fixtures = JSON.parse(read("tests/fixtures.json"));
const HOSTILE = [NaN, Infinity, "12", null, undefined, {}, [], true, -1];
const GOAL = "multi-user.target";

/** Every machine that the page can show. */
const MACHINES = (() => {
  let all = [{}];
  for (const [key, values] of Object.entries(OPTIONS)) all = all.flatMap((c) => values.map((v) => ({ ...c, [key]: v })));
  for (const key of FLAGS) all = all.flatMap((c) => [false, true].map((v) => ({ ...c, [key]: v })));
  const map = new Map();
  for (const c of all) {
    const { cfg } = normalize(c);
    map.set(JSON.stringify(cfg), cfg);
  }
  return [...map.values()];
})();
const boots = function* () {
  for (const cfg of MACHINES) for (const fault of [null, ...FAULT_IDS]) if (!fault || applies(fault, cfg)) yield { cfg, fault, boot: buildBoot(cfg, fault) };
};
const machine = (part = {}) => normalize({ ...DEFAULTS, ...part }).cfg;
const texts = (cfg, fault = null) => buildBoot(cfg, fault).events.map((e) => e.text).join("\n");

/** Every { en, sv } inside a value. */
function* pairs(value, path = "") {
  if (value === null || typeof value !== "object") return;
  if (typeof value.en === "string" || typeof value.sv === "string") yield [path, value];
  else for (const [k, v] of Object.entries(value)) yield* pairs(v, `${path}.${k}`);
}

test.describe("the boot model", () => {
  test("every machine with every fault gives a clean, ordered list of messages", () => {
    const broken = [];
    let count = 0;
    for (const { cfg, fault, boot } of boots()) {
      count += 1;
      const where = `${JSON.stringify(cfg)} ${fault}`;
      let last = 0;
      let stage = 0;
      let kernel = 0;
      for (const e of boot.events) {
        if (!Number.isFinite(e.t) || e.t < last) broken.push(`${where}: time ${e.t}`);
        if (STAGES.indexOf(e.stage) < stage) broken.push(`${where}: stage ${e.stage}`);
        if (!KINDS.includes(e.kind) || !e.text || /undefined|NaN|null|\[object/.test(e.text)) broken.push(`${where}: ${e.kind} ${e.text}`);
        const stamp = /^\[ *(\d+\.\d+)\]/.exec(e.text);
        if (stamp && Number(stamp[1]) < kernel) broken.push(`${where}: kernel time ${e.text}`);
        if (stamp) kernel = Number(stamp[1]);
        last = e.t;
        stage = STAGES.indexOf(e.stage);
      }
      if (boot.events.length > MAX_EVENTS) broken.push(`${where}: ${boot.events.length} messages`);
      const states = stageStates(boot, boot.end.t);
      const f = fault && getFault(fault);
      if (boot.end.how !== (f?.effect === "stop" ? "stopped" : "login")) broken.push(`${where}: ends ${boot.end.how}`);
      if (boot.end.impaired !== Boolean(f)) broken.push(`${where}: impaired`);
      if (f?.effect === "stop" && (boot.end.stage !== faultStage(fault, cfg) || states[boot.end.stage] !== "failed")) broken.push(`${where}: stops in ${boot.end.stage}`);
      // A mirror with one half is easy to miss: no line is marked as a failure, as on a real machine.
      if ((Boolean(f) && fault !== "raid") !== boot.events.some((e) => e.kind === "fail")) broken.push(`${where}: fail message`);
      if (boot.end.how === "login" && Object.keys(boot.starts).length !== STAGES.length) broken.push(`${where}: a stage is missing`);
    }
    expect(MACHINES.length).toBe(252);
    expect(count).toBeGreaterThan(3000);
    expect(broken.slice(0, 5)).toEqual([]);
  });

  test("the machine shows in the messages", () => {
    expect(texts(machine())).toContain("GNU GRUB");
    expect(texts(machine())).toContain("[  OK  ] Reached target multi-user.target - Multi-User System.");
    expect(texts(machine({ distro: "arch" }))).toContain("[  OK  ] Reached target Multi-User System.");
    expect(texts(machine({ fw: "bios" }))).not.toMatch(/UEFI|Secure Boot/i);
    expect(texts(machine({ loader: "sdboot" }))).not.toContain("GRUB");
    expect(texts(machine({ goal: "desktop" }))).toContain("graphical.target");
    expect(texts(machine())).not.toMatch(/passphrase|unlock disk|raid1/i);
    expect(texts(machine({ luks: true }))).toMatch(/unlock disk|passphrase/i);
    expect(texts(machine({ storage: "raid" }))).toContain("active with 2 out of 2 mirrors");
    expect(texts(machine({ storage: "raid" }), "raid")).toContain("active with 1 out of 2 mirrors");
    expect(texts(machine(), "panic")).toMatch(/Kernel panic - not syncing: VFS: Unable to mount root fs on unknown-block\(0,0\)/);
    expect(texts(machine(), "fstab")).toMatch(/Timed out waiting for device/);
    expect(texts(machine({ distro: "arch" }), "rootuuid")).toContain("the root account is locked");
    expect(texts(machine(), "rootuuid")).toContain("(initramfs)");
  });

  test("impossible choices are changed, and a fault that cannot happen is refused", () => {
    for (const cfg of MACHINES) {
      for (const key of [...Object.keys(OPTIONS), ...FLAGS]) expect(allowed(cfg, key)).toContain(cfg[key]);
      expect(normalize(cfg)).toEqual({ cfg, changed: [] });
    }
    expect(machine({ fw: "bios", loader: "sdboot", sb: true })).toMatchObject({ fw: "bios", loader: "grub", sb: false });
    expect(machine({ distro: "arch" }).initrd).toBe("mkinitcpio");
    for (const input of [null, 7, "x", [], { fw: "x", luks: "yes", loader: {} }]) expect(normalize(input).cfg).toEqual(normalize(DEFAULTS).cfg);
    expect(applies("lukspw", machine())).toBe(false);
    expect(() => buildBoot(machine(), "lukspw")).toThrow(RangeError);
    for (const id of FAULT_IDS) for (const cfg of MACHINES) if (!applies(id, normalize(adapt(id, cfg).cfg).cfg)) throw new Error(`${id} ${JSON.stringify(cfg)}`);
  });

  test("the clock: seeking, stages, and long waits shown faster", () => {
    const boot = buildBoot(machine(), "fstab");
    expect(shownAt(boot, -1)).toBe(0);
    expect(shownAt(boot, boot.end.t)).toBe(boot.events.length);
    expect(stageAt(boot, 0)).toBe("firmware");
    expect(stageAt(boot, boot.end.t)).toBe("targets");
    expect(stageStates(boot, boot.starts.kernel)).toMatchObject({ firmware: "done", loader: "done", kernel: "now", initramfs: "todo" });
    let t = 0;
    let shown = 0;
    let frames = 0;
    while (t < boot.end.t && frames < 5000) {
      const next = advance(boot.events, t, 50, 1);
      expect(next).toBeGreaterThan(t);
      expect(shownAt(boot, next)).toBeGreaterThanOrEqual(shown);
      shown = shownAt(boot, next);
      t = next;
      frames += 1;
    }
    expect(t).toBe(boot.end.t);
    expect((frames * 50) / 1000, "seconds to watch 100 s of boot").toBeLessThan(35);
    expect(hurry([{ t: 1000 }, { t: 46000 }], 2000)).toBeCloseTo(45000 / LONG_WAIT_MS);
    expect(hurry([{ t: 1000 }], 0)).toBe(1);
    expect(advance([{ t: 1000 }], 0, 100, 0.5)).toBe(50);
    expect(frameTime(99999)).toBe(FRAME_CAP_MS);
    for (const bad of HOSTILE) expect(Number.isFinite(frameTime(bad))).toBe(true);
    expect(() => advance([], 0, 10, 3)).toThrow(RangeError);
    for (const s of SPEEDS) expect(parseSpeed(String(s))).toBe(s);
    for (const bad of [null, "", "3", "1.0", " 1", 1]) expect(parseSpeed(bad)).toBeNull();
  });
});

test.describe("faults and repairs", () => {
  test("16 faults, each with why, diagnosis, repair, prevention and known sources on every machine", () => {
    expect(FAULTS).toHaveLength(16);
    const broken = [];
    for (const { cfg, fault } of boots()) {
      if (!fault) continue;
      const r = repairOf(fault, cfg);
      const text = JSON.stringify(r);
      if (/undefined|NaN|null|\[object/.test(text)) broken.push(`${fault}: ${text.match(/.{30}(undefined|NaN|null|\[object).{10}/)?.[0]}`);
      if (!r.diagnose.length || !r.repair.length || !r.prevent.sv || !r.src.every((s) => SOURCE_IDS.includes(s))) broken.push(`${fault}: incomplete`);
      // The tool that belongs to the other distribution must not turn up.
      const cmds = [...r.diagnose, ...r.repair].flatMap((s) => s.cmds).join("\n");
      if (cfg.distro === "arch" ? /\b(apt|dpkg|update-initramfs|update-grub|mokutil)\b/.test(cmds) : /\b(pacman|mkinitcpio|sbctl)\b/.test(cmds)) broken.push(`${fault} ${cfg.distro}: ${cmds}`);
      if (cfg.fw === "bios" && /bootctl|efibootmgr|--target=x86_64-efi/.test(cmds)) broken.push(`${fault} bios: ${cmds}`);
    }
    expect([...new Set(broken)].slice(0, 5)).toEqual([]);
  });

  test("commands that can destroy data carry a warning", () => {
    // Writing to a disk, a partition table, a file system, a LUKS header or a mirror.
    const risky = /\bdd\b|mkfs|\bsfdisk (?!--dump)|e2fsck(?! -fn)|fsck\.|luksHeaderRestore|luksFormat|mdadm .*(--add|--remove|--fail|--create)|wipefs|\brm -/;
    const seen = new Set();
    const bare = [];
    for (const { cfg, fault } of boots()) {
      if (!fault) continue;
      for (const s of [...repairOf(fault, cfg).diagnose, ...repairOf(fault, cfg).repair]) for (const c of s.cmds) if (risky.test(c)) {
        seen.add(c.split(" ")[0]);
        if (!s.warn) bare.push(`${fault}: ${c}`);
      }
    }
    expect([...new Set(bare)]).toEqual([]);
    expect(seen.size).toBeGreaterThan(1);
  });

  test("the way into the installed system follows the machine", () => {
    const plain = chrootSteps(machine()).map(([c]) => c).join("\n");
    const full = chrootSteps(machine({ storage: "lvm", luks: true })).map(([c]) => c).join("\n");
    expect(plain).not.toMatch(/cryptsetup|vgchange/);
    expect(full).toMatch(/cryptsetup open[\s\S]*vgchange[\s\S]*mount[\s\S]*chroot/);
    expect(chrootSteps(machine({ storage: "raid" })).map(([c]) => c).join("\n")).toContain("mdadm --assemble --scan");
    for (const cfg of MACHINES) for (const [, note] of chrootSteps(cfg)) expect(Object.hasOwn(CHROOT_NOTES, note)).toBe(true);
  });

  test("each stage is explained for every machine", () => {
    for (const cfg of MACHINES) for (const id of STAGES) {
      const info = stageInfo(id, cfg);
      expect(info.look.length).toBeGreaterThan(0);
      expect(info.src.every((s) => SOURCE_IDS.includes(s))).toBe(true);
      expect(JSON.stringify(info)).not.toMatch(/undefined|NaN|null/);
    }
    expect(stageInfo("kernel", machine({ distro: "arch" })).disk.en).toContain("/boot/vmlinuz-linux");
  });
});

test.describe("the dependency engine", () => {
  const run = (text, goal = GOAL) => {
    const { units, errors } = parseUnits(text);
    const plan = planStart(units, goal);
    return { units, errors, plan, runs: runPlan(units, plan) };
  };

  test("answers like systemd 255 on made-up sets of units", () => {
    expect(fixtures.units.length).toBeGreaterThan(20);
    for (const { systemd, text } of fixtures.units) {
      const { plan } = run(text, "goal.target");
      const mine = plan.error === "cycle" ? "fatal" : plan.error === "missing" ? "missing" : plan.cycles.length ? "broken" : "none";
      expect(mine, text).toBe(systemd);
    }
  });

  test("ordering and requirement are independent", () => {
    const times = Object.fromEntries(PRESETS.map((p) => [p.id, run(p.units).runs]));
    expect(PRESETS.every((p) => run(p.units).errors.length === 0)).toBe(true);
    // Requires= without After=: both at once.
    expect(times.noafter.get("app.service").start).toBe(times.noafter.get("db.service").start);
    // After= without Requires=: the other one is not started.
    expect(times.onlyafter.has("db.service")).toBe(false);
    // Both: in order, and the rest side by side.
    expect(times.web.get("app.service").start).toBe(times.web.get("db.service").end);
    expect(times.web.get("network.service").start).toBe(times.web.get("db.service").start);
    expect(times.web.get(GOAL).end).toBe(2900);
    // Type=simple counts as started at once.
    expect(times.simple.get("app.service").start).toBeLessThan(times.simple.get("db.service").ready);
  });

  test("a failure stops what requires it, not what wants it", () => {
    const { runs } = run(getPreset("failure").units);
    expect(runs.get("db.service").result).toBe("failed");
    expect(runs.get("app.service").result).toBe("dependency");
    expect(runs.get("report.service").result).toBe("done");
    expect(runs.get(GOAL).result).toBe("done");
  });

  test("cycles are shown and broken, or refused when every unit is required", () => {
    const { plan } = run(getPreset("cycle").units);
    expect(plan.ok).toBe(true);
    expect(plan.cycles).toHaveLength(1);
    expect(plan.cycles[0].path[0]).toBe(plan.cycles[0].path.at(-1));
    expect(plan.removed).toContain(plan.cycles[0].deleted);
    const fatal = run("# a.service\n[Unit]\nAfter=b.service\nRequires=b.service\n# b.service\n[Unit]\nAfter=a.service\n# multi-user.target\n[Unit]\nRequires=a.service b.service\n").plan;
    expect(fatal).toMatchObject({ ok: false, error: "cycle" });
  });

  test("missing units: skipped when wanted, fatal when required", () => {
    const goal = (line) => run(`# multi-user.target\n[Unit]\n${line}\n`).plan;
    expect(goal("Wants=x.service").ok).toBe(true);
    expect(goal("Requires=x.service")).toMatchObject({ ok: false, error: "missing" });
    expect(run("# a.service\n[Unit]\n").plan).toMatchObject({ ok: false, error: "noGoal" });
    expect(run("").errors.map((e) => e.code)).toEqual(["empty"]);
  });

  test("the text is read strictly, and limits hold", () => {
    const codes = (text) => parseUnits(text).errors.map((e) => e.code);
    expect(codes("# a.service\n[Unit]\nnonsense\n")).toEqual(["notAssignment"]);
    expect(codes("# a.service\nAfter=b.service\n")).toEqual(["noSection"]);
    expect(codes("# a.service\n[Service]\nAfter=b.service\n")).toEqual(["wrongSection"]);
    expect(codes("# a.service\n[Service]\nType=quick\n")).toEqual(["badType"]);
    expect(codes("# a.service\n[Service]\nX-StartTime=soon\n")).toEqual(["badTime"]);
    expect(codes("# a.service\n[Unit]\nWants=\n")).toEqual(["emptyList"]);
    expect(codes("x".repeat(LIMITS.chars + 1))).toContain("tooLong");
    expect(codes(Array.from({ length: LIMITS.units + 5 }, (_, i) => `# u${i}.service\n[Unit]`).join("\n"))).toContain("tooMany");
    for (const bad of [null, undefined, 7, {}, "\u0000", "__proto__", "# __proto__.service\n[Unit]\nAfter=constructor.service"]) expect(() => run(bad)).not.toThrow();
    expect(parseTime("1min")).toBe(60000);
    expect(parseTime("800ms")).toBe(800);
    for (const bad of ["", "x", "-1s", "3min", "1e9"]) expect(parseTime(bad)).toBeNull();
  });

  test("a dependency can be added, once, and the relations are told from both sides", () => {
    const text = getPreset("noafter").units;
    const next = addRelation(text, "app.service", "After", "db.service");
    expect(next).not.toBe(text);
    expect(addRelation(next, "app.service", "After", "db.service")).toBe(next);
    expect(addRelation(next, "db.service", "After", "db.service")).toBe(next);
    const { plan, runs } = run(next);
    expect(runs.get("app.service").start).toBe(2000);
    expect(relationsOf(plan, "db.service")).toMatchObject({ requiredBy: ["app.service"], before: ["app.service"] });
    expect(criticalChain(plan, runs, GOAL)).toEqual([GOAL, "app.service", "db.service"]);
  });

  test("the picture: every unit once, inside the width, without overlap, lines only between units", () => {
    for (const width of [250, 296, 366, 660]) for (const p of PRESETS) {
      const { units, plan } = run(p.units);
      const names = [...units.keys()];
      const links = [...plan.graph.after].flatMap(([from, set]) => [...set].filter((to) => units.has(to)).map((to) => ({ from, to, kind: "after" })));
      const picture = layout(plan.waves, names.filter((n) => !plan.jobs.has(n)), links, width);
      expect(picture.nodes.map((n) => n.name).sort()).toEqual([...names].sort());
      expect(picture.edges).toHaveLength(links.length);
      for (const a of picture.nodes) {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(picture.width);
        expect(a.y + a.h).toBeLessThanOrEqual(picture.height);
        for (const b of picture.nodes) if (a !== b) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.name} ${b.name}`).toBe(true);
      }
      for (const e of picture.edges) for (const [, x] of e.d.matchAll(/[ML](-?[\d.]+) /g)) {
        expect(Number(x)).toBeGreaterThanOrEqual(0);
        expect(Number(x)).toBeLessThanOrEqual(picture.width);
      }
    }
  });
});

test.describe("the readers", () => {
  test("fstab lines become the units that systemd's own generator makes", () => {
    expect(fixtures.fstab.length).toBeGreaterThan(30);
    for (const { line, effect, unit } of fixtures.fstab) {
      const r = explainFstab(line);
      expect({ effect: r.effect, unit: r.unit }, line).toEqual({ effect, unit });
    }
  });

  test("fstab: fields, warnings and mistakes", () => {
    for (const line of Object.values(FSTAB_SAMPLES)) {
      const r = explainFstab(line);
      expect(r.kind, line).toBe("entry");
      expect(effectText(r).sv).toBeTruthy();
    }
    expect(explainFstab(FSTAB_SAMPLES.data)).toMatchObject({ effect: "wanted", warnings: [] });
    expect(explainFstab(FSTAB_SAMPLES.risky).warnings.length).toBeGreaterThan(0);
    expect(explainFstab("").kind).toBe("empty");
    expect(explainFstab("# x").kind).toBe("comment");
    expect(explainFstab("/dev/sda1 /x").kind).toBe("error");
    expect(explainFstab("a /b ext4 defaults 0 2\nc /d ext4 defaults 0 2").kind).toBe("error");
    for (const bad of [null, 7, {}, "\u0000\u0001", "x".repeat(5000)]) expect(["error", "empty"]).toContain(explainFstab(bad).kind);
    expect(unescape("/srv/my\\040disk")).toBe("/srv/my disk");
    expect(unitName("/srv/my-data", "mount")).toBe("srv-my\\x2ddata.mount");
    expect(unitName("/", "mount")).toBe("-.mount");
  });

  test("the command line: quotes, who reads what, and warnings", () => {
    expect(splitCmdline('root=/dev/sda1 dyndbg="file a.c +p" quiet')).toMatchObject({ words: ["root=/dev/sda1", 'dyndbg="file a.c +p"', "quiet"] });
    const by = (line) => Object.fromEntries(explainCmdline(line).words.map((w) => [w.name, w]));
    const words = by("BOOT_IMAGE=/vmlinuz root=UUID=1 ro quiet systemd.unit=rescue.target init=/bin/sh nonsense=1");
    expect(words.root.who).toBe("initramfs");
    expect(words["systemd.unit"].who).toBe("systemd");
    expect(words.init.warn).toBeTruthy();
    expect(words.nonsense.known).toBe(false);
    for (const line of Object.values(CMDLINE_SAMPLES)) expect(explainCmdline(line).words.every((w) => w.known), line).toBe(true);
    expect(explainCmdline("a\nb").ok && explainCmdline("a\nb").words.length > 2).toBe(false);
    for (const bad of [null, 7, "x".repeat(9000)]) expect(() => explainCmdline(bad)).not.toThrow();
    expect(explainCmdline("x".repeat(9000)).ok).toBe(false);
  });

  test("unit files: every line of the samples is known, unknown and misplaced ones are told", () => {
    for (const id of SAMPLE_IDS) for (const line of explainUnit(SAMPLES[id])) expect(["section", "key", "comment", "blank"], `${id}: ${line.text}`).toContain(line.kind);
    expect(explainUnit("[Service]\nExecStrat=/x")[1].kind).toBe("unknown");
    expect(explainUnit("[Unit]\nExecStart=/x")[1].kind).not.toBe("key");
    expect(explainUnit("garbage")[0].kind).toBe("error");
    expect(SAMPLES.hardened).toMatch(/NoNewPrivileges=yes[\s\S]*ProtectSystem=strict/);
    expect(Object.keys(DIRECTIVES).length).toBeGreaterThan(0);
    for (const bad of [null, 7, "\u0000"]) expect(() => explainUnit(bad)).not.toThrow();
  });
});

test.describe("security", () => {
  const level = (on, id) => assess(on).find((a) => a.id === id).level;
  test("each protection stops what it can and no more", () => {
    expect(assess([]).every((a) => a.level === "open")).toBe(true);
    expect(level(["sb"], "disk")).toBe("open");
    expect(level(["luks"], "disk")).toBe("stopped");
    expect(level(["luks"], "initrd")).toBe("open");
    expect(level(["luks", "sb"], "kernel")).toBe("stopped");
    expect(level(["luks", "sb"], "initrd")).toBe("open");
    expect(level(["luks", "sb", "uki"], "initrd")).toBe("stopped");
    expect(level(["uki"], "initrd")).toBe("open");
    expect(level(["luks"], "machine")).toBe("stopped");
    expect(level(["luks", "tpm"], "machine")).not.toBe("stopped");
    expect(level(["luks", "tpm"], "usb")).toBe("open");
    expect(level(DEFENCE_IDS, "root")).not.toBe("stopped");
    const all = 2 ** DEFENCE_IDS.length;
    for (let i = 0; i < all; i += 1) expect(assess(DEFENCE_IDS.filter((_, k) => i & (1 << k))).map((a) => a.id)).toEqual(ATTACK_IDS);
    expect(cleanSet(["tpm"])).toEqual([]);
    expect(cleanSet(["luks", "luks", "x", null])).toEqual(["luks"]);
    expect(DEFENCES.every((d) => d.src.every((s) => SOURCE_IDS.includes(s)))).toBe(true);
    expect(PCRS.length).toBeGreaterThan(5);
    expect(HOWTO.length).toBeGreaterThan(3);
  });
});

test.describe("missions, quiz, glossary and sources", () => {
  test("13 missions: the start is not a solution, the right answer is, and wrong ones are not", () => {
    expect(MISSIONS).toHaveLength(13);
    const answers = {
      order: addRelation(getPreset("noafter").units, "app.service", "After", "db.service"),
      break: getPreset("cycle").units.replace("Before=local-fs.target\n", "Before=local-fs.target\nDefaultDependencies=no\n"),
      survive: getPreset("failure").units.replace("Requires=db.service", "Wants=db.service"),
      disk: "UUID=c0ffee00-2222-4333-8444-555566667777 /srv/backup ext4 defaults,nofail,x-systemd.device-timeout=10s 0 2",
      rescue: "root=UUID=0b5e6f10-1111-4222-8333-444455556666 ro systemd.unit=rescue.target",
    };
    for (const m of MISSIONS) {
      if (m.kind === "boot") {
        const cfg = machine(m.cfg);
        expect(applies(m.fault, cfg), m.id).toBe(true);
        expect(new Set(m.options).size).toBe(4);
        expect(m.options).toContain(m.fault);
        for (const d of m.options) m.fixes.forEach((_, repair) => expect(checkMission(m.id, { diagnosis: d, repair }).ok, `${m.id} ${d} ${repair}`).toBe(d === m.fault && repair === m.answer));
        expect(checkMission(m.id, null).ok).toBe(false);
      } else {
        expect(checkMission(m.id, m.start).ok, m.id).toBe(false);
        expect(checkMission(m.id, answers[m.id]), m.id).toMatchObject({ ok: true });
        for (const bad of ["", "x", null]) expect(checkMission(m.id, bad).ok).toBe(false);
      }
    }
    // Short cuts that miss the point.
    expect(checkMission("order", getPreset("noafter").units.replace("Requires=db.service", "After=db.service")).ok).toBe(false);
    expect(checkMission("break", getPreset("cycle").units.replace("Before=local-fs.target\n", "")).ok).toBe(false);
    expect(checkMission("survive", getPreset("failure").units.replace("X-Fails=yes\n", "")).ok).toBe(false);
    expect(checkMission("disk", answers.disk.replace("nofail", "noauto")).ok).toBe(false);
    expect(checkMission("rescue", `${answers.rescue} quiet`).ok).toBe(false);
  });

  test("quiz, glossary and sources are complete", () => {
    expect(QUESTIONS).toHaveLength(12);
    for (const q of QUESTIONS) {
      expect(q.en.options.length).toBe(q.sv.options.length);
      expect(q.answer < q.en.options.length && q.answer >= 0).toBe(true);
      expect(SOURCE_IDS, q.id).toContain(q.src);
    }
    expect(new Set(QUESTIONS.map((q) => q.answer)).size).toBeGreaterThan(1);
    expect(TERMS.length).toBeGreaterThanOrEqual(35);
    expect(new Set(TERMS.map((t) => t.id)).size).toBe(TERMS.length);
    for (const lang of UI_LANGS) {
      const names = searchTerms("", lang).map((t) => t[lang].term);
      expect(names).toEqual([...names].sort(new Intl.Collator(lang).compare));
      expect(searchTerms("initramfs", lang).length).toBeGreaterThan(0);
      expect(searchTerms("zzzz", lang)).toEqual([]);
    }
    for (const s of SOURCES) {
      expect(isSafeUrl(s.url), s.id).toBe(true);
      expect(["read", "excerpt", "memory"]).toContain(s.how);
    }
    for (const bad of ["javascript:alert(1)", "http://x.org", "", null]) expect(isSafeUrl(bad)).toBe(false);
  });
});

test.describe("storage, address and format", () => {
  test("stored progress is checked", () => {
    expect(Object.values(KEYS).every((k) => k.startsWith(`${NS}.`))).toBe(true);
    const good = { answers: { [QUESTIONS[0].id]: 1 }, solved: ["night"] };
    expect(parseProgress(formatProgress(good))).toEqual({ status: "ok", progress: good });
    expect(parseProgress(JSON.stringify({ v: 1, answers: { x: 1, [QUESTIONS[0].id]: 9 }, solved: ["x"] }))).toEqual({ status: "ok", progress: emptyProgress() });
    for (const bad of ["", "{", "[]", "7", '{"v":2}', '{"v":1,"answers":[],"solved":[]}', "x".repeat(9000)]) expect(parseProgress(bad).status, bad.slice(0, 20)).toBe("corrupt");
    expect(parseProgress(null).status).toBe("none");
    expect(score({ [QUESTIONS[0].id]: QUESTIONS[0].answer, [QUESTIONS[1].id]: (QUESTIONS[1].answer + 1) % 3 })).toEqual({ answered: 2, correct: 1, total: 12 });
    expect([parseFlag("1", false), parseFlag("0", true), parseFlag("x", true)]).toEqual([true, false, true]);
  });

  test("every state survives the address, and a hostile address does not get in", () => {
    for (const { cfg, fault } of boots()) {
      const state = { cfg, fault, preset: "cycle", defences: ["sb", "luks"] };
      const back = parseHash(formatHash(state));
      if (JSON.stringify([back.state, back.invalid]) !== JSON.stringify([state, []])) expect(back, formatHash(state)).toEqual({ state, invalid: [], plain: false });
    }
    expect(formatHash(defaultState())).toBe("");
    expect(PRESET_IDS).toContain(parseHash("#u=zzz&fw=uefi").state.preset);
    expect(parseHash("#fw=x&f=fstab").invalid).toEqual(["fw"]);
    expect(parseHash("#f=lukspw").invalid).toEqual(["f"]);
    expect(parseHash("#fw=bios&sb=1").invalid).toEqual(["sb"]);
    expect(parseHash("#sec=tpm").invalid).toEqual(["sec"]);
    expect(parseHash("#<img src=x>=1").invalid[0]).not.toMatch(/[<>]/);
    expect(parseHash(`#fw=${"x".repeat(900)}`).state).toBeNull();
    for (const bad of ["#__proto__=1", "#constructor=1", null, 7, "#=", "#%E0%A4%A=1"]) expect(() => parseHash(bad)).not.toThrow();
    expect(parseHash("#quiz")).toMatchObject({ plain: true, state: null });
    expect([plainTarget("#quiz"), plainTarget("#a b"), plainTarget("#1x")]).toEqual(["quiz", null, null]);
  });

  test("numbers and words", () => {
    expect(clock(95000, "en")).toContain("1");
    expect(clock(2900, "sv")).toContain(",");
    expect(brief(2900, "en")).toContain("2.9");
    expect(brief(600, "sv")).toContain("600");
    for (const bad of [0, 1, 999, 59999, 60000, 3600000]) for (const f of [clock, brief]) expect(f(bad, "sv")).not.toMatch(/NaN|undefined/);
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
});

test.describe("both languages", () => {
  test("the same keys, the same places to fill in, and nothing empty", () => {
    const walk = (a, b, path) => {
      expect(typeof a, path).toBe(typeof b);
      if (typeof a === "string") {
        expect(a.trim() && b.trim(), path).toBeTruthy();
        expect((a.match(/\{\w+\}/g) ?? []).sort(), path).toEqual((b.match(/\{\w+\}/g) ?? []).sort());
        return;
      }
      expect(Object.keys(a), path).toEqual(Object.keys(b));
      for (const key of Object.keys(a)) walk(a[key], b[key], `${path}.${key}`);
    };
    walk(UI.en, UI.sv, "ui");
    for (const m of read("index.html").matchAll(/data-i18n(?:-label)?="(\w+)"/g)) expect(typeof UI.en[m[1]], m[1]).toBe("string");
    const content = [FAULT_NAMES, STAGE_NAMES, MISSIONS, PRESETS, DEFENCES, HOWTO, PCRS, CHROOT_NOTES, FAULT_IDS.map((id) => repairOf(id, normalize(adapt(id, machine()).cfg).cfg)), STAGES.map((id) => stageInfo(id, machine())), assess([]), assess(DEFENCE_IDS), SAMPLE_IDS.map((id) => explainUnit(SAMPLES[id])), Object.values(CMDLINE_SAMPLES).map(explainCmdline), Object.values(FSTAB_SAMPLES).map(explainFstab)];
    let count = 0;
    for (const [path, pair] of pairs(content)) {
      count += 1;
      if (!pair.en?.trim() || !pair.sv?.trim()) throw new Error(`${path}: ${JSON.stringify(pair)}`);
      if (pair.en.length > 40 && pair.en === pair.sv) throw new Error(`not translated: ${pair.en}`);
    }
    expect(count).toBeGreaterThan(400);
  });

  test("the language: the stored one, then the browser's, then English", () => {
    expect(pickUiLang("sv", ["en"])).toBe("sv");
    expect(pickUiLang("xx", ["fr", "sv-FI", "en"])).toBe("sv");
    expect(pickUiLang(null, [])).toBe("en");
    expect(pickUiLang({}, null)).toBe("en");
  });
});

test.describe("version tokens and static rules", () => {
  const scripts = assetFiles().filter((name) => name.endsWith(".js"));

  test("every own script and style URL carries the current token, and every script is used", () => {
    const token = computeToken();
    const all = references();
    const stale = all.filter((ref) => ref.token !== token).map((ref) => `${ref.file} → ${ref.target} (${ref.token})`);
    expect(stale, "stale tokens: run node sites/linux-boot/tests/version.mjs --write").toEqual([]);
    const seen = new Set(["app.js"]);
    for (const file of seen) for (const ref of all.filter((r) => r.file === file)) seen.add(ref.target.replace("./", ""));
    expect([...seen].sort()).toEqual(scripts);
    expect(all.filter((r) => r.file === "index.html").map((r) => r.target).sort()).toEqual(["app.js", "style.css"]);
  });

  test("no innerHTML, eval, network calls or inline styles; storage only in app.js, in try/catch", () => {
    for (const name of scripts) {
      const text = read(name);
      expect(text.match(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|\.cssText|setAttribute\(\s*["']style/g) ?? [], name).toEqual([]);
      if (name !== "app.js") expect(/[^.\w]localStorage\.|sessionStorage|document\.cookie/.test(text), name).toBe(false);
    }
    const app = read("app.js");
    expect(app.match(/localStorage/g)).toHaveLength(2);
    expect(/try \{\s*return window\.localStorage\.getItem\(key\);\s*\} catch/.test(app)).toBe(true);
    expect(/try \{\s*window\.localStorage\.setItem\(key, value\);\s*\} catch/.test(app)).toBe(true);
    const html = read("index.html");
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(html).not.toMatch(/\sstyle=|<style|\son\w+=|https?:\/\//);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('href="../../"');
    expect(read("style.css")).not.toMatch(/url\(|@import|scroll-behavior/);
    for (const lang of UI_LANGS) for (const [href] of UI[lang].more) expect(() => read(`${href}index.html`), href).not.toThrow();
  });
});
