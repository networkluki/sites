// The dependency engine: reads a few unit files and works out what systemd would do when it starts
// a goal: which units are pulled in, which order they may start in, what happens on a cycle or a
// failure, and when each one is ready. Pure and deterministic, a simplified model of systemd's
// transaction and job code (src/core/transaction.c, job.c).
//
// Text format: unit files one after another, each under a comment with its name, like the output
// of "systemctl cat":   # name.service
// Two extra keys steer the simulation. systemd ignores keys that start with X-:
//   X-StartTime=800ms   how long the unit needs before it is ready
//   X-Fails=yes         the unit fails when that time is up
export const LIMITS = Object.freeze({ chars: 6000, units: 30, deps: 300, ms: 120000 });
const NAME = /^[A-Za-z0-9:_.\\@-]{1,60}\.(service|target|socket|mount|timer|path|swap|device|slice|automount)$/;
export const isUnitName = (name) => typeof name === "string" && NAME.test(name);
const REQUIRE = ["Requires", "BindsTo"];
const LIST_KEYS = ["Requires", "BindsTo", "Requisite", "Wants", "After", "Before", "Conflicts", "WantedBy", "RequiredBy"];
export const RELATIONS = Object.freeze(["Wants", "Requires", "After", "Before"]);
const TRUE = ["1", "yes", "y", "true", "t", "on"];
const FALSE = ["0", "no", "n", "false", "f", "off"];
export const parseBool = (text) => (TRUE.includes(String(text).toLowerCase()) ? true : FALSE.includes(String(text).toLowerCase()) ? false : null);

/** "800ms", "2s", "1.5s", "1min", "3" (seconds) → milliseconds, or null. */
export function parseTime(text) {
  const m = /^(\d{1,6}(?:\.\d{1,3})?)\s*(ms|s|sec|min|m)?$/.exec(String(text).trim());
  if (!m) return null;
  const ms = Number(m[1]) * { ms: 1, s: 1000, sec: 1000, min: 60000, m: 60000 }[m[2] ?? "s"];
  return ms <= LIMITS.ms ? Math.round(ms) : null;
}

function emptyUnit(name, line) {
  const unit = { name, line, type: name.slice(name.lastIndexOf(".") + 1), description: name, serviceType: "simple", ms: 0, fails: false, defaults: true };
  for (const key of LIST_KEYS) unit[key] = [];
  return unit;
}
/** Reads the text: { units: Map, errors: [{ line, code, value }] }. Unknown keys are ignored, as systemd does (with a warning there). */
export function parseUnits(text) {
  const units = new Map();
  const errors = [];
  const error = (line, code, value = "") => errors.length < 20 && errors.push({ line, code, value: String(value).slice(0, 60) });
  if (typeof text !== "string" || text.length > LIMITS.chars) return { units, errors: [{ line: 0, code: "tooLong", value: String(LIMITS.chars) }] };
  let unit = null;
  let section = null;
  let deps = 0;
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    const s = raw.trim();
    if (!s) return;
    if (s[0] === "#" || s[0] === ";") {
      const name = s.slice(1).trim().replace(/^.*\//, "");
      if (!isUnitName(name)) return; // an ordinary comment
      if (units.has(name)) return error(line, "duplicate", name);
      if (units.size >= LIMITS.units) return error(line, "tooMany", LIMITS.units);
      unit = emptyUnit(name, line);
      section = null;
      units.set(name, unit);
      return;
    }
    if (!unit) return error(line, "noName");
    const head = /^\[([A-Za-z-]+)\]$/.exec(s);
    if (head) {
      [, section] = head;
      return;
    }
    const at = s.indexOf("=");
    if (at < 1) return error(line, "notAssignment", s);
    if (!section) return error(line, "noSection", s);
    const key = s.slice(0, at).trim();
    const value = s.slice(at + 1).trim();
    if (LIST_KEYS.includes(key)) {
      const right = key === "WantedBy" || key === "RequiredBy" ? "Install" : "Unit";
      if (section !== right) return error(line, "wrongSection", `${key}= → [${right}]`);
      if (!value) {
        // An empty assignment clears After=, Before= … only in the sense of a new list; systemd does not allow it for dependencies.
        return error(line, "emptyList", key);
      }
      for (const name of value.split(/\s+/)) {
        if (!isUnitName(name)) error(line, "badName", name);
        else if ((deps += 1) > LIMITS.deps) return error(line, "tooMany", LIMITS.deps);
        else if (!unit[key].includes(name)) unit[key].push(name);
      }
    } else if (key === "Description" && section === "Unit") unit.description = value.slice(0, 80) || unit.name;
    else if (key === "Type" && section === "Service") {
      if (["simple", "exec", "forking", "oneshot", "dbus", "notify", "notify-reload", "idle"].includes(value)) unit.serviceType = value;
      else error(line, "badType", value);
    } else if (key === "DefaultDependencies" && section === "Unit") {
      const on = parseBool(value);
      if (on === null) error(line, "badBool", value);
      else unit.defaults = on;
    } else if (key === "X-StartTime") {
      const ms = parseTime(value);
      if (ms === null) error(line, "badTime", value);
      else unit.ms = ms;
    } else if (key === "X-Fails") {
      const on = parseBool(value);
      if (on === null) error(line, "badBool", value);
      else unit.fails = on;
    }
  });
  if (!units.size && !errors.length) error(1, "empty");
  return { units, errors };
}

