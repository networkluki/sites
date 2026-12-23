// Transactions side by side: a small model of how PostgreSQL and InnoDB keep several versions of a
// row, which version a statement sees, who waits for whom, and which transaction has to give up.
//
// Pure and deterministic. Sessions run a fixed script of statements, one step at a time in any
// order. The model knows exactly three kinds of statement on one table: read, update and insert,
// where rows are found by primary key or by reading the whole table (no other indexes). For those
// it follows the rules of PostgreSQL 16 (snapshots, first-updater-wins, serializable snapshot
// isolation) and of InnoDB in MySQL 8.0 (read views, locking reads of the newest version, next-key
// locks). tests/txn.spec.mjs compares every step of every order with recordings from both.
export const ENGINES = Object.freeze(["pg", "my"]);
export const LEVELS = Object.freeze(["ru", "rc", "rr", "ser"]);
export const LEVEL_SQL = Object.freeze({ ru: "READ UNCOMMITTED", rc: "READ COMMITTED", rr: "REPEATABLE READ", ser: "SERIALIZABLE" });
export const FIRST_XID = 100; // the transaction that loaded the table

const SUPREMUM = Infinity; // InnoDB's name for "after the last row"

/** A new world: rows are plain objects with an `id`; scripts is { A: [steps], B: [steps], … }. */
export function createWorld({ engine, level, table, rows, scripts }) {
  if (!ENGINES.includes(engine) || !LEVELS.includes(level)) throw new RangeError("engine or level");
  const world = {
    engine, level, table,
    nextXid: FIRST_XID + 1,
    xacts: new Map([[FIRST_XID, { xid: FIRST_XID, session: null, state: "committed" }]]),
    versions: [],
    locks: [], // InnoDB: { session, key, mode, rec, gap, waiting }
    sessions: {},
    seq: 0, // PostgreSQL's commit counter for serializable transactions
    log: [],
    tick: 0,
    nextVersion: 1,
  };
  for (const row of rows) addVersion(world, { ...row }, FIRST_XID);
  for (const [name, script] of Object.entries(scripts)) {
    world.sessions[name] = { name, script, pc: 0, state: script.length ? "ready" : "done", open: false, xid: null, snapshot: null, vars: {}, running: null, waitingFor: [], since: 0, wrote: 0, ssi: null, failed: null };
  }
  return world;
}

function addVersion(world, row, xmin) {
  const version = { n: world.nextVersion, row, xmin, xmax: null, next: null, lockers: [] };
  world.nextVersion += 1;
  world.versions.push(version);
  return version;
}

const stateOf = (world, xid) => world.xacts.get(xid)?.state;
const isActive = (world, xid) => stateOf(world, xid) === "active";
/** A transaction number is given out at the first write, as in both databases. */
function ownXid(world, s) {
  if (s.xid === null) {
    s.xid = world.nextXid;
    world.nextXid += 1;
    world.xacts.set(s.xid, { xid: s.xid, session: s.name, state: "active" });
  }
  return s.xid;
}
/** What was committed at this moment: numbers from `xmax` up, and those in `active`, are not. */
function takeSnapshot(world, s) {
  const active = [...world.xacts.values()].filter((x) => x.state === "active" && x.xid !== s.xid).map((x) => x.xid);
  return { xmax: world.nextXid, active };
}
const seesXid = (world, s, snapshot, xid) => xid === s.xid || (xid < snapshot.xmax && !snapshot.active.includes(xid) && stateOf(world, xid) === "committed");
/** The rule of multi-version reading: made by someone I can see, not ended by anyone I can see. */
export function isVisible(world, s, snapshot, v) {
  return seesXid(world, s, snapshot, v.xmin) && !(v.xmax !== null && stateOf(world, v.xmax) !== "aborted" && seesXid(world, s, snapshot, v.xmax));
}

const COMPARE = { "=": (a, b) => a === b, ">=": (a, b) => a >= b };
const matches = (row, where) => !where || COMPARE[where.op](row[where.col], where.value);
const byKey = (where) => where?.col === "id" && where.op === "=";

class Failure extends Error {
  constructor(code, reason) {
    super(reason);
    this.code = code;
    this.reason = reason;
  }
}

