// The parts below the stage, built from the data in the current language. What a button does is decided
// in app.js.
import { ANIMALS, CHANGED, GROUPS, getAnimal, nameOf } from "./animals.js?v=f4486934cb";
import { livingAt, meetChart, timeline, worldMap } from "./charts.js?v=f4486934cb";
import { $, h } from "./dom.js?v=f4486934cb";
import { portrait } from "./figure.js?v=f4486934cb";
import { PLACES, getPlace } from "./finds.js?v=f4486934cb";
import { NB, ageRange, fill, lengthRange, massRange, metres, plain } from "./format.js?v=f4486934cb";
import { searchTerms } from "./glossary.js?v=f4486934cb";
import { has, sized } from "./lineup.js?v=f4486934cb";
import { MYTHS } from "./myths.js?v=f4486934cb";
import { EPOCHS, PERIODS, compareAges, nearerToUs, periodsOf } from "./periods.js?v=f4486934cb";
import { drawing } from "./plans.js?v=f4486934cb";
import { QUESTIONS } from "./quiz.js?v=f4486934cb";
import { SOURCES, getSource, isSafeUrl, pageAbout } from "./sources.js?v=f4486934cb";
import { score } from "./storage.js?v=f4486934cb";
import { TREES, animalsOn, countOn } from "./tree.js?v=f4486934cb";

/** Numbered links to entries in the list of sources. */
export function refs(ids, t) {
  const p = h("span", { class: "note refs" }, `${t.sourcesShort}:${NB}`);
  const at = (id) => SOURCES.findIndex((s) => s.id === id);
  for (const id of [...ids].sort((a, b) => at(a) - at(b))) {
    const source = getSource(id);
    if (source) p.append(h("a", { class: "ref", href: `#src-${id}`, text: String(at(id) + 1), attrs: { "aria-label": fill(t.sourceLabel, { n: at(id) + 1, title: source.title }) } }), " ");
  }
  return p;
}
/** A row of radio buttons that look like buttons. words: { value: text } */
export function segmented(fieldset, name, legend, words, chosen) {
  const focused = fieldset.contains(document.activeElement);
  fieldset.replaceChildren(h("legend", { text: legend }), ...Object.entries(words).map(([value, text]) =>
    h("label", {}, h("input", { type: "radio", name, value, checked: value === chosen }), h("span", { text }))));
  if (focused) fieldset.querySelector("input:checked")?.focus();
}
const option = (value, text) => h("option", { value, text });
const byName = (lang) => (a, b) => nameOf(a, lang).localeCompare(nameOf(b, lang), lang);
/** Fills a select with the animals, in groups. */
function animalOptions(select, animals, lang, t, first = []) {
  const value = select.value;
  select.replaceChildren(...first, ...GROUPS.map((g) => {
    const list = animals.filter((a) => a.group === g).sort(byName(lang));
    return list.length ? h("optgroup", { label: t.groups[g] }, ...list.map((a) => option(a.id, nameOf(a, lang)))) : null;
  }).filter(Boolean));
  if (value) select.value = value;
}
export function buildPickers(lang, t) {
  animalOptions($("pick"), ANIMALS, lang, t, [h("optgroup", { label: t.propGroup }, ...Object.entries(t.props).map(([id, text]) => option(id, text)))]);
  $("ready").replaceChildren(option("", t.readyFirst), ...Object.entries(t.lineups).map(([id, text]) => option(id, text)));
  segmented($("sizes"), "size", t.sizesTitle, t.sizeNames, "middle");
  $("drawn-list").replaceChildren(...t.drawn.map((text) => h("li", { text })));
  $("why-mass-text").replaceChildren(...t.whyMass.map((text) => h("p", { text })));
  $("mass-sources").replaceChildren(refs(["campione", "campione14", "campione20", "girth"], t));
  const nav = Object.entries(t.nav).map(([id, text]) => h("a", { href: `#${id}`, text }));
  $("page-nav").replaceChildren(...nav);
}
/** The periods of an age, as words inside a sentence: English writes them with a capital, Swedish does not. */
/** A long name with a place where it may be divided on a narrow screen. */
const splitName = (name) => name.replace(/(?<=.{6})saurus$/, "\u00adsaurus");
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const periodText = (age, t) => periodsOf(age).map((p) => (t.lowerPeriods ? t.periods[p.id].toLowerCase() : t.periods[p.id])).join("–");
const OLD_SOURCES = { spinosaurus: ["spino20", "spino22", "spino26"], tyrannosaurus: ["posture"], deinonychus: ["turner"], iguanodon: ["iguanodon"] };

