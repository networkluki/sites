// The part about resource limits: sliders on the left, what happens on the right.
import { $, h } from './dom.js?v=e5c169374e';
import { limitCommands, limitLook } from './commands.js?v=e5c169374e';
import { fill } from './i18n.js?v=e5c169374e';
import { cpuRun, ioShare, LIMIT_DEFAULTS, LIMIT_IDS, LIMIT_RANGES, limitLines, memoryRun, PERIOD, SECONDS, tasksRun } from './limits.js?v=e5c169374e';
import { amount, codeBox, page, setText, svg, t } from './ui.js?v=e5c169374e';

const state = { kind: 'memory', values: structuredClone(LIMIT_DEFAULTS) };
// a smaller canvas on a phone, so that its words are not made tiny
const narrow = matchMedia('(max-width: 30rem)');
let W = 560, H = 230;

function memory(v) {
  const words = t();
  const { samples, events, kills } = memoryRun(v);
  const killed = events.find(({ code }) => code === 'killed'), slow = events.find(({ code }) => code === 'slow');
  const summary = killed ? fill(words.memorySummary.killed, { at: amount(killed.time), n: kills }) : slow ? fill(words.memorySummary.slow, { at: amount(slow.time) }) : words.memorySummary.fine;
  const top = Math.max(v.high, v.max, ...samples.map(({ used }) => used)) * 1.12;
  const left = 46, bottom = H - 26;
  const x = (time) => left + (time / SECONDS) * (W - left - 8), y = (mb) => bottom - (mb / top) * (bottom - 12);
  const line = (mb, id) => svg('g', { class: `limit-line ${id}` }, svg('line', { x1: left, x2: W - 8, y1: y(mb), y2: y(mb) }), svg('text', { x: W - 10, y: id === 'max' ? y(mb) - 5 : y(mb) + 15, 'text-anchor': 'end' }, `${words.memoryLines[id]}${mb}M`));
  const path = samples.map(({ time, used }, i) => `${i ? 'L' : 'M'}${x(time).toFixed(1)} ${y(used).toFixed(1)}`).join(' ');
  const marks = events.filter(({ code }) => code !== 'again').slice(0, 12).map(({ time, code }) => svg('g', { class: `mark ${code}` }, code === 'killed' ? svg('text', { x: x(time), y: y(v.max) + 5, 'text-anchor': 'middle' }, '✖') : svg('circle', { cx: x(time), cy: y(v.high), r: 5 })));
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': fill(words.memoryChart, { summary }) },
    ...[0, 0.5, 1].map((part) => svg('text', { class: 'tick', x: left - 6, y: y((top / 1.12) * part) + 4, 'text-anchor': 'end' }, String(Math.round((top / 1.12) * part)))), svg('text', { class: 'tick', x: 4, y: 12 }, words.memoryAxis),
    ...[0, 30, 60, 90, 120].map((time) => svg('text', { class: 'tick', x: x(time), y: H - 8, 'text-anchor': time === 120 ? 'end' : 'middle' }, `${time} s`)), svg('line', { class: 'axis', x1: left, x2: W - 8, y1: bottom, y2: bottom }),
    svg('path', { class: 'used-area', d: `${path} L${x(SECONDS)} ${bottom} L${left} ${bottom} Z` }), svg('path', { class: 'used', d: path }), line(v.high, 'high'), line(v.max, 'max'), ...marks);
  const list = events.slice(0, 4).map(({ time, code }) => fill(words.memoryEvents[code], { at: amount(time) }));
  if (events.length > 4) list.push(fill(words.moreEvents, { n: events.length - 4 }));
  return { summary, chart: [chart], list, note: words.memoryNote };
}

function cpu(v) {
  const words = t();
  const { bars, total, free } = cpuRun(v);
  const summary = total - free > 0.5 ? fill(words.cpuSummary, { total: amount(total, 0), free: amount(free, 0) }) : fill(words.cpuSame, { total: amount(total, 0) });
  const shown = Math.min(1000, Math.max(PERIOD * 2, Math.ceil(total / PERIOD) * PERIOD));
  const x = (time) => 8 + (time / shown) * (W - 16);
  const parts = bars.filter(({ from }) => from < shown).map(({ from, to, state: what }) => svg('rect', { class: `cpu-${what}`, x: x(from), y: what === 'run' ? 30 : 60, width: Math.max(1, x(Math.min(to, shown)) - x(from)), height: what === 'run' ? 60 : 30 }));
  const chart = svg('svg', { viewBox: `0 0 ${W} 125`, role: 'img', 'aria-label': fill(words.cpuChart, { n: shown, summary }) },
    ...Array.from({ length: shown / PERIOD + 1 }, (_, i) => svg('line', { class: 'axis', x1: x(i * PERIOD), x2: x(i * PERIOD), y1: 22, y2: 96 })), ...parts,
    ...Array.from({ length: shown / PERIOD + 1 }, (_, i) => i).filter((i) => i % (shown > 500 ? 5 : 1) === 0).map((i) => svg('text', { class: 'tick', x: x(i * PERIOD), y: 114, 'text-anchor': i === 0 ? 'start' : i === shown / PERIOD ? 'end' : 'middle' }, `${i * PERIOD} ms`)));
  const legend = h('ul', { class: 'legend' }, h('li', {}, h('span', { class: 'key cpu-key-run', attrs: { 'aria-hidden': 'true' } }), ` ${words.cpuRun}`), h('li', {}, h('span', { class: 'key cpu-key-wait', attrs: { 'aria-hidden': 'true' } }), ` ${words.cpuWait}`));
  return { summary, chart: [chart, legend], list: [], note: words.cpuNote };
}