/** The new values of an update: a number, a value read earlier plus something, or the column itself plus something. */
function newRow(row, set, vars) {
  const next = { ...row };
  for (const [col, e] of Object.entries(set)) next[col] = typeof e === "number" ? e : (e.from ? vars[e.from] : row[e.col]) + e.add;
  return next;
}

// --- PostgreSQL ---------------------------------------------------------------------------------------

/** Read committed: a new snapshot for each statement. The two higher levels: one for the transaction. */
function pgSnapshot(world, s) {
  if (world.level === "ru" || world.level === "rc") return takeSnapshot(world, s);
  if (!s.snapshot) {
    s.snapshot = takeSnapshot(world, s);
    if (world.level === "ser") s.ssi = { session: s.name, siread: new Set(), in: new Set(), out: new Set(), state: "active", prepared: null, committed: null, before: world.seq, readOnly: false, doomed: false, conflictOut: false };
  }
  return s.snapshot;
}

/**
 * Goes through the rows of an update or a locking read and does `act` to each at once, so that rows
 * already done stay locked while the next one is waited for. Waits for another transaction that has
 * changed or locked the row. If that one commits a change: read committed goes on with the newest
 * version if it still matches; the higher levels give up with 40001.
 */
function* pgEach(world, s, where, act) {
  const snapshot = pgSnapshot(world, s);
  let done = 0;
  for (const candidate of world.versions.filter((v) => isVisible(world, s, snapshot, v) && matches(v.row, where))) {
    for (let v = candidate; v; ) {
      const locker = v.lockers.find((xid) => xid !== s.xid && isActive(world, xid));
      if (locker) yield [locker];
      else if (v.xmax === null || stateOf(world, v.xmax) === "aborted") {
        if (v === candidate || matches(v.row, where)) {
          act(v);
          done += 1;
        }
        break;
      } else if (isActive(world, v.xmax)) yield [v.xmax];
      else if (world.level === "rr" || world.level === "ser") throw new Failure("40001", "update");
      else v = v.next;
    }
  }
  return done;
}

function* pgRead(world, s, step) {
  const snapshot = pgSnapshot(world, s);
  if (world.level === "ser") ssiRead(world, s, step.where);
  if (!step.lock) return world.versions.filter((v) => isVisible(world, s, snapshot, v) && matches(v.row, step.where)).map((v) => v.row);
  const rows = [];
  yield* pgEach(world, s, step.where, (v) => {
    v.lockers.push(ownXid(world, s));
    rows.push(v.row);
  });
  return rows;
}

function* pgUpdate(world, s, step) {
  pgSnapshot(world, s);
  if (world.level === "ser") ssiRead(world, s, step.where);
  return yield* pgEach(world, s, step.where, (v) => {
    if (world.level === "ser") ssiWrite(world, s, v.row.id);
    change(world, s, v, step);
  });
}
/** A new version of the row; the old one is ended by the same transaction. */
function change(world, s, v, step) {
  const row = newRow(v.row, step.set, s.vars);
  if (world.engine === "my" && Object.keys(row).every((col) => row[col] === v.row[col])) return; // InnoDB: nothing to change
  const xid = ownXid(world, s);
  v.next = addVersion(world, row, xid);
  v.xmax = xid;
  s.wrote += 1;
}

function pgInsert(world, s, step) {
  pgSnapshot(world, s);
  if (world.level === "ser") ssiWrite(world, s, null);
  addVersion(world, { ...step.row }, ownXid(world, s));
  s.wrote += 1;
  return 1;
}

// Serializable snapshot isolation. Reads leave a mark; a write to something another transaction has
// read (or a read of something another has overwritten) is an edge reader → writer. A transaction
// with an edge in and an edge out, where the last one committed first, may be impossible to put in
// any order, so somebody is stopped. The rules follow src/backend/storage/lmgr/predicate.c.
const READ_ALL = "table";
const INDEX_PAGE = "index"; // the page of the primary key that a look-up read: new rows go in there too
const overlaps = (s, other) => other.state === "active" || other.committed > s.ssi.before;

