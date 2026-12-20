// The page: builds every section from the pure modules with DOM calls (never HTML strings with data),
// keeps the gallery state (filters and the open image) in the URL hash and quiz answers in localStorage.
import { IMAGES, TYPES, UPDATED, largeFile, thumbFile } from "./images.js?v=3a2698969e";
import { formatDate, formatNumber } from "./format.js?v=3a2698969e";
import { GLOSSARY, searchGlossary } from "./glossary.js?v=3a2698969e";
import { UI, fill, pickUiLang } from "./i18n.js?v=3a2698969e";
import { MAX_QUERY, USED_INSTRUMENTS, YEARS, byYear, filterImages, neighbour } from "./logic.js?v=3a2698969e";
import { QUESTIONS } from "./quiz.js?v=3a2698969e";
import { SOURCES, isSafeUrl } from "./sources.js?v=3a2698969e";
import { KEYS, parseProgress, score, serialiseProgress } from "./storage.js?v=3a2698969e";
import { PARAMS, defaultState, formatHash, parseHash } from "./urlstate.js?v=3a2698969e";
import { bandOf, dustTransmission, redshifted, sliderToMicrons } from "./physics.js?v=3a2698969e";

const $ = (id) => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";
const BY_ID = new Map(IMAGES.map((x) => [x.id, x]));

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
function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "text") node.textContent = value;
    else node.setAttribute(key, String(value));
  }
  for (const child of children) if (child) node.append(child);
  return node;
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

// ---- notices ----
function showNotice(text) {
  $("notice-text").textContent = text;
  $("notice").hidden = false;
}
function say(text) {
  $("status").textContent = "";
  window.setTimeout(() => ($("status").textContent = text), 30);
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
  $("updated").textContent = fill(ui.updated, { date: formatDate(UPDATED, app.lang) });
}

function renderFacts() {
  const ui = t();
  const rows = [["factLaunch", "factsheet"], ["factOrbit", "orbit"], ["factMirror", "mirrors"], ["factRange", "factsheet"], ["factShield", "factsheet"]];
  $("facts").replaceChildren(...rows.map(([key, src]) => el("li", {}, `${ui[key]} `, el("a", { href: `#src-${src}`, class: "src-link", "data-src": src, text: `(${ui.sourceLink})` }))));
}

// ---- filters ----
function fillSelect(select, options, value) {
  select.replaceChildren(...options.map(([v, label]) => el("option", { value: v, text: label })));
  select.value = String(value);
}
function renderFilterControls() {
  const ui = t();
  const s = app.state;
  fillSelect($("f-type"), [["all", ui.all], ...TYPES.map((c) => [c, ui.typeName[c]])], s.type);
  fillSelect($("f-ins"), [["all", ui.all], ...USED_INSTRUMENTS.map((i) => [i, i])], s.ins);
  fillSelect($("f-y"), [["0", ui.allYears], ...YEARS.map((y) => [String(y), String(y)])], s.y);
  fillSelect($("f-sort"), [["desc", ui.sortDesc], ["asc", ui.sortAsc]], s.sort);
  if ($("f-q").value !== s.q) $("f-q").value = s.q;
}

function readControls() {
  const next = { ...app.state };
  next.type = PARAMS.type.parse($("f-type").value) ?? "all";
  next.ins = PARAMS.ins.parse($("f-ins").value) ?? "all";
  next.y = $("f-y").value === "0" ? 0 : (PARAMS.y.parse($("f-y").value) ?? 0);
  next.sort = PARAMS.sort.parse($("f-sort").value) ?? "desc";
  // Typed text: control characters and angle brackets become spaces, so it is always safe for the hash.
  next.q = $("f-q").value.replace(/[\u0000-\u001f\u007f<>]/g, " ").slice(0, MAX_QUERY);
  return next;
}

