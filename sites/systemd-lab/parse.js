// Reads unit files the way systemd does: lines, continuations, sections, repeated and empty settings, and
// drop-ins in the order they count. The text stays here; nothing is sent or stored by this file.
import { KINDS, PAGES, TABLE } from './directives.js?v=e5c169374e';
import { readValue } from './values.js?v=e5c169374e';
import { trimBlank, unitName } from './words.js?v=e5c169374e';

export const VERSION_BITS = { 255: 1, 257: 2, 263: 4 };
export const READ_TYPES = { service: 'Service', socket: 'Socket', timer: 'Timer', path: 'Path' };
export const MAX_TEXT = 200000;

const LOOKUP = new Map();
for (const [section, text] of Object.entries(TABLE)) {
  for (const item of text.split(' ')) {
    const [key, kinds, page, since] = item.split(':');
    LOOKUP.set(`${section}.${key}`, {
      section, key, page: page === '' ? null : PAGES[section][page], since: since ? Number(since) : null,
      kinds: kinds.split('+').map((part) => part.split('.').map(Number)),
    });
  }
}

export function directive(section, key) { return LOOKUP.get(`${section}.${key}`) || null; }
export function kindIn(item, version) {
  const found = item && item.kinds.find(([, mask]) => mask & VERSION_BITS[version]);
  return found ? KINDS[found[0]] : null;
}
export function versionsOf(item) {
  const mask = item.kinds.reduce((sum, [, bits]) => sum | bits, 0);
  return Object.keys(VERSION_BITS).filter((version) => mask & VERSION_BITS[version]);
}
/** Sections of this kind of unit in which the name is a setting. */
export function homesOf(key, type) {
  return ['Unit', 'Install', ...(READ_TYPES[type] ? [READ_TYPES[type]] : Object.values(READ_TYPES))].filter((section) => LOOKUP.has(`${section}.${key}`));
}
export const settingNames = (section) => [...LOOKUP.values()].filter((item) => item.section === section).map((item) => item.key);

/** A few letters of difference: for "did you mean". */
export function closestSetting(key, type, version) {
  let best = null;
  for (const section of ['Unit', 'Install', READ_TYPES[type]].filter(Boolean)) {
    for (const item of LOOKUP.values()) {
      if (item.section !== section || !kindIn(item, version) || Math.abs(item.key.length - key.length) > 2) continue;
      const steps = distance(item.key.toLowerCase(), key.toLowerCase());
      if (steps <= (key.length > 6 ? 2 : 1) && (!best || steps < best.steps)) best = { key: item.key, section, steps };
    }
  }
  return best;
}
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

const HEADER = /^# (\/(?:[^\s/]+\/)*[^\s/]+\.(?:service|socket|timer|path)(?:\.d\/[^\s/]+\.conf)?|[A-Za-z0-9:_.\\@-]+\.(?:service|socket|timer|path)(?:\.d\/[^\s/]+\.conf)?)\s*$/;
const DROPIN = /^(?:(.*)\/)?([^/]+)\.d\/([^/]+\.conf)$/;

// a zero byte ends a line for systemd as well
const LINE_END = /(?:\r\n|\n\r|\n|\r)\0?|\0/;
/** Splits text in the form `systemctl cat` prints (a comment with the path above every file). */
export function splitFiles(text, fallback) {
  const lines = text.split(LINE_END);
  const files = [];
  let current = null;
  const last = lines.findLastIndex((line) => HEADER.test(line));
  lines.forEach((line, i) => {
    const header = HEADER.exec(line);
    if (header && (i === 0 || lines[i - 1].trim() === '')) {
      current = { path: header[1], start: i + 1, lines: [] };
      files.push(current);
      return;
    }
    if (!current) {
      if (line.trim() === '' && i < last) return; // blank lines before the first path
      current = { path: fallback, start: i, lines: [] };
      files.push(current);
    }
    current.lines.push(line);
  });
  return files;
}

/** { folder, unit, dropin } from a path; dropin is null for a main file. */
export function filePlace(path) {
  const found = DROPIN.exec(path);
  if (found) return { folder: found[1] || '', unit: found[2], dropin: found[3] };
  const cut = path.lastIndexOf('/');
  return { folder: cut < 0 ? '' : path.slice(0, cut), unit: path.slice(cut + 1), dropin: null };
}

const FOLDERS = ['/etc/systemd/system', '/run/systemd/system', '/usr/local/lib/systemd/system', '/usr/lib/systemd/system', '/lib/systemd/system'];
const folderRank = (folder) => { const at = FOLDERS.indexOf(folder); return at < 0 ? 0 : at === 4 ? 3 : at; };

