// usage: node manager-plans.mjs <out.json> <count> <seed>
// Random plans for manager-corpus.py: a few units with dependencies and a few things that happen to them.
// Plans where two independent things happen almost at once are left out, the real order would be a matter of luck.
import { writeFileSync } from 'node:fs';
import { RESTARTS, simulate, unitDefaults } from '../engine.js';

export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makePlan(next) {
  const pick = (list) => list[Math.floor(next() * list.length)];
  const time = (from, to) => Math.round((from + next() * (to - from)) / 10) * 10;
  const names = 'abcdefg'.slice(0, 2 + Math.floor(next() * 6)).split('');
  const units = {};
  names.forEach((name, index) => {
    const unit = {};
    if (next() < 0.15) unit.kind = 'target';
    else {
      Object.assign(unit, { type: pick(['simple', 'simple', 'notify', 'notify', 'oneshot']), ready: time(600, 4000), stopTime: time(500, 2500) });
      if (unit.type === 'oneshot') unit.remain = next() < 0.5;
      if (next() < 0.35) Object.assign(unit, { fails: pick([1, 2, 3, 20]), failAfter: time(600, 3000) });
      if (next() < 0.6) Object.assign(unit, { restart: pick(RESTARTS), restartSec: time(500, 5000) });
      if (unit.type === 'oneshot' && ['always', 'on-success'].includes(unit.restart)) delete unit.restart;
      if (next() < 0.3) Object.assign(unit, { burst: pick([1, 2, 3, 4]), interval: time(5000, 40000) });
      if (unit.restart && next() < 0.2) Object.assign(unit, { steps: pick([1, 2, 3]), maxDelay: unit.restartSec + time(1000, 6000) });
      if (unit.type !== 'oneshot' && next() < 0.3) unit.watchdog = time(1500, 4000);
      if (unit.type === 'notify' && next() < 0.2) unit.timeoutStart = time(1500, 4000);
      if (next() < 0.15) unit.timeoutStop = time(700, 2000);
    }
    names.forEach((other, place) => {
      if (place === index || next() > 0.45) return;
      const forward = place > index;
      const key = forward ? pick(['Wants', 'Requires', 'Requires', 'BindsTo', 'After', 'After', 'PartOf']) : pick(['PartOf', 'Conflicts', 'Before', 'Before', null, null, null, next() < 0.1 ? 'After' : null]);
      if (!key) return;
      (unit[key] ||= []).push(other);
      if (forward && ['Wants', 'Requires', 'BindsTo', 'PartOf'].includes(key) && next() < 0.7) (unit.After ||= []).push(other);
    });
    units[name] = unit;
  });
  const events = [{ at: 0, do: 'start', unit: next() < 0.6 ? 'a' : pick(names) }];
  let at = 0;
  for (let i = Math.floor(next() * 6); i > 0; i -= 1) {
    at += time(1500, 9000);
    events.push({ at, do: pick(['start', 'start', 'stop', 'restart', 'crash', 'crash', 'kill', 'quit', 'hang']), unit: pick(names) });
  }
  return { units, events };
}

export const LENGTH = 50000;
const VERSIONS = ['255', '257', '263'];
const GAP = 450;

function clear(plan) {
  return VERSIONS.every((version) => {
    const { moments, stopped } = simulate(plan, { version, until: LENGTH + 2000 });
    const near = Object.values(plan.units).some((unit) => unit.timeoutStart && Math.abs(unit.timeoutStart - (unit.ready ?? 1000)) < GAP);
    // a unit that is stopped just before it would have been ready is a race in the real run
    const steps = Object.values(plan.units).filter((unit) => unit.kind !== 'target').flatMap((unit) => [unit.ready ?? 1000, unit.fails ? unit.failAfter : null]).filter(Boolean).sort((a, b) => a - b);
    if (near || steps.some((step, index) => index && step - steps[index - 1] < 100)) return false;
    const all = [...moments, ...plan.events.map((event) => event.at)].sort((a, b) => a - b);
    return stopped === null && all.every((time, index) => !index || time === all[index - 1] || time - all[index - 1] > GAP);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [out, count, seed] = process.argv.slice(2);
  const next = random(Number(seed));
  const plans = [];
  while (plans.length < Number(count)) {
    const plan = makePlan(next);
    if (clear(plan)) plans.push(plan);
  }
  const defaults = unitDefaults();
  for (const plan of plans) for (const unit of Object.values(plan.units)) for (const key of Object.keys(unit)) if (unit[key] === defaults[key]) delete unit[key];
  writeFileSync(out, JSON.stringify({ length: LENGTH, plans }));
}
