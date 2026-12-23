// The crash model: every outcome after every step, for every setting and 16 different scripts, and
// the same verdict as PostgreSQL gave when it was really crashed.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { SHIELDS, TROUBLES, outcome } from "../backup.js";
import { CRASHES } from "../recorded.js";
import { ACCOUNTS, DEFAULTS, START, crash, createBank, diskAfter, doStep, judge, makeScript, recover, runTo, tryEveryStep } from "../wal.js";

const real = JSON.parse(readFileSync(new URL("./crash-real.json", import.meta.url), "utf8"));
const SEEDS = Array.from({ length: 16 }, (_, seed) => seed);
/** Every point of every script: how often a crash there goes wrong, and how. */
function sweep(settings, seeds = SEEDS) {
  const sum = { points: 0, ways: 0, kill: 0, cut: 0, lost: 0, wrong: 0, notStarted: 0 };
  for (const seed of seeds) {
    const script = makeScript(settings, seed);
    const bank = createBank(settings);
    for (let i = 0; i <= script.length; i += 1) {
      if (i) doStep(bank, script[i - 1]);
      const [kill, cut] = [crash(bank, "kill"), crash(bank, "cut")];
      sum.points += 1;
      sum.ways += cut.ways;
      sum.kill += kill.bad;
      sum.cut += cut.bad;
      const v = cut.worst.verdict;
      if (v.started && v.lost.length) sum.lost += 1;
      if (v.started && (v.partial.length || v.torn.length || v.money)) sum.wrong += 1;
      if (!v.started) sum.notStarted += 1;
    }
  }
  return sum;
}

test("normal settings: after every step, in every outcome, what was confirmed is there and nothing is half done", () => {
  const all = sweep(DEFAULTS);
  expect(all).toMatchObject({ kill: 0, cut: 0, lost: 0, wrong: 0, notStarted: 0 });
  expect(all.points).toBeGreaterThan(600);
  expect(all.ways).toBeGreaterThan(20_000);
});

test("nothing that was not committed comes back: checked on the values themselves", () => {
  let checked = 0;
  for (const seed of SEEDS) {
    const script = makeScript(DEFAULTS, seed);
    for (let i = 0; i <= script.length; i += 1) {
      const { bank } = runTo(script, i, DEFAULTS);
      for (const kept of [new Set(), new Set(bank.pending.keys())]) {
        const result = recover(diskAfter(bank, kept));
        // Work the balances out from the script alone: the committed transactions that recovery found.
        const want = Object.fromEntries(ACCOUNTS.map((id) => [id, START]));
        for (const step of script) if (step.k === "change" && result.done.includes(step.xid)) want[step.id] += step.add;
        const committed = script.slice(0, i).filter((s) => s.k === "commit").map((s) => s.xid);
        const fine = JSON.stringify(result.values) === JSON.stringify(want) && bank.acked.every((xid) => result.done.includes(xid)) && result.done.every((xid) => committed.includes(xid)) && judge(bank, result).good;
        if (!fine) throw new Error(`seed ${seed}, step ${i}: ${JSON.stringify({ values: result.values, want, done: result.done, acked: bank.acked, committed })}`);
        checked += 1;
      }
    }
  }
  expect(checked).toBeGreaterThan(1200);
});

test("each safety that is turned off breaks what the page says it breaks, and nothing else", () => {
  const waits = sweep({ ...DEFAULTS, wait: false });
  expect(waits.lost).toBeGreaterThan(50);
  expect(waits.kill, "also when only the program dies").toBeGreaterThan(50);
  expect({ wrong: waits.wrong, notStarted: waits.notStarted }, "only the last commits").toEqual({ wrong: 0, notStarted: 0 });
  const images = sweep({ ...DEFAULTS, images: false });
  expect(images.wrong).toBeGreaterThan(50);
  expect({ kill: images.kill, lost: images.lost }, "no confirmed payment is missing, but pages are torn").toEqual({ kill: 0, lost: 0 });
  const sync = sweep({ ...DEFAULTS, fsync: false }, SEEDS.slice(0, 5));
  expect(sync.lost).toBeGreaterThan(20);
  expect(sync.wrong).toBeGreaterThan(20);
  expect(sync.kill, "harmless as long as the operating system lives").toBe(0);
});

test(`${real.configs.length * real.trials} real crashes of PostgreSQL ${real.version.split(" ")[0]} ended the way the model says`, () => {
  const switches = { fsync: "fsync", synchronous_commit: "wait", full_page_writes: "images" };
  for (const c of real.configs) {
    const every = tryEveryStep(makeScript({ ...DEFAULTS, ...(c.off ? { [switches[c.off]]: false } : {}) }), { ...DEFAULTS, ...(c.off ? { [switches[c.off]]: false } : {}) });
    const bad = every.some((x) => x[c.happens].bad > 0);
    expect(c.perfect < real.trials, `${c.happens}, ${c.off ?? "normal"}`).toBe(bad);
    expect(c.lostCommits > 0, `${c.happens}, ${c.off ?? "normal"}: confirmed and gone`).toBe(bad && c.off === "synchronous_commit");
    expect(c.ghosts, "never a change without a commit").toBe(0);
    expect(c.acknowledged).toBeGreaterThan(10_000);
  }
});

test("the crash table on the page is the recorded one", () => {
  expect(CRASHES).toHaveLength(real.configs.length);
  CRASHES.forEach((row, i) => {
    const c = real.configs[i];
    expect(row).toEqual({ happens: c.happens, off: c.off, checksums: c.checksums, trials: real.trials, perfect: c.perfect, lost: c.lostCommits, wrong: c.wrongMoney + c.errors, broken: c.notStarted, payments: c.lostTotal, confirmed: c.acknowledged });
    expect(row.perfect + row.lost + row.wrong + row.broken, "each trial in one column").toBe(real.trials);
  });
});

test("backups: only a tried backup helps against a mistake, and a copy of the disk never does", () => {
  const sets = Array.from({ length: 2 ** SHIELDS.length }, (_, bits) => SHIELDS.filter((_, i) => (bits >> i) & 1));
  for (const have of sets) for (const trouble of TROUBLES) {
    const { by, lost } = outcome(trouble, have);
    expect(by === null || have.includes(by)).toBe(true);
    if (["mistake", "bug"].includes(trouble)) {
      expect(["mirror", "replica"]).not.toContain(by);
      expect(["point", "hours"].includes(lost)).toBe(have.includes("nightly") && have.includes("tested"));
    }
    if (trouble !== "disk") expect(by).not.toBe("mirror");
    if (!have.includes("nightly") && by === null) expect(lost).toBe("all");
  }
});
