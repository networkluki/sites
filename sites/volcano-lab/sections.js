// The parts below the simulator, built from data in the current language. What a button does is decided
// in app.js, map-ui.js and game-ui.js.
import { checkAll, errorSummary } from "./compare.js?v=6739e8b288";
import { vei } from "./eruption.js?v=6739e8b288";
import { $, h } from "./dom.js?v=6739e8b288";
import { COOLING_ROWS, coolingChart, cubes, typePicture, worldMap } from "./figures.js?v=6739e8b288";
import { fill, fixed, percent, sig, volume } from "./format.js?v=6739e8b288";
import { searchTerms } from "./glossary.js?v=6739e8b288";
import { CARDS } from "./history.js?v=6739e8b288";
import { MYTHS } from "./myths.js?v=6739e8b288";
import { QUESTIONS } from "./quiz.js?v=6739e8b288";
import { MAP_SOURCES, MODEL_SOURCES, SOURCES, VEI_SOURCES, getSource, isSafeUrl } from "./sources.js?v=6739e8b288";
import { score } from "./storage.js?v=6739e8b288";
import { CLIMATE, ERUPTIONS, STEPS, cubeSide } from "./vei.js?v=6739e8b288";
import { TYPES, VOLCANOES, getVolcano } from "./world.js?v=6739e8b288";

const NB = "\u00a0";

/** Numbered links to entries in the list of sources. */
export function refs(ids, t) {
  const p = h("span", { class: "note" }, `${t.sourcesShort}:${NB}`);
  for (const id of [...ids].sort((a, b) => SOURCES.findIndex((s) => s.id === a) - SOURCES.findIndex((s) => s.id === b))) {
    const source = getSource(id);
    if (!source) continue;
    const n = SOURCES.indexOf(source) + 1;
    p.append(h("a", { class: "ref", href: `#src-${id}`, text: String(n), attrs: { "aria-label": fill(t.sourceLabel, { n, title: source.title }) } }), " ");
  }
  return p;
}
const between = (low, high, lang, digits = 2) => (low === high ? sig(low, lang, digits) : `${sig(low, lang, digits)}–${sig(high, lang, digits)}`);
const yearText = (year, lang, t) => (year < 0 ? fill(t.yearBc, { n: sig(-year, lang, 2) }) : year < 1000 ? fill(t.yearAd, { n: year }) : String(year));
const signed = (share, lang) => `${share >= 0 ? "+" : ""}${percent(share, lang)}`;

export function buildModel(t) {
  $("model-list").replaceChildren(...t.model.map((text) => h("li", { text })));
  $("model-sources").replaceChildren(refs(MODEL_SOURCES, t));
}

export function buildCheck(lang, t) {
  const checks = checkAll();
  const plume = errorSummary("plume", checks);
  const scale = checks.filter((c) => c.vei);
  $("check-score").textContent = fill(t.checkScore, { plume: percent(plume.mean, lang), worst: percent(plume.worst, lang), n: plume.n, vei: scale.filter((c) => c.vei.model === c.vei.seen).length, all: scale.length });
  const value = (kind, v) => (kind === "fountain" ? `${sig(v, lang, 2)}${NB}m` : kind === "bulk" ? `${sig(v, lang, 2)}${NB}km³` : `${sig(v, lang, 2)}${NB}km`);
  const seen = (kind, r) => (r.low === r.high ? value(kind, r.low) : value(kind, r.high).replace(sig(r.high, lang, 2), between(r.low, r.high, lang)));
  $("check-table").replaceChildren(
    h("thead", {}, h("tr", {}, ...t.checkCols.map((text) => h("th", { text, attrs: { scope: "col" } })))),
    h("tbody", {}, ...checks.flatMap((c) => {
      const rows = Object.entries(c.results).map(([kind, r]) => [t.checkKinds[kind], seen(kind, r), value(kind, r.model), signed(r.error, lang)]);
      if (c.vei) rows.push(["VEI", String(c.vei.seen), String(c.vei.model), c.vei.seen === c.vei.model ? "0" : `${c.vei.model > c.vei.seen ? "+" : "−"}${Math.abs(c.vei.model - c.vei.seen)}`]);
      const name = t.names[c.id];
      return rows.map((cells, i) => h("tr", { attrs: { "data-check": c.id } },
        i ? null : h("th", { attrs: { scope: "rowgroup", rowspan: String(rows.length) } }, `${name} ${c.year < 1000 ? `(${yearText(c.year, lang, t)})` : c.year}`, h("br"), h("button", { type: "button", class: "btn", text: t.load, attrs: { "data-load": c.id, "aria-label": fill(t.loadLabel, { name }) } })),
        ...cells.map((text) => h("td", { text }))));
    })),
  );
}

export function buildAshSteps(t) {
  $("ash-steps").replaceChildren(...t.ashSteps.map((step, i) =>
    h("article", { class: "card ash-step", attrs: { "data-step": String(i) } },
      h("h4", {}, step.name, h("span", { class: "here", text: ` ◀ ${t.ashHere}`, hidden: true })),
      h("dl", {}, ...Object.entries(t.ashParts).flatMap(([key, name]) => [h("dt", { text: name }), h("dd", { text: step[key] })])))));
  $("map-sources").replaceChildren(refs(MAP_SOURCES, t));
}

