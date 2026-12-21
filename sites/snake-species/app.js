// The page: builds every section from the pure modules with DOM calls (never HTML strings with data),
// keeps the catalogue state (filters, comparison and the open species) in the URL hash and the quiz
// answers in localStorage.
import { drawSnake, VIEW } from "./art.js?v=79f08a5021";
import { ICON_VIEW, MOVE_SHAPES, MOVE_VIEW, PERSON, PERSON_VIEW, STATUS_ICONS } from "./diagrams.js?v=79f08a5021";
import { BITE_DO, BITE_DONT, FACTS, MOVES, MYTHS, RECORDS, SWEDISH_ROWS } from "./facts.js?v=79f08a5021";
import { formatDate, formatNumber } from "./format.js?v=79f08a5021";
import { searchGlossary } from "./glossary.js?v=79f08a5021";
import { UI, fill, pickUiLang } from "./i18n.js?v=79f08a5021";
import { MAX_COMPARE, MAX_QUERY, addToCompare, filterSpecies, neighbour, scaleBars, sortSpecies } from "./logic.js?v=79f08a5021";
import { QUESTIONS } from "./quiz.js?v=79f08a5021";
import { READ, SOURCES, getSource, isSafeUrl } from "./sources.js?v=79f08a5021";
import { FAMILIES, REGIONS, SPECIES, STATUSES, SWEDISH_IDS, UPDATED, getSpecies, nameOf } from "./species.js?v=79f08a5021";
import { KEYS, parseProgress, score, serialiseProgress } from "./storage.js?v=79f08a5021";
import { PARAMS, defaultState, formatHash, parseHash } from "./urlstate.js?v=79f08a5021";

const $ = (id) => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";

/** Builds an element: el("p", { class: "x" }, "text", child). */
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    if (key === "text") node.textContent = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children) if (child !== null && child !== undefined) node.append(child);
  return node;
}
/** Builds an svg from a list of [tag, attributes]. */
function svgFrom(shapes, attrs) {
  const root = document.createElementNS(SVG_NS, "svg");
  for (const [key, value] of Object.entries(attrs)) root.setAttribute(key, String(value));
  for (const [tag, props] of shapes) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(props)) node.setAttribute(key, String(value));
    root.append(node);
  }
  return root;
}

// ---- storage (all access wrapped: storage may be missing or full) ----
const store = {
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Nothing to do.
    }
  },
};

const app = {
  lang: pickUiLang(store.get(KEYS.lang), navigator.languages),
  state: defaultState(),
  answers: {},
  notices: [],
  confirming: false,
  opener: null,
};
const t = () => UI[app.lang];
const n = (v, d = 1) => formatNumber(v, app.lang, d);

function showNotice(text) {
  $("notice-text").textContent = text;
  $("notice").hidden = false;
}
function say(text) {
  $("status").textContent = "";
  window.setTimeout(() => ($("status").textContent = text), 30);
}

// ---- small shared pieces ----
const art = (species, decorative = false) =>
  svgFrom(drawSnake(species.art), {
    viewBox: `0 0 ${VIEW.width} ${VIEW.height}`,
    class: "snake",
    ...(decorative ? { "aria-hidden": "true" } : { role: "img", "aria-label": fill(t().artLabel, { name: nameOf(species, app.lang) }) }),
  });
/** Status as an icon with its own shape plus words; colour only repeats it. */
const statusBadge = (status, long = false) => [
  svgFrom(STATUS_ICONS[status], { viewBox: ICON_VIEW, class: `icon s-${status}`, "aria-hidden": "true" }),
  el("span", { text: (long ? t().statusName : t().statusShort)[status] }),
];
/** The name; scientific names are marked as Latin. */
const nameNode = (species) => (species[app.lang].name ? el("span", { text: species[app.lang].name }) : el("i", { lang: "la", text: species.sci }));
function typicalText({ length }) {
  const ui = t();
  return length.from === length.to ? fill(ui.cmOne, { n: n(length.to, 0) }) : fill(ui.cmRange, { from: n(length.from, 0), to: n(length.to, 0) });
}
const maxText = ({ length }) => fill(t().cmMax, { n: n(length.max, 0) });
const familyText = (family) => (t().familyName[family] === family ? family : `${t().familyName[family]} (${family})`);
const sourceLink = (id, text) => {
  const s = getSource(id);
  return s && isSafeUrl(s.url) ? el("a", { href: s.url, rel: "noopener noreferrer", text: text ?? `${s.title} (${s.publisher})` }) : el("span", { text: s?.title ?? id });
};
/** "Sources: A, B" as links to the source pages. */
function sourceLine(ids) {
  const nodes = [`${t().sources}: `];
  ids.forEach((id, i) => nodes.push(i ? "; " : "", sourceLink(id)));
  return nodes;
}

