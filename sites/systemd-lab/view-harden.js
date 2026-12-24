// The hardening bench: switches on the left, what they do on the right.
import { $, h } from './dom.js?v=e5c169374e';
import { dropinSteps, LINGER_RULE } from './commands.js?v=e5c169374e';
import { assess } from './exposure.js?v=e5c169374e';
import { allOff, breaksOf, choicesOf, cleanChoices, DROPIN, dropinText, everything, folderAfter, GROUPS, linesOf, PROFILE_IDS, PROFILES, REACH, readProfile, reachOf, recommended, callsLeft, sandboxOf, stepParts, SWITCHES } from './harden.js?v=e5c169374e';
import { fill, listOf } from './i18n.js?v=e5c169374e';
import { badge, codeBox, exposureTable, option, options, page, scoreText, setText, t, word } from './ui.js?v=e5c169374e';
import { CHOICE_WORDS, NEED_WORDS, PROFILE_FITS, PROFILE_WORDS, REACH_WORDS, WAY_WORDS } from './words-harden.js?v=e5c169374e';
import { SETTINGS } from './words-settings.js?v=e5c169374e';
import { NATIVE } from './syscalls.js?v=e5c169374e';

const ALL_CALLS = NATIVE.trim().split(/\s+/);
const state = { profile: 'web', choices: allOff('web'), result: null };
const TITLES = { account: 'User= / DynamicUser=', addresses: 'IPAddressDeny=', calls: 'SystemCallFilter=', families: 'RestrictAddressFamilies=', caps: 'CapabilityBoundingSet=', ambient: 'AmbientCapabilities=', system: 'ProtectSystem=', home: 'ProtectHome=', write: 'ReadWritePaths=' };
const isChoice = (item) => Object.hasOwn(TITLES, item.id) && (item.id !== 'write' || choicesOf(item, state.profile).includes('all'));
/** The lines of a choice without those that only empty a list first. */
const shownLines = (item, choice) => { const lines = linesOf(state.profile, item, choice), full = lines.filter((line) => !line.endsWith('=')); return full.length ? full : lines; };
const settingOf = (item) => shownLines(item, choicesOf(item, state.profile).at(-1))[0].split('=')[0];
const choiceText = (item, choice) => CHOICE_WORDS[item.id]?.[page.lang][choice] || t()[choice === 'off' ? 'off' : 'on'];
/** How a switch is named in a sentence: the line it writes. */
const lineName = (id) => { const item = SWITCHES.find((one) => one.id === id); return shownLines(item, state.choices[id])[0] || TITLES[id] || settingOf(item); };

function buildSwitches() {
  const words = t();
  const row = (item) => {
    const about = word(SETTINGS[settingOf(item)]);
    if (!isChoice(item)) {
      const lines = shownLines(item, choicesOf(item, state.profile)[1]);
      return h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: state.choices[item.id] !== 'off', id: `sw-${item.id}`, attrs: { 'data-switch': item.id } }), h('span', {}, ...lines.map((line) => h('code', { text: line })), h('small', { text: about })));
    }
    return h('label', { class: 'switch pick' }, h('span', {}, h('code', { text: TITLES[item.id] }), h('small', { text: about })),
      h('select', { id: `sw-${item.id}`, attrs: { 'data-switch': item.id } }, ...choicesOf(item, state.profile).map((choice) => option(choice, choiceText(item, choice), state.choices[item.id] === choice))));
  };
  const opened = new Set([...document.querySelectorAll('#harden-switches details[open]')].map((node) => node.dataset.group));
  const first = !$('harden-switches').childElementCount;
  $('harden-switches').replaceChildren(...GROUPS.map((group) => {
    const items = SWITCHES.filter((item) => item.group === group && choicesOf(item, state.profile).length > 1);
    return h('details', { class: 'fold group', open: first ? group === 'account' : opened.has(group), attrs: { 'data-group': group } },
      h('summary', {}, h('span', { text: words.groups[group] }), h('span', { class: 'count', attrs: { 'data-count': group } })), h('div', { class: 'switches' }, ...items.map(row)));
  }));
}
function buildReach() {
  $('harden-reach').replaceChildren(...REACH.map(({ id }) => h('li', {}, h('details', { attrs: { 'data-reach': id } }, h('summary', {}, h('span', { class: 'mark' }), h('span', { text: REACH_WORDS[id][page.lang][0] })), h('p', { text: REACH_WORDS[id][page.lang][1] }), h('div', { class: 'note extra' })))));
}

