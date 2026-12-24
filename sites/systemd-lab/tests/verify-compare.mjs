// Compares the page's reader of single settings with answers written by verify-corpus.py.
import { readUnit, READ_TYPES } from '../parse.js';

// Settings the two programs built for this comparison leave out (they were built without PAM and SELinux).
const LEFT_OUT = { 257: ['PAMName', 'SELinuxContextFromNet'], 263: ['PAMName', 'SELinuxContextFromNet'] };
const SKELETON = { service: 'ExecStart=/bin/true', socket: 'ListenStream=/run/t.sock', timer: 'OnBootSec=5', path: 'PathExists=/x' };

export function compareValues(corpus) {
  const wrong = [];
  const count = { answers: 0, open: 0, remarks: 0, refused: 0 };
  const versions = Object.keys(corpus.versions);
  for (const { settings, answers } of corpus.groups) {
    for (const name of settings.split(' ')) {
      const [section, key] = name.split('.');
      const type = Object.keys(READ_TYPES).find((item) => READ_TYPES[item] === section) || 'service';
      for (const [value, digits] of Object.entries(answers)) {
        const files = [{ path: `t.${type}`, start: 0, lines: [`[${READ_TYPES[type]}]`, SKELETON[type], `[${section}]`, `${key}=${value}`] }];
        versions.forEach((version, i) => {
          if (LEFT_OUT[version]?.includes(key)) return;
          count.answers += 1;
          const entry = readUnit(files, `t.${type}`, version).files[0].lines[3];
          if (entry.state === 'open') { count.open += 1; return; } // the page says it does not know
          const page = entry.quiet ? 0 : { stop: 2, skip: 1, note: 1 }[entry.state] || 0;
          if (digits[i] === '1') count.remarks += 1;
          if (digits[i] === '2') count.refused += 1;
          if (page !== Number(digits[i])) wrong.push({ version, setting: `${name}=${value}`, kind: entry.reader, page: entry.state, code: entry.code, said: digits[i] });
        });
      }
    }
  }
  return { wrong, count };
}