/** Names whose .d folder counts for a unit, the nearest first: foo-bar.service, foo-.service and service. */
export function dropinNames(name) {
  const parts = unitName(name);
  if (!parts) return [name];
  const out = [];
  const visit = ({ prefix, instance, type }) => {
    const build = (text, part) => `${text}${part === null ? '' : `@${part}`}.${type}`;
    out.push(build(prefix, instance));
    if (instance) visit({ prefix, instance: '', type });
    let cut = prefix.lastIndexOf('-');
    if (cut > 0 && cut === prefix.length - 1) cut = prefix.slice(0, cut).lastIndexOf('-');
    if (cut > 0) visit({ prefix: prefix.slice(0, cut + 1), instance: instance || null, type });
  };
  visit(parts);
  return [...new Set(out), parts.type];
}

/** The files that count for one unit in reading order, and the ones that are covered by another file. */
export function readingOrder(files, name) {
  const template = name.includes('@') ? name.replace(/@[^@]*(\.[a-z]+)$/, '@$1') : null;
  const main = files.filter((file) => !file.place.dropin && (file.place.unit === name || file.place.unit === template))
    .sort((a, b) => (a.place.unit === name ? 0 : 1) - (b.place.unit === name ? 0 : 1) || folderRank(a.place.folder) - folderRank(b.place.folder));
  const names = dropinNames(name);
  const drops = files.filter((file) => file.place.dropin && names.includes(file.place.unit))
    // the folder counts before the nearness of the name; only the folder of the type (service.d) always comes last
    .sort((a, b) => (a.place.unit === names.at(-1)) - (b.place.unit === names.at(-1)) || folderRank(a.place.folder) - folderRank(b.place.folder) || names.indexOf(a.place.unit) - names.indexOf(b.place.unit));
  const seen = new Map();
  const covered = main.slice(1).map((file) => ({ file, by: main[0] }));
  for (const file of drops) {
    if (seen.has(file.place.dropin)) covered.push({ file, by: seen.get(file.place.dropin) });
    else seen.set(file.place.dropin, file);
  }
  const order = [...seen.values()].sort((a, b) => (a.place.dropin < b.place.dropin ? -1 : 1));
  return { main: main[0] || null, dropins: order, covered };
}

