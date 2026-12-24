// The order and failure part: a graph, a timeline and the story of what happens, with play, pause and step.
import { $, h } from './dom.js?v=e5c169374e';
import { circles, DO, LISTS, MAX_UNITS, outcomes, RESTARTS, tracks, unitDefaults } from './engine.js?v=e5c169374e';
import { fill, listOf, seconds } from './i18n.js?v=e5c169374e';
import { clonePlan, SCENARIO_IDS, SCENARIOS } from './scenarios.js?v=e5c169374e';
import { codeBox, option, options, page, setText, svg, t } from './ui.js?v=e5c169374e';
import { unitName } from './words.js?v=e5c169374e';

const MAX_EVENTS = 30;
const SPEEDS = [1, 2, 5, 10];
const TYPES = ['simple', 'exec', 'notify', 'forking', 'oneshot'];
const state = { scenario: 'three', plan: clonePlan(SCENARIOS.three), result: null, tracks: {}, now: 0, playing: false, last: 0, frame: 0, speed: 5, unit: 'db.service', edited: false, shown: null, width: 0 };
const until = () => state.plan.until;
const full = (name) => ({ ...unitDefaults(), ...state.plan.units[name] });
const short = (name) => name.replace(/\.service$/, '');

/** What a low-level state looks like: one of six kinds. */
export const LOOK = { dead: 'off', start: 'start', running: 'on', exited: 'on', active: 'on', 'stop-sigterm': 'stop', 'stop-sigkill': 'stop', 'stop-watchdog': 'stop', failed: 'failed', 'dead-before-auto-restart': 'wait', 'failed-before-auto-restart': 'failed', 'auto-restart': 'wait', 'auto-restart-queued': 'wait' };
const stateAt = (name, time) => { const steps = state.tracks[name]; let found = steps[0]; for (const step of steps) if (step.from <= time) found = step; return found; };

function run() {
  const plan = { units: Object.fromEntries(Object.keys(state.plan.units).map((name) => [name, full(name)])), events: state.plan.events };
  const { result, others } = outcomes(plan, { version: page.version, until: until() }, Object.keys(plan.units).length > 8 ? 8 : 16);
  state.result = result;
  state.others = others;
  state.tracks = tracks(plan, result, until());
}

// ---------- the story ----------

const span = (ms) => seconds(ms, page.lang);
export function logText({ unit, code, args }) {
  const words = t(), log = words.log;
  const names = (list) => listOf(list.map(short), page.lang);
  const circle = (list) => [...list, list[0]].map(short).join(' → ');
  const name = unit ? short(unit) : '';
  switch (code) {
    case 'ask': return ['start', 'stop', 'restart'].includes(args.do) ? `${words.acts[args.do]} ${unit}` : `${unit} ${words.acts[args.do]}`;
    case 'refused': case 'nothing': case 'dependency': case 'startTimeout': case 'stopTimeout': case 'listening': return fill(log[code], { unit: name });
    case 'held': return fill(log.held, { unit: name, by: names(args.by) });
    case 'boundStop': case 'boundMissing': return fill(log[code], { unit: name, to: short(args.to) });
    case 'limit': return fill(log.limit, { unit: name, burst: args.burst, interval: span(args.interval) });
    case 'watchdog': return fill(log.watchdog, { unit: name, limit: span(args.limit) });
    case 'restartIn': return fill(log.restartIn, { unit: name, delay: span(args.delay) });
    case 'restart': return fill(args.early ? log.restartEarly : log.restart, { unit: name, count: args.count });
    case 'circle': return `${fill(log.circle, { circle: circle(args.circle), dropped: short(args.dropped) })}${args.choices.length > 1 ? ` ${fill(log.circleChoice, { choices: names(args.choices) })}` : ''}`;
    case 'circleStuck': return fill(log.circleStuck, { circle: circle(args.circle) });
    case 'contradiction': return fill(log.contradiction, { unit: short(args.unit) });
    default: {
      const why = ['failed', 'auto-restart'].includes(args.to) ? words.results[args.result] : '';
      return fill(why ? log.stateWhy : log.state, { unit: name, state: words.states[args.to], why });
    }
  }
}
/** The log without the steps that last no time: those are inside systemd and only confuse here. */
const PASSING = ['failed-before-auto-restart', 'dead-before-auto-restart', 'auto-restart-queued'];
const story = () => state.result.log.filter((item) => !(item.code === 'state' && PASSING.includes(item.args.to)));