function ssiRead(world, s, where) {
  if (s.ssi.doomed) throw new Failure("40001", "ssi");
  if (byKey(where)) s.ssi.siread.add(where.value).add(INDEX_PAGE);
  else s.ssi.siread.add(READ_ALL);
  const snapshot = s.snapshot;
  for (const v of world.versions) {
    if (byKey(where) && v.row.id !== where.value) continue;
    const writer = isVisible(world, s, snapshot, v) ? v.xmax : v.xmin;
    if (writer === null || writer === s.xid || stateOf(world, writer) === "aborted" || seesXid(world, s, snapshot, writer)) continue;
    const other = world.ssi?.get(writer);
    if (!other || other === s.ssi || other.doomed) continue;
    if (s.ssi.readOnly && other.committed !== null && !other.conflictOut) continue;
    edge(world, s, s.ssi, other);
  }
}
function ssiWrite(world, s, id) {
  if (s.ssi.doomed) throw new Failure("40001", "ssi");
  const xid = ownXid(world, s);
  world.ssi ??= new Map();
  world.ssi.set(xid, s.ssi);
  s.ssi.siread.delete(id); // the write itself is a stronger mark
  for (const other of ssiAll(world)) {
    if (other === s.ssi || other.doomed || !overlaps(s, other)) continue;
    if (other.siread.has(READ_ALL) || other.siread.has(id ?? INDEX_PAGE)) edge(world, s, other, s.ssi);
  }
}
const ssiAll = (world) => {
  const list = Object.values(world.sessions).map((s) => s.ssi).filter(Boolean);
  return [...new Set([...list, ...(world.ssi?.values() ?? [])])];
};
function edge(world, me, reader, writer) {
  if (reader.out.has(writer)) return;
  let danger = writer.committed !== null && writer.conflictOut;
  for (const t2 of writer.out) {
    if (t2.prepared !== null && (reader.committed === null || t2.prepared <= reader.committed) && (writer.committed === null || t2.prepared <= writer.committed) && (!reader.readOnly || t2.prepared <= reader.before)) danger = true;
  }
  if (writer.prepared !== null && !reader.readOnly) {
    for (const t0 of reader.in) if (!t0.doomed && (t0.committed === null || t0.committed >= writer.prepared) && (!t0.readOnly || t0.before >= writer.prepared)) danger = true;
  }
  if (danger) {
    if (me.ssi === writer || writer.prepared !== null) throw new Failure("40001", "ssi");
    writer.doomed = true;
  }
  reader.out.add(writer);
  writer.in.add(reader);
}
function ssiCommit(world, s) {
  const me = s.ssi;
  if (!me) return;
  if (me.doomed) throw new Failure("40001", "ssi");
  for (const near of me.in) {
    if (near.committed !== null || near.doomed) continue;
    for (const far of near.in) {
      if (far === me || (far.committed === null && !far.readOnly && !far.doomed)) {
        near.doomed = true;
        break;
      }
    }
  }
  world.seq += 1;
  me.prepared = world.seq;
  world.seq += 1;
  me.committed = world.seq;
  me.state = "committed";
  if (!s.wrote) me.readOnly = true;
  for (const other of [...me.out]) {
    if (other.committed === null) continue;
    if (!me.readOnly) me.conflictOut = true;
    unlink(me, other);
  }
  for (const other of [...me.in]) if (other.committed !== null || other.readOnly) unlink(other, me);
}
function unlink(reader, writer) {
  reader.out.delete(writer);
  writer.in.delete(reader);
}
function ssiAbort(s) {
  if (!s.ssi) return;
  s.ssi.doomed = true;
  s.ssi.state = "aborted";
  for (const other of [...s.ssi.out]) unlink(s.ssi, other);
  for (const other of [...s.ssi.in]) unlink(other, s.ssi);
}

// --- InnoDB ---------------------------------------------------------------------------------------------

const newest = (world, id) => world.versions.filter((v) => v.row.id === id).at(-1);
const keysOf = (world) => [...new Set(world.versions.map((v) => v.row.id))].sort((a, b) => a - b);
const strict = (world) => world.level === "rr" || world.level === "ser"; // gaps are locked too

