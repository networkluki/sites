// The parts below the simulator: explanations, diseases, concepts, history, challenges, quiz,
// glossary and sources. They are built from data in the current language; what a button does is
// decided in app.js.
import { CHALLENGES } from "./challenges.js?v=337c859c29";
import { CONCEPTS } from "./concepts.js?v=337c859c29";
import { DISEASES } from "./diseases.js?v=337c859c29";
import { $, h } from "./dom.js?v=337c859c29";
import { fill, percent, short } from "./format.js?v=337c859c29";
import { searchTerms } from "./glossary.js?v=337c859c29";
import { HISTORY } from "./history.js?v=337c859c29";
import { QUESTIONS } from "./quiz.js?v=337c859c29";
import { threshold } from "./seir.js?v=337c859c29";
import { PART_SOURCES, SOURCES, getSource, isSafeUrl } from "./sources.js?v=337c859c29";
import { score } from "./storage.js?v=337c859c29";

/** Numbered links to entries in the list of sources. */
export function refs(ids, t) {
  const p = h("span", { class: "note refs" }, `${t.sourcesShort}: `);
  for (const id of [...ids].sort((a, b) => SOURCES.findIndex((s) => s.id === a) - SOURCES.findIndex((s) => s.id === b))) {
    const source = getSource(id);
    if (!source) continue;
    const n = SOURCES.indexOf(source) + 1;
    p.append(h("a", { class: "ref", href: `#src-${id}`, text: String(n), attrs: { "aria-label": fill(t.sourceLabel, { n, title: source.title }) } }), " ");
  }
  return p;
}

export function buildEquations(t) {
  $("formulas").replaceChildren(...t.eqList.flatMap(([formula, text]) => [h("dt", { text: formula }), h("dd", { text })]));
  $("equations-refs").replaceChildren(refs(PART_SOURCES.equations, t));
  $("test-refs").replaceChildren(refs(PART_SOURCES.test, t));
  $("why-list").replaceChildren(...t.why.map((text) => h("li", { text })));
  $("left-out").replaceChildren(...t.leftOut.map((text) => h("li", { text })));
}

export const rangeText = (low, high, lang, format) => (low === high ? `≈ ${format(low)}` : `${format(low)}–${format(high)}`);
export function buildDiseases(lang, t) {
  const number = (v) => short(v, lang, 2);
  const share = (r) => percent(threshold(r), lang).replace(/\s?%/, "");
  $("disease-table").replaceChildren(
    h("caption", { text: t.diseasesCaption }),
    h("thead", {}, h("tr", {}, ...[t.dDisease, t.dRange, t.dLimit, t.dNote, t.dChecked].map((text) => h("th", { text, attrs: { scope: "col" } })))),
    h("tbody", {}, ...DISEASES.map((d) => {
      const bar = h("span", { class: "range", attrs: { "aria-hidden": "true" } }, h("span", {}));
      bar.firstChild.style.setProperty("--from", String(d.low / 25));
      bar.firstChild.style.setProperty("--to", String(d.high / 25));
      return h("tr", { attrs: { "data-disease": d.id } },
        h("th", { text: d[lang].name, attrs: { scope: "row" } }),
        h("td", { class: "r" }, h("span", { class: "nowrap", text: rangeText(d.low, d.high, lang, number) }), bar),
        h("td", { class: "nowrap", text: d.limit ? `${rangeText(share(d.low), share(d.high), lang, (v) => v)}${lang === "sv" ? "\u00a0" : ""}%` : "–" }),
        h("td", { class: "about", text: d[lang].note }),
        h("td", { class: "about" }, `${t.how[d.how]}. `, refs([d.src], t)));
    })),
  );
}

export function buildCards(lang, t) {
  $("concept-list").replaceChildren(...CONCEPTS.map((c) =>
    h("article", { class: "card concept", id: `concept-${c.id}` }, h("h3", { text: c[lang].title }), ...c[lang].text.map((text) => h("p", { text })),
      h("button", { type: "button", class: "btn", text: t.tryIt, attrs: { "data-concept": c.id, "aria-label": `${t.tryIt}: ${c[lang].title}` } }), h("p", {}, refs(c.src, t)))));
  $("history-list").replaceChildren(...HISTORY.map((c) =>
    h("li", { class: "card concept", id: `history-${c.id}` }, h("p", { class: "year", text: c.year }), h("h3", { text: c[lang].title }), h("p", { text: c[lang].text }), h("p", {}, refs(c.src, t)))));
}

export function buildChallenges(solved, t) {
  $("challenges-score").textContent = fill(t.challengesScore, { n: solved.length, total: CHALLENGES.length });
  $("challenge-list").replaceChildren(
    ...CHALLENGES.map((c, i) => {
      const words = t.challenges[c.id];
      const done = solved.includes(c.id);
      return h("li", { class: `card challenge${done ? " done" : ""}`, attrs: { "data-challenge": c.id } },
        h("h3", { text: `${i + 1}. ${words.name}` }),
        h("p", { text: words.task }),
        h("p", { class: done ? "state-done" : "state-open", text: done ? `✓ ${t.solved}` : t.unsolved }),
        h("details", {}, h("summary", { text: t.hint, attrs: { "aria-label": `${t.hint}: ${words.name}` } }), h("p", { text: words.hint })),
        h("button", { type: "button", class: "btn", text: t.go, attrs: { "data-go": c.id, "aria-label": `${t.go}: ${words.name}` } }));
    }),
  );
}
/** Marks one challenge as solved without rebuilding the list (a hint may be open). */
export function markSolved(id, solved, t) {
  $("challenges-score").textContent = fill(t.challengesScore, { n: solved.length, total: CHALLENGES.length });
  const item = document.querySelector(`[data-challenge="${id}"]`);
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

export function buildSources(t) {
  $("more-list").replaceChildren(...t.more.map(([href, name, text]) => h("li", {}, h("a", { href, text: name }), `: ${text}`)));
  $("source-list").replaceChildren(
    ...SOURCES.map((s) => h("li", { id: `src-${s.id}`, tabIndex: -1 }, isSafeUrl(s.url) ? h("a", { href: s.url, text: s.title, attrs: { rel: "noopener noreferrer" } }) : h("span", { text: s.title }), `. ${s.publisher}. (${t.how[s.how]})`)),
  );
}
