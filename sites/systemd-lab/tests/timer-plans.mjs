// usage: node timer-plans.mjs <out.json>
// Timers with short spans and commands from crontab lines, for cron-corpus.py and then manager-corpus.py. The answers end up in manager-timers.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { cronToUnits, parseCron } from '../timers.js';

const TIMERS = [
  ['OnCalendar=*:*:0/3', 0.5], ['OnCalendar=*:*:0/3', 4.2], ['OnCalendar=*:*:0/5', 1], ['OnCalendar=*:*:0/5\nOnCalendar=*:*:2', 1], ['OnCalendar=*:*:0/2', 3],
  ['OnActiveSec=2', 0.5], ['OnActiveSec=2\nOnActiveSec=5', 0.5], ['OnActiveSec=2\nOnUnitActiveSec=3', 0.5], ['OnActiveSec=1\nOnUnitActiveSec=2', 3.4], ['OnActiveSec=1\nOnUnitInactiveSec=2', 1.5],
  ['OnActiveSec=1\nOnUnitInactiveSec=3\nOnUnitActiveSec=4', 0.7], ['OnActiveSec=1\nOnUnitInactiveSec=3\nOnUnitActiveSec=4', 2.6], ['OnUnitActiveSec=2', 0.5], ['OnUnitInactiveSec=2', 0.5],
  ['OnBootSec=5', 0.5], ['OnBootSec=5\nOnUnitActiveSec=4', 0.5], ['OnBootSec=5\nOnActiveSec=4', 0.5], ['OnStartupSec=0\nOnUnitActiveSec=6', 0.5],
  ['OnActiveSec=1\nOnActiveSec=2', 3], ['OnActiveSec=1\nOnActiveSec=6', 3], ['OnCalendar=*:*:0/6\nOnUnitInactiveSec=2', 1], ['OnCalendar=*:*:0/6\nOnUnitActiveSec=2500ms', 0.6],
  ['OnActiveSec=1\nOnActiveSec=\nOnActiveSec=4', 0.5], ['OnCalendar=*:*:0/3\nOnCalendar=\nOnActiveSec=5', 0.5], ['OnCalendar=2001-01-01', 0.5], ['OnCalendar=2001-01-01\nOnActiveSec=3', 0.5],
];

/** The commands are in cron-commands.txt. cron-corpus.py asks cron itself what they print, so nothing here says it. */
export function timerPlans() {
  const commands = readFileSync(new URL('cron-commands.txt', import.meta.url), 'utf8').split('\n').slice(0, -1).map((command) => {
    const line = `0 3 * * * ${command}`;
    return { line, service: cronToUnits(parseCron(line), { who: 'root' }).service.trimEnd() };
  });
  return { length: 16, timers: TIMERS.map(([lines, run]) => ({ lines, run })), commands };
}
if (import.meta.url === `file://${process.argv[1]}`) writeFileSync(process.argv[2], JSON.stringify(timerPlans()));