const clash = (a, b) => a.key === b.key && ((a.rec && b.rec && (a.mode === "X" || b.mode === "X")) || (a.intention && b.gap));
const covers = (held, wanted) => held.key === wanted.key && (held.mode === "X" || wanted.mode === "S") && (held.rec || !wanted.rec) && (held.gap || !wanted.gap) && !wanted.intention;

/**
 * Whose locks stand in the way: those held, and those asked for earlier. A request that is itself
 * waiting for me does not count, or strengthening a lock would always end in a deadlock.
 */
function inTheWay(world, s, wanted) {
  const mine = world.locks.filter((l) => l.session === s.name && !l.waiting && l !== wanted);
  const others = world.locks.filter((l) => l.session !== s.name && (wanted.order === undefined || l.order < wanted.order) && clash(wanted, l) && !(l.waiting && mine.some((held) => clash(l, held))));
  return [...new Set(others.map((l) => l.session))];
}

/** Takes a lock, waiting as long as needed. Returns the lock if it is new, else null. */
function* myLock(world, s, lock, { patient = true } = {}) {
  if (world.locks.some((l) => l.session === s.name && !l.waiting && covers(l, lock))) return null;
  const wanted = { ...lock, session: s.name };
  let blockers = inTheWay(world, s, wanted);
  if (blockers.length && !patient) return "busy";
  world.tick += 1;
  wanted.order = world.tick;
  if (!wanted.intention || blockers.length) world.locks.push(wanted);
  while (blockers.length) {
    wanted.waiting = true;
    yield blockers;
    blockers = inTheWay(world, s, wanted);
  }
  wanted.waiting = false;
  if (wanted.intention) world.locks = world.locks.filter((l) => l !== wanted);
  return wanted;
}

/**
 * Locks the rows of an update or a locking read one by one, always in their newest version, and
 * does `act` to each. By key: the row only. Without a key every row is read; read committed lets go of rows that do not
 * match, repeatable read and serializable keep them all and the gaps between them.
 */
function* myEach(world, s, where, mode, act, { update = false } = {}) {
  let done = 0;
  const gap = !byKey(where) && strict(world);
  // The next key is looked up after each wait: rows may have come or gone meanwhile.
  const following = (last) => (byKey(where) ? keysOf(world).find((id) => id === where.value && id > last) : keysOf(world).find((id) => id > last));
  for (let id = following(-Infinity); id !== undefined; id = following(id)) {
    const lock = { key: id, mode, rec: true, gap };
    if (update && !strict(world) && !byKey(where)) {
      // "Semi-consistent" read: a locked row is judged by its last committed version first.
      const quick = yield* myLock(world, s, lock, { patient: false });
      if (quick === "busy") {
        const old = committedVersion(world, id);
        if (!old || !matches(old.row, where)) continue;
        yield* myLock(world, s, lock);
      } else if (quick && !matches(newest(world, id).row, where)) {
        world.locks = world.locks.filter((l) => l !== quick);
        continue;
      }
    } else {
      const taken = yield* myLock(world, s, lock);
      if (taken && !strict(world) && !(newest(world, id) && matches(newest(world, id).row, where))) world.locks = world.locks.filter((l) => l !== taken);
    }
    const v = newest(world, id);
    if (v && matches(v.row, where)) {
      act(v);
      done += 1;
    }
  }
  if (gap) yield* myLock(world, s, { key: SUPREMUM, mode, rec: false, gap: true });
  return done;
}
const committedVersion = (world, id) => world.versions.filter((v) => v.row.id === id && stateOf(world, v.xmin) === "committed").at(-1);

