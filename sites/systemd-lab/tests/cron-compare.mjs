// Crontab lines: what the page reads, written the way cron-fields.c writes what cron itself read.
// usage: node cron-compare.mjs make <seed> <count> <lines.txt>   makes lines
//        node cron-compare.mjs join <system 0|1> <lines.txt> <answers.txt> <out.json>
//        node cron-compare.mjs <cron.json>                      compares
import { readFileSync, writeFileSync } from 'node:fs';
import { parseCron } from '../timers.js';
import { random } from './manager-plans.mjs';

const runs = (values) => {
  const parts = [];
  for (let index = 0; index < values.length;) {
    let to = index;
    while (values[to + 1] === values[to] + 1) to += 1;
    parts.push(to > index ? `${values[index]}-${values[to]}` : `${values[index]}`);
    index = to + 1;
  }
  return parts.join(',');
};

/** The page's answer for one line. */
export function pageAnswer(line, system) {
  const cron = parseCron(line, { system });
  if (!cron.ok) return cron.code === 'cronVariable' ? 'variable' : cron.code === 'cronEmpty' ? 'nothing' : cron.code === 'cronBackwards' ? 'backwards' : cron.code === 'cronCommand' ? 'no command' : 'error';
  if (cron.reboot) return `reboot ${cron.command}`;
  const { minute, hour, day, month, weekday } = cron.fields;
  const star = `${day.star ? 'd' : ''}${weekday.star ? 'w' : ''}`;
  return `${[minute, hour, day, month, weekday].map(({ values }) => runs(values)).join(' ')} .${star} ${cron.command}`;
}
/** cron's answer in the same words. The stars of minute and hour only matter when the clock is changed. */
export function cronAnswer(text) {
  if (/^(variable|nothing)$/.test(text)) return text;
  if (text === 'error bad username') return 'no such user'; // the page cannot know which accounts exist
  if (text.startsWith('error')) return 'error';
  const [, fields, flags, command] = /^(.*?) \.(\w*) -?\d+ (.*)$/.exec(text);
  if (flags.includes('r')) return `reboot ${command}`;
  return `${fields} .${flags.replace(/[mh]/g, '')} ${command}`;
}
const FIELD = /^(?:\*|\w+(?:-\w+)?)(?:\/\d+)?(?:,(?:\*|\w+(?:-\w+)?)(?:\/\d+)?)*$/;
/** Why the page may say no to a line cron takes: such a line hides a mistake. Otherwise null. */
export function stricter(line, ours, theirs) {
  if (ours === 'backwards' && /\w-\w/.test(line)) return 'a range that goes backwards, which cron never picks';
  if (ours === 'no command' && theirs.endsWith(' ')) return 'nothing to run';
  if (ours === 'error' && line.trim().split(/[ \t]+/).slice(0, 5).some((field) => !FIELD.test(field))) return 'cron skips the rest of a field it cannot read';
  return null;
}
/** The day rule ("either" or "both") only shows when one of the day fields leaves something out. */
export function same(line, ours, theirs) {
  const no = (answer) => ['error', 'variable', 'nothing', 'backwards', 'no command'].includes(answer);
  if (theirs === 'no such user') return ours !== 'nothing' && ours !== 'variable';
  if (no(ours) && no(theirs)) return (ours === 'nothing') === (theirs === 'nothing');
  if (ours === theirs || stricter(line, ours, theirs)) return true;
  const cut = (text) => /^(\S+ \S+ (\S+) \S+ (\S+)) \.(\w*) (.*)$/s.exec(text);
  const a = cut(ours), b = cut(theirs);
  if (!a || !b || a[1] !== b[1] || a[5] !== b[5]) return false;
  return (a[4] !== '') === (b[4] !== '') || (a[2] === '1-31' && a[3] === '0-6');
}