// ---- static text ----
function applyStaticText() {
  const ui = t();
  document.documentElement.lang = app.lang;
  document.title = ui.docTitle;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = ui[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", ui[node.dataset.i18nLabel]);
  for (const node of document.querySelectorAll("[data-i18n-placeholder]")) node.setAttribute("placeholder", ui[node.dataset.i18nPlaceholder]);
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === app.lang));
  $("lead").textContent = fill(ui.lead, { n: SPECIES.length });
  $("updated").textContent = fill(ui.updated, { date: formatDate(UPDATED, app.lang) });
  $("legend").replaceChildren(...STATUSES.map((s) => el("li", { class: "badge" }, ...statusBadge(s, true))));
}

// ---- filters ----
function fillSelect(select, options, value) {
  select.replaceChildren(...options.map(([v, label]) => el("option", { value: v, text: label })));
  select.value = String(value);
}
function renderFilterControls() {
  const ui = t();
  const s = app.state;
  fillSelect($("f-status"), [["all", ui.all], ...STATUSES.map((x) => [x, ui.statusShort[x]])], s.status);
  fillSelect($("f-region"), [["all", ui.all], ...REGIONS.map((x) => [x, ui.regionName[x]])], s.region);
  fillSelect($("f-family"), [["all", ui.all], ...FAMILIES.map((x) => [x, familyText(x)])], s.family);
  fillSelect($("f-sort"), ["name", "long", "short"].map((x) => [x, ui.sortName[x]]), s.sort);
  $("f-table").checked = s.view === "table";
  if ($("f-q").value !== s.q) $("f-q").value = s.q;
}
function readControls() {
  const pick = (key, id) => PARAMS[key].parse($(id).value) ?? PARAMS[key].initial;
  return {
    ...app.state,
    status: pick("status", "f-status"),
    region: pick("region", "f-region"),
    family: pick("family", "f-family"),
    sort: pick("sort", "f-sort"),
    view: $("f-table").checked ? "table" : "cards",
    // Typed text: control characters and angle brackets become spaces, so it is always safe for the hash.
    q: $("f-q").value.replace(/[\u0000-\u001f\u007f<>]/g, " ").slice(0, MAX_QUERY),
  };
}
function writeHash() {
  const hash = formatHash(app.state);
  // Default state and a plain link such as "#quiz": leave the link alone.
  if (!hash && parseHash(window.location.hash).plain) return;
  if (window.location.hash !== hash) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
}
function setFilters(next) {
  app.state = { ...next, s: app.state.s, c: app.state.c };
  writeHash();
  renderFilterControls();
  renderCatalogue();
}

// ---- catalogue ----
function card(species) {
  return el("li", { class: "card", "data-id": species.id, "data-status": species.status },
    art(species),
    el("div", { class: "card-body" },
      el("h3", {}, el("button", { type: "button", class: "card-open", "data-open": species.id }, nameNode(species))),
      species[app.lang].name ? el("p", { class: "sci", lang: "la", text: species.sci }) : null,
      el("p", { class: "badge" }, ...statusBadge(species.status)),
      el("p", { class: "card-meta", text: maxText(species) }),
      el("p", { class: "card-meta", text: species[app.lang].where })));
}
function tableRow(species) {
  const ui = t();
  return el("tr", { "data-id": species.id },
    el("th", { scope: "row" }, el("button", { type: "button", class: "linkish", "data-open": species.id }, nameNode(species))),
    el("td", {}, el("i", { lang: "la", text: species.sci })),
    el("td", { text: familyText(species.family) }),
    el("td", {}, el("span", { class: "badge" }, ...statusBadge(species.status))),
    el("td", { class: "num", text: maxText(species) }),
    el("td", { text: ui.reproName[species.repro] }));
}
function renderCatalogue() {
  const ui = t();
  const list = filterSpecies(app.state, app.lang);
  const table = app.state.view === "table";
  $("grid").hidden = table;
  $("table-box").hidden = !table;
  $("grid").replaceChildren(...(table ? [] : list.map(card)));
  $("table").replaceChildren(...(table
    ? [el("thead", {}, el("tr", {}, ...[ui.colName, ui.colSci, ui.colFamily, ui.status, ui.colLength, ui.colRepro].map((x) => el("th", { scope: "col", text: x })))), el("tbody", {}, ...list.map(tableRow))]
    : []));
  $("shown").textContent = list.length === 0 ? ui.none : list.length === 1 ? fill(ui.shownOne, { total: SPECIES.length }) : fill(ui.shown, { n: list.length, total: SPECIES.length });
}

