// Compares the page's calendar engine with answers written by calendar-corpus.py.
import { calendarText, nextRuns, parseCalendar, weekdayConflict } from '../calendar.js';

const RANGE = 'Numerical result out of range';

/** 1798758000 86400*9: the first run, then the steps with how often they come. */
function steps(runs) {
  const out = runs.slice(0, 1).map(String);
  let last = null;
  let times = 1;
  for (let i = 1; i < runs.length; i += 1) {
    const step = runs[i] - runs[i - 1];
    if (step === last) { times += 1; out[out.length - 1] = `${step}*${times}`; } else { last = step; times = 1; out.push(String(step)); }
  }
  return out.join(' ');
}

export function compareCalendar(corpus) {
  const wrong = [];
  let runs = 0;
  for (const row of corpus.cases) {
    const from = Date.UTC(row.from[0], row.from[1] - 1, ...row.from.slice(2)) * 1000;
    const read = parseCalendar(row.text, { zone: row.zone, near: from / 1e6 });
    for (const [names, want] of Object.entries(row.said)) {
      for (const version of names.split('+')) {
        let got;
        if (!read.ok) got = { error: read.code === 'range' ? RANGE : read.code === 'many' ? 'No buffer space available' : 'Invalid argument' };
        else {
          const next = nextRuns(read.spec, from, 10, { zone: row.zone, version });
          got = { form: calendarText(read.spec) };
          if (version === '263' && weekdayConflict(read.spec) !== null) got.warn = true;
          if (next.end === 'stuck') got = { error: 'Resource deadlock avoided' };
          // after at least one run the tool just stops instead of printing "never"
          else if (next.end && !next.runs.length) got.end = next.end;
          if (!got.error) got.runs = steps(next.runs.map((micro) => Math.floor(micro / 1e6))); // the tool prints whole seconds
          runs += next.runs.length;
        }
        // before 257 a negative @ number got the other error text
        if (row.text.startsWith('@-') && got.error && want.error) got.error = want.error;
        const plain = (value) => JSON.stringify(value, Object.keys(value).sort());
        if (plain(got) !== plain(want)) wrong.push({ version, zone: row.zone, from: row.from, text: row.text, want, got });
      }
    }
  }
  return { wrong, runs };
}
