// The rest of the page: the evidence board, everyday life, timeline, myths, missions, quiz, glossary, sources.
import { CLAIMS, TOPICS, claimsAt } from "./claims.js?v=655997b2db";
import { $, h, s } from "./dom.js?v=655997b2db";
import { EVIDENCE } from "./evidence.js?v=655997b2db";
import { fill, fixed } from "./format.js?v=655997b2db";
import { searchGlossary } from "./glossary.js?v=655997b2db";
import { UI } from "./i18n.js?v=655997b2db";
import { MISSIONS } from "./missions.js?v=655997b2db";
import { MYTHS } from "./myths.js?v=655997b2db";
import { QUESTIONS_ASKED } from "./questions.js?v=655997b2db";
import { QUESTIONS } from "./quiz.js?v=655997b2db";
import { SOURCES } from "./sources.js?v=655997b2db";
import { score } from "./storage.js?v=655997b2db";
import { BORDERS, EVENTS, PERIOD } from "./timeline.js?v=655997b2db";
import { allowed, claimItem, fillClaims, label, press, tags } from "./view.js?v=655997b2db";

const ALL = [...CLAIMS.filter((c) => c.place !== "misuse"), ...EVENTS];
export const TOTALS = Object.freeze({ all: ALL.length, near: ALL.filter((c) => c.near).length });

/** The question, the picture and what it rests on. */
export function showBoard({ lang, only, question }) {
  const t = UI[lang];
  const q = QUESTIONS_ASKED.find((x) => x.id === question);
  press($("questions"), "data-question", question);
  $("only").checked = only;
  $("picture").dataset.only = only ? "1" : "0";
  $("picture-kind").textContent = only ? t.pictureNear : t.pictureAll;
  $("picture-text").textContent = only ? q[lang].near : q[lang].all;
  const claims = claimsAt(question);
  fillClaims($("board-claims"), claims, { lang, only });
  const gone = claims.filter((c) => !c.near);
  $("board-gone").replaceChildren(
    ...(only ? [h("h3", { text: gone.length ? fill(t.gone, { n: gone.length }) : t.goneNone }), h("ul", { class: "claims gone" }, ...gone.map((c) => claimItem(c, lang)))] : []),
  );
  const words = { near: TOTALS.near, all: TOTALS.all, gone: TOTALS.all - TOTALS.near };
  $("counts").textContent = fill(only ? t.countsOnly : t.counts, words);
}
export function buildLegend({ lang }) {
  const t = UI[lang];
  $("legend-list").replaceChildren(
    ...EVIDENCE.map((e) => h("div", {}, h("dt", {}, label(e.id, lang), h("small", { text: ` ${e.near ? t.nearMark : t.farMark}` })), h("dd", { text: e[`${lang}Text`] }))),
  );
}

const SECTION_CLAIMS = {
  map: (state) => claimsAt(state.voyage.route),
  ships: () => CLAIMS.filter((c) => c.place.startsWith("ship-")),
  runes: () => claimsAt("runes"),
  life: () => CLAIMS.filter((c) => TOPICS.includes(c.place)),
  silver: () => claimsAt("silver"),
  timeline: (state) => EVENTS.filter((e) => state.side === "all" || e.side === state.side),
};
/** In every section: how many statements the filter hides there, and a way to get them back. */
export function filterNotes(state, showAll) {
  const t = UI[state.lang];
  for (const host of document.querySelectorAll(".filter-note")) {
    const n = SECTION_CLAIMS[host.dataset.section](state).filter((c) => !c.near).length;
    if (!state.only || !n) {
      host.replaceChildren();
      continue;
    }
    const button = h("button", { type: "button", class: "btn", text: t.showAll });
    button.addEventListener("click", () => {
      showAll();
      host.closest("section").focus({ preventScroll: true });
    });
    host.replaceChildren(h("span", { text: n === 1 ? t.hiddenHereOne : fill(t.hiddenHere, { n }) }), button);
  }
}

/** Which folds are open, read from the page, so that a rebuild keeps them. */
const openIn = (host, attribute) => (host.childElementCount ? [...host.querySelectorAll("details[open]")].map((d) => d.getAttribute(attribute)) : null);