/** The panel about the chosen animal or thing. */
export function buildAbout(state, id, lang, t) {
  const box = $("about");
  const item = state.items.find((i) => i.id === id);
  box.hidden = !item;
  if (!item) { box.replaceChildren(); return; }
  const focus = box.contains(document.activeElement) ? document.activeElement.id : null;
  const it = sized(item, state);
  const animal = getAnimal(id);
  if (!animal) {
    box.replaceChildren(h("h3", { id: "about-name", text: t.props[id] }), h("p", { text: t.aboutProp[id] }));
    return;
  }
  const words = animal[lang];
  const by = it.shape.by;
  const values = { measure: metres(it.measure, lang), ground: metres(it.width, lang), high: metres(it.height, lang) };
  const facts = [
    ["say", h("span", {}, words.say)], ["means", words.means],
    ["age", animal.alive ? t.ageAlive : fill(t.ageValue, { range: ageRange(animal.age, lang), period: periodText(animal.age, t) })],
    [by, lengthRange(animal.size, lang)], ["mass", massRange(animal.mass, lang, t)],
    animal.alive ? null : ["place", getPlace(animal.place)[lang].name], ["skin", t.skins[animal.skin]],
    ["drawn", fill(by === "height" ? t.drawnHeight : by === "wingspan" ? t.drawnWing : t.drawnValue, values)],
  ].filter(Boolean);
  const name = nameOf(animal, lang);
  const links = animal.src.filter((s) => pageAbout(s, animal)).flatMap((s, i) => [i ? ", " : " ", h("a", { href: pageAbout(s, animal), text: t.works[s], attrs: { rel: "noopener noreferrer" } })]);
  const changed = CHANGED.includes(id);
  box.replaceChildren(
    h("div", { class: "about-main" },
      h("h3", { id: "about-name", text: name }), h("p", { class: "note", text: t.groups[animal.group] }),
      h("dl", { class: "facts" }, ...facts.map(([key, value]) => h("div", {}, h("dt", { text: t.facts[key] }), h("dd", { attrs: { "data-fact": key } }, value))))),
    h("div", { class: "about-more" },
      changed ? h("div", { class: "views" }, h("fieldset", { class: "sizes", id: "view-kind" }, h("legend", { text: fill(t.viewOf, { name }) }), ...[["now", t.oldNow], ["then", t.oldThen]].map(([value, text]) => h("label", {}, h("input", { type: "radio", id: `view-${value}`, name: "view", value, checked: (value === "then") === item.old }), h("span", { text })))),
        h("p", {}, h("strong", { text: `${t.oldTitle}. ` }), t.old[id], " ", refs(OLD_SOURCES[id], t))) : null,
      h("p", {}, h("span", { class: "badge", text: t.known, attrs: { "data-verdict": "known" } }), ` ${words.known}`),
      h("p", {}, h("span", { class: "badge", text: t.guess, attrs: { "data-verdict": "open" } }), ` ${words.guess}`),
      h("p", { class: "note", text: t.colourNote }),
      h("p", {}, ...(links.length ? [t.readMore, ...links, ". "] : []), refs(animal.src, t))));
  if (focus) $(focus)?.focus();
}

// --- Gallery ----------------------------------------------------------------------------------------------------
export function buildFilters(t) {
  const keep = (select, options) => { const value = select.value; select.replaceChildren(option("", t.all), ...options); select.value = value; };
  keep($("filter-group"), GROUPS.map((g) => option(g, t.groups[g])));
  keep($("filter-period"), PERIODS.filter((p) => p.id !== "after").map((p) => option(p.id, t.periods[p.id])));
}
export function buildGallery(state, lang, t) {
  const [group, period] = [$("filter-group").value, $("filter-period").value];
  const list = ANIMALS.filter((a) => (!group || a.group === group) && (!period || periodsOf(a.age).some((p) => p.id === period)));
  $("all-count").textContent = fill(t.allCount, { n: list.length });
  $("gallery").replaceChildren(...[...list].sort(byName(lang)).map((a) => h("li", {}, h("button", { type: "button", class: "tile", attrs: { "data-toggle": a.id } },
    portrait(a.id, 120, 64), h("span", { class: "tile-name", text: splitName(nameOf(a, lang)) }), h("span", { class: "note", text: lengthRange(a.size, lang) }), h("span", { class: "tile-in", text: `✓ ${t.inPicture}` })))));
  markToggles(state);
}
/** Which animals are in the picture, on every button that puts them there. */
export function markToggles(state) {
  for (const button of document.querySelectorAll("[data-toggle]")) button.setAttribute("aria-pressed", String(has(state, button.dataset.toggle)));
}