/**
 * All dependencies as a graph: requires, wants and after are Maps of name → Set. Before= is turned
 * into After= on the other side, [Install] counts as enabled, and the automatic dependencies of
 * services and targets are added when the units they name are in the text.
 */
export function buildGraph(units) {
  const graph = { requires: new Map(), wants: new Map(), after: new Map(), requisite: new Map(), missing: [] };
  const add = (map, from, to) => {
    if (!map.has(from)) map.set(from, new Set());
    if (from !== to) map.get(from).add(to);
  };
  const has = (name) => units.has(name);
  for (const u of units.values()) {
    for (const key of REQUIRE) for (const name of u[key]) add(graph.requires, u.name, name);
    for (const name of u.Requisite) add(graph.requisite, u.name, name);
    for (const name of u.Wants) add(graph.wants, u.name, name);
    for (const name of u.After) if (has(name)) add(graph.after, u.name, name);
    for (const name of u.Before) if (has(name)) add(graph.after, name, u.name);
    for (const name of u.WantedBy) if (has(name)) add(graph.wants, name, u.name);
    for (const name of u.RequiredBy) if (has(name)) add(graph.requires, name, u.name);
  }
  const automatic = [];
  const auto = (map, kind, from, to) => {
    if (map.get(from)?.has(to)) return;
    add(map, from, to);
    automatic.push({ kind, from, to });
  };
  for (const u of units.values()) {
    if (!u.defaults) continue;
    // Services start after basic initialisation (systemd.service, "Default Dependencies").
    if (u.type === "service") {
      if (has("sysinit.target")) {
        auto(graph.requires, "Requires", u.name, "sysinit.target");
        auto(graph.after, "After", u.name, "sysinit.target");
      }
      if (has("basic.target")) auto(graph.after, "After", u.name, "basic.target");
    }
  }
  for (const u of units.values()) {
    // Targets are ordered after what they pull in, unless that would contradict an explicit order.
    if (u.type !== "target" || !u.defaults) continue;
    for (const name of [...(graph.requires.get(u.name) ?? []), ...(graph.wants.get(u.name) ?? [])]) {
      const other = units.get(name);
      if (!other || !other.defaults || graph.after.get(name)?.has(u.name)) continue;
      auto(graph.after, "After", u.name, name);
    }
  }
  for (const [kind, map] of [["Requires", graph.requires], ["Wants", graph.wants]]) for (const [from, set] of map) for (const to of set) if (!has(to)) graph.missing.push({ kind, from, to });
  graph.automatic = automatic;
  return graph;
}
const set = (map, name) => map.get(name) ?? new Set();

