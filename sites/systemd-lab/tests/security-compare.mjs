// Compares the page's exposure table with answers written by security-corpus.py: the total, its level and every row.
import { readUnit } from '../parse.js';
import { assess, tenths } from '../exposure.js';

export function compareExposure(corpus) {
  const wrong = [];
  const count = { services: 0, rows: 0, refused: 0 };
  for (const row of corpus.cases) {
    const files = [{ path: 'app.service', start: 0, lines: ['[Unit]', row.lines[0], '[Service]', 'ExecStart=/bin/true', ...row.lines.slice(1)] }];
    for (const [names, want] of Object.entries(row.said)) {
      for (const version of names.split('+')) {
        const bad = (about, page, said) => wrong.push({ version, about, page, said, lines: row.lines });
        const unit = readUnit(files, 'app.service', version);
        count.services += 1;
        if (!want) {
          count.refused += 1;
          if (!unit.files[0].refused) bad('refused', false, true);
          continue;
        }
        if (unit.files[0].refused) { bad('refused', true, false); continue; }
        const { rows, exposure, level } = assess(unit);
        if (`${tenths(exposure)} ${level}` !== want[0]) bad('total', `${tenths(exposure)} ${level}`, want[0]);
        const said = new Map(want[1].split(' ').filter(Boolean).flatMap((item) => { const [value, list] = item.split('='); return list.split(',').map((index) => [corpus.rows[index], value]); }));
        for (const item of rows) {
          count.rows += 1;
          const page = item.state === 'good' ? undefined : item.state === 'na' ? '' : tenths(item.exposure);
          if (page !== said.get(item.row.name)) bad(item.row.name, page, said.get(item.row.name));
          said.delete(item.row.name);
        }
        if (said.size) bad('rows', '', [...said.keys()]);
      }
    }
  }
  return { wrong, count };
}