function make(seed, count) {
  const next = random(seed);
  const int = (max) => Math.floor(next() * max), pick = (list) => list[int(list.length)];
  const RANGES = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];
  const NAMES = [[], [], [], ['jan', 'Feb', 'MAR', 'apr', 'dec', 'march'], ['sun', 'Mon', 'TUE', 'fri', 'sat', 'monday']];
  const field = (index, wild) => {
    const [min, max] = RANGES[index];
    const number = () => (wild && int(9) === 0 ? pick(['', '-1', '007', '99', `${max + 1}`, `${min - 1}`, 'x', '1x', '*', '1.5', '?', 'L']) : NAMES[index].length && int(4) === 0 ? pick(NAMES[index].slice(0, wild ? 6 : 5)) : String(min + int(max - min + 1)));
    const range = () => {
      if (wild) return `${number()}-${number()}`;
      const from = min + int(max - min + 1);
      return `${from}-${from + int(max - from + 1)}`;
    };
    const part = () => {
      const kind = int(7);
      if (kind < 2) return '*';
      if (kind === 2) return `*/${1 + int(max + (wild ? 9 : 0))}`;
      if (kind === 3) return number();
      if (kind === 4) return `${range()}/${wild ? int(12) : 1 + int(9)}`;
      if (kind === 5) return range();
      return wild ? `${number()}/${int(9)}` : number();
    };
    let text = part();
    while (int(4) === 0) text += `,${part()}`;
    if (wild && int(25) === 0) text += pick([',', '/', '-', ';', '/2/3', '-3-4', ' ', '#', '*']);
    return text;
  };
  const COMMANDS = ['/usr/bin/x', 'echo hi  there ', 'a=b c', '* x', '', 'cat%a%b', "echo '100\\%'", '# end', 'root /bin/x', 'www-data /bin/x -y', 'nobody\t/bin/x', 'no-such-user-here x', 'root', '=x'];
  const blank = (wild) => (wild && int(5) === 0 ? pick(['\t', '  ', ' \t ']) : ' ');
  return Array.from({ length: count }, () => {
    const wild = int(2) === 0;
    const kind = int(20);
    if (kind === 0) return pick(['', '   ', '# 0 0 * * * x', '  # x', 'PATH=/bin', 'MAILTO = "a b"', "'A B'=c", ' X=', '=', '@', '@ daily x', '0 0 * * *', '0 0 * *', 'A B=c', '"x', 'X=a b', '0=1', '*=1', 'a-b=c', 'X = 1 2 ', "X='a' b"]);
    if (kind === 1) return `${wild ? pick(['', ' ', '\t']) : ''}${pick(['@daily', '@Daily', '@hourly', '@weekly', '@monthly', '@yearly', '@annually', '@midnight', '@reboot', '@REBOOT', '@often', '@dailyx', '@daily,'])}${blank(wild)}${pick(COMMANDS)}`;
    return `${wild ? pick(['', '', '', ' ', '\t']) : ''}${RANGES.map((_, index) => field(index, wild) + blank(wild)).join('')}${pick(COMMANDS)}`;
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [what, ...rest] = process.argv.slice(2);
  if (what === 'make') writeFileSync(rest[2], `${make(Number(rest[0]), Number(rest[1])).join('\n')}\n`);
  else if (what === 'join') {
    const read = (path) => readFileSync(path, 'utf8').split('\n').slice(0, -1);
    const out = [];
    for (let index = 0; index + 2 < rest.length; index += 3) {
      const lines = read(rest[index + 1]), answers = read(rest[index + 2]);
      if (lines.length !== answers.length) throw new Error(`${lines.length} lines, ${answers.length} answers`);
      lines.forEach((line, at) => out.push([line, Number(rest[index]), answers[at]]));
    }
    writeFileSync(rest.at(-1), `[\n${out.map((row) => JSON.stringify(row)).join(',\n')}\n]\n`);
  } else {
    let wrong = 0;
    const rows = JSON.parse(readFileSync(what, 'utf8'));
    for (const [line, system, answer] of rows) {
      const ours = pageAnswer(line, Boolean(system)), theirs = cronAnswer(answer);
      if (!same(line, ours, theirs)) { wrong += 1; if (wrong <= 40) console.log(JSON.stringify(line), system, '\n   page', ours, '\n   cron', theirs, answer.startsWith('error') ? answer : ''); }
    }
    console.log(rows.length, 'lines,', wrong, 'different');
  }
}
