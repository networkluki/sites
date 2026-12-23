// The parts below the lab: numbers, myths, history, missions, quiz, glossary and sources. They are
// built from data in the current language; what a button does is decided in app.js.
import { HISTORY, MYTHS, NUMBERS } from "./content.js?v=a922cbabc8";
import { $, h } from "./dom.js?v=a922cbabc8";
import { fill } from "./format.js?v=a922cbabc8";
import { searchTerms } from "./glossary.js?v=a922cbabc8";
import { MISSIONS } from "./missions.js?v=a922cbabc8";
import { QUESTIONS } from "./quiz.js?v=a922cbabc8";
import { SOURCES, getSource, isSafeUrl } from "./sources.js?v=a922cbabc8";
import { score } from "./storage.js?v=a922cbabc8";

/** Numbered links to entries in the list of sources. */
export function refs(ids, t) {
  const p = h("span", { class: "note" }, `${t.sourcesShort}: `);
  for (const id of [...ids].sort((a, b) => SOURCES.findIndex((s) => s.id === a) - SOURCES.findIndex((s) => s.id === b))) {
    const source = getSource(id);
    if (!source) continue;
    const n = SOURCES.indexOf(source) + 1;
    p.append(h("a", { class: "ref", href: `#src-${id}`, text: String(n), attrs: { "aria-label": fill(t.sourceLabel, { n, title: source.title }) } }), " ");
  }
  return p;
}

/** Everything that does not change until the language does. */
export function buildBelow(lang, t) {
  $("number-list").replaceChildren(...NUMBERS.map((x) => h("li", { class: "card number", id: `n-${x.id}` }, h("p", { class: "big", text: x[lang][0] }), h("h3", { text: x[lang][1] }), h("p", { text: x[lang][2] }), h("p", {}, refs(x.src, t)))));
  $("myth-list").replaceChildren(...MYTHS.map((x) => h("li", { class: "card myth", id: `m-${x.id}` }, h("h3", {}, h("span", { class: "tag", text: t.mythWord }), ` ${x[lang][0]}`), h("p", {}, h("strong", { text: `${t.mythTruth}: ` }), x[lang][1]), h("p", {}, refs(x.src, t)))));
  $("history-list").replaceChildren(...HISTORY.map((x) => h("li", { id: `h-${x.id}` }, h("h3", {}, h("span", { class: "year", text: x[lang][0] }), ` ${x[lang][1]}`), h("p", { text: x[lang][2] }), h("p", {}, refs(x.src, t)))));
  $("more-list").replaceChildren(...t.more.map(([href, name, text]) => h("li", {}, h("a", { href, text: name }), `: ${text}`)));
  $("source-list").replaceChildren(...SOURCES.map((s) => h("li", { id: `src-${s.id}`, tabIndex: -1 }, isSafeUrl(s.url) ? h("a", { href: s.url, text: s.title, attrs: { rel: "noopener noreferrer" } }) : h("span", { text: s.title }), `. ${s.publisher}. (${t.how[s.how]})`)));
}

export function buildMissions(solved, t) {
  $("missions-score").textContent = fill(t.missionsScore, { n: solved.length, total: MISSIONS.length });
  $("mission-list").replaceChildren(...MISSIONS.map((m, i) => {
    const words = t.missions[m.id];
    const done = solved.includes(m.id);
    return h("li", { class: `card mission${done ? " done" : ""}`, attrs: { "data-mission": m.id } },
      h("h3", { text: `${i + 1}. ${words.name}` }), h("p", { text: words.task }),
      h("p", { class: done ? "state-done" : "state-open", text: done ? `✓ ${t.solved}` : t.unsolved }),
      h("details", {}, h("summary", { text: t.hint, attrs: { "aria-label": `${t.hint}: ${words.name}` } }), h("p", { text: words.hint })),
      h("button", { type: "button", class: "btn", text: t.go, attrs: { "data-go": m.id, "aria-label": `${t.go}: ${words.name}` } }));
  }));
}
/** Marks one mission as done without rebuilding the list (a hint may be open). */
export function markSolved(id, solved, t) {
  $("missions-score").textContent = fill(t.missionsScore, { n: solved.length, total: MISSIONS.length });
  const item = document.querySelector(`[data-mission="${id}"]`);
  item?.classList.add("done");
  const state = item?.querySelector(".state-open");
  if (state) {
    state.className = "state-done";
    state.textContent = `✓ ${t.solved}`;
  }
}

function questionNode(question, index, answers, lang, t) {
  const words = question[lang];
  const chosen = Object.hasOwn(answers, question.id) ? answers[question.id] : null;
  const box = h("fieldset", { class: "question", id: `quiz-${question.id}` }, h("legend", { text: `${index + 1}. ${words.q}` }));
  words.options.forEach((text, i) => {
    box.append(h("label", { class: "option" }, h("input", { type: "radio", name: question.id, value: String(i), checked: chosen === i, id: `${question.id}-${i}` }), h("span", { text })));
  });
  if (chosen !== null) {
    const ok = chosen === question.answer;
    box.append(h("p", { class: `feedback ${ok ? "ok" : "bad"}` }, h("strong", { text: ok ? t.correct : t.wrong }), " ", ok ? "" : `${fill(t.answerWas, { answer: words.options[question.answer] })} `, words.explain));
    box.append(h("p", {}, refs([question.src], t)));
  }
  return box;
}
export function buildQuiz(answers, lang, t) {
  $("quiz-score").textContent = fill(t.quizScore, score(answers));
  $("quiz-list").replaceChildren(...QUESTIONS.map((q, i) => questionNode(q, i, answers, lang, t)));
}
/** Redraws one question after an answer, and keeps the focus on the chosen option. */
export function answerQuestion(id, answers, lang, t) {
  const index = QUESTIONS.findIndex((q) => q.id === id);
  $("quiz-score").textContent = fill(t.quizScore, score(answers));
  $(`quiz-${id}`).replaceWith(questionNode(QUESTIONS[index], index, answers, lang, t));
  $(`${id}-${answers[id]}`)?.focus();
}

export function buildGlossary(query, lang, t) {
  const found = searchTerms(query, lang);
  const other = lang === "sv" ? "en" : "sv";
  $("glossary-count").textContent = found.length ? fill(t.glossaryCount, { n: found.length }) : t.glossaryNone;
  $("glossary-list").replaceChildren(...found.flatMap((term) => [h("dt", { id: `g-${term.id}` }, term[lang].term, term[lang].term === term[other].term ? null : h("span", { text: ` (${term[other].term})`, lang: other })), h("dd", { text: term[lang].text })]));
}