function* myRead(world, s, step) {
  if (step.lock || world.level === "ser") {
    const rows = [];
    yield* myEach(world, s, step.where, step.lock ? "X" : "S", (v) => rows.push(v.row));
    return rows;
  }
  if (world.level === "ru") return keysOf(world).map((id) => newest(world, id).row).filter((row) => matches(row, step.where));
  let view = s.snapshot;
  if (!view) view = takeSnapshot(world, s);
  if (world.level === "rr") s.snapshot = view;
  // From the newest version back through the undo log to the first one this view may see.
  return keysOf(world).map((id) => world.versions.filter((v) => v.row.id === id && seesXid(world, s, view, v.xmin)).at(-1)).filter((v) => v && matches(v.row, step.where)).map((v) => v.row);
}
function* myUpdate(world, s, step) {
  return yield* myEach(world, s, step.where, "X", (v) => change(world, s, v, step), { update: true });
}
function* myInsert(world, s, step) {
  const following = () => keysOf(world).find((id) => id > step.row.id) ?? SUPREMUM;
  let after = null;
  while (after !== following()) { // the neighbour may have changed while this one waited
    after = following();
    yield* myLock(world, s, { key: after, mode: "X", rec: false, gap: false, intention: true });
  }
  addVersion(world, { ...step.row }, ownXid(world, s));
  // The new row divides a gap: whoever had locked the gap keeps both halves.
  for (const l of world.locks.filter((x) => x.key === after && x.gap && !x.waiting)) world.locks.push({ ...l, key: step.row.id, rec: false });
  world.tick += 1;
  world.locks.push({ session: s.name, key: step.row.id, mode: "X", rec: true, gap: false, order: world.tick, waiting: false });
  s.wrote += 1;
  return 1;
}

// --- Vacuum (PostgreSQL) -------------------------------------------------------------------------------

/** The oldest transaction number that some open transaction may still need to look back at. */
export function horizon(world) {
  let oldest = world.nextXid;
  for (const s of Object.values(world.sessions)) {
    if (s.xid !== null && isActive(world, s.xid)) oldest = Math.min(oldest, s.xid);
    if (s.snapshot) oldest = Math.min(oldest, s.snapshot.xmax, ...s.snapshot.active);
  }
  return oldest;
}
/** "live": somebody can still get it; "dead": nobody can, VACUUM may take it; "kept": dead, but an open transaction may need it. */
export function fate(world, v, limit = horizon(world)) {
  if (stateOf(world, v.xmin) === "aborted") return "dead";
  if (v.xmax === null || stateOf(world, v.xmax) !== "committed") return "live";
  return v.xmax < limit ? "dead" : "kept";
}
function vacuum(world) {
  const limit = horizon(world);
  const before = world.versions.length;
  world.versions = world.versions.filter((v) => fate(world, v, limit) !== "dead");
  return { removed: before - world.versions.length, left: world.versions.length, kept: world.versions.filter((v) => fate(world, v, limit) === "kept").length };
}

// --- One step at a time -----------------------------------------------------------------------------------

function* execute(world, s, step) {
  const pg = world.engine === "pg";
  switch (step.k) {
    case "begin":
      s.open = true;
      return { kind: "ok" };
    case "commit":
      if (pg) ssiCommit(world, s);
      end(world, s, "committed");
      return { kind: "ok" };
    case "rollback":
      end(world, s, "aborted");
      return { kind: "ok" };
    case "vacuum":
      return { kind: "vacuum", ...vacuum(world) };
    default:
  }
  if (step.when && s.vars[step.when.from] < step.when.min) return { kind: "skipped" };
  let result;
  if (step.k === "read") {
    const rows = (yield* pg ? pgRead(world, s, step) : myRead(world, s, step)).map((row) => ({ ...row })).sort((a, b) => a.id - b.id);
    const values = step.agg === "count" ? [[rows.length]] : step.agg === "sum" ? [[rows.reduce((sum, row) => sum + row[step.cols[0]], 0)]] : rows.map((row) => step.cols.map((col) => row[col]));
    if (step.into) s.vars[step.into] = values[0]?.[0] ?? null;
    result = { kind: "rows", rows: values };
  } else if (step.k === "update") result = { kind: "count", n: yield* pg ? pgUpdate(world, s, step) : myUpdate(world, s, step) };
  else if (step.k === "insert") result = { kind: "count", n: pg ? pgInsert(world, s, step) : yield* myInsert(world, s, step) };
  else throw new RangeError(`unknown step ${step.k}`);
  if (!s.open) { // no BEGIN: the statement is its own transaction
    if (pg) ssiCommit(world, s);
    end(world, s, "committed");
  }
  return result;
}