function writeHash() {
  const hash = formatHash(app.state);
  // Default state and a plain link such as "#quiz": leave the link alone.
  if (!hash && parseHash(window.location.hash).plain) return;
  if (window.location.hash !== hash) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
}

function setFilters(next) {
  app.state = { ...next, img: app.state.img };
  writeHash();
  renderFilterControls();
  renderGrid();
}

// ---- gallery ----
function distanceText(image) {
  if (!image.dist) return null;
  const [value, unit] = image.dist;
  return unit === "Gly" ? fill(t().distGly, { n: n(value, 1) }) : fill(t().distLy, { n: n(value, 0) });
}

function card(image) {
  const ui = t();
  const text = image[app.lang];
  const [w, h] = image.thumb;
  return el("li", { class: "card", "data-id": image.id, "data-type": image.type },
    el("button", { type: "button", class: "card-open", "data-open": image.id, "aria-label": fill(ui.openImage, { title: text.title }) },
      el("img", { src: thumbFile(image.id), width: w, height: h, alt: "", loading: "lazy", decoding: "async" })),
    el("div", { class: "card-body" },
      el("h3", { text: text.title }),
      el("p", { class: "card-meta" }, el("time", { datetime: image.date, text: formatDate(image.date, app.lang) }), ` · ${ui.typeName[image.type]} · ${image.instruments.join(" + ")}`),
      el("p", { class: "card-caption", text: text.caption }),
      el("p", { class: "credit" }, `${ui.credit}: `, el("a", { href: image.url, rel: "noopener noreferrer", class: "credit-link", text: image.credit }))));
}

function renderGrid() {
  const ui = t();
  const list = filterImages(app.state);
  $("grid").replaceChildren(...list.map(card));
  $("shown").textContent = list.length === 0 ? ui.none : list.length === 1 ? fill(ui.shownOne, { total: IMAGES.length }) : fill(ui.shown, { n: list.length, total: IMAGES.length });
}

// ---- viewer ----
function viewerIds() {
  const ids = filterImages(app.state).map((x) => x.id);
  return ids.includes(app.state.img) ? ids : filterImages({ sort: app.state.sort }).map((x) => x.id);
}

function fillViewer(image) {
  const ui = t();
  const text = image[app.lang];
  const ids = viewerIds();
  const [w, h] = image.large;
  const img = $("v-img");
  img.width = w;
  img.height = h;
  img.src = largeFile(image.id);
  img.alt = `${text.title}. ${text.caption}`;
  $("v-title").textContent = text.title;
  $("v-text").textContent = text.text;
  $("v-pos").textContent = fill(ui.position, { n: ids.indexOf(image.id) + 1, total: ids.length });
  $("v-credit").replaceChildren(`${ui.credit}: `, el("a", { href: image.url, rel: "noopener noreferrer", text: image.credit }), " · CC BY 4.0");
  const dl = $("v-facts");
  const rows = [
    [ui.released, formatDate(image.date, app.lang)],
    [ui.type, ui.typeName[image.type]],
    [ui.instruments, image.instruments.join(", ")],
    [ui.distance, distanceText(image)],
    [ui.esaTitle, image.esaTitle],
    [ui.imageId, image.id],
  ];
  dl.replaceChildren(...rows.filter(([, v]) => v).flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })]));
  $("v-link").href = image.url;
  $("viewer").dataset.id = image.id;
}

function openViewer(id, { opener = null, focus = true } = {}) {
  const image = BY_ID.get(id);
  if (!image) return;
  const dialog = $("viewer");
  if (!dialog.open) {
    app.opener = opener ?? (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null);
    dialog.showModal();
  }
  app.state = { ...app.state, img: id };
  writeHash();
  fillViewer(image);
  if (focus) $("v-close").focus();
}

function closeViewer() {
  const dialog = $("viewer");
  const id = dialog.dataset.id;
  if (dialog.open) dialog.close();
  app.state = { ...app.state, img: "" };
  writeHash();
  // Focus goes back to where it came from, or to the image's card.
  const back = app.opener?.isConnected ? app.opener : document.querySelector(`#grid [data-open="${id}"]`);
  app.opener = null;
  back?.focus();
}

