// The crash lab: a small database with a write-ahead log (WAL), its memory, the cache of the
// operating system and the disk; and what is left when the power goes. Pure and deterministic.
//
// Rules taken from PostgreSQL: a change goes into the log before its page may be written; a commit
// is answered when its record is synced; a checkpoint writes all changed pages and says where the
// log has to be read from; the first change of a page after a checkpoint puts the whole page in the
// log (full_page_writes); recovery replays the log from there to its first gap. What nobody has
// synced may or may not have reached the disk, in any order, and a page may be half written.
// tests/crash.spec.mjs tries every such outcome after every step; tests/crash-real.json holds the
// same experiment with a real PostgreSQL.
import { below, makeRandom } from "./prng.js?v=f84f24b8a6";

export const START = 500; // in every account
export const ACCOUNTS = Object.freeze([1, 2, 3, 4]);
export const HOME = Object.freeze({ 1: ["A", 0], 2: ["A", 1], 3: ["B", 0], 4: ["B", 1] }); // page and half of the page
export const DEFAULTS = Object.freeze({ fsync: true, wait: true, images: true });
const LOADER = 0; // the transaction that filled the table, long ago
const copy = (value) => structuredClone(value);

// --- The course of events -----------------------------------------------------------------------------------

const change = (xid, id, add) => ({ k: "change", xid, id, add });
/** With synchronous_commit off, the answer comes before the log is written; the WAL writer follows later. */
const commit = (xid, settings) => (settings.wait ? [{ k: "commit", xid }, { k: "write" }, { k: "sync" }, { k: "ack", xid }] : [{ k: "commit", xid }, { k: "ack", xid }]);
const walWriter = (settings) => (settings.wait ? [] : [{ k: "write" }, { k: "sync" }]);

/** The fixed story of the page (seed 0), or a random one. Transfers between accounts, a background writer, checkpoints. */
export function makeScript(settings, seed = 0) {
  const s = settings;
  if (seed === 0) {
    return [
      change(1, 1, -100), change(1, 3, 100), ...commit(1, s),
      { k: "page", page: "A" },
      ...walWriter(s),
      change(2, 2, -50), change(2, 4, 50), ...commit(2, s),
      { k: "begin-checkpoint" }, { k: "pages" }, { k: "sync-pages" }, { k: "checkpoint" }, { k: "control" },
      change(3, 1, -30), change(3, 2, 30), ...commit(3, s), { k: "page", page: "A" },
      ...walWriter(s),
      change(4, 3, -200), { k: "page", page: "B" }, change(4, 2, 200),
    ];
  }
  const random = makeRandom(seed);
  const out = [];
  const open = []; // transfers with their second half still to come, or their commit
  let xid = 1;
  let checkpoint = [];
  const locked = new Set(); // rows of open transactions
  for (let i = 0; i < 26; i += 1) {
    const dice = random();
    const free = ACCOUNTS.filter((id) => !locked.has(id));
    if (dice < 0.35 && free.length >= 2) {
      const from = free[below(random, free.length)];
      const to = free.filter((id) => id !== from)[below(random, free.length - 1)];
      const amount = 10 * (1 + below(random, 9));
      locked.add(from).add(to);
      open.push({ xid, rows: [from, to], rest: [change(xid, to, amount), "commit"] });
      out.push(change(xid, from, -amount));
      xid += 1;
    } else if (dice < 0.75 && open.length) {
      const one = open[below(random, open.length)];
      const next = one.rest.shift();
      if (next !== "commit") out.push(next);
      else {
        out.push(...commit(one.xid, s));
        open.splice(open.indexOf(one), 1);
        for (const id of one.rows) locked.delete(id);
      }
    } else if (dice < 0.85) out.push({ k: "page", page: random() < 0.5 ? "A" : "B" });
    else if (dice < 0.9 && !s.wait) out.push(...walWriter(s));
    else {
      if (!checkpoint.length) checkpoint = [{ k: "begin-checkpoint" }, { k: "pages" }, { k: "sync-pages" }, { k: "checkpoint" }, { k: "control" }];
      out.push(checkpoint.shift());
    }
  }
  return out;
}

// --- Memory, operating system, disk --------------------------------------------------------------------------

export function createBank(settings = DEFAULTS) {
  const rows = [{ xid: LOADER, value: START }];
  const pages = {};
  for (const id of ["A", "B"]) pages[id] = { lsn: 0, halves: [copy(rows), copy(rows)] };
  pages.C = { lsn: 0, halves: [[LOADER]] }; // the commit log: which transactions have committed
  const disk = { wal: [{ lsn: 1, k: "checkpoint", redo: 1 }], units: {}, control: { redo: 1, at: 1 } };
  for (const [id, page] of Object.entries(pages)) for (const [key, value] of unitsOf(id, page)) disk.units[key] = value;
  return { settings: { ...settings }, next: 2, redo: 1, buffer: [], pages, dirty: [], pending: [], disk, synced: 1, written: 1, acked: [], begun: [], committed: [], changes: {} };
}
/** A page is written in two halves. The first holds the page's log position; each knows its other half, to tell a torn page. */
function unitsOf(id, page) {
  if (page.halves.length === 1) return [[`${id}0`, { lsn: page.lsn, rows: copy(page.halves[0]) }]];
  return page.halves.map((rows, i) => [`${id}${i}`, { lsn: page.lsn, rows: copy(rows), twin: JSON.stringify(page.halves[1 - i]) }]);
}