function drawReach(reach, sandbox) {
  const words = t();
  for (const { id, state: now, direct, shut, ways } of reach) {
    const node = document.querySelector(`[data-reach="${id}"]`);
    if (node.dataset.state !== now || !node.querySelector('.badge')) node.querySelector('.mark').replaceChildren(badge(now === 'open' ? 'bad' : now, words.reachStates[now]));
    node.dataset.state = now;
    const extra = [];
    if (id === 'calls') extra.push(fill(words.callsLeft, callsLeft(sandbox, ALL_CALLS)));
    if (now !== 'closed' && shut.length && direct !== 'closed') extra.push(`${fill(words.shutBy, { names: listOf(shut, page.lang) })}.`);
    node.querySelector('.extra').replaceChildren(...(extra.length ? [h('p', { text: extra.join(' ') })] : []),
      ...(ways.length ? [h('p', { text: words.waysRound }), h('ul', { class: 'notes' }, ...ways.map((way) => h('li', { text: WAY_WORDS[way][page.lang], attrs: { 'data-way': way } })))] : []));
  }
}
function drawBreaks(breaks) {
  const words = t();
  $('harden-breaks').replaceChildren(...(breaks.length ? [h('ul', { class: 'findings' }, ...breaks.map(({ id, level, because }) => {
    const [title, why, fix] = NEED_WORDS[id][page.lang];
    return h('li', { class: 'finding', attrs: { 'data-break': id } }, h('p', { class: 'finding-head' }, badge(level, level === 'breaks' ? words.levelBreaks : words.levelMaybe), ' ', h('strong', { text: `${title}.` })), h('p', { text: why }),
      because.length ? h('p', {}, `${words.because} `, ...because.flatMap((one, i) => [i ? ', ' : null, h('code', { text: lineName(one) })])) : null, h('p', { text: `${words.fix} ${fix}` }));
  }))] : [h('p', { text: words.breaksNone })]));
}
function drawDropin(sandbox) {
  const words = t();
  const text = dropinText(state.profile, state.choices);
  const profile = PROFILES[state.profile], { name } = profile, after = folderAfter(sandbox, profile);
  const parts = stepParts(profile, state.choices, after, sandbox);
  const values = { works: parts.works || name, rule: LINGER_RULE, unit: name, name: profile.account, mode: after.mode, owner: after.moved ? words.temporaryUser : after.owner, aside: `/var/lib/${after.moved ? 'private/' : ''}${name}-after` };
  const file = (path, content) => [h('p', { class: 'note' }, h('code', { text: path })), codeBox(content, path.slice(path.lastIndexOf('/') + 1))];
  // the unit that everything on this side of the page is about, and how it differs from what the reader may have
  const base = [...file(`${profile.from || '/etc/systemd/system'}/${name}.service`, profile.text), ...(profile.pool ? file(profile.pool.path, profile.pool.text) : [])];
  const step = ({ id, commands }) => {
    const [title, about, ...points] = words.steps[id].map((part) => fill(part, values));
    if (id === 'base') points.push(...PROFILE_FITS[state.profile][page.lang]);
    return h('li', { attrs: { 'data-step': id } }, h('p', {}, h('strong', { text: title }), ` ${about}`), ...(id === 'base' ? base : []), codeBox(commands.join('\n'), title), points.length ? h('ul', { class: 'notes' }, ...points.map((point) => h('li', { text: point }))) : null);
  };
  const steps = dropinSteps(name, DROPIN, parts);
  $('harden-dropin').replaceChildren(...(text ? file(`/etc/systemd/system/${name}.service.d/${DROPIN}`, text) : [h('p', { text: words.dropinEmpty })]), h('h4', { text: words.stepsTitle }),
    h('ol', { class: 'steps' }, ...(text ? steps : steps.slice(0, 1)).map(step)));
}