function stepViewer(step) {
  const next = neighbour(viewerIds(), app.state.img, step);
  if (next) openViewer(next, { focus: false });
}

// ---- infrared ----
const LOG = (v) => Math.log10(v);
function spectrumSvg() {
  const ui = t();
  const W = 640;
  const H = 210;
  const pad = 24;
  const lo = 0.3;
  const hi = 30;
  const x = (w) => pad + ((LOG(w) - LOG(lo)) / (LOG(hi) - LOG(lo))) * (W - 2 * pad);
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": ui.spectrumLabel, class: "spectrum" });
  const grad = svg("linearGradient", { id: "rainbow", x1: "0", x2: "1", y1: "0", y2: "0" });
  ["#7b2cbf", "#3a6df0", "#22c55e", "#facc15", "#f97316", "#dc2626"].forEach((c, i, a) => grad.append(svg("stop", { offset: i / (a.length - 1), "stop-color": c })));
  root.append(svg("defs", {}, grad));
  // Bands of light.
  root.append(svg("rect", { x: x(0.4), y: 20, width: x(0.7) - x(0.4), height: 34, fill: "url(#rainbow)" }));
  root.append(svg("rect", { x: x(0.7), y: 20, width: x(5) - x(0.7), height: 34, class: "band-near" }));
  root.append(svg("rect", { x: x(5), y: 20, width: x(28) - x(5), height: 34, class: "band-mid" }));
  root.append(svg("text", { x: x(0.53), y: 72, class: "lbl", "text-anchor": "middle", text: ui.specVisible }));
  root.append(svg("text", { x: x(1.9), y: 42, class: "lbl on-band", "text-anchor": "middle", text: ui.specNear }));
  root.append(svg("text", { x: x(12), y: 42, class: "lbl on-band", "text-anchor": "middle", text: ui.specMid }));
  // Webb and its instruments.
  root.append(svg("rect", { x: x(0.6), y: 92, width: x(28) - x(0.6), height: 22, rx: 4, class: "bar-webb" }));
  root.append(svg("text", { x: x(4), y: 108, class: "lbl on-bar", "text-anchor": "middle", text: ui.specWebb }));
  root.append(svg("rect", { x: x(0.6), y: 122, width: x(5) - x(0.6), height: 22, rx: 4, class: "bar-near" }));
  root.append(svg("text", { x: x(1.75), y: 138, class: "lbl on-bar", "text-anchor": "middle", text: ui.specNearIns }));
  root.append(svg("rect", { x: x(5), y: 152, width: x(28) - x(5), height: 22, rx: 4, class: "bar-miri" }));
  root.append(svg("text", { x: x(12), y: 168, class: "lbl on-bar", "text-anchor": "middle", text: ui.specMiri }));
  // Axis.
  root.append(svg("line", { x1: pad, x2: W - pad, y1: 186, y2: 186, class: "axis-line" }));
  for (const w of [0.3, 0.5, 1, 2, 5, 10, 20, 30]) {
    root.append(svg("line", { x1: x(w), x2: x(w), y1: 182, y2: 190, class: "axis-line" }));
    root.append(svg("text", { x: x(w), y: 204, class: "axis", "text-anchor": "middle", text: `${n(w, 1)}` }));
  }
  root.append(svg("text", { x: W - pad, y: 14, class: "axis", "text-anchor": "end", text: "µm" }));
  return root;
}

