// Compares timers.js with the starts a real manager made (manager-timers.json, made by manager-corpus.py).
import { readUnit } from '../parse.js';
import { cronToUnits, parseCron, readTimer, timerRuns } from '../timers.js';

export function compareTimers(corpus) {
  const wrong = [];
  const count = { timers: 0, starts: 0, commands: 0 };
  for (const [version, seen] of Object.entries(corpus.seen)) {
    corpus.timers.forEach((timer, index) => {
      const { begin, starts } = seen.timers[index];
      const unit = readUnit([{ path: 'a.timer', start: 0, lines: ['[Timer]', 'AccuracySec=1ms', ...timer.lines.split('\n')] }], 'a.timer', version);
      const now = Math.round(begin * 1e6);
      // 255 and 257 took this place for a container and counted OnBootSec= from their own start, 263 from the start of the computer
      const up = Math.round(seen.up * 1e6);
      const boot = version === '263' && !timer.lines.includes('OnStartupSec') ? up - 3600e6 : up;
      const { runs } = timerRuns(readTimer(unit, 'UTC'), { now, boot, run: timer.run * 1e6, zone: 'UTC', version, count: 30 });
      const page = runs.map((run) => (run.at - now) / 1e6).filter((at) => at < corpus.length);
      count.timers += 1;
      count.starts += starts.length;
      const fits = page.every((at, step) => (step < starts.length ? Math.abs(at - starts[step]) < 0.12 + 0.05 * step : at > corpus.length - 1)) && starts.slice(page.length).every((at) => at > corpus.length - 1);
      if (!fits) wrong.push({ version, lines: timer.lines, run: timer.run, real: starts, page });
    });
    corpus.commands.forEach((command, index) => {
      count.commands += 1;
      if (seen.commands[index] !== command.wanted) wrong.push({ version, line: command.line, real: seen.commands[index], page: command.wanted });
    });
  }
  // `wanted` is what cron itself printed for the line; what ran is only worth something if the page still makes the same unit
  for (const { line, service } of corpus.commands) if (cronToUnits(parseCron(line), { who: 'root' }).service.trimEnd() !== service) wrong.push({ line, real: service, page: 'another unit' });
  return { wrong, count };
}