export function buildScale(chosen, lang, t) {
  $("vei-steps").replaceChildren(...STEPS.map((s) => h("button", { type: "button", class: "btn", text: String(s.vei), attrs: { "data-vei": String(s.vei), "aria-label": `VEI ${s.vei}`, "aria-pressed": String(s.vei === chosen) } })));
  updateScale(chosen, lang, t);
  $("cubes").replaceChildren(cubes(t.cubesLabel));
  $("cubes-list").replaceChildren(...ERUPTIONS.map((e) =>
    h("li", {}, h("strong", { text: t.names[e.id] }), ` (${yearText(e.year, lang, t)}, VEI ${e.vei}): ${fill(t.cubeSide, { km3: sig(e.km3, lang, 2), low: sig(e.low, lang, 2), high: sig(e.high, lang, 2), side: sig(cubeSide(e.km3), lang, 2) })} `, refs([e.src], t))));
  $("climate").replaceChildren(coolingChart(t.climateLabel, (v) => fixed(v, lang, 1)));
  const sulphur = (c) => (c.sulphur?.[1] === 1 ? t.climateSulphurOne : c.sulphur ? fill(t.climateSulphur, { range: between(...c.sulphur, lang, 3) }) : t.climateUnknown);
  $("climate-list").replaceChildren(...COOLING_ROWS.map((c) =>
    h("li", {}, h("strong", { text: t.names[c.id] }), ` (${yearText(c.year, lang, t)}, VEI ${c.vei}): ${sulphur(c)}, ${fill(t.climateCooling, { range: between(...c.cooling, lang) })} `, refs([c.src], t))));
  $("vei-sources").replaceChildren(refs(VEI_SOURCES, t));
}
export function updateScale(chosen, lang, t) {
  for (const button of $("vei-steps").children) button.setAttribute("aria-pressed", String(Number(button.dataset.vei) === chosen));
  const step = STEPS[chosen];
  const seen = new Set();
  const names = [...ERUPTIONS, ...CLIMATE].filter((e) => e.vei === chosen && !seen.has(e.id) && seen.add(e.id)).map((e) => t.names[e.id]);
  const parts = [
    chosen ? fill(t.veiVolume, { volume: volume(step.from, lang) }) : t.veiVolume0,
    chosen === 2 ? t.veiTimes100 : chosen > 2 ? fill(t.veiTimes, { n: chosen - 1 }) : null,
    step.column[1] === null ? fill(t.veiColumnOver, { low: step.column[0] }) : fill(t.veiColumn, { low: fixed(step.column[0], lang, step.column[0] % 1 ? 1 : 0), high: fixed(step.column[1], lang, step.column[1] % 1 ? 1 : 0) }),
  ].filter(Boolean);
  $("vei-text").textContent = `VEI ${chosen}: ${parts.join(", ")}. ${names.length ? fill(t.veiExamples, { list: names.join(", ") }) : t.veiNoExample}`;
}
export const yourVei = (e, t) => ($("vei-yours").textContent = fill(t.veiYours, { n: vei(e.tephraVolume) }));

export function buildTypes(chosen, lang, t) {
  $("type-cards").replaceChildren(...TYPES.map((type) =>
    h("article", { class: "card type", id: `type-${type}` }, typePicture(type, t.types[type].name), h("h3", { text: t.types[type].name }), h("p", { text: t.types[type].text }))));
  $("volcano").replaceChildren(...[...VOLCANOES].sort((a, b) => a.name.localeCompare(b.name, lang)).map((v) => h("option", { value: v.id, text: `${v.name}, ${v[lang].country}` })));
  $("world-keys").textContent = `${t.worldKeys.apart}, ${t.worldKeys.together}`;
  updateWorld(chosen, lang, t);
}
export function updateWorld(chosen, lang, t) {
  const v = getVolcano(chosen);
  $("volcano").value = chosen;
  $("world").replaceChildren(worldMap(chosen, t.worldLabel));
  $("world-text").replaceChildren(h("strong", { text: v.name }), `, ${v[lang].country}. ${t.types[v.type].name}: ${v[lang].text}.`);
}

export function buildFacts(lang, t) {
  const at = lang === "sv" ? 1 : 0;
  $("signs-list").replaceChildren(...t.signs.flatMap(([term, text]) => [h("dt", { text: term }), h("dd", { text })]));
  $("signs-sources").replaceChildren(refs(["phillipson", "winson", "campi", "guadeloupe", "pinatubo"], t));
  $("history-sources").replaceChildren(refs(["brown", "usgsdeaths", "osudeaths"], t));
  $("history-cards").replaceChildren(...CARDS.map((c) =>
    h("article", { class: "card history", id: `history-${c.id}` },
      h("h3", { text: `${c.place[at]}, ${yearText(c.year, lang, t)}` }),
      h("p", { class: "deaths" }, h("strong", { text: `${t.deaths}: ` }), c.deaths[at]),
      h("p", { text: c[lang] }),
      h("p", {}, refs(c.src, t)))));
  $("iceland-text").replaceChildren(...t.iceland.map((text) => h("p", { text })));
  $("iceland-sources").replaceChildren(refs(["imo", "grindavik", "gvp"], t));
  $("safety-list").replaceChildren(...t.safety.map((text) => h("li", { text })));
  $("safety-sources").replaceChildren(refs(["ashfall", "cdc", "roofs", "krisinfo"], t));
  $("myth-cards").replaceChildren(...MYTHS.map((m) =>
    h("article", { class: "card myth", attrs: { "data-myth": m.id } },
      h("h3", { text: m[lang].claim }),
      h("p", {}, h("span", { class: "badge", text: t.verdicts[m.verdict], attrs: { "data-verdict": m.verdict } })),
      h("p", { text: m[lang].text }),
      h("p", {}, refs(m.src, t)))));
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