function end(world, s, state) {
  if (s.xid !== null) world.xacts.get(s.xid).state = state;
  if (state === "aborted") {
    if (world.engine === "my") {
      // The undo log is played back: the new versions disappear at once.
      const before = keysOf(world);
      world.versions = world.versions.filter((v) => v.xmin !== s.xid || s.xid === null);
      const left = keysOf(world);
      // Where a row vanishes, locks on it become locks on the gap it leaves.
      for (const key of before.filter((k) => !left.includes(k)).reverse()) {
        const heir = left.find((k) => k > key) ?? SUPREMUM;
        const heirs = strict(world) ? world.locks.filter((l) => l.key === key && l.session !== s.name && !l.intention).map((l) => ({ ...l, key: heir, rec: false, gap: true, waiting: false })) : [];
        world.locks = [...world.locks.filter((l) => l.key !== key), ...heirs];
      }
      for (const v of world.versions) {
        if (v.xmax === s.xid && s.xid !== null) Object.assign(v, { xmax: null, next: null });
      }
    }
    ssiAbort(s);
  }
  world.locks = world.locks.filter((l) => l.session !== s.name);
  Object.assign(s, { open: false, xid: null, snapshot: null, wrote: 0 });
  if (state === "aborted") s.ssi = null;
  else if (s.ssi) {
    world.past = [...(world.past ?? []), s.ssi];
    s.ssi = null;
  }
}

/** The transaction is stopped by the database; the application answers with ROLLBACK and stops there. */
function fail(world, s, failure) {
  end(world, s, "aborted");
  s.failed = failure.code;
  s.state = "failed";
  s.running = null;
  s.waitingFor = [];
  s.pc = s.script.length;
}

/** Lets a session go on until it is done or has to wait. */
function resume(world, s, entries) {
  let next;
  try {
    next = s.running.next();
  } catch (error) {
    if (!(error instanceof Failure)) throw error;
    entries.push({ session: s.name, step: s.pc, result: { kind: "error", code: error.code, reason: error.reason } });
    fail(world, s, error);
    return;
  }
  if (next.done) {
    entries.push({ session: s.name, step: s.pc, result: next.value });
    s.running = null;
    s.waitingFor = [];
    s.pc += 1;
    s.state = s.pc >= s.script.length ? "done" : "ready";
    return;
  }
  const blockers = next.value.map((b) => (typeof b === "number" ? world.xacts.get(b).session : b));
  if (s.state !== "waiting") {
    world.tick += 1;
    s.since = world.tick;
    entries.push({ session: s.name, step: s.pc, result: { kind: "wait", for: blockers } });
  }
  s.state = "waiting";
  s.waitingFor = blockers;
}

/** The sessions of a circle of waiting that `start` is part of, or null. */
export function findCircle(world, start) {
  const walk = (name, seen) => {
    for (const next of world.sessions[name].waitingFor) {
      if (next === start) return seen;
      if (!seen.includes(next)) {
        const circle = walk(next, [...seen, next]);
        if (circle) return circle;
      }
    }
    return null;
  };
  return walk(start, [start]);
}
/**
 * Who has to give up. PostgreSQL: the one whose waiting closed the circle (it looks after
 * deadlock_timeout, 1 s; somebody who steps by hand has always passed it for the first one). InnoDB:
 * at once, the "lightest" transaction, counting changed rows and lock records; on a tie the one
 * that came last. Locks of the same kind on one page share a record, and each transaction has one
 * more for the table.
 */
function victimOf(world, circle, last) {
  if (world.engine === "pg") return last;
  const weight = (name) => world.sessions[name].wrote + new Set(world.locks.filter((l) => l.session === name).map((l) => `${l.mode}${l.rec || l.key === SUPREMUM}${l.gap}${l.waiting}`)).size;
  const least = Math.min(...circle.map(weight));
  const small = circle.filter((name) => weight(name) === least);
  return small.includes(last) ? last : small.sort((a, b) => world.sessions[b].since - world.sessions[a].since)[0];
}

/** Names of the sessions that can take a step now. */
export const available = (world) => Object.values(world.sessions).filter((s) => s.state === "ready").map((s) => s.name);