// --- Time -------------------------------------------------------------------------------------------------------
export function buildTime(moment, meet, lang, t) {
  for (const id of ["meet-a", "meet-b"]) animalOptions($(id), ANIMALS.filter((a) => !a.alive), lang, t);
  $("time-sources").replaceChildren(refs(["ics", "nyasa"], t));
  $("outside-cards").replaceChildren(...ANIMALS.filter((a) => !a.dinosaur).map((a) => h("li", { class: "card outside" }, portrait(a.id, 200, 84), h("h4", { text: a.name }),
    h("p", { class: "note", text: `${t.outsideKinds[a.branch]}. ${capital(fill(t.ageValue, { range: ageRange(a.age, lang), period: periodText(a.age, t) }))}.` }), h("p", { text: a[lang].guess }), h("button", { type: "button", class: "btn", attrs: { "data-toggle": a.id, "aria-label": `${t.putIn}: ${a.name}` } }, t.putIn))));
  $("birds-text").replaceChildren(...t.birds.map((text) => h("p", { text })));
  $("birds-sources").replaceChildren(refs(["benson", "count"], t));
  updateMoment(moment, lang, t);
  updateMeet(meet, lang, t);
}
export function updateMoment(moment, lang, t) {
  const epoch = EPOCHS.find((e) => moment <= e.from && moment >= e.to);
  $("moment").value = String(moment);
  $("moment-value").textContent = fill(t.momentValue, { n: moment });
  $("moment").setAttribute("aria-valuetext", $("moment-value").textContent);
  const list = livingAt(moment).map((a) => nameOf(a, lang)).sort((a, b) => a.localeCompare(b, lang));
  $("moment-text").textContent = fill(list.length ? t.momentText : t.momentNone, { epoch: t.epochs[epoch.id], list: list.join(", ") });
  $("timeline").replaceChildren(timeline(Math.max(240, $("timeline").clientWidth), moment, lang, t));
}
export function meetWords(a, b, lang, t) {
  if (a.id === b.id) return t.meetSame;
  const { together, overlap, gap } = compareAges(a.age, b.age);
  if (together) return [overlap ? fill(t.meetYes, { overlap: plain(overlap, lang) }) : t.meetMoment, getPlace(a.place).land === getPlace(b.place).land ? t.meetPlace.same : t.meetPlace.other].join(" ");
  const [older, younger] = a.age[1] >= b.age[1] ? [a, b] : [b, a];
  const { toUs, nearer } = nearerToUs(a.age, b.age);
  const text = { us: t.meetUs, each: t.meetEach, unclear: t.meetUnclear }[nearer];
  return `${fill(t.meetNo, { gap: plain(Math.round(gap * 10) / 10, lang) })} ${fill(text, { name: younger.name, other: older.name, to: ageRange([toUs[0], toUs[1]], lang) })}`;
}
export function updateMeet(meet, lang, t) {
  const [a, b] = meet.map(getAnimal);
  $("meet-a").value = a.id;
  $("meet-b").value = b.id;
  $("meet-text").textContent = meetWords(a, b, lang, t);
  $("meet-chart").replaceChildren(meetChart(a, b, Math.max(240, $("meet-chart").clientWidth), fill(t.meetChart, { a: a.name, b: b.name, ageA: ageRange(a.age, lang), ageB: ageRange(b.age, lang) }), lang, t));
}

// --- Map --------------------------------------------------------------------------------------------------------
export function buildMap(place, lang, t) {
  $("place").replaceChildren(...[...PLACES].sort((a, b) => a[lang].name.localeCompare(b[lang].name, lang)).map((p) => option(p.id, p[lang].name)));
  $("sweden-cards").replaceChildren(...t.sweden.map((c) => h("article", { class: "card" }, h("h4", { text: c.title }), h("p", { text: c.text }), h("p", {}, refs(c.src, t)))));
}
export function updateMap(place, state, lang, t) {
  const p = getPlace(place);
  $("place").value = place;
  $("world").replaceChildren(worldMap(place, fill(t.worldLabel, { n: PLACES.length })));
  const here = ANIMALS.filter((a) => a.place === place);
  $("place-text").replaceChildren(h("h3", { text: p[lang].name }), h("p", { text: p[lang].then }),
    here.length ? h("div", {}, h("p", { text: t.placeAnimals }), h("p", { class: "chips" }, ...here.map((a) => chip(a, lang)))) : h("p", { text: t.placeSweden }));
  markToggles(state);
}
const chip = (a, lang) => h("button", { type: "button", class: "btn chip", text: splitName(nameOf(a, lang)), attrs: { "data-toggle": a.id } });

