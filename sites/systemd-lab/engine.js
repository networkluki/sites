// A small model of systemd's job engine: units, dependencies, transactions, jobs and restarts.
// It follows src/core/{transaction,job,unit,service}.c and is compared with the real manager in tests/manager.json.
// Times are whole milliseconds. Nothing here is random. systemd goes through its jobs in the order of a hash table with
// a random key, and now and then the outcome depends on it: `luck` picks one such order, outcomes() compares several.

export const MAX_UNITS = 20;
export const MAX_ROUNDS = 20000;
export const LISTS = ['Wants', 'Requires', 'BindsTo', 'PartOf', 'Conflicts', 'After', 'Before'];
export const DO = ['start', 'stop', 'restart', 'crash', 'kill', 'quit', 'hang'];
export const RESTARTS = ['no', 'on-success', 'on-failure', 'on-abnormal', 'on-watchdog', 'on-abort', 'always'];
const FOREVER = Infinity;

/** One unit with systemd's own defaults (100 ms, 5 starts in 10 s, 1 min 30 s to start and to stop). */
export const unitDefaults = () => ({
  kind: 'service', type: 'simple', remain: false, ready: 1000, stopTime: 500, fails: 0, failAfter: 500,
  restart: 'no', restartSec: 100, steps: 0, maxDelay: FOREVER, burst: 5, interval: 10000, watchdog: 0,
  timeoutStart: 90000, timeoutStop: 90000,
  Wants: [], Requires: [], BindsTo: [], PartOf: [], Conflicts: [], After: [], Before: [],
});

const LEVEL = {
  dead: 'inactive', start: 'activating', running: 'active', exited: 'active', active: 'active', 'stop-sigterm': 'deactivating', 'stop-sigkill': 'deactivating',
  'stop-watchdog': 'deactivating', failed: 'failed', 'dead-before-auto-restart': 'inactive', 'failed-before-auto-restart': 'failed',
  'auto-restart': 'activating', 'auto-restart-queued': 'activating',
};
/** The word `systemctl status` shows for a low-level state. */
export const activeState = (state) => LEVEL[state];
const isUp = (unit) => LEVEL[unit.state] === 'active';
const isDown = (unit) => ['inactive', 'failed'].includes(LEVEL[unit.state]);
const isRising = (unit) => ['active', 'activating'].includes(LEVEL[unit.state]);
const isFalling = (unit) => isDown(unit) || LEVEL[unit.state] === 'deactivating';

/** Restart delay number `next` (1 = the first restart), as service_restart_usec_next() counts it. */
export function restartDelay({ restartSec, steps, maxDelay }, next) {
  if (next <= 1 || !steps || !restartSec || maxDelay === FOREVER || restartSec >= maxDelay) return restartSec;
  if (next > steps) return maxDelay;
  return Math.floor(restartSec * 1000 * (maxDelay / restartSec) ** ((next - 1) / steps)) / 1000;
}

const MERGE = { 'start+start': 'start', 'stop+stop': 'stop', 'restart+restart': 'restart', 'start+restart': 'restart' };
const merge = (a, b) => MERGE[`${a}+${b}`] || MERGE[`${b}+${a}`] || null;
const covers = (a, b) => a === b || (a === 'restart' && b === 'start');

class Trouble extends Error {}

/** A number that stands in for the place of a name in a hash table. */
function place(name, luck) {
  let sum = 2166136261 ^ luck;
  for (let i = 0; i < name.length; i += 1) sum = Math.imul(sum ^ name.charCodeAt(i), 16777619);
  sum = Math.imul(sum ^ (sum >>> 15), 2246822507);
  return (sum ^ (sum >>> 13)) >>> 0;
}