// ---------- the graph ----------

const needs = ['Requires', 'BindsTo', 'Wants', 'PartOf'];
/** Pairs of units with a line between them: { from, to, order, kinds }, from starts first when `order` is true. */
export function edges(units) {
  const pairs = new Map();
  const pair = (a, b) => { const key = [a, b].sort().join(' '); if (!pairs.has(key)) pairs.set(key, { from: a, to: b, order: false, kinds: [], conflict: false }); return pairs.get(key); };
  for (const [name, unit] of Object.entries(units)) {
    for (const [list, before] of [['After', true], ['Before', false]]) for (const other of unit[list] || []) if (units[other]) { const one = pair(name, other); one.order = true; [one.from, one.to] = before ? [other, name] : [name, other]; }
    for (const kind of needs) for (const other of unit[kind] || []) if (units[other]) pair(name, other).kinds.push(`${short(name)}: ${kind}=${short(other)}`);
    for (const other of unit.Conflicts || []) if (units[other]) pair(name, other).conflict = true;
  }
  // a target waits for what it pulls in
  for (const [name, unit] of Object.entries(units)) if (unit.kind === 'target') for (const other of [...(unit.Wants || []), ...(unit.Requires || [])]) if (units[other]) { const one = pair(name, other); if (!one.order) { one.order = true; [one.from, one.to] = [other, name]; } }
  return [...pairs.values()];
}
/** The row of every unit: one below everything it waits for. A circle does not stop the count. */
export function layers(units) {
  const names = Object.keys(units);
  const row = Object.fromEntries(names.map((name) => [name, 0]));
  const lines = edges(units).filter(({ order }) => order);
  for (let round = 0; round < names.length; round += 1) for (const { from, to } of lines) if (row[to] <= row[from] && row[from] + 1 < names.length) row[to] = row[from] + 1;
  const used = [...new Set(Object.values(row))].sort((a, b) => a - b);
  return used.map((level) => names.filter((name) => row[name] === level));
}
const NODE = { height: 34, gap: 8, row: 60 };
function drawGraph() {
  const { units } = state.plan;
  const width = Math.max(240, Math.floor($('graph-box').clientWidth));
  state.width = width;
  const rows = [];
  const most = Math.max(1, Math.floor((width + NODE.gap) / (76 + NODE.gap)));
  for (const layer of layers(units)) for (let i = 0; i < layer.length; i += most) rows.push(layer.slice(i, i + most));
  const place = {};
  const step = rows.length > 5 ? 50 : NODE.row;
  rows.forEach((row, y) => {
    const size = Math.min(150, (width - NODE.gap * (row.length - 1)) / row.length);
    const left = (width - (size * row.length + NODE.gap * (row.length - 1))) / 2;
    row.forEach((name, x) => { place[name] = { x: left + x * (size + NODE.gap), y: 2 + y * step, size }; });
  });
  const height = (rows.length - 1) * step + NODE.height + 4;
  const lines = edges(units).map(({ from, to, order, conflict, kinds }) => {
    const a = place[from], b = place[to];
    const down = b.y > a.y, level = b.y === a.y;
    const [x1, x2] = [a.x + a.size / 2, b.x + b.size / 2];
    const [y1, y2] = level ? [a.y + NODE.height, b.y + NODE.height] : [a.y + (down ? NODE.height : 0), b.y + (down ? 0 : NODE.height)];
    const middle = (y1 + y2) / 2;
    const d = level ? `M${x1} ${y1} C${x1} ${y1 + 20} ${x2} ${y2 + 20} ${x2} ${y2}` : Math.abs(b.y - a.y) > step ? `M${x1} ${y1} C${x1} ${middle} ${x2} ${middle} ${x2} ${y2}` : `M${x1} ${y1} L${x2} ${y2}`;
    return svg('g', { class: `edge${order ? '' : ' loose'}${conflict ? ' conflict' : ''}`, 'data-edge': `${from} ${to}` }, svg('path', { d, 'marker-end': order ? 'url(#arrow)' : null }), conflict ? svg('text', { x: (x1 + x2) / 2, y: middle + 5, 'text-anchor': 'middle' }, '×') : null, kinds.length ? svg('title', {}, kinds.join(', ')) : null);
  });
  const nodes = Object.keys(units).map((name) => {
    const { x, y, size } = place[name];
    const target = units[name].kind === 'target';
    const label = short(name);
    const room = Math.max(4, Math.floor((size - 22) / 7));
    return svg('g', { class: `node${target ? ' target' : ''}`, 'data-node': name, transform: `translate(${x} ${y})` }, svg('rect', { width: size, height: NODE.height, rx: target ? 17 : 6 }), svg('text', { class: 'sign', x: 11, y: 22, 'text-anchor': 'middle' }, ''),
      svg('text', { x: size / 2 + 6, y: 22, 'text-anchor': 'middle' }, label.length > room ? `${label.slice(0, room - 1)}…` : label), svg('title', {}, name));
  });
  const graph = $('graph');
  graph.setAttribute('viewBox', `0 0 ${width} ${height}`);
  graph.setAttribute('width', width);
  graph.setAttribute('height', height);
  graph.replaceChildren(svg('title', { id: 'graph-label' }), svg('defs', {}, svg('marker', { id: 'arrow', viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, svg('path', { d: 'M0 0 L8 4 L0 8 z' }))), ...lines, ...nodes);
}
const SIGNS = { off: '○', start: '▲', on: '●', stop: '▼', wait: '↻', failed: '✖' };

// ---------- the timeline ----------

function drawTimeline() {
  const words = t();
  const total = until();
  const marks = state.plan.events.map((event, index) => ({ ...event, index }));
  $('timeline').replaceChildren(...Object.keys(state.plan.units).map((name) => {
    const track = h('div', { class: 'track' });
    for (const step of state.tracks[name]) {
      const look = LOOK[step.state];
      if (look === 'off' || step.to <= step.from) continue;
      const part = h('span', { class: 'seg', attrs: { 'data-look': look, title: `${words.states[step.state]} ${span(step.from)}–${span(step.to)}` } });
      part.style.insetInlineStart = `${(step.from / total) * 100}%`;
      part.style.inlineSize = `${((step.to - step.from) / total) * 100}%`;
      track.append(part);
    }
    for (const event of marks.filter(({ unit, do: what }) => unit === name && what)) {
      const mark = h('span', { class: 'event', attrs: { title: logText({ unit: name, code: 'ask', args: { do: event.do } }) } });
      mark.style.insetInlineStart = `${(event.at / total) * 100}%`;
      track.append(mark);
    }
    track.append(h('span', { class: 'later' }));
    return h('div', { class: 'lane', attrs: { 'data-lane': name } }, h('span', { class: 'lane-name', text: short(name) }), track, h('span', { class: 'lane-state' }));
  }), h('div', { class: 'lane axis', attrs: { 'aria-hidden': 'true' } }, h('span'), h('div', { class: 'ticks' }, ...[0, 0.25, 0.5, 0.75, 1].map((part) => h('span', { text: span(total * part) }))), h('span')));
}

/** Everything that depends on the moment that is shown. */
function drawMoment(speak = false) {
  const words = t();
  const { now } = state;
  const names = Object.keys(state.plan.units);
  for (const name of names) {
    const { state: low } = stateAt(name, now);
    const look = LOOK[low];
    const lane = document.querySelector(`[data-lane="${CSS.escape(name)}"]`);
    lane.querySelector('.later').style.insetInlineStart = `${(now / until()) * 100}%`;
    setText(lane.querySelector('.lane-state'), `${SIGNS[look]} ${words.states[low]}`);
    const node = document.querySelector(`[data-node="${CSS.escape(name)}"]`);
    node.dataset.look = look;
    setText(node.querySelector('.sign'), SIGNS[look]);
  }
  setText($('graph-label'), fill(words.graphLabel, { list: names.map((name) => fill(words.graphItem, { unit: name, state: words.states[stateAt(name, now).state] })).join(', ') }));
  setText($('order-clock'), span(now));
  $('order-time').value = now;
  $('order-time').setAttribute('aria-valuetext', span(now));
  const items = story().filter(({ at }) => at <= now);
  const list = $('order-log');
  const atEnd = list.scrollTop + list.clientHeight >= list.scrollHeight - 4;
  // only the end of the list is changed, so that the place in it is kept
  while (list.children.length > items.length || (list.children.length === 1 && list.firstChild.classList.contains('empty'))) list.lastChild.remove();
  for (const item of items.slice(list.children.length)) list.append(h('li', { attrs: { 'data-log': item.code } }, h('span', { class: 'at', text: span(item.at) }), ` ${logText(item)}`));
  if (!items.length) list.append(h('li', { class: 'empty', text: words.logEmpty }));
  if (atEnd) list.scrollTop = list.scrollHeight;
  const last = items.length ? items.filter(({ at }) => at === items.at(-1).at) : [];
  if (speak) setText($('order-look'), last.length ? `${span(last[0].at)}: ${last.slice(-3).map(logText).join('\n')}` : words.logEmpty);
}

function drawWarnings() {
  const words = t();
  const out = circles(state.plan.units).slice(0, 3).map((circle) => h('p', { class: 'notice plain', attrs: { 'data-warning': 'circle' }, text: fill(words.circleNow, { circle: [...circle, circle[0]].map(short).join(' → ') }) }));
  if (state.others) out.push(h('p', { class: 'notice plain', attrs: { 'data-warning': 'luck' }, text: fill(words.luck, { n: state.others }) }));
  if (state.result.stopped !== null && state.result.stopped !== undefined) out.push(h('p', { class: 'notice plain', attrs: { 'data-warning': 'stopped' }, text: words.stopped }));
  $('order-warnings').replaceChildren(...out);
}

// ---------- changing the units ----------

const TIMES = ['ready', 'stopTime', 'restartSec', 'interval', 'watchdog', 'timeoutStart', 'timeoutStop', 'failAfter', 'maxDelay'];
const SHOWN = ['type', 'ready', 'stopTime', 'fails', 'failAfter', 'restart', 'restartSec', 'burst', 'interval', 'steps', 'maxDelay', 'watchdog', 'timeoutStart', 'timeoutStop'];
/** The unit as the text of a file. Things that are not settings (how long the program takes) are left out. */
export function unitAsText(name, unit) {
  const time = (ms) => (ms % 1000 ? `${ms}ms` : `${ms / 1000}s`);
  const base = unitDefaults();
  const lines = ['[Unit]', `Description=${short(name)}`, ...LISTS.flatMap((kind) => (unit[kind]?.length ? [`${kind}=${unit[kind].join(' ')}`] : []))];
  if (unit.interval !== base.interval) lines.push(`StartLimitIntervalSec=${time(unit.interval)}`);
  if (unit.burst !== base.burst) lines.push(`StartLimitBurst=${unit.burst}`);
  if (unit.kind === 'target') return `${lines.join('\n')}\n`;
  lines.push('', '[Service]', `Type=${unit.type}`, `ExecStart=/usr/local/bin/${short(name)}`);
  if (unit.remain) lines.push('RemainAfterExit=yes');
  if (unit.restart !== 'no') lines.push(`Restart=${unit.restart}`, `RestartSec=${time(unit.restartSec)}`);
  if (unit.restart !== 'no' && unit.steps && unit.maxDelay !== Infinity) lines.push(`RestartSteps=${unit.steps}`, `RestartMaxDelaySec=${time(unit.maxDelay)}`);
  if (unit.watchdog) lines.push(`WatchdogSec=${time(unit.watchdog)}`);
  if (unit.timeoutStart !== base.timeoutStart) lines.push(`TimeoutStartSec=${time(unit.timeoutStart)}`);
  if (unit.timeoutStop !== base.timeoutStop) lines.push(`TimeoutStopSec=${time(unit.timeoutStop)}`);
  return `${lines.join('\n')}\n`;
}

function drawEditor() {
  const words = t();
  const names = Object.keys(state.plan.units);
  if (!names.includes(state.unit)) [state.unit] = names;
  const unit = full(state.unit);
  const service = unit.kind !== 'target';
  const pickKind = $('link-kind')?.value || 'Requires', pickTo = $('link-to')?.value;
  const field = (key) => {
    const id = `prop-${key}`;
    if (key === 'type' || key === 'restart') return h('label', { class: 'field' }, h('span', { text: words.props[key] }), h('select', { id, attrs: { 'data-prop': key } }, ...(key === 'type' ? TYPES : RESTARTS).map((value) => option(value, value, unit[key] === value))));
    const time = TIMES.includes(key);
    const value = unit[key] === Infinity ? '' : time ? unit[key] / 1000 : unit[key];
    return h('label', { class: 'field' }, h('span', { text: words.props[key] }), h('input', { type: 'number', id, min: '0', max: time ? '600' : '50', step: time ? '0.1' : '1', value: String(value), attrs: { 'data-prop': key, inputmode: 'decimal' } }));
  };
  const links = LISTS.flatMap((kind) => unit[kind].map((to) => ({ kind, to })));
  $('order-editor').replaceChildren(...[
    h('div', { class: 'row' }, h('label', { class: 'field grow' }, h('span', { text: words.editUnit }), h('select', { id: 'edit-unit' }, ...names.map((name) => option(name, name, name === state.unit)))), h('button', { type: 'button', class: 'btn', id: 'edit-remove', text: words.removeUnit, disabled: names.length < 2 })),
    h('h4', { text: words.links }),
    links.length ? h('ul', { class: 'links' }, ...links.map(({ kind, to }) => h('li', {}, h('code', { text: `${kind}=${to}` }), h('button', { type: 'button', class: 'btn small', text: '✕', attrs: { 'data-unlink': `${kind} ${to}`, 'aria-label': fill(words.linkRemove, { kind, to }) } })))) : h('p', { text: words.linkNone }),
    names.length > 1 ? h('div', { class: 'row' }, h('label', { class: 'field grow' }, h('span', { text: words.linkKind }), h('select', { id: 'link-kind' }, ...LISTS.map((kind) => option(kind, `${kind}=`, kind === pickKind)))), h('label', { class: 'field grow' }, h('span', { text: words.linkTo }), h('select', { id: 'link-to' }, ...names.filter((name) => name !== state.unit).map((name) => option(name, name, name === pickTo)))), h('button', { type: 'button', class: 'btn', id: 'link-add', text: words.linkAdd })) : null,
    service ? h('h4', { text: words.settingsTitle }) : null,
    service ? h('div', { class: 'grid2' }, ...SHOWN.map(field)) : null,
    service ? h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'prop-remain', checked: unit.remain, attrs: { 'data-prop': 'remain' } }), h('code', { text: words.props.remain })) : null,
    h('h4', { text: words.eventsTitle }),
    h('ul', { class: 'links' }, ...state.plan.events.map((event, index) => { const what = `${span(event.at)}: ${logText({ unit: event.unit, code: 'ask', args: { do: event.do } })}`; return h('li', {}, h('span', { text: what }), h('button', { type: 'button', class: 'btn small', text: '✕', attrs: { 'data-unevent': index, 'aria-label': fill(words.eventRemove, { what }) } })); })),
    h('div', { class: 'row' }, h('label', { class: 'field grow' }, h('span', { text: words.addUnit }), h('input', { type: 'text', id: 'new-unit', maxLength: 60, placeholder: 'new.service', autocomplete: 'off', spellcheck: false, attrs: { autocapitalize: 'off', 'aria-describedby': 'new-problem' } })), h('button', { type: 'button', class: 'btn', id: 'new-add', text: words.linkAdd, attrs: { 'aria-label': words.addUnit } })),
    h('p', { class: 'bad-text', id: 'new-problem', attrs: { role: 'status' } }),
    h('label', { class: 'field' }, h('span', { text: words.props.until }), h('input', { type: 'number', id: 'prop-until', min: '5', max: '300', step: '5', value: String(until() / 1000) })),
    h('h4', { text: words.asFile }), codeBox(unitAsText(state.unit, unit), state.unit),
  ].filter(Boolean));
}