// ---- detail dialog ----
function viewerIds() {
  const ids = filterSpecies(app.state, app.lang).map((x) => x.id);
  return ids.includes(app.state.s) ? ids : filterSpecies({ sort: app.state.sort }, app.lang).map((x) => x.id);
}
function factRows(species) {
  const ui = t();
  const text = species[app.lang];
  const iucn = species.iucn && fill(ui.iucnValue, { category: ui.iucnName[species.iucn.category], code: species.iucn.category, year: species.iucn.year });
  return [
    [ui.status, ui.statusName[species.status]],
    [ui.family, familyText(species.family)],
    [ui.lengthTypical, typicalText(species)],
    [ui.lengthMax, maxText(species)],
    [ui.where, text.where],
    [ui.habitat, text.habitat],
    [ui.diet, text.diet],
    [ui.repro, ui.reproName[species.repro]],
    [ui.activity, species.activity && ui.activityName[species.activity]],
    [ui.iucn, iucn],
  ];
}
function fillViewer(species) {
  const ui = t();
  const text = species[app.lang];
  const ids = viewerIds();
  $("v-title").replaceChildren(nameNode(species));
  $("v-sci").textContent = species.sci;
  $("v-sci").hidden = !text.name;
  $("v-art").replaceChildren(art(species));
  $("v-status").replaceChildren(...statusBadge(species.status, true));
  const warning = { dangerous: ui.biteWarning, venomous: ui.biteWarningVenomous }[species.status];
  $("v-warn").hidden = !warning;
  $("v-warn").replaceChildren(...(warning ? [`${warning} `, el("a", { href: "#bite", "data-close": true, text: ui.biteWarningLink })] : []));
  $("v-text").textContent = text.text;
  $("v-fact").textContent = text.fact;
  $("v-pos").textContent = fill(ui.position, { n: ids.indexOf(species.id) + 1, total: ids.length });
  const other = app.lang === "sv" ? species.en.name : (species.sv.name ?? ui.noSwedishName);
  const rows = [[ui.otherName, app.lang === "sv" && !species.sv.name ? `${other}. ${ui.noSwedishName}` : other], ...factRows(species)];
  $("v-facts").replaceChildren(...rows.filter(([, v]) => v).flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })]));
  $("v-src").replaceChildren(...species.src.map((id) => el("li", {}, sourceLink(id))));
  $("viewer").dataset.id = species.id;
}
function openViewer(id, { opener = null, focus = true } = {}) {
  const species = getSpecies(id);
  if (!species) return;
  const dialog = $("viewer");
  if (!dialog.open) {
    app.opener = opener ?? (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null);
    dialog.showModal();
  }
  app.state = { ...app.state, s: id };
  writeHash();
  fillViewer(species);
  dialog.scrollTop = 0;
  if (focus) $("v-close").focus();
}
function closeViewer({ restoreFocus = true } = {}) {
  const dialog = $("viewer");
  const id = dialog.dataset.id;
  if (dialog.open) dialog.close();
  app.state = { ...app.state, s: "" };
  writeHash();
  // Focus goes back to where it came from, or to the species' card.
  const back = app.opener?.isConnected ? app.opener : document.querySelector(`#species [data-open="${id}"]`);
  app.opener = null;
  if (restoreFocus) back?.focus();
}
function stepViewer(step) {
  const next = neighbour(viewerIds(), app.state.s, step);
  if (next) openViewer(next, { focus: false });
}

