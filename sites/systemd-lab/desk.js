// The Unit part without its page: everything the page says about a pasted text, worked out in one go.
import { assess } from './exposure.js?v=e5c169374e';
import { findings, refused, text as valueOf } from './check.js?v=e5c169374e';
import { directive, filePlace, MAX_TEXT, readUnit, splitFiles, unitsIn, versionsOf } from './parse.js?v=e5c169374e';
import { fillSpecifiers, knownSpecifier, specifiersIn } from './values.js?v=e5c169374e';
import { unitName } from './words.js?v=e5c169374e';

const TYPES = ['service', 'timer', 'socket', 'path'];
/** The name for a text without file paths: what was typed, with the kind of unit taken from its sections. */
export function nameFor(typed, text) {
  const name = typed.trim() || 'my-app';
  if (TYPES.includes(unitName(name)?.type)) return name;
  const kinds = [...text.matchAll(/^[ \t]*\[(Service|Timer|Socket|Path)\][ \t]*$/gm)].map((match) => match[1].toLowerCase());
  const full = `${name}.${kinds.find((kind) => kind !== 'service') || 'service'}`;
  return unitName(full) ? full : 'my-app.service';
}

/** The unit that a timer, socket or path starts, as far as the text says. */
export function startedBy(unit) {
  if (!['timer', 'socket', 'path'].includes(unit.type) || !unit.parts) return null;
  const { prefix, instance } = unit.parts;
  if (unit.type === 'socket' && /^(?:1|yes|y|true|t|on)$/i.test(valueOf(unit, 'Accept', 'no'))) return `${prefix}@.service`;
  const given = valueOf(unit, unit.type === 'socket' ? 'Service' : 'Unit');
  return given ? fillSpecifiers(given, { version: unit.version, name: unit.name, unit: unit.parts }).text : `${prefix}${instance === null ? '' : `@${instance}`}.service`;
}

/** Gives the line in the whole text for a line of a file. An unfinished last line counts as the line after it in systemd, which is not there to point at. */
function rowsOf(files) {
  const places = new Map([...files].reverse().map((file) => [file.path, file]));
  return (path, line) => { const file = places.get(path); return file ? file.start + Math.min(line, file.lines.length) : line; };
}
/** The most units the page reads from one text. */
export const MOST_UNITS = 100;

/**
 * Reads the whole text. { files, units, long, left }, where `left` is how many units were too many, and every unit is { name, type, unit, refused, items, counts,
 * exposure }. `items` are the findings, each with the line in the whole text.
 */
export function readDesk(text, { name = '', version = '257', now = Date.now(), zone = 'UTC' } = {}) {
  if (text.length > MAX_TEXT) return { files: [], units: [], long: true, left: 0 };
  if (text.trim() === '') return { files: [], units: [], long: false, left: 0 };
  const files = splitFiles(text, nameFor(name, text));
  const names = unitsIn(files);
  const read = names.slice(0, MOST_UNITS).map((unit) => readUnit(files, unit, version));
  const main = read.filter((unit) => !unit.noMain).map((unit) => unit.name);
  const starts = read.map((unit) => startedBy(unit));
  const rowOf = rowsOf(files);
  const units = read.filter((unit) => unit.type).map((unit) => {
    const triggers = read.filter((other, i) => other !== unit && starts[i] === unit.name).map((other) => other.name);
    const items = findings(unit, { others: main, triggers, now, zone }).filter((item) => !item.quiet && item.state !== 'quiet')
      .map((item) => ({ ...item, at: item.at.map((place) => ({ ...place, row: rowOf(place.file, place.line) })) }));
    const count = (...states) => items.filter((item) => states.includes(item.state)).length;
    const no = refused(unit);
    return {
      name: unit.name, type: unit.type, unit, refused: no, triggers, items, counts: { stop: count('stop'), skip: count('skip'), warn: count('warn'), tip: count('note', 'info', 'open') },
      exposure: unit.type === 'service' && !unit.noMain && !no ? assess(unit) : null,
    };
  });
  return { files, units, long: false, left: Math.max(0, names.length - MOST_UNITS) };
}