// Fixed positions for the illustrated stars (no randomness, so the picture is the same every time).
const STARS = [[60, 40, 2], [300, 30, 1.5], [330, 150, 2], [30, 160, 1.5], [270, 90, 1.2], [90, 110, 1.2], [200, 170, 1.4]];
const HIDDEN = [[150, 80, 6], [195, 105, 5], [170, 120, 4], [130, 112, 3.5]];
function renderDust() {
  const ui = t();
  const v = Number($("dust-w").value);
  const w = sliderToMicrons(v);
  const p = dustTransmission(w);
  const band = ui[bandOf(w)];
  const wText = n(w, w < 1 ? 2 : 1);
  $("dust-out").textContent = fill(ui.dustValue, { n: wText, band });
  $("dust-w").setAttribute("aria-valuetext", fill(ui.dustValue, { n: wText, band }));
  const pic = svg("svg", { viewBox: "0 0 360 200", role: "img", "aria-label": fill(ui.dustLabel, { n: wText, p: Math.round(p * 100) }), class: "dust-svg" });
  pic.append(svg("rect", { x: 0, y: 0, width: 360, height: 200, class: "sky" }));
  for (const [cx, cy, r] of STARS) pic.append(svg("circle", { cx, cy, r, class: "bg-star" }));
  const hidden = svg("g", { opacity: p.toFixed(3) });
  for (const [cx, cy, r] of HIDDEN) hidden.append(svg("circle", { cx, cy, r, class: "young-star" }));
  pic.append(hidden);
  pic.append(svg("path", { d: "M70 120 C60 60 120 30 175 45 C240 25 300 70 285 120 C300 165 220 185 170 170 C110 185 65 165 70 120 Z", class: "cloud", opacity: (0.95 * (1 - p) + 0.05).toFixed(3) }));
  $("dust-pic").replaceChildren(pic);
}

function renderRedshift() {
  const ui = t();
  const z = Number($("z-in").value);
  const w = redshifted(0.656, z);
  const band = ui[bandOf(w)];
  const text = fill(ui.redshiftResult, { z: n(z, 1), w: n(w, 2), band });
  $("z-out").textContent = text;
  $("z-in").setAttribute("aria-valuetext", text);
  const W = 360;
  const lo = 0.3;
  const hi = 30;
  const x = (v) => 10 + ((LOG(v) - LOG(lo)) / (LOG(hi) - LOG(lo))) * (W - 20);
  const pic = svg("svg", { viewBox: `0 0 ${W} 70`, class: "z-svg", "aria-hidden": "true", focusable: "false" });
  pic.append(svg("rect", { x: x(0.4), y: 10, width: x(0.7) - x(0.4), height: 24, class: "band-vis" }));
  pic.append(svg("rect", { x: x(0.7), y: 10, width: x(5) - x(0.7), height: 24, class: "band-near" }));
  pic.append(svg("rect", { x: x(5), y: 10, width: x(28) - x(5), height: 24, class: "band-mid" }));
  pic.append(svg("line", { x1: x(0.656), x2: x(0.656), y1: 4, y2: 40, class: "mark-rest" }));
  pic.append(svg("line", { x1: x(w), x2: x(w), y1: 4, y2: 40, class: "mark-obs" }));
  for (const v of [0.5, 1, 2, 5, 10]) pic.append(svg("text", { x: x(v), y: 58, class: "axis", "text-anchor": "middle", text: n(v, 1) }));
  $("z-pic").replaceChildren(pic);
}