// ---- compare ----
const compareIds = () => (app.state.c ? app.state.c.split(",") : []);
function setCompare(ids) {
  app.state = { ...app.state, c: ids.join(",") };
  writeHash();
  renderCompare();
}
function renderCompare() {
  const ui = t();
  const ids = compareIds();
  const options = sortSpecies(SPECIES, "name", app.lang).map((x) => [x.id, nameOf(x, app.lang)]);
  const controls = $("compare-controls");
  if (controls.children.length !== MAX_COMPARE) {
    controls.replaceChildren(...Array.from({ length: MAX_COMPARE }, (_, i) => el("div", { class: "field" }, el("label", { for: `c-${i}` }), el("select", { id: `c-${i}`, "data-slot": i }))));
  }
  for (let i = 0; i < MAX_COMPARE; i++) {
    controls.children[i].querySelector("label").textContent = fill(ui.compareSlot, { n: i + 1 });
    fillSelect($(`c-${i}`), [["", ui.compareNone], ...options.filter(([id]) => id === ids[i] || !ids.includes(id))], ids[i] ?? "");
  }
  const list = ids.map(getSpecies).filter(Boolean);
  if (list.length < 2) {
    $("compare-result").replaceChildren(el("p", { class: "note", text: ui.compareEmpty }));
    return;
  }
  const scale = scaleBars(list);
  const W = 1000;
  // The bars stretch to the full width; the person keeps its proportions and gets its width in per cent.
  const strip = (shapes) => svgFrom(shapes, { viewBox: `0 0 ${W} 40`, class: "bar", preserveAspectRatio: "none", "aria-hidden": "true" });
  const row = (label, picture, extra = {}) => el("div", { class: "bar-row", ...extra }, el("p", { class: "bar-label" }, ...[label].flat()), el("div", { class: "bar-box" }, ...picture));
  const grid = Array.from({ length: scale.metres + 1 }, (_, i) => ["path", { d: `M${Math.min(W - 1, Math.max(1, (i / scale.metres) * W))} 0 V40`, class: "grid-line" }]);
  const person = svgFrom(PERSON, { viewBox: PERSON_VIEW, class: "person", "aria-hidden": "true" });
  person.style.setProperty("inline-size", `${scale.person * 100}%`);
  const bars = el("div", { class: "bars" },
    row(ui.comparePerson, [strip(grid), person], { "data-share": scale.person.toFixed(4) }),
    ...scale.bars.map((bar, i) => row([nameNode(list[i]), `: ${typicalText(list[i])}, ${maxText(list[i])}`], [strip([
      ...grid,
      ["rect", { x: 0, y: 11, width: Math.max(4, bar.max * W), height: 18, class: "bar-max" }],
      ["rect", { x: 0, y: 11, width: Math.max(4, bar.typical * W), height: 18, class: "bar-typical" }],
    ])], { "data-bar": bar.id, "data-share": bar.max.toFixed(4) })),
    el("p", { class: "note", text: fill(ui.compareScale, { n: scale.metres }) }));
  const rows = list.map(factRows);
  const table = el("table", { class: "table compare-table" },
    el("thead", {}, el("tr", {}, el("td"), ...list.map((x) => el("th", { scope: "col" }, art(x, true), el("button", { type: "button", class: "linkish", "data-open": x.id }, nameNode(x)))))),
    el("tbody", {}, ...rows[0].map(([label], i) =>
      rows.some((r) => r[i][1]) ? el("tr", {}, el("th", { scope: "row", text: label }), ...rows.map((r, k) => (i === 0 ? el("td", {}, el("span", { class: "badge" }, ...statusBadge(list[k].status, true))) : el("td", { text: r[i][1] || "–" })))) : null)));
  $("compare-result").replaceChildren(bars, el("div", { class: "table-box", role: "region", tabindex: "0", "aria-label": ui.compareTable }, table));
}