export function buildLife({ lang, only }) {
  const t = UI[lang];
  const open = openIn($("topics"), "data-topic") ?? [TOPICS[0]];
  $("topics").replaceChildren(
    ...TOPICS.map((id) => {
      const shown = allowed(claimsAt(id), only);
      return h("details", { class: "fold topic", open: open.includes(id), attrs: { "data-topic": id } },
        h("summary", {}, h("span", {}, `${t.topics[id]} `, h("small", { text: `(${shown.length})` }))),
        shown.length ? h("ul", { class: "claims" }, ...shown.map((c) => claimItem(c, lang))) : h("p", { class: "note", text: t.yearNothing }));
    }),
  );
}
export function showSeason({ lang, season }) {
  press($("seasons"), "data-season", season);
  $("season-text").textContent = UI[lang].seasons[season][1];
  $("season-tags").replaceChildren(...tags({ evidence: ["research"], sources: ["historiska", "general"], memory: true }, lang));
}

const yearText = (event, lang) => (event.about ? fill(UI[lang].aboutYear, { year: event.year }) : String(event.year));
const eventItem = (event, lang) =>
  h("li", { class: `event event-${event.side}`, attrs: { "data-event": event.id } }, h("strong", { class: "event-year", text: yearText(event, lang) }), h("div", {}, h("p", { text: event[lang] }), h("p", { class: "tags" }, h("span", { class: "remark", text: UI[lang].sides[event.side] }), ...tags(event, lang))));
export function showTimeline({ lang, only, side }) {
  press($("sides"), "data-side", side);
  $("events").replaceChildren(...allowed(EVENTS, only).filter((e) => side === "all" || e.side === side).map((e) => eventItem(e, lang)));
}
export function showYear({ lang, only, year }) {
  const t = UI[lang];
  $("year").value = String(year);
  $("year").setAttribute("aria-valuetext", String(year));
  $("year-out").textContent = String(year);
  const near = allowed(EVENTS, only).filter((e) => Math.abs(e.year - year) <= 25);
  $("look-list").replaceChildren(
    h("p", { class: "small-title", text: fill(t.yearNear, { year }) }),
    near.length ? h("ul", {}, ...near.map((e) => h("li", { text: `${yearText(e, lang)}: ${e[lang]}` }))) : h("p", { text: t.yearNothing }),
  );
}
export function buildBorders({ lang }) {
  const t = UI[lang];
  const [first, last] = PERIOD;
  const x = (year) => 6 + ((year - first) / (last - first)) * 388;
  const svg = s("svg", { viewBox: "0 0 400 118", class: "borders-svg", role: "img", "aria-label": t.bordersLabel });
  for (let year = first; year <= last; year += 100) {
    svg.append(s("path", { class: "g-line", d: `M${x(year)} 4V96` }));
    const text = s("text", { x: x(year), y: 113, "text-anchor": year === first ? "start" : year === last ? "end" : "middle" });
    text.textContent = String(year);
    svg.append(text);
  }
  BORDERS.forEach((b, i) => {
    svg.append(s("rect", { class: "border-bar", x: x(b.from), y: 8 + i * 22, width: x(b.to) - x(b.from), height: 16, rx: 3 }));
    const n = s("text", { class: "border-n", x: (x(b.from) + x(b.to)) / 2, y: 20.5 + i * 22, "text-anchor": "middle" });
    n.textContent = String(i + 1);
    svg.append(n);
  });
  $("borders").replaceChildren(svg, h("ol", {}, ...BORDERS.map((b) => h("li", { text: `${b[lang]}: ${b.from}–${b.to}` }))), h("p", { class: "tags" }, ...tags({ evidence: ["research"], sources: ["philippsen", "general"], memory: true }, lang)));
}