const SAFE = /^[^\x00-\x1f\x7f"'\\]*$/;

/**
 * Reads one file. Returns lines with what systemd does with each. `refused` when it stops at a line it cannot
 * accept: it never reads the lines after that one. They are read here all the same, marked `unread`.
 */
export function readFile(lines, context) {
  const own = READ_TYPES[context.type];
  const out = [];
  let section = null, ignored = false, joined = [], from = 0, refused = false;
  const add = (line, entry) => {
    out.push({ line, from: from || line, ...entry, ...(refused ? { unread: true } : {}) });
    if (entry.state === 'stop') refused = true;
  };
  const use = (text, line) => {
    const content = trimBlank(text);
    if (content === '') { add(line, { kind: 'blank' }); return; }
    if (content.startsWith('[')) {
      const name = content.slice(1, -1);
      if (!content.endsWith(']') || !SAFE.test(name)) {
        add(line, { kind: 'section', state: 'stop', code: 'sectionShape', args: [content], section: null });
        section = null; ignored = true;
      } else if (name === 'Unit' || name === 'Install' || name === own) {
        section = name; ignored = false;
        add(line, { kind: 'section', state: 'ok', section });
      } else {
        section = null; ignored = true;
        add(line, { kind: 'section', section: name, ...(name.startsWith('X-') ? { state: 'ok', own: true }
          : { state: 'skip', code: Object.hasOwn(TABLE, name) ? 'sectionType' : 'sectionUnknown', args: [name] }) });
      }
      return;
    }
    if (section === null) {
      add(line, { kind: 'lost', text: content, state: ignored ? 'quiet' : 'skip', code: ignored ? 'inIgnored' : 'outside', args: [] });
      return;
    }
    const cut = content.indexOf('=');
    if (cut <= 0) {
      add(line, { kind: 'lost', text: content, state: 'skip', code: cut < 0 ? 'noEquals' : 'noKey', args: [content] });
      return;
    }
    const key = content.slice(0, cut).trimEnd();
    const value = content.slice(cut + 1).trimStart();
    const item = directive(section, key);
    const kind = kindIn(item, context.version);
    const entry = { kind: 'setting', section, key, value, reader: kind };
    if (kind) Object.assign(entry, readValue(kind, value, { ...context, section, key }));
    else if (key.startsWith('X-')) Object.assign(entry, { state: 'ok', own: true });
    else {
      const homes = homesOf(key, context.type).filter((home) => home !== section && kindIn(directive(home, key), context.version));
      if (homes.length) Object.assign(entry, { state: 'skip', code: 'wrongSection', args: [key, section, homes[0]] });
      else if (item) Object.assign(entry, { state: 'skip', code: 'otherVersion', args: [key, versionsOf(item).join(', ')] });
      else Object.assign(entry, { state: 'skip', code: 'unknownKey', args: [key] });
    }
    add(line, entry);
  };
  for (let i = 0; i < lines.length; i += 1) {
    const line = i + 1;
    if (/^[ \t\r]*[#;]/.test(lines[i])) { out.push({ line, from: line, kind: 'comment', inside: joined.length > 0 }); continue; }
    const text = i === 0 ? lines[i].replace(/^\ufeff/, '') : lines[i];
    if (!joined.length) from = line;
    let slashes = 0;
    while (text[text.length - 1 - slashes] === '\\') slashes += 1;
    if (slashes % 2) { joined.push(`${text.slice(0, -1)} `); continue; }
    const whole = joined.join('') + text;
    joined = [];
    use(whole, line);
    from = 0;
  }
  if (joined.length) use(joined.join(''), lines.length + 1);
  return { lines: out, refused };
}

/**
 * All files of one unit together. Returns { name, type, files, covered, entries, refused }, where entries are
 * the settings that are used, in reading order.
 */
export function readUnit(allFiles, name, version) {
  const files = allFiles.map((file) => ({ ...file, place: filePlace(file.path) }));
  const parts = unitName(name);
  const type = parts ? parts.type : null;
  const context = { version, name, unit: parts, type };
  const order = readingOrder(files, name);
  const read = [order.main, ...order.dropins].filter(Boolean).map((file) => ({ ...file, ...readFile(file.lines, context) }));
  // after a line in the main file that systemd cannot accept, it does not come to the drop-ins either
  if (order.main && read[0].refused) for (const file of read.slice(1)) for (const entry of file.lines) entry.unread = true;
  const entries = [];
  let trigger = null;
  for (const file of read) {
    for (const entry of file.lines) {
      entry.file = file.path;
      // the unit to start is a dependency: the first Unit= stays, also when a drop-in gives another one
      if (entry.reader === 'trigger_unit' && entry.state === 'ok' && entry.value !== '' && !entry.unread) {
        if (trigger) Object.assign(entry, { state: 'skip', code: 'secondTrigger', args: [trigger.value] });
        else trigger = entry;
      }
      if (entry.kind === 'setting') entries.push(entry);
    }
  }
  return { name, type, parts, version, files: read, covered: order.covered, entries, noMain: !order.main };
}

/** `partial`: some words of the line were left out, the rest count. */
const used = (entry) => !entry.unread && (entry.state === 'ok' || entry.state === 'note' || entry.state === 'open' || Boolean(entry.partial));

/** Settings that can be given several times and add up; an empty one starts over. */
const NOT_RESET = new Set(['unit_deps', 'unit_mounts_for', 'unit_requires_mounts_for', 'trigger_unit', 'service_sockets']);

/** The assignments of one setting that count: after the last empty one. `lost` holds the ones that were cleared. */
export function valuesOf(unit, section, key) {
  let kept = [], lost = [];
  for (const entry of unit.entries) {
    if (entry.section !== section || entry.key !== key || !used(entry)) continue;
    if (entry.value === '' && !NOT_RESET.has(entry.reader)) { lost = [...lost, ...kept]; kept = []; } else if (entry.value !== '') kept.push(entry);
  }
  return { kept, lost };
}
/**
 * Settings that fill one list together (all On...Sec=, all Listen...=, all Path...=): an empty line of any of
 * them clears the whole list.
 */
export function groupValues(unit, section, keys) {
  let kept = [];
  for (const entry of unit.entries) {
    if (entry.section !== section || !keys.includes(entry.key) || !used(entry)) continue;
    if (entry.value === '') kept = [];
    else kept.push(entry);
  }
  return kept;
}
/** The last value of a setting that holds one value. */
export function lastValue(unit, section, key) {
  const { kept } = valuesOf(unit, section, key);
  return kept.length ? kept[kept.length - 1] : null;
}

/** The names of units in the text, main files first. */
export function unitsIn(files) {
  const names = new Set();
  for (const file of files) {
    const place = filePlace(file.path);
    if (unitName(place.unit)) names.add(place.unit);
  }
  return [...names];
}