// ---- Sweden and first aid ----
function renderSweden() {
  const ui = t();
  const three = SWEDISH_IDS.map(getSpecies);
  $("trio").replaceChildren(...three.map((x) =>
    el("li", { class: "card", "data-id": x.id }, art(x),
      el("div", { class: "card-body" },
        el("h3", {}, nameNode(x)),
        el("p", { class: "sci", lang: "la", text: x.sci }),
        el("p", { class: "badge" }, ...statusBadge(x.status)),
        el("button", { type: "button", class: "btn small", "data-open": x.id, text: fill(ui.open, { name: app.lang === "sv" ? nameOf(x, "sv").toLocaleLowerCase("sv") : nameOf(x, "en") }) })))));
  $("sweden-table").replaceChildren(
    el("thead", {}, el("tr", {}, el("th", { scope: "col", text: ui.swedenFeature }), ...three.map((x) => el("th", { scope: "col", text: nameOf(x, app.lang) })))),
    el("tbody", {}, ...SWEDISH_ROWS.map((r) => el("tr", {}, el("th", { scope: "row", text: r[app.lang][0] }), ...r[app.lang].slice(1).map((cell) => el("td", { text: cell }))))));
  $("sweden-src").replaceChildren(...sourceLine(["nvv-orm", "sfs", "gov-2026", "ne-huggorm", "ne-snok", "ne-hasselsnok", "tv4-orm", "nylander"]));
}
function renderBite() {
  const items = (list) => list.map((x) => el("li", { "data-step": x.id, text: x[app.lang] }));
  $("bite-do").replaceChildren(...items(BITE_DO));
  $("bite-dont").replaceChildren(...items(BITE_DONT));
  const ids = [...new Set([...BITE_DO, ...BITE_DONT].flatMap((x) => x.src)), "gic", "krisinfo", "birkun", "mittendorf", "lervik"];
  $("bite-src").replaceChildren(...sourceLine(ids));
}

// ---- facts and myths ----
function factCard(item, picture = null) {
  const text = item[app.lang];
  return el("article", { class: "card-plain", "data-fact": item.id }, picture, el("h4", { text: text.title }), el("p", { text: text.text }), el("p", { class: "src-list" }, ...sourceLine(item.src)));
}
function renderFacts() {
  const ui = t();
  $("fact-list").replaceChildren(...FACTS.map((x) => factCard(x)));
  $("move-list").replaceChildren(...MOVES.map((x) => factCard(x, svgFrom(MOVE_SHAPES[x.id], { viewBox: MOVE_VIEW, class: "move", role: "img", "aria-label": fill(ui.moveLabel, { name: x[app.lang].title }) }))));
  $("records").replaceChildren(...RECORDS.flatMap((r) => [
    el("dt", { text: r[app.lang].label }),
    el("dd", { "data-record": r.id }, el("button", { type: "button", class: "linkish", "data-open": r.species }, nameNode(getSpecies(r.species))), el("p", {}, `${r[app.lang].text} `, ...r.src.flatMap((id, i) => [i ? ", " : "(", sourceLink(id, getSource(id).publisher)]), ")")),
  ]));
  const open = new Set([...document.querySelectorAll("#myth-list details[open]")].map((x) => x.dataset.myth));
  $("myth-list").replaceChildren(...MYTHS.map((x) =>
    el("details", { class: "fold", "data-myth": x.id, open: open.has(x.id) },
      el("summary", {}, el("strong", { text: `${ui.myth}: ` }), x[app.lang].title),
      el("p", { text: x[app.lang].text }), el("p", { class: "src-list" }, ...sourceLine(x.src)))));
}

// ---- quiz ----
function saveAnswers() {
  if (!store.set(KEYS.quiz, serialiseProgress(app.answers)) && !app.notices.includes("unavailable")) {
    app.notices.push("unavailable");
    showNotice(t().storageUnavailable);
  }
}
function questionNode(question, qi) {
  const ui = t();
  const text = question[app.lang];
  const chosen = Object.hasOwn(app.answers, question.id) ? app.answers[question.id] : null;
  const fs = el("fieldset", { class: "question", id: `quiz-${question.id}` }, el("legend", { text: `${qi + 1}. ${text.q}` }));
  text.options.forEach((option, i) => {
    const id = `${question.id}-${i}`;
    fs.append(el("div", { class: "option" }, el("input", { type: "radio", name: question.id, id, value: String(i), checked: chosen === i }), el("label", { for: id, text: option })));
  });
  if (chosen !== null) {
    const ok = chosen === question.answer;
    fs.append(el("p", { class: `feedback ${ok ? "ok" : "bad"}` },
      el("strong", { text: ok ? ui.correct : ui.wrong }), " ",
      ok ? "" : `${fill(ui.answerWas, { answer: text.options[question.answer] })} `,
      text.explain, " ",
      el("a", { href: question.link, text: ui.readMore })));
  }
  return fs;
}
function renderQuiz() {
  $("quiz-score").textContent = fill(t().quizScore, score(app.answers));
  $("quiz-list").replaceChildren(...QUESTIONS.map(questionNode));
  $("quiz-confirm").hidden = !app.confirming;
}

