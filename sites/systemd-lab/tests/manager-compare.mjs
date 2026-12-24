// Compares engine.js with what a real systemd manager did (manager.json, made by manager-corpus.py).
import { simulate, tracks } from '../engine.js';

const SHORT = 250;
const LATE = 700; // starting a real program and a timer that fires a little late

/** States of the model that last long enough to be seen, as in the corpus: [[state, second], ...] */
export function visible(plan, result, length) {
  const out = {};
  for (const [name, steps] of Object.entries(tracks(plan, result, length + SHORT))) {
    out[name] = steps.filter((step, index) => (index || step.state !== 'dead') && step.to - step.from >= SHORT).map((step) => [step.state, step.from]);
    // the first state is only written down when it changes
    if (steps[0].state === 'dead' && steps.length > 1) out[name] = out[name].filter((step) => step[1] > 0 || step[0] !== 'dead');
  }
  return out;
}

const TRIES = 60;

/** The differences between one real run and the model with one order of its hash tables. */
function differences(plan, seen, version, length, luck) {
  const result = simulate(plan, { version, until: length, luck });
  const wrong = [];
  const count = { units: 0, states: 0, restarts: 0, limits: 0, dependencies: 0, circles: 0 };
  const circle = result.log.filter((item) => item.code === 'circle');
  if (circle.length || seen.circle.length) {
    count.circles += 1;
    if (seen.circle.join() !== circle.map((item) => item.args.dropped).join()) wrong.push(['circle', seen.circle, circle.map((item) => item.args)]);
  }
  const mine = visible(plan, result, length);
  for (const name of Object.keys(plan.units)) {
    count.units += 1;
    const real = (seen.states[name] || '').split(' ').filter(Boolean).map((item) => { const [state, at] = item.split('@'); return [state, Number(at) * 1000]; });
    const page = mine[name];
    count.states += real.length;
    // every start of a real program takes a moment, so the real run falls behind little by little
    const late = (step) => LATE + 130 * step;
    const same = page.every(([state, at], step) => (step < real.length ? state === real[step][0] && Math.abs(at - real[step][1]) <= late(step) : at > length - late(step)))
      && real.slice(page.length).every(([, at]) => at > length - LATE);
    if (!same) wrong.push([`states ${name}`, seen.states[name] || '', page.map(([state, at]) => `${state}@${at / 1000}`).join(' ')]);
    const early = (item) => item.at < length - late(real.length);
    const restarts = result.log.filter((item) => item.unit === name && item.code === 'restart' && early(item)).map((item) => item.args.count);
    count.restarts += restarts.length;
    if (restarts.some((number, step) => number !== (seen.restarts[name] || [])[step])) wrong.push([`restarts ${name}`, String(seen.restarts[name] || []), String(restarts)]);
    for (const [key, code] of [['limits', 'limit'], ['dependencies', 'dependency']]) {
      const number = result.log.filter((item) => item.unit === name && item.code === code).length;
      count[key] += number;
      if (number !== (seen[code][name] || 0)) wrong.push([`${code} ${name}`, seen[code][name] || 0, number]);
    }
  }
  return { wrong, count };
}

export function compareManager(corpus) {
  const wrong = [];
  const count = { plans: 0, byLuck: 0, units: 0, states: 0, restarts: 0, limits: 0, dependencies: 0, circles: 0 };
  for (const [index, plan] of corpus.cases.entries()) {
    for (const version of corpus.tools) {
      const seen = { states: {}, restarts: {}, limit: {}, dependency: {}, circle: [], ...plan.seen[version] };
      const first = differences(plan, seen, version, corpus.length, 0);
      count.plans += 1;
      for (const key of Object.keys(first.count)) count[key] += first.count[key];
      if (!first.wrong.length) continue;
      let fits = false;
      for (let luck = 1; luck < TRIES && !fits; luck += 1) fits = !differences(plan, seen, version, corpus.length, luck * 7919).wrong.length;
      // which unit of a circle is dropped is luck too: more orders than are tried here
      const choices = simulate(plan, { version, until: corpus.length }).log.filter((item) => item.code === 'circle').flatMap((item) => item.args.choices);
      if (!fits && choices.length && seen.circle.length) fits = seen.circle.every((name) => choices.includes(name));
      if (fits) count.byLuck += 1;
      else for (const [what, real, page] of first.wrong) wrong.push({ index, version, what, real, page, plan });
    }
  }
  return { wrong, count };
}
