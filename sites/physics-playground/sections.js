// The parts below the playground: challenges, cards, quiz, glossary and sources. They are built from
// data in the current language; what a button does is decided in app.js.
import { CHALLENGES } from "./challenges.js?v=37965fda08";
import { $, h } from "./dom.js?v=37965fda08";
import { fill } from "./format.js?v=37965fda08";
import { searchTerms } from "./glossary.js?v=37965fda08";
import { QUESTIONS } from "./quiz.js?v=37965fda08";
import { SOURCES, getSource, isSafeUrl } from "./sources.js?v=37965fda08";
import { score } from "./storage.js?v=37965fda08";
import { CARDS } from "./whatif.js?v=37965fda08";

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

export function buildCards(lang, t) {
  $("sure-list").replaceChildren(...Object.entries(t.sure).flatMap(([key, [label, text]]) => [h("dt", {}, h("span", { class: "badge", text: label, attrs: { "data-sure": key } })), h("dd", { text })]));
  $("cards").replaceChildren(
    ...CARDS.map((card) => {
      const words = card[lang];
      const part = (title, s) =>
        h("div", { class: "what-step" }, h("h4", { text: title }), h("span", { class: "badge", text: t.sure[s.sure][0], attrs: { "data-sure": s.sure } }), h("p", { text: s[lang] }), s.how ? h("p", { class: "how", text: localNumbers(s.how, lang) }) : null);
      return h("article", { class: "card what", id: `law-${card.id}` },
        h("h3", { text: words.name }),
        h("p", { text: words.law }),
        h("p", {}, h("strong", { text: `${t.everyday}: ` }), words.everyday),
        part(t.after1, card.second), part(t.after2, card.day), part(t.after3, card.long),
        card.tryIt
          ? h("button", { type: "button", class: "btn primary", text: t.tryIt, attrs: { "data-try": card.id, "aria-label": fill(t.tryLabel, { name: words.name }) } })
          : h("p", { class: "note", text: t.textOnly }),
        h("p", {}, refs(card.src, t)));
    }),
  );
}
/** The calculations are written once, with English numbers and a few words. */
export function localNumbers(text, lang) {
  if (lang !== "sv") return text.replaceAll(/(\d) (\d{3})/g, "$1,$2");
  return text.replaceAll(/(\d)\.(\d)/g, "$1,$2").replaceAll(" and ", " och ").replaceAll("compared with", "jämfört med").replaceAll(/(\d) (\d{3})/g, "$1\u00a0$2");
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