/** The jobs for starting a goal: { ok, jobs: Set, why } or { ok: false, missing } when something required does not exist. */
export function pullIn(units, graph, goal) {
  const jobs = new Set();
  const why = new Map([[goal, null]]);
  // A required unit that does not exist makes the job of the unit that requires it impossible.
  const broken = new Set();
  const visit = (name, trail) => {
    if (!units.has(name)) return false;
    if (jobs.has(name)) return true;
    jobs.add(name);
    for (const to of set(graph.requires, name)) {
      if (!why.has(to)) why.set(to, { from: name, kind: "Requires" });
      if (!visit(to, trail)) {
        broken.add(name);
        return false;
      }
    }
    for (const to of set(graph.wants, name)) {
      if (!why.has(to)) why.set(to, { from: name, kind: "Wants" });
      const before = new Set(jobs);
      if (!visit(to, trail)) for (const j of [...jobs]) if (!before.has(j)) jobs.delete(j);
    }
    return true;
  };
  const ok = visit(goal, []);
  return { ok, jobs: ok ? jobs : new Set(), why, broken: [...broken] };
}
/** Jobs that the goal cannot do without: everything reached over Requires= only. */
function matters(graph, jobs, goal) {
  const seen = new Set();
  const stack = [goal];
  while (stack.length) {
    const name = stack.pop();
    if (seen.has(name) || !jobs.has(name)) continue;
    seen.add(name);
    stack.push(...set(graph.requires, name));
  }
  return seen;
}
/** The first ordering cycle among the jobs, as a path where each unit starts after the next, or null. */
export function findCycle(graph, jobs) {
  const state = new Map(); // name → "open" | "done"
  const path = [];
  const walk = (name) => {
    state.set(name, "open");
    path.push(name);
    for (const next of set(graph.after, name)) {
      if (!jobs.has(next)) continue;
      if (state.get(next) === "open") return [...path.slice(path.indexOf(next)), next];
      if (!state.has(next)) {
        const found = walk(next);
        if (found) return found;
      }
    }
    path.pop();
    state.set(name, "done");
    return null;
  };
  for (const name of jobs) {
    if (state.has(name)) continue;
    const found = walk(name);
    if (found) return found;
  }
  return null;
}
/** Takes a job out, together with every job that requires it and what then is no longer wanted. */
function dropJob(graph, jobs, goal, name) {
  const gone = new Set([name]);
  for (let grown = true; grown;) {
    grown = false;
    for (const job of jobs) if (!gone.has(job) && [...set(graph.requires, job)].some((r) => gone.has(r))) grown = Boolean(gone.add(job));
  }
  const keep = new Set();
  const stack = [goal];
  while (stack.length) {
    const job = stack.pop();
    if (keep.has(job) || gone.has(job) || !jobs.has(job)) continue;
    keep.add(job);
    stack.push(...set(graph.requires, job), ...set(graph.wants, job));
  }
  return keep;
}

/**
 * Plans the start of a goal. Returns
 * { ok, error, jobs, removed: [names], cycles: [{ path, deleted }], waves: [[names]], graph, why }.
 * error: "noGoal" | "missing" (something required does not exist) | "cycle" (cannot be broken).
 */
export function planStart(units, goal) {
  const graph = buildGraph(units);
  const fail = (error, more = {}) => ({ ok: false, error, jobs: new Set(), removed: [], cycles: [], waves: [], graph, why: new Map(), ...more });
  if (!units.has(goal)) return fail("noGoal");
  const pulled = pullIn(units, graph, goal);
  if (!pulled.ok) return fail("missing", { broken: pulled.broken });
  let { jobs } = pulled;
  const all = new Set(jobs);
  const cycles = [];
  for (let guard = 0; guard <= LIMITS.units; guard += 1) {
    const path = findCycle(graph, jobs);
    if (!path) break;
    const needed = matters(graph, jobs, goal);
    // Like systemd: go along the cycle and drop the first job that the goal can do without.
    const deleted = path.slice(1).find((name) => !needed.has(name)) ?? null;
    cycles.push({ path, deleted });
    if (!deleted) return fail("cycle", { cycles });
    jobs = dropJob(graph, jobs, goal, deleted);
  }
  return { ok: true, error: null, jobs, removed: [...all].filter((j) => !jobs.has(j)), cycles, waves: wavesOf(graph, jobs), graph, why: pulled.why };
}
/** Units grouped by how many ordering steps come before them. */
function wavesOf(graph, jobs) {
  const depth = new Map();
  const of = (name) => {
    if (depth.has(name)) return depth.get(name);
    depth.set(name, 0);
    let d = 0;
    for (const next of set(graph.after, name)) if (jobs.has(next)) d = Math.max(d, of(next) + 1);
    depth.set(name, d);
    return d;
  };
  const waves = [];
  for (const name of jobs) (waves[of(name)] ??= []).push(name);
  return Array.from(waves, (w) => w ?? []);
}