function share(parts, label) {
  const bar = h('div', { class: 'share', attrs: { role: 'img', 'aria-label': label } });
  for (const [kind, part, text] of parts) if (part > 0) { const piece = h('span', { class: `share-${kind}`, text }); piece.style.flexGrow = String(part); bar.append(piece); }
  return bar;
}
function tasks(v) {
  const words = t();
  const { made, refused } = tasksRun(v);
  return { summary: refused ? fill(words.tasksSummary, { made, wanted: v.wanted, refused }) : fill(words.tasksFine, { wanted: v.wanted }), chart: [share([['a', made, `${made} ${words.tasksMade}`], ['b', refused, `${refused} ${words.tasksRefused}`]], fill(words.tasksChart, { made, refused }))], list: refused ? [words.tasksNote] : [], note: '' };
}
function io(v) {
  const words = t();
  const a = Math.round(ioShare(v) * 100), b = 100 - a;
  return { summary: fill(words.ioSummary, { a, b }), chart: [share([['a', ioShare(v), `${words.ioMine} ${fill(words.units.cpu.quota, { n: a })}`], ['b', 1 - ioShare(v), `${words.ioOther} ${fill(words.units.cpu.quota, { n: b })}`]], fill(words.ioChart, { a, b }))], list: [], note: words.ioNote };
}
const DRAW = { memory, cpu, tasks, io };

export function drawLimits() {
  const words = t();
  const v = state.values[state.kind];
  [W, H] = narrow.matches ? [330, 165] : [560, 230];
  for (const button of document.querySelectorAll('[data-kind-limit]')) button.setAttribute('aria-pressed', String(button.dataset.kindLimit === state.kind));
  setText($('limit-about'), words.limitAbout[state.kind]);
  const { summary, chart, list, note } = DRAW[state.kind](v);
  setText($('limit-summary'), summary);
  $('limit-chart').replaceChildren(...chart);
  $('limit-events').replaceChildren(...list.map((text) => h('li', { text })));
  $('limit-events').hidden = !list.length;
  setText($('limit-note'), note);
  for (const input of document.querySelectorAll('[data-limit]')) {
    const text = fill(words.units[state.kind][input.dataset.limit], { n: v[input.dataset.limit] });
    setText($(`${input.id}-out`), text);
    input.setAttribute('aria-valuetext', text);
  }
  const lines = limitLines(state.kind, v);
  const commands = lines.map((line) => limitCommands('my-app.service', line));
  $('limit-lines').replaceChildren(h('p', { class: 'note', text: words.limitUse }), codeBox(`[Service]\n${lines.join('\n')}\n`, lines.join(', ')), h('p', { class: 'note', text: words.limitTry }), codeBox(limitLook('my-app.service', lines), 'systemctl show'),
    ...(state.kind === 'memory' ? [h('p', { class: 'careful', id: 'limit-careful', text: words.limitNow })] : []), codeBox(commands.map(({ on }) => on).join('\n'), words.limitTry), h('p', { class: 'note', text: words.limitUndo }), codeBox(commands.map(({ off }) => off).join('\n'), words.limitUndo));
}
function buildSliders() {
  const words = t();
  $('limit-sliders').replaceChildren(...Object.entries(LIMIT_RANGES[state.kind]).map(([name, [min, max, step]]) => {
    const id = `limit-${name}`;
    return h('label', { class: 'field wide', htmlFor: id }, h('span', {}, `${words.sliders[state.kind][name]} `, h('output', { id: `${id}-out`, htmlFor: id })), h('input', { type: 'range', id, min: String(min), max: String(max), step: String(step), value: String(state.values[state.kind][name]), attrs: { 'data-limit': name } }));
  }));
}
export function setLimit(kind, values) {
  state.kind = kind;
  if (values) state.values[kind] = { ...LIMIT_DEFAULTS[kind], ...values };
  buildSliders();
  drawLimits();
}
export const limitState = () => ({ limit: state.kind, values: state.values[state.kind] });
export function labelLimits() {
  const words = t();
  $('limit-kinds').replaceChildren(...LIMIT_IDS.map((kind) => h('button', { type: 'button', class: 'btn', text: words.limitNames[kind], attrs: { 'data-kind-limit': kind, 'aria-pressed': 'false' } })));
  setLimit(state.kind);
}
export function startLimits() {
  narrow.addEventListener('change', () => { if ($('limit-chart').childElementCount) drawLimits(); });
  $('limit-kinds').addEventListener('click', (event) => {
    const button = event.target.closest('[data-kind-limit]');
    if (button) { setLimit(button.dataset.kindLimit); page.change(); }
  });
  $('limit-sliders').addEventListener('input', (event) => {
    const { limit } = event.target.dataset;
    if (!limit) return;
    state.values[state.kind] = { ...state.values[state.kind], [limit]: Number(event.target.value) };
    drawLimits();
    page.change();
  });
}
