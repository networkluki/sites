// The parts further down: missions, quiz, glossary, the subset and the sources. They are built from data
// in the current language; what a button does is decided in app.js.
import { $, h } from "./dom.js?v=7b76a23bcf";
import { fill } from "./format.js?v=7b76a23bcf";
import { searchTerms } from "./glossary.js?v=7b76a23bcf";
import { MISSIONS } from "./missions.js?v=7b76a23bcf";
import { QUESTIONS } from "./quiz.js?v=7b76a23bcf";
import { SOURCES, getSource, isSafeUrl } from "./sources.js?v=7b76a23bcf";
import { score } from "./storage.js?v=7b76a23bcf";

function sourceRef(id, t) {
  const source = getSource(id);
  const n = SOURCES.indexOf(source) + 1;
  return h("p", { class: "note" }, `${t.sourcesShort}: `, h("a", { class: "ref", href: `#src-${id}`, text: String(n), attrs: { "aria-label": fill(t.sourceLabel, { n, title: source.title }) } }));
}

export function buildMissions(solved, t) {
  $("missions-score").textContent = fill(t.missionsScore, { n: solved.length, total: MISSIONS.length });
  $("mission-list").replaceChildren(
    ...MISSIONS.map((m, i) => {
      const words = t.missions[m.id];
      const done = solved.includes(m.id);
      return h("li", { class: `card challenge${done ? " done" : ""}`, attrs: { "data-mission": m.id } },
        h("h3", { text: `${i + 1}. ${words.name}` }),
        h("p", { text: words.task }),
        h("p", { class: done ? "state-done" : "state-open", text: done ? `✓ ${t.solved}` : t.unsolved }),
        h("details", {}, h("summary", { text: t.hint, attrs: { "aria-label": `${t.hint}: ${words.name}` } }), h("p", { text: words.hint })),
        h("button", { type: "button", class: "btn", text: t.go, attrs: { "data-go": m.id, "aria-label": `${t.go}: ${words.name}` } }));
    }),
  );
}
/** Marks one mission as solved without rebuilding the list (a hint may be open). */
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
    box.append(h("p", { class: `feedback ${ok ? "ok" : "bad"}` }, h("strong", { text: ok ? t.correct : t.wrong }), " ", ok ? "" : `${fill(t.answerWas, { answer: words.options[question.answer] })} `, words.explain), sourceRef(question.src, t));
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

export function buildFacts(t) {
  const list = (id, texts) => $(id).replaceChildren(...texts.map((text) => h("li", { text })));
  list("subset-yes", t.subsetYesList);
  list("subset-some", t.subsetSomeList);
  list("subset-no", t.subsetNoList);
  list("model-list", t.model);
  list("checked-list", t.checked);
  list("promise-list", t.promise);
  $("state-list").replaceChildren(...t.states.flatMap(([name, text]) => [h("dt", { text: name }), h("dd", { text })]));
  $("more-list").replaceChildren(...t.more.map(([href, name, text]) => h("li", {}, h("a", { href, text: name }), `: ${text}`)));
  $("source-list").replaceChildren(
    ...SOURCES.map((s) => h("li", { id: `src-${s.id}`, tabIndex: -1 }, isSafeUrl(s.url) ? h("a", { href: s.url, text: s.title, attrs: { rel: "noopener noreferrer" } }) : h("span", { text: s.title }), `. ${s.publisher}. (${t.how[s.how]})`)),
  );
}