/** Runs a plan: {units: {name: unit}, events: [{at, do, unit}]}. */
export function simulate({ units, events }, { version = '257', until = 120000, luck = 0 } = {}) {
  const all = new Map(Object.entries(units).map(([name, given]) => [name, {
    ...unitDefaults(), ...given, name, state: given.kind === 'target' ? 'dead' : 'dead', job: null, result: 'success', restarts: 0, starts: 0,
    process: 0, timer: 0, forbid: false, window: null, back: {},
  }]));
  const log = [];
  const say = (unit, code, args = {}) => log.push({ at: now, unit, code, args });
  let now = 0;
  let order = 0;
  let runQueue = new Set();
  let boundQueue = new Set();
  const agenda = [];
  const list = (unit, key) => unit[key].map((name) => all.get(name)).filter((other) => other && other !== unit);

  // The other end of every dependency, and the order a target gets after what it pulls in
  for (const unit of all.values()) for (const key of LISTS) unit.back[key] = [];
  for (const unit of all.values()) {
    for (const key of ['Wants', 'Requires', 'BindsTo', 'PartOf']) {
      for (const other of list(unit, key)) {
        if (unit.kind === 'target' && !unit.Before.includes(other.name) && !other.After.includes(unit.name)) unit.After = [...new Set([...unit.After, other.name])];
      }
    }
  }
  for (const unit of all.values()) for (const key of LISTS) for (const other of list(unit, key)) other.back[key].push(unit);
  let turn = 0;
  const byLuck = (items, nameOf) => (luck ? [...items].sort((a, b) => place(nameOf(a), luck + turn) - place(nameOf(b), luck + turn)) : [...items]);
  const both = (unit, ...groups) => byLuck(new Set(groups.flatMap(([key, back]) => (back ? unit.back[key] : list(unit, key)))), (other) => other.name);
  /** The jobs of a plan, one list per unit with the newest job first. */
  const groupsOf = (plan) => byLuck(plan.jobs.values(), (group) => group[0].unit.name);
  const links = {
    pull: (unit) => both(unit, ['Requires'], ['BindsTo']),
    want: (unit) => both(unit, ['Wants']),
    expel: (unit) => both(unit, ['Conflicts']),
    expelledBy: (unit) => both(unit, ['Conflicts', true]),
    follow: (unit) => both(unit, ['Requires', true], ['BindsTo', true], ['PartOf', true]),
    needed: (unit) => both(unit, ['Requires', true], ['BindsTo', true]),
    bound: (unit) => both(unit, ['BindsTo', true]),
    after: (unit) => both(unit, ['After'], ['Before', true]),
    before: (unit) => both(unit, ['Before'], ['After', true]),
  };

  const at = (time, run) => { if (time !== FOREVER) agenda.push({ time, order: order += 1, run }); };
  /** A timer or a process event that only counts while the same process or state is there. */
  const later = (unit, field, delay, run) => {
    const token = unit[field];
    at(now + delay, () => { if (unit[field] === token) run(); });
  };

  // ---------- transactions ----------

  function addJob(plan, type, unit, by, flags, link = {}) {
    if (by && type === 'try-restart') {
      if (!isRising(unit)) return;
      type = 'restart';
    }
    const mine = plan.jobs.get(unit) || [];
    let job = mine.find((item) => item.type === type);
    const fresh = !job;
    if (fresh) {
      job = { type, unit, needs: [], neededBy: [], matters: false, waiting: true };
      plan.jobs.set(unit, [job, ...mine]);
    }
    if (by) {
      const edge = { from: by, to: job, matters: !!link.matters, conflicts: !!link.conflicts };
      by.needs.push(edge);
      job.neededBy.push(edge);
    } else plan.anchor = job;
    if (!fresh) return;
    if (type !== 'stop') {
      for (const other of links.pull(unit)) addJob(plan, 'start', other, job, {}, { matters: true });
      for (const other of links.want(unit)) addJob(plan, 'start', other, job, {});
      for (const other of links.expel(unit)) addJob(plan, 'stop', other, job, {}, { matters: true, conflicts: true });
      for (const other of links.expelledBy(unit)) addJob(plan, 'stop', other, job, {});
    }
    if (type !== 'start' || flags.again) {
      for (const other of links.follow(unit)) addJob(plan, type === 'stop' ? 'stop' : 'try-restart', other, job, {}, { matters: true });
    }
  }

  function dropJob(plan, job, withNeeding) {
    const rest = (plan.jobs.get(job.unit) || []).filter((item) => item !== job);
    if (rest.length) plan.jobs.set(job.unit, rest);
    else plan.jobs.delete(job.unit);
    for (const edge of job.needs) edge.to.neededBy = edge.to.neededBy.filter((item) => item !== edge);
    const needing = job.neededBy;
    job.neededBy = [];
    for (const edge of needing) {
      edge.from.needs = edge.from.needs.filter((item) => item !== edge);
      if (withNeeding && edge.matters && (plan.jobs.get(edge.from.unit) || []).includes(edge.from)) dropJob(plan, edge.from, true);
    }
  }

  const jobsOf = (plan) => [...plan.jobs.values()].flat();

  function dropRedundant(plan) {
    for (let again = true; again;) {
      again = false;
      for (const group of groupsOf(plan)) {
        const keep = group.some((job) => job === plan.anchor || job.type === 'restart' || !(job.type === 'start' ? isUp(job.unit) : isDown(job.unit))
          || (job.unit.job && !merge(job.type, job.unit.job.type)));
        if (!keep) { dropJob(plan, group[0], false); again = true; break; }
      }
    }
  }

  function dropUnneeded(plan) {
    if (version === '263') { // keeps what can be reached from the wanted job, so two jobs can no longer hold each other
      const reached = new Set();
      const mark = (job) => { if (!reached.has(job)) { reached.add(job); for (const edge of job.needs) mark(edge.to); } };
      mark(plan.anchor);
      for (const job of jobsOf(plan)) if (!reached.has(job)) dropJob(plan, job, false);
      return;
    }
    for (let again = true; again;) { // the older versions only look at the newest job of each unit
      const job = groupsOf(plan).map((group) => group[0]).find((item) => item !== plan.anchor && !item.neededBy.length);
      again = !!job;
      if (job) dropJob(plan, job, true);
    }
  }

  /** Which of two jobs comes first when unit a is ordered before unit b: -1 = a, 1 = b. */
  const beforeJob = (a, b) => (b.type === 'stop' || b.type === 'restart' ? 1 : -1);

  /** The jobs that have to wait for `job`, among those of the plan and those already installed. */
  function waiting(plan, job) {
    const out = [];
    const look = (other, away) => {
      const theirs = plan.jobs.has(other) ? plan.jobs.get(other)[0] : other.job;
      if (theirs && away(theirs)) out.push(theirs);
    };
    for (const other of links.before(job.unit)) look(other, (theirs) => beforeJob(job, theirs) < 0);
    for (const other of links.after(job.unit)) look(other, (theirs) => -beforeJob(theirs, job) < 0);
    return out;
  }

  /** Looks for one circle; drops a job that nothing essential needs, or gives up. */
  function breakCircle(plan) {
    const done = new Set();
    const path = [];
    const visit = (job) => {
      const seen = path.indexOf(job);
      if (seen >= 0) return path.slice(seen);
      if (done.has(job)) return null;
      path.push(job);
      for (const next of waiting(plan, job)) {
        const circle = visit(next);
        if (circle) return circle;
      }
      path.pop();
      done.add(job);
      return null;
    };
    for (const group of groupsOf(plan)) {
      const circle = visit(group[0]);
      if (!circle) continue;
      const names = circle.map((job) => job.unit.name);
      const spare = circle.filter((job) => plan.jobs.has(job.unit) && !job.matters);
      if (!spare.length) {
        say(null, 'circleStuck', { circle: names });
        throw new Trouble('circle');
      }
      const pick = spare[spare.length - 1].unit;
      say(pick.name, 'circle', { circle: names, dropped: pick.name, choices: [...new Set(spare.map((job) => job.unit.name))] });
      while (plan.jobs.has(pick)) dropJob(plan, plan.jobs.get(pick)[0], true);
      return true;
    }
    return false;
  }

  /** Two jobs for one unit that cannot both be: drops the one that is not needed for what was asked. */
  function dropOneOf(plan, group) {
    for (const [index, a] of group.entries()) {
      for (const b of group.slice(index + 1)) {
        if (merge(a.type, b.type)) continue;
        const wanted = (job) => job.type === 'stop' && job.neededBy.some((edge) => edge.conflicts);
        let drop;
        if (a.matters && b.matters) {
          say(null, 'contradiction', { unit: a.unit.name });
          throw new Trouble('contradiction');
        } else if (a.matters) drop = b;
        else if (b.matters) drop = a;
        else if (a.type === 'stop') drop = wanted(a) ? b : a;
        else drop = b.type === 'stop' && wanted(b) ? a : b;
        dropJob(plan, drop, true);
        return;
      }
    }
  }

  function mergeJobs(plan) {
    const fits = (group) => group.reduce((sum, job) => sum && merge(sum, job.type), group[0].type);
    const groups = groupsOf(plan);
    const first = version === '263' ? groups.find((group) => !fits(group) && group.some((job) => job.matters)) : null;
    const clash = first || groups.find((group) => !fits(group));
    if (clash) { dropOneOf(plan, clash); return true; }
    for (const group of plan.jobs.values()) {
      const job = group.includes(plan.anchor) ? plan.anchor : group[0];
      job.type = group.reduce((sum, item) => merge(sum, item.type), group[0].type);
      plan.jobs.set(job.unit, [job]);
    }
    return false;
  }

  /** What `systemctl <type> <unit>` does: works out all jobs that follow, then installs them. */
  function request(type, unit, flags = {}) {
    const plan = { jobs: new Map(), anchor: null };
    turn += 1;
    try {
      addJob(plan, type, unit, null, flags);
      const mark = (job) => { if (!job.matters) { job.matters = true; for (const edge of job.needs) if (edge.matters) mark(edge.to); } };
      mark(plan.anchor);
      if (flags.gentle) {
        for (let again = true; again;) {
          const job = jobsOf(plan).find((item) => !item.matters && ((item.type === 'stop' && isRising(item.unit)) || (item.unit.job && !merge(item.type, item.unit.job.type))));
          again = !!job;
          if (job) dropJob(plan, job, true);
        }
      }
      dropRedundant(plan);
      do dropUnneeded(plan); while (breakCircle(plan));
      while (mergeJobs(plan)) dropUnneeded(plan);
      dropRedundant(plan);
      if (flags.gentle && jobsOf(plan).some((job) => job.unit.job && !merge(job.type, job.unit.job.type))) throw new Trouble('destructive');
    } catch (error) {
      if (!(error instanceof Trouble)) throw error;
      return false;
    }
    for (const job of jobsOf(plan)) install(job, flags.again && job === plan.anchor);
    return true;
  }

  function install(job, alone) {
    const { unit } = job;
    const old = unit.job;
    let mine = job;
    if (old) {
      if (!merge(old.type, job.type)) finish(old, 'canceled', false);
      else {
        if (!old.waiting && (alone || !covers(old.type, job.type))) old.waiting = true;
        old.type = merge(old.type, job.type);
        mine = old;
      }
    }
    unit.job = mine;
    runQueue.add(mine);
  }

  // ---------- jobs ----------

  const holding = (job) => [
    ...links.after(job.unit).filter((other) => other.job && -beforeJob(other.job, job) > 0),
    ...links.before(job.unit).filter((other) => other.job && beforeJob(job, other.job) > 0),
  ];

  function runJob(job) {
    if (!job.waiting || job.unit.job !== job) return;
    const { unit } = job;
    const holders = holding(job).map((other) => other.name);
    if (holders.length) {
      if (String(job.held) !== String(holders)) say(unit.name, 'held', { type: job.type, by: holders });
      job.held = holders;
      return;
    }
    job.waiting = false;
    let answer;
    if (job.type === 'start') answer = isUp(unit) ? 'done' : start(unit);
    else answer = isDown(unit) ? 'done' : stop(unit);
    if (unit.job !== job) return;
    if (answer === 'again') job.waiting = true;
    else if (answer) finish(job, answer, true);
  }

  function finish(job, result, recursive) {
    const { unit, type } = job;
    if (result === 'done' && type === 'restart') {
      job.type = 'start';
      job.waiting = true;
      job.held = null;
      runQueue.add(job);
    } else {
      unit.job = null;
      if (result === 'dependency') say(unit.name, 'dependency', { type });
      if (result !== 'done' && recursive && type === 'start') {
        for (const other of links.needed(unit)) if (other.job && other.job.type === 'start') finish(other.job, 'dependency', true);
      }
    }
    for (const other of [...links.after(unit), ...links.before(unit)]) if (other.job) runQueue.add(other.job);
    boundQueue.add(unit);
  }

  // ---------- units ----------

  function setState(unit, state) {
    const was = LEVEL[unit.state];
    const is = LEVEL[state];
    const from = unit.state;
    unit.state = state;
    unit.timer += 1;
    if (from !== state) say(unit.name, 'state', { from, to: state, result: unit.result });
    const { job } = unit;
    let unexpected = !job;
    if (job) {
      if (job.waiting) runQueue.add(job);
      if (job.type === 'start') {
        if (is === 'active') finish(job, 'done', true);
        else if (!job.waiting && is !== 'activating') {
          unexpected = true;
          if (isDown(unit)) finish(job, is === 'failed' ? 'failed' : 'done', true);
        }
      } else if (isDown(unit)) finish(job, 'done', true);
      else if (!job.waiting && is !== 'deactivating') {
        unexpected = true;
        finish(job, 'failed', true);
      }
    }
    if (unexpected) {
      if (['inactive', 'failed'].includes(was) && ['active', 'activating'].includes(is)) {
        for (const other of links.pull(unit)) if (!links.after(unit).includes(other) && !isRising(other)) request('start', other);
        for (const other of links.want(unit)) if (!links.after(unit).includes(other) && !isRising(other)) request('start', other, { gentle: true });
        for (const other of both(unit, ['Conflicts'], ['Conflicts', true])) if (!isFalling(other)) request('stop', other);
      } else if (['active', 'activating'].includes(was) && ['inactive', 'failed', 'deactivating'].includes(is)) {
        for (const other of links.bound(unit)) {
          if (!isFalling(other)) { say(other.name, 'boundStop', { to: unit.name }); request('stop', other); }
        }
      }
    }
    if (isDown(unit)) for (const other of links.bound(unit)) boundQueue.add(other);
    if (isUp(unit)) boundQueue.add(unit);
  }

  function start(unit) {
    for (const other of both(unit, ['BindsTo'])) {
      if (links.after(unit).includes(other) && !isUp(other)) { say(unit.name, 'boundMissing', { to: other.name }); return 'dependency'; }
    }
    if (unit.kind === 'target') { setState(unit, 'active'); return null; }
    const busy = LEVEL[unit.state] === 'deactivating' ? 'again' : unit.state === 'start' ? null : false;
    if (busy !== false && version === '263') return busy;
    if (!underLimit(unit)) return 'failed'; // before 263 also a start that has to wait is counted
    if (busy !== false) return busy;
    if (['auto-restart', 'dead-before-auto-restart', 'failed-before-auto-restart'].includes(unit.state)) {
      if (version !== '255' && unit.state === 'auto-restart') scheduleRestart(unit, true);
      return 'again';
    }
    // 255 keeps counting when a waiting restart is replaced by a stop and a start
    if (version === '255' ? unit.settled : unit.state !== 'auto-restart-queued') unit.restarts = 0;
    unit.settled = false;
    unit.result = 'success';
    unit.forbid = false;
    launch(unit);
    return null;
  }

  /** StartLimitIntervalSec= is a fixed window that opens with the first start, not a sliding one. */
  function underLimit(unit) {
    if (!unit.interval || !unit.burst) return true;
    if (!unit.window || now - unit.window.from > unit.interval) unit.window = { from: now, count: 0 };
    unit.window.count += 1;
    if (unit.window.count <= unit.burst) return true;
    say(unit.name, 'limit', { burst: unit.burst, interval: unit.interval });
    settle(unit, 'start-limit-hit', false);
    return false;
  }

  /** The program itself: how long it takes to get ready, when it gives up. */
  function launch(unit) {
    unit.starts += 1;
    unit.process += 1;
    unit.alive = true;
    unit.deaf = null;
    const breaks = unit.starts <= unit.fails;
    if (breaks) later(unit, 'process', unit.failAfter, () => exited(unit, 'exit-code'));
    if (unit.type === 'oneshot') {
      if (!breaks) later(unit, 'process', unit.ready, () => exited(unit, 'success'));
      setState(unit, 'start');
    } else if (unit.type === 'notify') {
      if (!breaks || unit.failAfter > unit.ready) later(unit, 'process', unit.ready, () => { if (unit.state === 'start') running(unit); });
      setState(unit, 'start');
      later(unit, 'timer', unit.timeoutStart, () => { say(unit.name, 'startTimeout', {}); kill(unit, 'timeout'); });
    } else {
      later(unit, 'process', unit.ready, () => say(unit.name, 'listening', {}));
      running(unit);
    }
  }

  function running(unit) {
    setState(unit, 'running');
    unit.since = now;
  }

  const lastPing = (unit) => unit.since + Math.floor((now - unit.since) / (unit.watchdog / 2)) * (unit.watchdog / 2);

  function kill(unit, result, state = 'stop-sigterm', time = unit.stopTime) {
    if (unit.result === 'success') unit.result = result;
    if (!unit.alive) { settle(unit, 'success', true); return; }
    setState(unit, state);
    unit.process += 1;
    later(unit, 'process', time, () => exited(unit, 'success'));
    if (time <= unit.timeoutStop) return;
    later(unit, 'timer', unit.timeoutStop, () => {
      say(unit.name, 'stopTimeout', {});
      if (unit.result === 'success') unit.result = 'timeout';
      setState(unit, 'stop-sigkill');
      later(unit, 'process', 0, () => exited(unit, 'success'));
    });
  }

  function stop(unit) {
    if (unit.kind === 'target') { setState(unit, 'dead'); return null; }
    unit.forbid = true;
    if (LEVEL[unit.state] === 'deactivating') return null;
    if (unit.state.startsWith('auto-restart')) { setState(unit, 'dead'); return null; }
    kill(unit, 'success');
    return null;
  }

  /** The main process is gone. */
  function exited(unit, result) {
    unit.alive = false;
    unit.process += 1;
    if (unit.state === 'start' && unit.type === 'notify' && result === 'success') result = 'protocol';
    if (unit.result === 'success') unit.result = result;
    if (LEVEL[unit.state] !== 'deactivating' && unit.result === 'success' && unit.remain) { setState(unit, 'exited'); return; }
    settle(unit, 'success', true);
  }

  function shallRestart(unit) {
    if (unit.forbid) return false;
    if (unit.restart === 'always') return !(version !== '255' && unit.type === 'oneshot' && unit.result === 'success');
    if (unit.restart === 'on-success') return unit.result === 'success' && !(version !== '255' && unit.type === 'oneshot');
    if (unit.restart === 'on-failure') return unit.result !== 'success';
    if (unit.restart === 'on-abnormal') return !['success', 'exit-code'].includes(unit.result);
    if (unit.restart === 'on-watchdog') return unit.result === 'watchdog';
    if (unit.restart === 'on-abort') return ['signal', 'core-dump'].includes(unit.result);
    return false;
  }

  function settle(unit, result, mayRestart) {
    if (unit.result === 'success' || (version === '263' && result === 'start-limit-hit')) unit.result = result;
    const good = unit.result === 'success';
    if (mayRestart && !(unit.job && unit.job.type === 'stop') && shallRestart(unit)) {
      setState(unit, good ? 'dead-before-auto-restart' : 'failed-before-auto-restart');
      const delay = restartDelay(unit, unit.restarts + 1);
      setState(unit, 'auto-restart');
      say(unit.name, 'restartIn', { delay });
      later(unit, 'timer', delay, () => scheduleRestart(unit, false));
    } else {
      setState(unit, good ? 'dead' : 'failed');
      unit.settled = true;
    }
    unit.forbid = false;
  }

  function scheduleRestart(unit, early) {
    if (!early && unit.job && unit.job.type === 'stop') return;
    if (!request('start', unit, { again: true })) { settle(unit, 'resources', false); return; }
    unit.restarts += 1;
    unit.settled = false;
    say(unit.name, 'restart', { count: unit.restarts, early });
    setState(unit, 'auto-restart-queued');
  }

  function event({ do: what, unit: name }) {
    const unit = all.get(name);
    if (!unit) return;
    if (['start', 'stop', 'restart'].includes(what)) {
      say(name, 'ask', { do: what });
      if (!request(what, unit)) say(name, 'refused', { do: what });
      return;
    }
    if (!unit.alive || unit.kind === 'target') { say(name, 'nothing', { do: what }); return; }
    say(name, 'ask', { do: what });
    if (what === 'crash') exited(unit, 'exit-code');
    else if (what === 'kill') exited(unit, 'signal');
    else if (what === 'quit') exited(unit, 'success');
    else if (what === 'hang' && unit.watchdog && unit.state === 'running' && unit.deaf === null) {
      unit.deaf = now;
      later(unit, 'timer', lastPing(unit) + unit.watchdog - now, () => {
        say(unit.name, 'watchdog', { limit: unit.watchdog });
        unit.process += 1;
        kill(unit, 'watchdog', 'stop-watchdog', 0);
      });
    }
  }

  function settleQueues() {
    while (runQueue.size || boundQueue.size) {
      if ((rounds += 1) > MAX_ROUNDS) throw new RangeError('too many rounds');
      const jobs = [...runQueue].sort((a, b) => (b.unit.kind === 'target') - (a.unit.kind === 'target') || (a.unit.name < b.unit.name ? -1 : 1));
      if (jobs.length) {
        runQueue.delete(jobs[0]);
        runJob(jobs[0]);
        continue;
      }
      const checks = [...boundQueue];
      boundQueue = new Set();
      for (const unit of checks) {
        if (!isUp(unit) || unit.job) continue;
        const gone = both(unit, ['BindsTo']).find((other) => !other.job && isDown(other));
        if (gone) { say(unit.name, 'boundStop', { to: gone.name }); request('stop', unit); }
      }
    }
  }

  let rounds = 0;
  let stopped = null;
  for (const item of events) at(item.at, () => event(item));
  const moments = [];
  try {
    while (agenda.length) {
      let best = 0;
      for (let i = 1; i < agenda.length; i += 1) if (agenda[i].time < agenda[best].time || (agenda[i].time === agenda[best].time && agenda[i].order < agenda[best].order)) best = i;
      const [{ time, run }] = agenda.splice(best, 1);
      if (time > until) break;
      now = time;
      const before = log.length;
      run();
      settleQueues();
      if (log.length > before) moments.push(now);
      if (log.length > MAX_ROUNDS) throw new RangeError('too many lines');
    }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    stopped = now;
  }
  const end = Object.fromEntries([...all.values()].map((unit) => [unit.name, { state: unit.state, result: unit.result, restarts: unit.restarts, waiting: unit.job ? unit.job.type : null }]));
  return { log, end, moments, stopped };
}

