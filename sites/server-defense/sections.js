// The parts below the server: missions, checklist, quiz, glossary and sources. They are built from
// data in the current language; what a button does is decided in app.js.
import { STEPS } from "./checklist.js?v=9f23131f69";
import { $, h } from "./dom.js?v=9f23131f69";
import { fill } from "./format.js?v=9f23131f69";
import { searchTerms } from "./glossary.js?v=9f23131f69";
import { MISSIONS } from "./missions.js?v=9f23131f69";
import { QUESTIONS } from "./quiz.js?v=9f23131f69";
import { SOURCES, getSource, isSafeUrl } from "./sources.js?v=9f23131f69";
import { score } from "./storage.js?v=9f23131f69";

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

export function buildMissions(solved, t) {
  $("missions-score").textContent = fill(t.missionsScore, { n: solved.length, total: MISSIONS.length });
  $("mission-list").replaceChildren(
    ...MISSIONS.map((c, i) => {
      const words = t.missions[c.id];
      const done = solved.includes(c.id);
      return h("li", { class: `card challenge${done ? " done" : ""}`, attrs: { "data-mission": c.id } },
        h("h3", { text: `${i + 1}. ${words.name}` }),
        h("p", { text: words.task }),
        h("p", { class: done ? "state-done" : "state-open", text: done ? `✓ ${t.solved}` : t.unsolved }),
        h("details", {}, h("summary", { text: t.hint, attrs: { "aria-label": `${t.hint}: ${words.name}` } }), h("p", { text: words.hint })),
        h("button", { type: "button", class: "btn", text: t.go, attrs: { "data-go": c.id, "aria-label": `${t.go}: ${words.name}` } }));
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

export function buildChecklist(done, lang, t) {
  $("check-score").textContent = fill(t.checkScore, { n: done.length, total: STEPS.length });
  $("step-list").replaceChildren(
    ...STEPS.map((s) =>
      h("li", { class: "card" },
        h("label", { class: "check" }, h("input", { type: "checkbox", id: `step-${s.id}`, value: s.id, checked: done.includes(s.id) }), " ", h("strong", { text: s[lang].step })),
        h("p", {}, `${t.why}: ${s[lang].why} `, s.src.length ? refs(s.src, t) : null))),
  );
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

export function buildSources(t) {
  $("model-list").replaceChildren(...t.model.map((text) => h("li", { text })));
  $("more-list").replaceChildren(...t.more.map(([href, name, text]) => h("li", {}, h("a", { href, text: name }), `: ${text}`)));
  $("source-list").replaceChildren(
    ...SOURCES.map((s) => h("li", { id: `src-${s.id}`, tabIndex: -1 }, isSafeUrl(s.url) ? h("a", { href: s.url, text: s.title, attrs: { rel: "noopener noreferrer" } }) : h("span", { text: s.title }), `. ${s.publisher}. (${t.how[s.how]})`)),
  );
}