/** Draws everything again after a change of the units, the events, the version or the language. */
export function drawOrder({ editor = true } = {}) {
  const words = t();
  run();
  state.now = Math.min(state.now, until());
  $('order-time').max = until();
  const names = Object.keys(state.plan.units);
  options('act-unit', names.map((name) => [name, name]), names.includes($('act-unit').value) ? $('act-unit').value : names[0]);
  options('act-do', DO.map((what) => [what, words.acts[what]]), $('act-do').value || 'crash');
  setText($('order-about'), words.scenarios[state.scenario][1]);
  drawGraph();
  drawTimeline();
  $('order-log').replaceChildren();
  drawWarnings();
  drawMoment(true);
  if (editor) drawEditor();
}
/** The same change drawn while somebody types in the editor: the fields are left alone. */
const changed = (options) => { state.edited = true; drawOrder(options); page.change(); };

// ---------- playing ----------

function playing(on) {
  state.playing = on;
  document.documentElement.dataset.playing = String(on);
  $('order-play').classList.toggle('is-playing', on);
  setText($('order-play-label'), on ? t().pause : t().play);
  window.cancelAnimationFrame(state.frame);
  if (!on) { drawMoment(true); return; }
  state.last = null;
  const next = (time) => {
    if (!state.playing) return;
    if (state.last !== null) state.now = Math.min(until(), state.now + Math.min(250, time - state.last) * state.speed);
    state.last = time;
    drawMoment();
    if (state.now >= until()) playing(false); else state.frame = window.requestAnimationFrame(next);
  };
  state.frame = window.requestAnimationFrame(next);
}
export const pauseOrder = () => { if (state.playing) playing(false); };
export function setScenario(id) {
  pauseOrder();
  Object.assign(state, { scenario: id, plan: clonePlan(SCENARIOS[id]), now: 0, edited: false });
  [state.unit] = Object.keys(state.plan.units);
  $('order-scenario').value = id;
  drawOrder();
}
export function labelOrder() {
  const words = t();
  options('order-scenario', SCENARIO_IDS.map((id) => [id, words.scenarios[id][0]]), state.scenario);
  options('order-speed', SPEEDS.map((speed) => [String(speed), `${speed}×`]), String(state.speed));
  $('order-legend').replaceChildren(...['on', 'start', 'stop', 'wait', 'failed', 'off'].map((look) => h('li', {}, h('span', { class: 'seg key', attrs: { 'data-look': look, 'aria-hidden': 'true' } }), ` ${SIGNS[look]} ${words.legend[look]}`)), ...['edgeOrder', 'edgeNeed', 'edgeConflict'].map((key) => h('li', { text: words[key] })));
  setText($('order-play-label'), state.playing ? words.pause : words.play);
  drawOrder();
}
export const orderState = () => state.scenario;
export function orderFacts() {
  const codes = new Set(state.result.log.map(({ code }) => code));
  const falls = state.plan.events.filter((event) => ['crash', 'kill', 'quit'].includes(event.do));
  const asked = state.plan.events.some((event) => ['stop', 'restart'].includes(event.do));
  return { codes, crashStops: !asked && falls.length > 0 && state.result.log.some(({ code, args }) => code === 'boundStop' && falls.some(({ unit }) => unit === args.to)) };
}

