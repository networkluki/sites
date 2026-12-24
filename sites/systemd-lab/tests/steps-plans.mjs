// usage: node steps-plans.mjs <out.json>
// The commands under "How to use it" in the hardening bench, for services whose data folder is already there. They are
// run for real by steps-corpus.py.
import { writeFileSync } from 'node:fs';
import { COMMANDS, dropinSteps, timerCommands } from '../commands.js';
import { allOff, DROPIN, dropinText, folderAfter, PROFILES, readProfile, recommended, sandboxOf, stepParts } from '../harden.js';

/** [id, profile, choices on top of "nothing" or "best", the folder before, which way back, true to leave StateDirectoryMode= out] */
const CASES = [
  ['dynamic, one owner', 'api', 'best', {}, { owner: 'root', mode: '755' }, 'undoOwner'],
  ['dynamic, several owners', 'api', 'best', {}, { owner: 'root', mode: '700', mixed: true }, 'undoCopy'],
  ['dynamic, on port 443', 'go', 'best', {}, { owner: 'root', mode: '700', mixed: true }, 'undoCopy'],
  ['fixed user, one owner', 'api', 'off', { account: 'user', state: 'yes' }, { owner: 'root', mode: '750' }, 'undoOwner'],
  ['fixed user, several owners', 'api', 'off', { account: 'user', state: 'yes' }, { owner: 'www-data', mode: '700', mixed: true }, 'undoCopy'],
  ['fixed user that exists', 'api', 'off', { account: 'user', state: 'yes' }, { owner: 'root', mode: '700', account: true }, 'undoOwner'],
  ['still root, one owner', 'api', 'off', { state: 'yes' }, { owner: 'root', mode: '750' }, 'undoOwner'],
  ['still root, several owners', 'api', 'off', { state: 'yes' }, { owner: 'www-data', mode: '750', mixed: true }, 'undoCopy'],
  ['fixed user without StateDirectory=', 'api', 'off', { account: 'user' }, { owner: 'root', mode: '750' }, null],
  ['nightly job, one owner', 'backup', 'best', {}, { owner: 'root', mode: '700' }, 'undoOwner'],
  ['nightly job, several owners', 'backup', 'best', {}, { owner: 'root', mode: '750', mixed: true }, 'undoCopy'],
  ['nightly job, fixed user', 'backup', 'best', { account: 'user' }, { owner: 'root', mode: '750', mixed: true }, 'undoCopy'],
  ['PHP as recommended', 'php', 'best', {}, { owner: 'www-data', mode: '750', mixed: true }, null],
  ['PHP as recommended, no folder', 'php', 'best', {}, null, null],
  ['PHP with StateDirectory=', 'php', 'best', { write: 'off', state: 'yes' }, { owner: 'www-data', mode: '750' }, 'undoOwner'],
  ['PHP as www-data', 'php', 'off', { account: 'user', state: 'yes' }, { owner: 'www-data', mode: '700', mixed: true }, 'undoCopy'],
  ['PHP from the package as recommended', 'phppkg', 'best', {}, null, null],
  ['fixed user, no folder', 'api', 'off', { account: 'user', state: 'yes' }, null, 'undoOwner'],
  ['dynamic, no folder', 'api', 'best', {}, null, null],
  ['dynamic, the folder is a link', 'api', 'best', {}, { owner: 'root', mode: '750', link: true }, null],
  ['no data folder', 'web', 'best', {}, null, null],
  ['no mode, root', 'api', 'off', { state: 'yes' }, { owner: 'root', mode: '700' }, 'undoOwner', true],
  ['no mode, fixed user', 'api', 'off', { account: 'user', state: 'yes' }, { owner: 'root', mode: '750', mixed: true }, 'undoCopy', true],
  ['no mode, dynamic', 'api', 'off', { account: 'dynamic', state: 'yes' }, { owner: 'root', mode: '700' }, 'undoOwner', true],
];
export function stepsPlans(version = '257') {
  return CASES.map(([id, profile, base, extra, before, back, open]) => {
    const p = PROFILES[profile];
    const choices = { ...(base === 'best' ? recommended(profile) : allOff(profile)), ...extra };
    const sandbox = sandboxOf(readProfile(profile, choices, version)), after = folderAfter(sandbox, p);
    return {
      id, profile, name: p.name, account: p.account, job: Boolean(p.job), worker: p.writer || null, before, back, after,
      dropin: dropinText(profile, choices).replace(open ? /StateDirectoryMode=.*\n/ : /$^/, ''), steps: dropinSteps(p.name, DROPIN, stepParts(p, choices, after, sandbox)),
    };
  });
}
/** The other lines on the page that check a unit: for a file changed by hand, for a new timer and for a service that starts at boot. */
export const checkLines = () => [...COMMANDS.find(({ id }) => id === 'reload').run('api.service'), ...timerCommands('api').on, ...timerCommands('api', true).on].filter((line) => line.includes('systemd-analyze verify'));
if (import.meta.url === `file://${process.argv[1]}`) writeFileSync(process.argv[2], JSON.stringify({ cases: stepsPlans(), checks: checkLines() }));