export function buildMyths({ lang }) {
  const t = UI[lang];
  const open = openIn($("myth-cards"), "data-myth") ?? [];
  $("myth-cards").replaceChildren(
    ...MYTHS.map((m) =>
      h("details", { class: "fold myth", open: open.includes(m.id), attrs: { "data-myth": m.id } },
        h("summary", {}, h("span", { text: m[lang][0] })),
        h("p", { class: `verdict verdict-${m.verdict}`, text: t.verdicts[m.verdict] }), h("p", { text: m[lang][1] }), h("p", { class: "tags" }, ...tags(m, lang)))),
  );
}
export function showMissions({ lang, progress }) {
  const t = UI[lang];
  const done = (id) => progress.missions.includes(id);
  $("missions-count").textContent = fill(t.missionsCount, { n: progress.missions.length, all: MISSIONS.length });
  $("mission-list").replaceChildren(
    ...MISSIONS.map((m) => h("li", { class: done(m.id) ? "done" : "", attrs: { "data-mission": m.id } }, h("p", {}, h("strong", { text: m[lang][0] }), h("br"), m[lang][1]), h("p", { class: "row" }, h("span", { class: "mission-state", text: done(m.id) ? `✓ ${t.missionDone}` : `○ ${t.missionOpen}` }), h("a", { class: "btn", href: `#${m.target}`, text: t.missionGo })))),
  );
}

function feedback(host, q, choice, lang) {
  const right = choice === q.answer;
  host.className = `feedback ${right ? "ok" : "bad"}`;
  host.replaceChildren(h("p", {}, h("strong", { text: `${right ? UI[lang].quizRight : UI[lang].quizWrong} ` }), q[lang].why), h("p", { class: "tags" }, ...tags(q, lang)));
}
export function buildQuiz({ lang, progress }, onAnswer) {
  $("quiz-list").replaceChildren(
    ...QUESTIONS.map((q, n) => {
      const answer = h("div", { id: `why-${q.id}`, class: "feedback", attrs: { "aria-live": "polite" } });
      const options = q[lang].options.map((text, i) => {
        const input = h("input", { type: "radio", name: `quiz-${q.id}`, value: String(i), checked: progress.answers[q.id] === i });
        input.addEventListener("change", () => onAnswer(q.id, i));
        return h("label", { class: "option" }, input, h("span", { text }));
      });
      if (Object.hasOwn(progress.answers, q.id)) feedback(answer, q, progress.answers[q.id], lang);
      return h("fieldset", { class: "question", attrs: { "data-question-id": q.id } }, h("legend", { text: `${n + 1}. ${q[lang].q}` }), ...options, answer);
    }),
  );
  quizScore({ lang, progress });
}
export function answerQuestion({ lang, progress }, id) {
  const q = QUESTIONS.find((x) => x.id === id);
  feedback($(`why-${id}`), q, progress.answers[id], lang);
  quizScore({ lang, progress });
}
export function quizScore({ lang, progress }) {
  $("quiz-score").textContent = fill(UI[lang].quizScore, score(progress.answers));
}

export function showGlossary({ lang, query }) {
  const t = UI[lang];
  const found = searchGlossary(query, lang);
  $("glossary-count").textContent = !found.length ? t.glossaryNone : found.length === 1 ? t.glossaryCountOne : fill(t.glossaryCount, { n: fixed(found.length, lang) });
  $("glossary-list").replaceChildren(...found.map((g) => h("div", {}, h("dt", { id: `word-${g.id}`, text: g[lang].term }), h("dd", { text: g[lang].text }))));
}
export function buildSources({ lang }) {
  const t = UI[lang];
  $("source-list").replaceChildren(
    ...SOURCES.map((x) =>
      h("li", { id: `src-${x.id}`, attrs: { "data-how": x.how } },
        x.url ? h("a", { href: x.url, rel: "noopener noreferrer", text: x.title }) : h("span", { text: x.title }), " ",
        h("strong", { class: "how", text: `${t.how[x.how]}.` }), x.note ? ` ${x.note[lang]}` : "")),
  );
}
export function buildLinks({ lang }) {
  const t = UI[lang];
  $("page-nav").replaceChildren(...Object.entries(t.sections).map(([id, text]) => h("a", { href: `#${id}`, text })));
  $("more-list").replaceChildren(...t.more.map(([slug, title, text]) => h("li", {}, h("a", { href: `../${slug}/`, text: title }), ` – ${text}`)));
}