export function startOrder() {
  $('order-scenario').addEventListener('change', (event) => { setScenario(event.target.value); page.change(); });
  $('order-play').addEventListener('click', () => { if (!state.playing && state.now >= until()) state.now = 0; playing(!state.playing); });
  $('order-step').addEventListener('click', () => {
    pauseOrder();
    const next = story().find(({ at }) => at > state.now);
    state.now = next ? next.at : until();
    drawMoment(true);
  });
  $('order-reset').addEventListener('click', () => { pauseOrder(); state.now = 0; drawMoment(true); });
  $('order-speed').addEventListener('change', (event) => { state.speed = Number(event.target.value); });
  $('order-time').addEventListener('input', (event) => { pauseOrder(); state.now = Number(event.target.value); drawMoment(true); });
  $('graph').addEventListener('click', (event) => {
    const node = event.target.closest('[data-node]');
    if (!node) return;
    state.unit = node.dataset.node;
    $('act-unit').value = state.unit;
    drawEditor();
  });
  $('act-go').addEventListener('click', () => {
    const words = t();
    if (state.plan.events.length >= MAX_EVENTS) { page.say(words.actFull); return; }
    if (state.now >= until()) { page.say(words.atEnd); return; }
    const event = { at: Math.ceil(state.now / 100) * 100, do: $('act-do').value, unit: $('act-unit').value };
    state.plan.events = [...state.plan.events, event].sort((a, b) => a.at - b.at);
    state.now = event.at;
    changed();
    page.say(fill(words.actDone, { time: span(event.at), what: logText({ unit: event.unit, code: 'ask', args: event }) }));
  });
  $('order-editor').addEventListener('click', (event) => {
    const words = t();
    const { target } = event;
    const units = state.plan.units;
    if (target.closest('[data-unlink]')) {
      const [kind, to] = target.closest('[data-unlink]').dataset.unlink.split(' ');
      units[state.unit] = { ...units[state.unit], [kind]: units[state.unit][kind].filter((name) => name !== to) };
      changed();
      $('link-add')?.focus();
    } else if (target.closest('[data-unevent]')) {
      state.plan.events = state.plan.events.filter((_, index) => index !== Number(target.closest('[data-unevent]').dataset.unevent));
      changed();
      $('new-unit').focus();
    } else if (target.id === 'link-add') {
      const kind = $('link-kind').value, to = $('link-to').value;
      const list = units[state.unit][kind] || [];
      if (!list.includes(to)) units[state.unit] = { ...units[state.unit], [kind]: [...list, to] };
      changed();
      $('link-add').focus();
    } else if (target.id === 'edit-remove') {
      const gone = state.unit;
      delete units[gone];
      for (const [name, unit] of Object.entries(units)) units[name] = { ...unit, ...Object.fromEntries(LISTS.filter((kind) => unit[kind]).map((kind) => [kind, unit[kind].filter((other) => other !== gone)])) };
      state.plan.events = state.plan.events.filter(({ unit }) => unit !== gone);
      changed();
      $('edit-unit').focus();
    } else if (target.id === 'new-add') {
      const name = $('new-unit').value.trim();
      const problem = Object.keys(units).length >= MAX_UNITS ? words.unitsFull : !['service', 'target'].includes(unitName(name)?.type) || /[\s"'\\]/.test(name) || units[name] ? words.nameTaken : '';
      if (problem) { setText($('new-problem'), problem); $('new-unit').focus(); return; }
      units[name] = { kind: name.endsWith('.target') ? 'target' : 'service' };
      state.unit = name;
      changed();
      $('edit-unit').focus();
    }
  });
  $('order-editor').addEventListener('change', (event) => {
    const { target } = event;
    if (target.id === 'edit-unit') { state.unit = target.value; drawEditor(); $('edit-unit').focus(); return; }
    if (target.id === 'prop-until') {
      const value = Math.round(Number(target.value) / 5) * 5000;
      if (value >= 5000 && value <= 300000) state.plan.until = value;
      changed();
      $('prop-until').focus();
      return;
    }
    const key = target.dataset.prop;
    if (!key) return;
    let value = target.type === 'checkbox' ? target.checked : target.value;
    if (target.type === 'number') {
      value = target.value === '' && key === 'maxDelay' ? Infinity : Number(target.value);
      if (Number.isNaN(value) || value < 0 || (value !== Infinity && value > Number(target.max))) value = null;
      else if (TIMES.includes(key) && value !== Infinity) value = Math.round(value * 1000);
      else if (value !== Infinity) value = Math.round(value);
    }
    if (value !== null) state.plan.units[state.unit] = { ...state.plan.units[state.unit], [key]: value };
    changed();
    $(target.id)?.focus();
  });
  let wait = 0;
  new ResizeObserver(() => {
    const width = Math.max(240, Math.floor($('graph-box').clientWidth));
    if (!$('graph-box').clientWidth || width === state.width) return;
    window.cancelAnimationFrame(wait);
    wait = window.requestAnimationFrame(() => { drawGraph(); drawMoment(); });
  }).observe($('graph-box'));
}
