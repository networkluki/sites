// The parts below the lab: commands, missions, quiz, glossary and sources, built from data in the current language.
import { $, h } from './dom.js?v=e5c169374e';
import { COMMAND_GROUPS, COMMANDS, safeUnit } from './commands.js?v=e5c169374e';
import { fill } from './i18n.js?v=e5c169374e';
import { MISSIONS, QUESTIONS, searchTerms } from './learn.js?v=e5c169374e';
import { getSource, isSafeUrl, SOURCES } from './sources.js?v=e5c169374e';
import { score } from './storage.js?v=e5c169374e';
import { badge, codeBox, fold, options, page, setText, t } from './ui.js?v=e5c169374e';

const outside = (href, text) => h('a', { href, text, attrs: { rel: 'noopener noreferrer' } });

export function buildCommands() {
  const words = t();
  const group = $('command-group').value || 'all';
  options('command-group', ['all', ...COMMAND_GROUPS].map((id) => [id, words.commandGroups[id]]), group);
  const typed = $('command-unit').value;
  const unit = safeUnit(typed);
  setText($('command-problem'), unit ? '' : words.commandBad);
  $('command-unit').setAttribute('aria-invalid', String(!unit));
  const name = unit || 'my-app.service';
  $('command-list').replaceChildren(...COMMANDS.filter((item) => group === 'all' || item.group === group).map((item) => {
    const [title, text] = item[page.lang];
    return fold(`command-${item.id}`, title, [h('p', {}, badge(item.risk, words.risks[item.risk])), codeBox(item.run(name).join('\n'), title), h('p', { text }), ...(item.undo ? [h('p', {}, words.undo), codeBox(item.undo(name).join('\n'), `${title} (${words.undo.replace(':', '')})`)] : [])]);
  }));
}

export function buildMissions(solved) {
  const words = t();
  setText($('missions-score'), fill(words.missionsScore, { n: solved.length, total: MISSIONS.length }));
  $('mission-list').replaceChildren(...MISSIONS.map((mission, i) => {
    const [name, task, hint] = mission[page.lang];
    const done = solved.includes(mission.id);
    return h('li', { class: `card mission${done ? ' done' : ''}`, attrs: { 'data-mission': mission.id } }, h('h3', { text: `${i + 1}. ${name}` }), h('p', { text: task }), h('p', { class: done ? 'state-done' : 'state-open', text: done ? `✓ ${words.solved}` : words.unsolved }),
      fold(`hint-${mission.id}`, words.hint, h('p', { text: hint }), { label: `${words.hint}: ${name}` }), h('button', { type: 'button', class: 'btn', text: words.go, attrs: { 'data-go': mission.id, 'aria-label': `${words.go}: ${name}` } }));
  }));
}

function questionNode(question, index, answers) {
  const words = t();
  const { q, options: choices, explain } = question[page.lang];
  const chosen = Object.hasOwn(answers, question.id) ? answers[question.id] : null;
  const node = h('fieldset', { class: 'question', id: `q-${question.id}` }, h('legend', { text: `${index + 1}. ${q}` }),
    ...choices.map((text, i) => h('label', { class: 'option' }, h('input', { type: 'radio', name: `q-${question.id}`, value: String(i), checked: chosen === i, id: `q-${question.id}-${i}`, attrs: { 'data-question': question.id } }), h('span', { text }))));
  if (chosen !== null) {
    const right = chosen === question.answer;
    const source = getSource(question.src), n = SOURCES.indexOf(source) + 1;
    node.append(h('p', { class: `feedback ${right ? 'ok' : 'bad'}` }, h('strong', { text: `${right ? '✔' : '✖'} ${right ? words.correct : words.wrong}` }), ` ${right ? '' : `${fill(words.answerWas, { answer: choices[question.answer] })} `}${explain}`),
      h('p', { class: 'note' }, `${words.sourcesShort}: `, h('a', { class: 'ref', href: `#src-${source.id}`, text: String(n), attrs: { 'aria-label': fill(words.sourceLabel, { n, title: source.title }) } })));
  }
  return node;
}
export function buildQuiz(answers) {
  setText($('quiz-score'), fill(t().quizScore, score(answers)));
  $('quiz-list').replaceChildren(...QUESTIONS.map((question, i) => questionNode(question, i, answers)));
}
/** Draws one question again after an answer and keeps the focus on the chosen option. */
export function answerQuestion(id, answers) {
  const index = QUESTIONS.findIndex((question) => question.id === id);
  setText($('quiz-score'), fill(t().quizScore, score(answers)));
  $(`q-${id}`).replaceWith(questionNode(QUESTIONS[index], index, answers));
  $(`q-${id}-${answers[id]}`)?.focus();
}

export function buildGlossary() {
  const words = t(), { lang } = page;
  const found = searchTerms($('glossary-q').value, lang);
  const other = lang === 'sv' ? 'en' : 'sv';
  // "aktiv (active)" is written "aktiv" next to "active"
  const otherTerm = (term) => { const text = term[other].term.replace(/ \(.*\)$/, ''); return term[lang].term.includes(text) ? '' : text; };
  setText($('glossary-count'), found.length ? fill(words.glossaryCount, { n: found.length }) : words.glossaryNone);
  $('glossary-list').replaceChildren(...found.flatMap((term) => [h('dt', { id: `g-${term.id}` }, term[lang].term, otherTerm(term) ? h('span', { text: ` (${otherTerm(term)})`, lang: other }) : null), h('dd', { text: term[lang].text })]));
}

export function buildRest() {
  const words = t();
  $('honest-list').replaceChildren(...words.honest.map((text) => h('li', { text })));
  $('more-list').replaceChildren(...words.more.map(([href, name, text]) => h('li', {}, h('a', { href, text: name }), `: ${text}`)));
  $('source-list').replaceChildren(...SOURCES.map((source) => h('li', { id: `src-${source.id}`, tabIndex: -1 }, isSafeUrl(source.url) ? outside(source.url, source.title) : h('span', { text: source.title }), `. ${source.publisher}. (${words.how[source.how]})`)));
}