// ---- glossary, sources ----
function renderGlossary() {
  const ui = t();
  const found = searchGlossary($("g-q").value);
  $("glossary-count").textContent = found.length ? fill(ui.glossaryCount, { n: found.length }) : ui.glossaryNone;
  const other = app.lang === "sv" ? "en" : "sv";
  const sorted = [...found].sort((a, b) => a[app.lang].term.localeCompare(b[app.lang].term, app.lang));
  $("glossary-list").replaceChildren(
    ...sorted.flatMap((term) => [
      el("dt", { id: `g-${term.id}` }, el("span", { text: term[app.lang].term }), el("span", { class: "other", lang: other, text: ` (${term[other].term})` })),
      el("dd", { text: term[app.lang].def }),
    ]),
  );
}
function renderSources() {
  const ui = t();
  const inSpecies = new Set(SPECIES.flatMap((x) => x.src));
  const inPage = new Set([...FACTS, ...MOVES, ...MYTHS, ...RECORDS, ...BITE_DO, ...BITE_DONT].flatMap((x) => x.src));
  const item = (s) => el("li", { id: `src-${s.id}` }, sourceLink(s.id, s.title), `. ${s.publisher}${s.year ? `, ${s.year}` : ""}.${READ.includes(s.id) ? ` (${ui.sourceRead})` : ""}`);
  $("source-list").replaceChildren(...SOURCES.filter((s) => inPage.has(s.id) || !inSpecies.has(s.id)).map(item));
  $("source-list-species").replaceChildren(...SOURCES.filter((s) => !inPage.has(s.id) && inSpecies.has(s.id)).map(item));
}

function renderAll() {
  applyStaticText();
  renderFilterControls();
  renderCatalogue();
  renderCompare();
  renderSweden();
  renderBite();
  renderFacts();
  renderQuiz();
  renderGlossary();
  renderSources();
  const dialog = $("viewer");
  if (dialog.open && getSpecies(dialog.dataset.id)) fillViewer(getSpecies(dialog.dataset.id));
}

// ---- hash ----
/** Applies the hash; returns true when it held state (not a plain "#section" link). */
function applyHash() {
  const { state, invalid, plain } = parseHash(window.location.hash);
  if (plain) return false;
  app.state = state;
  if (invalid.length) showNotice(fill(t().hashIgnored, { keys: invalid.join(", ") }));
  return true;
}
function syncViewerToState() {
  if (app.state.s) openViewer(app.state.s);
  else if ($("viewer").open) closeViewer();
}