export function drawHarden() {
  const words = t();
  const unit = readProfile(state.profile, state.choices, page.version);
  const sandbox = sandboxOf(unit);
  const table = assess(unit);
  const breaks = breaksOf(state.profile, state.choices, page.version);
  const reach = reachOf(sandbox);
  const count = (what) => reach.filter((item) => item.state === what).length;
  state.result = { profile: state.profile, exposure: table.exposure, breaks: breaks.length, broken: breaks.map(({ id }) => id), root: sandbox.root };
  const [score, label, reached, broken] = [fill(words.scoreText, { n: scoreText(table.exposure), level: table.level }), fill(words.scoreLabel, { v: page.version }), fill(words.reachCount, { open: count('open'), part: count('part'), closed: count('closed') }), breaks.length ? fill(words.breakCount, { n: breaks.length }) : words.breakNone];
  const meter = h('div', { class: 'meter', attrs: { 'aria-hidden': 'true' } }, h('span'));
  meter.firstChild.style.inlineSize = `${table.exposure}%`;
  $('harden-score').dataset.level = table.level;
  $('harden-score').replaceChildren(h('p', { class: 'score-line' }, h('strong', { id: 'score-value', text: score }), ` ${label}`), meter, h('p', { text: `${reached} ${broken}` }));
  drawReach(reach, sandbox);
  drawBreaks(breaks);
  drawDropin(sandbox);
  $('harden-rows').replaceChildren(h('p', { text: words.scoreNote }), ...exposureTable(table));
  for (const group of GROUPS) {
    const items = SWITCHES.filter((item) => item.group === group && choicesOf(item, state.profile).length > 1);
    setText(document.querySelector(`[data-count="${group}"]`), fill(words.groupCount, { on: items.filter(({ id }) => state.choices[id] !== 'off').length, n: items.length }));
  }
}
function showChoices() {
  for (const node of document.querySelectorAll('[data-switch]')) { if (node.type === 'checkbox') node.checked = state.choices[node.dataset.switch] !== 'off'; else node.value = state.choices[node.dataset.switch]; }
}
export function setHarden({ profile, choices }) {
  state.profile = profile;
  state.choices = cleanChoices(profile, choices);
  if (!$('harden-reach').childElementCount) return; // not drawn yet: labelHarden() does it when the tab is opened
  $('harden-profile').value = profile;
  setText($('harden-about'), PROFILE_WORDS[profile][page.lang][1]);
  setText($('harden-why-text'), PROFILE_WORDS[profile][page.lang][2]);
  buildSwitches();
  drawHarden();
}
export function labelHarden() {
  options('harden-profile', PROFILE_IDS.map((id) => [id, PROFILE_WORDS[id][page.lang][0]]), state.profile);
  buildReach();
  setHarden(state);
}
export const hardenState = () => ({ profile: state.profile, choices: state.choices });
export const hardenFacts = () => state.result;

export function startHarden() {
  $('harden-profile').addEventListener('change', (event) => { setHarden({ profile: event.target.value, choices: {} }); page.change(); });
  $('harden-switches').addEventListener('change', (event) => {
    const id = event.target.dataset.switch;
    if (!id) return;
    state.choices = { ...state.choices, [id]: event.target.type === 'checkbox' ? (event.target.checked ? 'yes' : 'off') : event.target.value };
    drawHarden();
    page.change();
  });
  $('panel-harden').addEventListener('click', (event) => {
    const preset = event.target.closest('[data-preset]');
    if (!preset) return;
    state.choices = { off: allOff, best: recommended, all: everything }[preset.dataset.preset](state.profile);
    showChoices();
    drawHarden();
    page.change();
  });
}