/**
 * Runs the plan in time: Map name → { start, end, ready, result }.
 * start: when systemd starts it; end: when its job is finished, so that units ordered after it may
 * start; ready: when the program is really ready (later than end for Type=simple).
 * result: "done" | "failed" | "dependency" (something it requires failed first).
 */
export function runPlan(units, plan) {
  const runs = new Map();
  if (!plan.ok) return runs;
  const { graph, jobs } = plan;
  const open = new Set(jobs);
  let now = 0;
  const finish = (name, at, result, start) => {
    const u = units.get(name);
    const quick = u.type === "service" && (u.serviceType === "simple" || u.serviceType === "exec" || u.serviceType === "idle");
    runs.set(name, { start, end: at, ready: result === "done" && quick ? at + u.ms : at, result, quick: quick && u.ms > 0 });
    open.delete(name);
    active.delete(name);
    if (result === "done") return;
    // A failed start fails every unfinished job that requires it (job_fail_dependencies).
    for (const other of [...open]) if (set(graph.requires, other).has(name)) finish(other, at, "dependency", active.get(other)?.start ?? null);
  };
  const active = new Map();
  for (let guard = 0; open.size && guard < 1000; guard += 1) {
    let started = false;
    for (const name of [...open]) {
      if (!open.has(name) || active.has(name)) continue;
      if ([...set(graph.after, name)].some((x) => open.has(x))) continue;
      if ([...set(graph.requisite, name)].some((x) => runs.get(x)?.result !== "done")) {
        finish(name, now, "dependency", null);
        started = true;
        continue;
      }
      const u = units.get(name);
      const quick = u.type === "service" && (u.serviceType === "simple" || u.serviceType === "exec" || u.serviceType === "idle");
      // For Type=simple the job is done as soon as the program has been started; a later failure is not the boot's business.
      active.set(name, { start: now, at: now + (quick ? 0 : u.ms), fails: u.fails && !quick });
      started = true;
    }
    if (started && [...active.values()].every((a) => a.at > now)) started = false;
    const next = [...active].sort((a, b) => a[1].at - b[1].at)[0];
    if (!next) break;
    now = next[1].at;
    finish(next[0], now, next[1].fails ? "failed" : "done", next[1].start);
  }
  return runs;
}
/** The chain of units that decided when a unit was ready, last first (like systemd-analyze critical-chain). */
export function criticalChain(plan, runs, goal) {
  const chain = [];
  let name = goal;
  while (name && !chain.includes(name)) {
    chain.push(name);
    let best = null;
    for (const next of set(plan.graph.after, name)) if (plan.jobs.has(next) && (best === null || runs.get(next).end > runs.get(best).end)) best = next;
    name = best;
  }
  return chain;
}
/** Everything about one unit in a plan, for the details panel. */
export function relationsOf(plan, name) {
  const { graph } = plan;
  const incoming = (map) => [...map].filter(([, to]) => to.has(name)).map(([from]) => from);
  return { requires: [...set(graph.requires, name)], wants: [...set(graph.wants, name)], after: [...set(graph.after, name)], requiredBy: incoming(graph.requires), wantedBy: incoming(graph.wants), before: incoming(graph.after) };
}
/** Adds "relation=target" to a unit's [Unit] section in the text and returns the new text (or the old one if it is there already). */
export function addRelation(text, from, relation, to) {
  if (!RELATIONS.includes(relation) || !isUnitName(from) || !isUnitName(to) || from === to) return text;
  const { units } = parseUnits(text);
  if (!units.has(from) || units.get(from)[relation].includes(to)) return text;
  const lines = text.split(/\r?\n/);
  const start = units.get(from).line; // the index of the line after the name
  let at = start;
  while (at < lines.length && !/^\s*\[Unit\]\s*$/.test(lines[at]) && !isUnitName(lines[at].replace(/^\s*[#;]\s*/, "").replace(/^.*\//, "")) ) at += 1;
  if (at < lines.length && /^\s*\[Unit\]\s*$/.test(lines[at])) lines.splice(at + 1, 0, `${relation}=${to}`);
  else lines.splice(start, 0, "[Unit]", `${relation}=${to}`);
  return lines.join("\n");
}