function writeLog(bank) {
  for (const record of bank.buffer) bank.pending.push({ file: "wal", record });
  if (bank.buffer.length) bank.written = bank.buffer.at(-1).lsn;
  bank.buffer = [];
}
function syncLog(bank) {
  if (bank.settings.fsync) settle(bank, (unit) => unit.file === "wal");
  bank.synced = bank.written; // what the database believes
}
/** Moves unsynced writes to the disk. */
function settle(bank, which) {
  for (const unit of bank.pending.filter(which)) apply(bank.disk, unit);
  bank.pending = bank.pending.filter((unit) => !which(unit));
}
function apply(disk, unit) {
  // Records and halves of pages are never changed once they are written, so they need no copy.
  if (unit.file === "wal") disk.wal.push(unit.record);
  else if (unit.file === "control") disk.control = unit.control;
  else disk.units[unit.key] = unit.value;
}
function log(bank, record) {
  const full = { lsn: bank.next, ...record };
  bank.next += 1;
  bank.buffer.push(full);
  return full;
}
function writePage(bank, id) {
  const page = bank.pages[id];
  // The rule that gives the log its name: the log first, up to the last change of the page.
  const first = page.lsn > bank.synced;
  if (first) {
    writeLog(bank);
    syncLog(bank);
  }
  for (const [key, value] of unitsOf(id, page)) bank.pending.push({ file: "page", key, value });
  bank.dirty = bank.dirty.filter((x) => x !== id);
  return first;
}
const markDirty = (bank, id) => {
  if (!bank.dirty.includes(id)) bank.dirty.push(id);
};

/** Does one step. Returns a few facts for the text: { image, first, nothing }. */
export function doStep(bank, step) {
  switch (step.k) {
    case "change": {
      const [id, half] = HOME[step.id];
      const page = bank.pages[id];
      const image = bank.settings.images && page.lsn < bank.redo;
      const value = page.halves[half].at(-1).value + step.add;
      const record = log(bank, { k: "change", xid: step.xid, page: id, half, value, image: null });
      page.halves[half].push({ xid: step.xid, value });
      page.lsn = record.lsn;
      if (image) record.image = copy(page.halves);
      markDirty(bank, id);
      if (!bank.begun.includes(step.xid)) bank.begun.push(step.xid);
      (bank.changes[step.xid] ??= []).push({ id: step.id, value });
      return { image };
    }
    case "commit":
      log(bank, { k: "commit", xid: step.xid });
      return {};
    case "write": {
      const nothing = !bank.buffer.length;
      writeLog(bank);
      return { nothing };
    }
    case "sync":
      syncLog(bank);
      return {};
    case "ack": {
      bank.acked.push(step.xid);
      bank.committed.push(step.xid);
      bank.pages.C.halves[0].push(step.xid);
      bank.pages.C.lsn = bank.next - 1;
      markDirty(bank, "C");
      return {};
    }
    case "page":
      return bank.dirty.includes(step.page) ? { first: writePage(bank, step.page) } : { nothing: true };
    case "begin-checkpoint":
      bank.redo = bank.next;
      return {};
    case "pages": {
      const nothing = !bank.dirty.length;
      for (const id of [...bank.dirty]) writePage(bank, id);
      return { nothing };
    }
    case "sync-pages":
      if (bank.settings.fsync) settle(bank, (unit) => unit.file === "page");
      return {};
    case "checkpoint":
      bank.checkpointAt = log(bank, { k: "checkpoint", redo: bank.redo }).lsn;
      writeLog(bank);
      syncLog(bank);
      return {};
    case "control":
      bank.pending.push({ file: "control", control: { redo: bank.redo, at: bank.checkpointAt } });
      if (bank.settings.fsync) settle(bank, (unit) => unit.file === "control");
      return {};
    default:
      throw new RangeError(`unknown step ${step.k}`);
  }
}
/** The bank after the first `count` steps of a script. */
export function runTo(script, count, settings) {
  const bank = createBank(settings);
  let facts = {};
  for (const step of script.slice(0, count)) facts = doStep(bank, step);
  return { bank, facts };
}

// --- The crash -------------------------------------------------------------------------------------------------

/** What is on the disk when the writes in `kept` (indexes into bank.pending) reached it and the rest did not. */
export function diskAfter(bank, kept) {
  const disk = { wal: [...bank.disk.wal], units: { ...bank.disk.units }, control: bank.disk.control };
  bank.pending.forEach((unit, i) => kept.has(i) && apply(disk, unit));
  return disk;
}

