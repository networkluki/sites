// The parts below the tools: missions, quiz, glossary and sources, built from data in the current
// language, and the panel for a mission. What a button does is decided in app.js.
import { $, h } from "./dom.js?v=e264f95735";
import { FAULT_NAMES } from "./faults.js?v=e264f95735";
import { fill } from "./format.js?v=e264f95735";
import { searchTerms } from "./glossary.js?v=e264f95735";
import { MISSIONS } from "./missions.js?v=e264f95735";
import { QUESTIONS } from "./quiz.js?v=e264f95735";
import { SOURCES, getSource, isSafeUrl } from "./sources.js?v=e264f95735";
import { score } from "./storage.js?v=e264f95735";

/** Numbered links to entries in the list of sources. */
export function refs(ids, t) {
  const p = h("span", { class: "note" }, `${t.sourcesShort}: `);
  for (const id of [...new Set(ids)].sort((a, b) => SOURCES.findIndex((s) => s.id === a) - SOURCES.findIndex((s) => s.id === b))) {
    const source = getSource(id);
    if (!source) continue;
    const n = SOURCES.indexOf(source) + 1;
    p.append(h("a", { class: "ref", href: `#src-${id}`, text: String(n), attrs: { "aria-label": fill(t.sourceLabel, { n, title: source.title }) } }), " ");
  }
  return p;
}

export function buildMissions(solved, active, lang, t) {
  $("missions-score").textContent = fill(t.missionsScore, { n: solved.length, total: MISSIONS.length });
  $("mission-list").replaceChildren(...MISSIONS.map((m, i) => {
    const done = solved.includes(m.id);
    return h("li", { class: `card mission-card${done ? " done" : ""}`, attrs: { "data-mission": m.id } },
      h("h3", { text: `${i + 1}. ${m.name[lang]}` }),
      h("p", { text: m.story[lang] }),
      h("p", { class: done ? "state-done" : "state-open", text: done ? `✓ ${t.solved}` : t.unsolved }),
      h("button", { type: "button", class: "btn", text: t.start, disabled: active === m.id, attrs: { "data-start": m.id, "aria-label": fill(t.startLabel, { name: m.name[lang] }) } }));
  }));
}
/** The panel of the mission that is going on. It is moved to the tool that the mission uses. */
export function buildPanel(mission, choice, verdict, solved, lang, t) {
  document.getElementById("mission")?.remove();
  if (!mission) return;
  const slot = $(`mission-slot-${mission.kind === "boot" ? "sim" : mission.kind}`);
  const group = (name, title, options) => h("fieldset", { class: "question" }, h("legend", { text: title }),
    ...options.map(([value, text]) => h("label", { class: "option" }, h("input", { type: "radio", name: `mission-${name}`, value, checked: choice[name] === value }), h("span", { text }))));
  slot.append(h("section", { class: "card mission", id: "mission", tabIndex: -1, attrs: { "aria-labelledby": "mission-title" } },
    h("h3", { id: "mission-title", text: `${t.mission}: ${mission.name[lang]}` }),
    h("p", { text: mission.story[lang] }),
    h("p", { class: "note", text: t.missionHint[mission.kind] }),
    ...(mission.kind === "boot" ? [
      group("diagnosis", t.whatIsWrong, mission.options.map((id) => [id, FAULT_NAMES[id][lang]])),
      group("repair", t.whatToDo, mission.fixes.map((f, i) => [String(i), f[lang]])),
    ] : []),
    h("p", { class: `feedback ${verdict ? (verdict.ok ? "ok" : "bad") : ""}`, id: "mission-verdict", role: "status", text: verdict ? `${verdict.ok ? "✓" : "✕"} ${verdict.text[lang]}` : "" }),
    h("div", { class: "row" },
      h("button", { type: "button", class: "btn primary", id: "mission-check", text: t.check }),
      h("button", { type: "button", class: "btn", id: "mission-quit", text: t.quit }),
      solved ? h("span", { class: "state-done", text: `✓ ${t.solved}` }) : null)));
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