/**
 * Runs the next statement of a session and everything it sets free. Returns the entries for the
 * log: [{ session, step, result }], in the order they happen. Results: ok, rows, count, wait,
 * skipped, error (with a code) and vacuum.
 */
export function step(world, name) {
  const s = world.sessions[name];
  if (!s || s.state !== "ready") return [];
  const entries = [];
  s.running = execute(world, s, s.script[s.pc]);
  resume(world, s, entries);
  for (let guard = 0; guard < 50; guard += 1) {
    if (s.state === "waiting") {
      const circle = findCircle(world, name);
      if (circle) {
        const victim = world.sessions[victimOf(world, circle, name)];
        entries.push({ session: victim.name, step: victim.pc, result: { kind: "error", code: world.engine === "pg" ? "40P01" : "1213", reason: "deadlock", circle } });
        fail(world, victim, { code: world.engine === "pg" ? "40P01" : "1213" });
      }
    }
    const waiting = Object.values(world.sessions).filter((x) => x.state === "waiting" && !stillWaits(world, x)).sort((a, b) => a.since - b.since);
    if (!waiting.length) break;
    resume(world, waiting[0], entries);
  }
  world.log.push(...entries);
  return entries;
}
function stillWaits(world, s) {
  if (world.engine === "pg") return s.waitingFor.some((name) => world.sessions[name].xid !== null && isActive(world, world.sessions[name].xid));
  const wanted = world.locks.find((l) => l.session === s.name && l.waiting);
  return Boolean(wanted) && inTheWay(world, s, wanted).length > 0;
}

/** Plays a whole order, for example "AABBAB". */
export function play(setup, order) {
  const world = createWorld(setup);
  const steps = [...order].map((name) => ({ name, entries: step(world, name) }));
  return { world, steps };
}

/** Every possible order in which the scripts can be run to the end (at most `cap`). */
export function allOrders(setup, cap = 5000) {
  const out = [];
  const walk = (order) => {
    if (out.length >= cap) return;
    const next = available(play(setup, order).world);
    if (!next.length) out.push(order);
    for (const name of next) walk(order + name);
  };
  walk("");
  return out;
}

/** The rows everybody would see now: committed, newest. */
export const committedRows = (world) => {
  const nobody = { xid: null };
  const snapshot = takeSnapshot(world, nobody);
  return world.versions.filter((v) => isVisible(world, nobody, snapshot, v)).map((v) => v.row).sort((a, b) => a.id - b.id);
};

// --- For the page: what the world looks like now ----------------------------------------------------------

/** The versions (their numbers) that a plain SELECT of this session would find now. */
export function sees(world, name) {
  const s = world.sessions[name];
  if (world.engine === "pg") {
    const snapshot = s.snapshot ?? takeSnapshot(world, s);
    return world.versions.filter((v) => isVisible(world, s, snapshot, v)).map((v) => v.n);
  }
  const view = (world.level === "rr" && s.snapshot) || takeSnapshot(world, s);
  const found = (id) => (world.level === "ru" || (world.level === "ser" && s.open) ? newest(world, id) : world.versions.filter((v) => v.row.id === id && seesXid(world, s, view, v.xmin)).at(-1));
  return keysOf(world).map(found).filter(Boolean).map((v) => v.n);
}
/** Who holds or waits for what: [{ session, key, kind: row | next | gap | intention, mode, waiting }]. */
export function locksOf(world) {
  if (world.engine === "my") return world.locks.map((l) => ({ session: l.session, key: l.key === SUPREMUM ? null : l.key, kind: l.intention ? "intention" : l.key === SUPREMUM || !l.rec ? "gap" : l.gap ? "next" : "row", mode: l.mode, waiting: Boolean(l.waiting) }));
  const out = [];
  for (const v of world.versions) {
    for (const xid of new Set([...v.lockers, v.xmax].filter((x) => x !== null && isActive(world, x)))) out.push({ session: world.xacts.get(xid).session, key: v.row.id, kind: "row", mode: "X", waiting: false });
  }
  return out.filter((l, i) => out.findIndex((x) => x.session === l.session && x.key === l.key) === i);
}