// ---- colours ----
function renderColours() {
  const ui = t();
  const root = svg("svg", { viewBox: "0 0 640 250", role: "img", "aria-label": ui.coloursLabel, class: "colour-svg" });
  const rows = [["colShort", "blue", 20], ["colMid", "green", 95], ["colLong", "red", 170]];
  // The same scene; each filter sees a different part of it brighter.
  const blobs = { blue: [[40, 30, 12], [20, 18, 5]], green: [[30, 32, 18], [50, 15, 6]], red: [[30, 35, 22], [52, 42, 9]] };
  for (const [key, colour, y] of rows) {
    const frame = svg("g", { transform: `translate(20 ${y})` }, svg("rect", { width: 70, height: 60, class: "frame" }));
    for (const [cx, cy, r] of blobs[colour]) frame.append(svg("circle", { cx, cy, r, class: "grey" }));
    root.append(frame);
    root.append(svg("text", { x: 100, y: y + 26, class: "lbl", text: ui[key] }));
    root.append(svg("text", { x: 100, y: y + 46, class: "axis", text: ui.colFrame }));
    root.append(svg("path", { d: `M300 ${y + 30} h40`, class: "arrow" }));
    const tinted = svg("g", { transform: `translate(350 ${y})` }, svg("rect", { width: 70, height: 60, class: "frame" }));
    for (const [cx, cy, r] of blobs[colour]) tinted.append(svg("circle", { cx, cy, r, class: `tint-${colour}` }));
    root.append(tinted);
    root.append(svg("path", { d: `M425 ${y + 30} L480 125`, class: "arrow" }));
  }
  const result = svg("g", { transform: "translate(490 80)" }, svg("rect", { width: 120, height: 100, class: "frame" }));
  const mix = svg("g", { class: "mix", transform: "translate(25 20) scale(1.2)" });
  for (const colour of ["blue", "green", "red"]) for (const [cx, cy, r] of blobs[colour]) mix.append(svg("circle", { cx, cy, r, class: `tint-${colour}` }));
  result.append(mix);
  root.append(result);
  root.append(svg("text", { x: 550, y: 200, class: "lbl", "text-anchor": "middle", text: ui.colResult }));
  $("colour-diagram").replaceChildren(root);
  $("examples").replaceChildren(
    ...[["exampleUranus", "weic2310a"], ["exampleIndi", "weic2421a"]].map(([key, id]) =>
      el("li", {}, `${ui[key]} `, el("button", { type: "button", class: "btn small", "data-open": id, text: `${ui.seeImage}: ${BY_ID.get(id)[app.lang].title}` }))),
  );
}

// ---- timeline ----
function renderTimeline() {
  const ui = t();
  $("years").replaceChildren(
    ...byYear().map(({ year, images }) =>
      el("li", { class: "year", "data-year": year },
        el("h3", {}, String(year), el("span", { class: "count", text: ` · ${fill(ui.timelineCount, { n: images.length })}` })),
        el("ul", { class: "releases" },
          ...images.map((x) =>
            el("li", {},
              el("time", { datetime: x.date, text: formatDate(x.date, app.lang) }),
              el("button", { type: "button", class: "linkish", "data-open": x.id, text: x[app.lang].title })))))),
  );
}

// ---- quiz ----
function saveAnswers() {
  if (!store.set(KEYS.quiz, serialiseProgress(app.answers)) && !app.notices.includes("unavailable")) {
    app.notices.push("unavailable");
    showNotice(t().storageUnavailable);
  }
}
function renderQuiz() {
  const ui = t();
  $("quiz-score").textContent = fill(ui.quizScore, score(app.answers));
  $("quiz-list").replaceChildren(
    ...QUESTIONS.map((question, qi) => {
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
    }),
  );
  $("quiz-confirm").hidden = !app.confirming;
}

// ---- glossary, sources ----
function renderGlossary() {
  const ui = t();
  const found = searchGlossary($("g-q").value);
  $("glossary-count").textContent = found.length ? fill(ui.glossaryCount, { n: found.length }) : ui.glossaryNone;
  const other = app.lang === "sv" ? "en" : "sv";
  $("glossary-list").replaceChildren(
    ...found.flatMap((term) => [
      el("dt", { id: `g-${term.id}` }, el("span", { text: term[app.lang].term }), el("span", { class: "other", lang: other, text: ` (${term[other].term})` })),
      el("dd", { text: term[app.lang].def }),
    ]),
  );
}
function renderSources() {
  $("source-list").replaceChildren(
    ...SOURCES.map((s) =>
      el("li", { id: `src-${s.id}`, tabindex: "-1" },
        isSafeUrl(s.url) ? el("a", { href: s.url, rel: "noopener noreferrer", text: s.title }) : el("span", { text: s.title }),
        `. ${s.publisher}.`)),
  );
}