const story = ({ log }) => JSON.stringify(log.filter((item) => ['state', 'dependency', 'refused'].includes(item.code)).map((item) => [item.at, item.unit, item.code, item.args.to]).sort());

/**
 * The run that is shown, and whether another order inside systemd gives another result:
 * { result, others: number of different results among `tries` orders }.
 */
export function outcomes(plan, options = {}, tries = 24) {
  const result = simulate(plan, options);
  const all = new Set([story(result)]);
  for (let luck = 1; luck < tries; luck += 1) all.add(story(simulate(plan, { ...options, luck: luck * 7919 })));
  return { result, others: all.size - 1 };
}

/** Per unit the states with the time they began. States that last no time at all are left out. */
export function tracks({ units }, { log }, until) {
  const out = {};
  for (const name of Object.keys(units)) {
    const steps = [{ from: 0, state: 'dead', result: 'success' }];
    for (const item of log) {
      if (item.unit !== name || item.code !== 'state') continue;
      const last = steps[steps.length - 1];
      if (last.from === item.at) Object.assign(last, { state: item.args.to, result: item.args.result });
      else steps.push({ from: item.at, state: item.args.to, result: item.args.result });
    }
    out[name] = steps.map((step, index) => ({ ...step, to: index + 1 < steps.length ? steps[index + 1].from : until }));
  }
  return out;
}

/** Circles in the order lines alone, before anything is started: [[a, b, c], ...], each once. */
export function circles(units) {
  const names = Object.keys(units);
  const next = new Map(names.map((name) => [name, new Set()]));
  const add = (first, second) => { if (first !== second && next.has(first) && next.has(second)) next.get(first).add(second); };
  for (const [name, unit] of Object.entries(units)) {
    for (const other of unit.After || []) add(other, name);
    for (const other of unit.Before || []) add(name, other);
    if (unit.kind !== 'target') continue;
    for (const other of [...(unit.Wants || []), ...(unit.Requires || []), ...(unit.BindsTo || []), ...(unit.PartOf || [])]) {
      if (!(unit.Before || []).includes(other) && !(units[other]?.After || []).includes(name)) add(other, name);
    }
  }
  const found = [];
  const done = new Set();
  const path = [];
  const visit = (name) => {
    const seen = path.indexOf(name);
    if (seen >= 0) { found.push(path.slice(seen)); return; }
    if (done.has(name)) return;
    path.push(name);
    for (const other of next.get(name)) visit(other);
    path.pop();
    done.add(name);
  };
  names.forEach(visit);
  return found;
}