/** Starts the database on that disk: { started, story, values, sum, torn, done }. */
export function recover(disk) {
  const story = [];
  const wal = new Map(disk.wal.map((record) => [record.lsn, record]));
  if (!wal.has(disk.control.at)) return { started: false, story: [{ k: "no-checkpoint" }], values: {}, sum: null, torn: [], done: [] };
  const pages = {};
  const torn = new Set();
  for (const id of ["A", "B"]) {
    const [first, second] = [disk.units[`${id}0`], disk.units[`${id}1`]];
    pages[id] = { lsn: first.lsn, halves: [[...first.rows], [...second.rows]] };
    if (JSON.stringify(second.rows) !== first.twin) torn.add(id);
  }
  const done = new Set(disk.units.C0.rows);
  story.push({ k: "from", lsn: disk.control.redo });
  let lsn = disk.control.redo;
  for (; wal.has(lsn); lsn += 1) {
    const record = wal.get(lsn);
    if (record.k === "commit") {
      done.add(record.xid);
      story.push({ k: "commit", lsn, xid: record.xid });
    } else if (record.k === "change") {
      const page = pages[record.page];
      if (record.image) {
        const healed = torn.delete(record.page);
        page.halves = record.image.map((rows) => [...rows]);
        page.lsn = lsn;
        story.push({ k: "image", lsn, page: record.page, healed });
      } else if (page.lsn >= lsn) story.push({ k: "skip", lsn, page: record.page });
      else {
        const rows = page.halves[record.half];
        if (!rows.some((row) => row.xid === record.xid && row.value === record.value)) rows.push({ xid: record.xid, value: record.value });
        page.lsn = lsn;
        story.push({ k: "apply", lsn, page: record.page, xid: record.xid });
      }
    }
  }
  story.push({ k: "end", lsn });
  const values = {};
  for (const id of ACCOUNTS) {
    const [page, half] = HOME[id];
    values[id] = pages[page].halves[half].filter((row) => done.has(row.xid)).at(-1).value;
  }
  return { started: true, story, values, sum: Object.values(values).reduce((a, b) => a + b, 0), torn: [...torn], done: [...done].filter((x) => x !== LOADER), pages };
}

/**
 * Judges a recovery against what the clients were told: lost (answered, yet gone), partial (only
 * part of a transaction is there), torn pages, wrong total. `good`: nothing of that.
 */
export function judge(bank, result) {
  if (!result.started) return { good: false, started: false, lost: [...bank.acked], partial: [], torn: [], money: null };
  const lost = bank.acked.filter((xid) => !result.done.includes(xid));
  const partial = result.done.filter((xid) => (bank.changes[xid] ?? []).some(({ id, value }) => {
    const [page, half] = HOME[id];
    return !result.pages[page].halves[half].some((row) => row.xid === xid && row.value === value);
  }));
  const money = result.sum - START * ACCOUNTS.length;
  return { good: !lost.length && !partial.length && !result.torn.length && money === 0, started: true, lost, partial, torn: result.torn, money };
}

export const ALL_WAYS = 10; // up to this many unsynced writes every combination is tried
const SAMPLES = 400;
/**
 * The ways a crash can go. "kill": only the database process dies; the operating system still
 * writes what it was given. "cut": the power goes; every unsynced write is there or not.
 * Returns { ways, bad, worst, all }: the number tried and gone wrong, one of the worst (or the first
 * good one) and whether every combination was tried.
 */
export function crash(bank, kind, seed = 1) {
  const n = bank.pending.length;
  const everything = new Set(bank.pending.keys());
  let list;
  if (kind === "kill") list = [everything];
  else if (n <= ALL_WAYS) list = Array.from({ length: 2 ** n }, (_, bits) => new Set([...everything].filter((i) => (bits >> i) & 1)));
  else {
    const random = makeRandom(seed);
    list = [new Set(), everything, ...Array.from({ length: SAMPLES - 2 }, () => new Set([...everything].filter(() => random() < 0.5)))];
  }
  let bad = 0;
  let worst = null;
  for (const kept of list) {
    const result = recover(diskAfter(bank, kept));
    const verdict = judge(bank, result);
    if (!verdict.good) bad += 1;
    const harm = badness(verdict);
    if (!worst || harm > worst.harm) worst = { harm, kept, result, verdict };
  }
  return { ways: list.length, bad, worst, all: kind === "kill" || n <= ALL_WAYS };
}
/** Wrong data that nobody notices is worse than a lost commit; not starting at all is at least noticed. */
const badness = (v) => (v.good ? 0 : (v.started ? 0 : 5) + v.partial.length * 20 + v.torn.length * 10 + v.lost.length + (v.money ? 20 : 0));

/** Crashes after every step of a script: [{ step, kill, cut }] with the numbers of crash(). */
export function tryEveryStep(script, settings) {
  const bank = createBank(settings);
  const out = [];
  for (let i = 0; i <= script.length; i += 1) {
    if (i) doStep(bank, script[i - 1]);
    const [kill, cut] = ["kill", "cut"].map((kind) => crash(bank, kind));
    out.push({ step: i, kill: { ways: kill.ways, bad: kill.bad, lost: kill.worst.verdict.lost.length }, cut: { ways: cut.ways, bad: cut.bad, lost: cut.worst.verdict.lost.length, wrong: cut.worst.verdict.started ? cut.worst.verdict.partial.length + cut.worst.verdict.torn.length : -1 } });
  }
  return out;
}