// --- Family tree ------------------------------------------------------------------------------------------------
export function buildTree(kind, state, lang, t, open = null) {
  const box = $("branches");
  const opened = open ?? new Set([...box.querySelectorAll("details[open]")].map((d) => d.dataset.branch));
  segmented($("tree-kind"), "tree-kind", t.treeKinds, t.treeNames, kind);
  $("tree-text").textContent = t.treeText[kind];
  const branch = (node) => {
    const [name, text] = t.branches[node.id];
    const here = animalsOn(node.id);
    const count = countOn(node);
    return h("details", { open: opened.has(node.id), attrs: { "data-branch": node.id } },
      h("summary", {}, h("strong", { text: name }), h("span", { class: "note", text: ` ${fill(t.treeCount, { n: count })}` })),
      h("div", { class: "twig" }, h("p", { text }), here.length ? h("p", { class: "chips" }, ...here.map((a) => chip(a, lang))) : null, ...node.children.map(branch)));
  };
  box.replaceChildren(branch(TREES[kind]));
  $("tree-sources").replaceChildren(refs(["baron"], t));
  markToggles(state);
}
export const setBranches = (open) => { for (const d of $("branches").querySelectorAll("details")) d.open = open; };

// --- Texts ------------------------------------------------------------------------------------------------------
export function buildFacts(lang, t) {
  $("colour-list").replaceChildren(...t.colours.map((c) => h("li", {}, `${c.text} `, refs([c.src], t))));
  $("end-text").replaceChildren(...t.end.map((text) => h("p", { text })));
  $("end-known").replaceChildren(...t.endKnownList.map((text) => h("li", { text })));
  $("end-open").replaceChildren(...t.endOpenList.map((text) => h("li", { text })));
  $("end-sources").replaceChildren(refs(["chiarenza", "schoene", "sprain", "renne", "mexico", "iridium"], t));
  $("myth-cards").replaceChildren(...MYTHS.map((m) => h("article", { class: "card myth", attrs: { "data-myth": m.id } },
    h("h3", { text: m[lang].claim }), h("p", {}, h("span", { class: "badge", text: t.verdicts[m.verdict], attrs: { "data-verdict": m.verdict } })), h("p", { text: m[lang].text }), h("p", {}, refs(m.src, t)))));
}
/** How a row was checked: the ways its sources were read, or that a part rests on memory. */
export function readAs(animal, t) {
  if (animal.partlyMemory) return t.rowMemory;
  return ["full", "abstract", "excerpt", "memory"].filter((how) => animal.src.some((id) => getSource(id)?.how === how)).map((how) => t.howShort[how]).join(", ");
}
export function buildNames(lang, t) {
  const size = (a) => `${lengthRange(a.size, lang)}${{ height: ` (${t.ofHeight})`, wingspan: ` (${t.ofWings})` }[drawing(a.id).by] ?? ""}`;
  $("names-table").replaceChildren(h("thead", {}, h("tr", {}, ...t.namesCols.map((text) => h("th", { text, attrs: { scope: "col" } })))),
    h("tbody", {}, ...[...ANIMALS].sort(byName(lang)).map((a) => h("tr", { attrs: { "data-row": a.id } }, h("th", { text: nameOf(a, lang), attrs: { scope: "row" } }),
      ...[a[lang].say, a[lang].means, a.alive ? t.ageAlive : ageRange(a.age, lang), size(a), massRange(a.mass, lang, t), a.alive ? "–" : getPlace(a.place)[lang].name, t.skins[a.skin]].map((text) => h("td", { text })),
      h("td", {}, `${readAs(a, t)}. `, refs(a.src, t))))));
}

// --- Quiz, words and sources ------------------------------------------------------------------------------------
function questionNode(question, index, answers, lang, t) {
  const words = question[lang];
  const chosen = Object.hasOwn(answers, question.id) ? answers[question.id] : null;
  const box = h("fieldset", { class: "question", id: `quiz-${question.id}` }, h("legend", { text: `${index + 1}. ${words.q}` }));
  words.options.forEach((text, i) => box.append(h("label", { class: "option" }, h("input", { type: "radio", name: question.id, value: String(i), checked: chosen === i, id: `${question.id}-${i}` }), h("span", { text }))));
  if (chosen !== null) {
    const ok = chosen === question.answer;
    box.append(h("p", { class: `feedback ${ok ? "ok" : "bad"}` }, h("strong", { text: ok ? t.correct : t.wrong }), " ", ok ? "" : `${fill(t.answerWas, { answer: words.options[question.answer] })} `, words.explain), h("p", {}, refs([question.src], t)));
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
  $("source-list").replaceChildren(...SOURCES.map((s) => h("li", { id: `src-${s.id}`, tabIndex: -1 }, isSafeUrl(s.url) ? h("a", { href: s.url, text: s.title, attrs: { rel: "noopener noreferrer" } }) : h("span", { text: s.title }), `. ${s.publisher}. (${t.how[s.how]})`)));
}