// ---- events ----
function bindViewer() {
  const dialog = $("viewer");
  $("v-close").addEventListener("click", () => closeViewer());
  $("v-prev").addEventListener("click", () => stepViewer(-1));
  $("v-next").addEventListener("click", () => stepViewer(1));
  $("v-compare").addEventListener("click", () => {
    const species = getSpecies(app.state.s);
    if (!species) return;
    setCompare(addToCompare(compareIds(), species.id));
    say(fill(t().addedCompare, { name: nameOf(species, app.lang) }));
    showNotice(fill(t().addedCompare, { name: nameOf(species, app.lang) }));
  });
  // Esc: the dialog's own cancel is replaced so the hash and focus are handled in one place.
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeViewer();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      stepViewer(event.key === "ArrowLeft" ? -1 : 1);
    } else if (event.key === "Tab") {
      // Keep focus inside the dialog.
      const items = [...dialog.querySelectorAll("button, a[href]")].filter((x) => x.offsetParent !== null);
      const edge = event.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0]).focus();
      }
    }
  });
  dialog.addEventListener("click", (event) => {
    // The first-aid link closes the dialog and goes to the section.
    if (event.target.closest("[data-close]")) {
      event.preventDefault();
      closeViewer({ restoreFocus: false });
      $("bite").scrollIntoView();
      $("bite-title").setAttribute("tabindex", "-1");
      $("bite-title").focus({ preventScroll: true });
      return;
    }
    // A click on the backdrop (outside the dialog's box) closes it.
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeViewer();
  });
}
function bindQuiz() {
  $("quiz-list").addEventListener("change", (event) => {
    const input = event.target;
    const index = QUESTIONS.findIndex((q) => q.id === input.name);
    if (input.type !== "radio" || index < 0) return;
    const question = QUESTIONS[index];
    app.answers = { ...app.answers, [question.id]: Number(input.value) };
    saveAnswers();
    $("quiz-score").textContent = fill(t().quizScore, score(app.answers));
    $(`quiz-${question.id}`).replaceWith(questionNode(question, index));
    $(`${question.id}-${input.value}`)?.focus();
  });
  const confirm = (on) => {
    app.confirming = on;
    $("quiz-confirm").hidden = !on;
    $(on ? "quiz-no" : "quiz-clear").focus();
  };
  $("quiz-clear").addEventListener("click", () => confirm(true));
  $("quiz-no").addEventListener("click", () => confirm(false));
  $("quiz-yes").addEventListener("click", () => {
    app.answers = {};
    store.remove(KEYS.quiz);
    confirm(false);
    renderQuiz();
    say(t().cleared);
  });
}
function bind() {
  for (const button of document.querySelectorAll("[data-ui-lang]")) {
    button.addEventListener("click", () => {
      app.lang = button.dataset.uiLang === "sv" ? "sv" : "en";
      store.set(KEYS.lang, app.lang);
      renderAll();
    });
  }
  $("notice-close").addEventListener("click", () => ($("notice").hidden = true));
  $("filters").addEventListener("submit", (event) => event.preventDefault());
  for (const id of ["f-status", "f-region", "f-family", "f-sort", "f-table"]) $(id).addEventListener("change", () => setFilters(readControls()));
  $("f-q").addEventListener("input", () => setFilters(readControls()));
  $("reset").addEventListener("click", () => setFilters({ ...defaultState(), view: app.state.view }));
  $("compare-controls").addEventListener("change", (event) => {
    const slot = Number(event.target.dataset.slot);
    const ids = Array.from({ length: MAX_COMPARE }, (_, i) => $(`c-${i}`).value).filter((id) => getSpecies(id));
    setCompare([...new Set(ids)]);
    $(`c-${slot}`)?.focus();
  });
  // Any button with data-open (cards, table, records, ...) opens the details.
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-open]");
    if (button && !button.closest("dialog")) openViewer(button.dataset.open, { opener: button });
  });
  // Links to a species inside the page open it without resetting the filters and the comparison.
  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#s="]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    openViewer(link.getAttribute("href").slice(3), { opener: link });
  });
  $("g-q").addEventListener("input", renderGlossary);
  bindViewer();
  bindQuiz();
  window.addEventListener("hashchange", () => {
    if (!applyHash()) return;
    renderFilterControls();
    renderCatalogue();
    renderCompare();
    syncViewerToState();
  });
}

function start() {
  const saved = store.get(KEYS.quiz);
  const progress = parseProgress(saved);
  app.answers = progress.answers;
  if (progress.status === "corrupt") {
    store.set(KEYS.backup, String(saved).slice(0, 20000));
    store.remove(KEYS.quiz);
    app.notices.push("corrupt");
  }
  applyHash();
  renderAll();
  if (app.notices.includes("corrupt")) showNotice(t().storageCorrupt);
  bind();
  writeHash();
  // The sections were empty when the browser first looked for a plain "#section" link.
  const target = /^#[a-z-]+$/.test(window.location.hash) ? $(window.location.hash.slice(1)) : null;
  target?.scrollIntoView();
  if (app.state.s) openViewer(app.state.s);
  document.documentElement.dataset.ready = "true";
}

start();