function renderAll() {
  applyStaticText();
  renderFacts();
  renderFilterControls();
  renderGrid();
  renderDust();
  renderRedshift();
  $("spectrum").replaceChildren(spectrumSvg());
  renderColours();
  renderTimeline();
  renderQuiz();
  renderGlossary();
  renderSources();
  const dialog = $("viewer");
  if (dialog.open && BY_ID.has(dialog.dataset.id)) fillViewer(BY_ID.get(dialog.dataset.id));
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
  const dialog = $("viewer");
  if (app.state.img) openViewer(app.state.img);
  else if (dialog.open) closeViewer();
}

// ---- events ----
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
  for (const id of ["f-type", "f-ins", "f-y", "f-sort"]) $(id).addEventListener("change", () => setFilters(readControls()));
  $("f-q").addEventListener("input", () => setFilters(readControls()));
  $("reset").addEventListener("click", () => setFilters(defaultState()));
  // Any button with data-open (cards, timeline, examples) opens the viewer.
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-open]");
    if (!button || button.closest("dialog")) return;
    openViewer(button.dataset.open, { opener: button });
  });
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-src]");
    if (!link) return;
    event.preventDefault();
    const target = $(`src-${link.dataset.src}`);
    target?.scrollIntoView({ block: "center" });
    target?.focus({ preventScroll: true });
  });
  $("v-close").addEventListener("click", closeViewer);
  $("v-prev").addEventListener("click", () => stepViewer(-1));
  $("v-next").addEventListener("click", () => stepViewer(1));
  const dialog = $("viewer");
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
      // Keep focus inside the viewer.
      const items = [...dialog.querySelectorAll("button, a[href]")].filter((x) => x.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  // A click on the backdrop (outside the dialog's box) closes it.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeViewer();
    }
  });
  $("dust-w").addEventListener("input", renderDust);
  $("z-in").addEventListener("input", renderRedshift);
  $("quiz-list").addEventListener("change", (event) => {
    const input = event.target;
    if (input.type !== "radio") return;
    const question = QUESTIONS.find((q) => q.id === input.name);
    if (!question) return;
    app.answers = { ...app.answers, [question.id]: Number(input.value) };
    saveAnswers();
    renderQuiz();
    $(`${question.id}-${input.value}`)?.focus();
  });
  $("quiz-clear").addEventListener("click", () => {
    app.confirming = true;
    $("quiz-confirm").hidden = false;
    $("quiz-no").focus();
  });
  $("quiz-no").addEventListener("click", () => {
    app.confirming = false;
    $("quiz-confirm").hidden = true;
    $("quiz-clear").focus();
  });
  $("quiz-yes").addEventListener("click", () => {
    app.confirming = false;
    app.answers = {};
    store.remove(KEYS.quiz);
    renderQuiz();
    $("quiz-clear").focus();
    say(t().cleared);
  });
  $("g-q").addEventListener("input", renderGlossary);
  window.addEventListener("hashchange", () => {
    if (applyHash()) {
      renderFilterControls();
      renderGrid();
      syncViewerToState();
    }
  });
}

function start() {
  const stored = store.get(KEYS.quiz);
  const progress = parseProgress(stored);
  app.answers = progress.answers;
  if (progress.status === "corrupt") {

    store.set(KEYS.backup, String(stored).slice(0, 20000));
    store.remove(KEYS.quiz);
    app.notices.push("corrupt");
  }
  applyHash();
  renderAll();
  if (app.notices.includes("corrupt")) showNotice(t().storageCorrupt);
  bind();
  writeHash();
  if (app.state.img) openViewer(app.state.img);
  document.documentElement.dataset.ready = "true";
}

start();