const LISTS = new Set(('unit_deps obsolete_unit_deps unit_mounts_for unit_requires_mounts_for documentation unit_condition_path unit_condition_string install allowed_cpuset unit_cpu_set numa_mask exec_cpu_affinity capability_set '
  + 'bpf_foreign_program bind_paths blockio_bandwidth blockio_device_weight io_device_latency io_device_weight io_limit exec_directories device_allow environ unit_env_file exec namespace_path_strv colon_separated_paths '
  + 'extension_images mount_images in_addr_prefixes ip_filter_bpf_progs import_credential load_credential set_credential log_extra_fields log_filter_patterns cgroup_nft_set open_file pass_environ unset_environ set_status '
  + 'address_families restrict_filesystems restrict_namespaces restrict_network_interfaces cgroup_socket_bind service_sockets exec_input_data exec_input_text exec_secure_bits exec_coredump_filter user_group_strv_compat '
  + 'syscall_archs syscall_filter syscall_log temporary_filesystems socket_listen unit_path_strv_printf timer path_spec root_image_options delegate disable_controllers').split(' '));
const NOT_EMPTIED = new Set(['unit_deps', 'obsolete_unit_deps', 'unit_mounts_for', 'unit_requires_mounts_for', 'trigger_unit', 'service_sockets']);
/** Settings that empty each other: an empty line of one clears them all. */
const GROUPS = [['timer'], ['socket_listen'], ['path_spec']];

/**
 * What is left of the settings after all files: [{ section, key, value, file, row, state }] in reading order, where
 * state is "used", "replaced" (a later line counts), "cleared" (by an empty line), "empty" or "skipped".
 */
export function mergedLines({ unit }, files) {
  const rowOf = rowsOf(files);
  const rows = unit.entries.map((entry) => ({
    section: entry.section, key: entry.key, value: entry.value, file: entry.file, row: rowOf(entry.file, entry.line), reader: entry.reader,
    state: entry.unread || (['skip', 'stop'].includes(entry.state) && !entry.partial) ? 'skipped' : entry.value === '' ? 'empty' : 'used',
  }));
  const family = (row) => { const group = GROUPS.find((kinds) => kinds.includes(row.reader)); return group ? `${row.section}/${group[0]}` : `${row.section}/${row.key}`; };
  const counting = new Map(); // the lines of each setting that count so far
  for (const row of rows) {
    if (row.state === 'skipped' || (row.state === 'empty' && NOT_EMPTIED.has(row.reader))) continue;
    const name = family(row), before = counting.get(name) || [], single = row.reader && !LISTS.has(row.reader);
    if (row.state === 'empty' || single) for (const one of before) one.state = row.state === 'empty' ? 'cleared' : 'replaced';
    if (row.state === 'empty') counting.delete(name);
    else if (single || !before.length) counting.set(name, [row]);
    else before.push(row);
  }
  return rows;
}

/** What the page can say about one line of the text: { section, key, value, page, versions, specifiers, entry } or null. */
export function lineAt(desk, row) {
  if (desk.files.some(({ start, path }) => start === row && path)) return { kind: 'path' };
  const file = [...desk.files].reverse().find(({ start }) => start < row);
  if (!file) return null;
  const { unit: owner } = filePlace(file.path);
  const found = desk.units.find((item) => item.name === owner) || desk.units.find((item) => item.unit.files.some(({ path }) => path === file.path));
  const read = found?.unit.files.find(({ path }) => path === file.path);
  const entry = read?.lines.find((item) => item.from <= row - file.start && item.line >= row - file.start && item.kind !== 'comment') || read?.lines.find((item) => item.line === row - file.start);
  if (!entry) return null;
  if (entry.kind !== 'setting') return { kind: entry.kind, section: entry.section, entry };
  const known = directive(entry.section, entry.key);
  const letters = [...new Set(specifiersIn(entry.value))].filter(knownSpecifier);
  return {
    kind: 'setting', section: entry.section, key: entry.key, value: entry.value, page: known?.page ?? null, versions: known ? versionsOf(known) : [], since: known?.since ?? null, entry,
    specifiers: letters.map((letter) => ({ letter, value: fillSpecifiers(`%${letter}`, { version: found.unit.version, name: found.unit.name, unit: found.unit.parts }) })).map(({ letter, value }) => ({ letter, value: value.sure ? value.text : null })),
  };
}
