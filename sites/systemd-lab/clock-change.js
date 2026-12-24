// What happens to the runs of a calendar expression when the clock is changed. It is worked out by asking nextRuns()
// for the real runs around the change and comparing them with a clock that never changes.
import { nextRuns } from './calendar.js?v=e5c169374e';
import { loadZone, toLocal, zoneChanges } from './zone.js?v=e5c169374e';

const SECOND = 1000000;
const MOST = 900;

/** The runs from `after` up to `end` (microseconds), and whether the search ended there for good. */
function runsBetween(spec, after, end, options) {
  const runs = [];
  let at = after, stop = null;
  while (runs.length < MOST) {
    const found = nextRuns(spec, at, 1, options);
    if (!found.runs.length) { stop = found.end; break; }
    [at] = found.runs;
    if (at >= end) break;
    runs.push(at);
  }
  return { runs, end: stop };
}

/** Local time as if it were UTC, in seconds. */
export function wallSeconds(zone, seconds) {
  const tm = toLocal(zone, seconds);
  return Date.UTC(tm.year + 1900, tm.mon, tm.mday, tm.hour, tm.min, tm.sec) / 1000;
}

/**
 * Changes of the clock within `days` after `from` (seconds), at most `count`:
 * { at, shift, a, b, missed, first, second, twice, planned, real, stuck }. a and b are the local clock just before and just
 * after (as seconds of a clock without changes); the lists hold local times in the hour that is missing or comes twice.
 */
export function clockChanges(spec, { zone, from, version, days = 370, count = 2 }) {
  const name = spec.utc ? 'UTC' : spec.zone || zone;
  const rules = loadZone(name);
  if (!rules) return [];
  return zoneChanges(rules, from, from + days * 86400).slice(0, count).map(({ at, before, after }) => {
    const shift = after.offset - before.offset;
    const a = at + before.offset, b = at + after.offset;
    const [low, high] = shift > 0 ? [a, b] : [b, a];
    const fits = (spec.dst >= 0 ? { ...spec, dst: -1 } : spec);
    // the hour on a clock that never changes
    const planned = runsBetween({ ...fits, utc: true, zone: null }, low * SECOND - 1, high * SECOND, { zone: 'UTC', version }).runs.map((run) => run / SECOND);
    const width = Math.abs(shift);
    const around = runsBetween(spec, (at - width) * SECOND - 1, (at + width) * SECOND, { zone, version });
    const real = around.runs.map((run) => ({ at: run / SECOND, wall: wallSeconds(rules, Math.floor(run / SECOND)) + (run % SECOND) / SECOND }));
    const hits = (wall) => real.filter((run) => run.wall === wall);
    const change = { at, shift, a, b, name, before: before.name, after: after.name, planned, real: real.filter(({ wall }) => wall >= low && wall < high).length, missed: [], first: [], second: [], twice: [], stuck: around.end === 'stuck', many: planned.length >= MOST };
    for (const wall of planned) {
      const found = hits(wall);
      if (!found.length) change.missed.push(wall);
      else if (shift < 0) (found.length > 1 ? change.twice : found[0].at < at ? change.first : change.second).push(wall);
    }
    return change;
  });
}
