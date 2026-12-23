// Everything on the page below the timeline: the day and the pitch, the scenes, the mass
// extinctions, the dinosaurs, the tree, the dating tools, the game, the quiz, the glossary and
// the sources. All ages come from data/index.js through facts.js and format.js.
import { DINOSAURS, ENTRIES, EXTINCTIONS, LEAVES, SCENES, TREE_NODES, dayLength, getDinosaur, getEntry, sceneAt } from "./data/index.js?v=f7e941184f";
import { unitPath, unitsOf } from "./data/units.js?v=f7e941184f";
import { CHECKS, NOTE_SOURCES, SOURCES, getSource } from "./sources.js?v=f7e941184f";
import { ISOTOPES, SLIDER_MAX, ageFromShare, getIsotope, shareLeft, sliderAtYears, usefulness, yearsAtSlider } from "./dating.js?v=f7e941184f";
import { $, figure, h, icon, s } from "./dom.js?v=f7e941184f";
import { EARTH_AGE, expand } from "./facts.js?v=f7e941184f";
import { age, ageRange, ago, clock, duration, length, mass, num, range, significant } from "./format.js?v=f7e941184f";
import { CARDS, ROUNDS_MAX, check, deal, move } from "./game.js?v=f7e941184f";
import { GLOSSARY } from "./glossary.js?v=f7e941184f";
import { fill } from "./i18n.js?v=f7e941184f";
import { nearest, sharedAncestor, pathUp } from "./logic.js?v=f7e941184f";
import { MYTHS } from "./myths.js?v=f7e941184f";
import { QUIZ, quizScore } from "./quiz.js?v=f7e941184f";
import { DAY_SECONDS, PITCH_METRES, clockParts, metresLeft, position, secondOfDay, secondsLeft, timeAt, timeOfSecond } from "./time.js?v=f7e941184f";
import { silhouette } from "./silhouettes.js?v=f7e941184f";
import { CATEGORY_ICONS } from "./timeline.js?v=f7e941184f";

const MILESTONES = ["earth", "dresser", "goe", "leca", "snowball-1", "ediacara", "cambrian-explosion", "spores", "tiktaalik", "ext-permian", "first-dinosaurs", "birds", "ext-cretaceous", "human-chimp", "sapiens", "sweden-ice-leaves", "farming"].map(getEntry);
const PERSON = 1.8; // metres
const PLAY_SECONDS = 48; // real seconds for the whole day

export function createSections(app) {
  const st = () => app.state; // read afresh each time: a link can replace the whole state

  // ---- One day, and the pitch --------------------------------------------------------------------
  let second = DAY_SECONDS;
  const clockEls = {};
  const onRing = (sec, r) => { const a = (sec / DAY_SECONDS) * 2 * Math.PI; return [100 + r * Math.sin(a), 100 - r * Math.cos(a)]; };
  function ring(from, to, inner, outer) {
    const big = to - from > DAY_SECONDS / 2 ? 1 : 0;
    const p = (pair) => pair.map((v) => v.toFixed(2)).join(" ");
    return `M${p(onRing(from, outer))}A${outer} ${outer} 0 ${big} 1 ${p(onRing(to, outer))}L${p(onRing(to, inner))}A${inner} ${inner} 0 ${big} 0 ${p(onRing(from, inner))}Z`;
  }
  function setupDay() {
    const t = app.t();
    const { lang } = app;
    $("day-lead").textContent = fill(t.dayLead, { age: age(EARTH_AGE, lang), second: age(significant(EARTH_AGE / DAY_SECONDS, 2), lang) });
    $("pitch-lead").textContent = fill(t.pitchLead, { length: length(PITCH_METRES, lang), metre: age(EARTH_AGE / PITCH_METRES, lang) });
    clockEls.hand = s("line", { class: "hand", x1: 100, y1: 100, x2: 100, y2: 28 });
    clockEls.svg = s("svg", { viewBox: "0 0 200 200", role: "img", class: "clock" },
      ...unitsOf("eon").map((eon) => s("path", { d: ring(secondOfDay(eon.from, EARTH_AGE), Math.min(secondOfDay(eon.to, EARTH_AGE), DAY_SECONDS - 0.1), 78, 96), fill: eon.colour, class: "eon" })),
      ...Array.from({ length: 24 }, (_, i) => { const [x1, y1] = onRing(i * 3600, 76); const [x2, y2] = onRing(i * 3600, i % 6 ? 72 : 68); return s("line", { x1, y1, x2, y2, class: "hour" }); }),
      ...MILESTONES.map((entry) => { const [cx, cy] = onRing(secondOfDay(entry.ma, EARTH_AGE), 87); return s("circle", { cx, cy, r: 2.4, class: "dot" }); }),
      clockEls.hand, s("circle", { cx: 100, cy: 100, r: 4, class: "hub" }),
      ...[0, 6, 12, 18].map((hour) => { const [x, y] = onRing(hour * 3600, 58); return s("text", { x, y: y + 4, "text-anchor": "middle" }, String(hour || 24)); }));
    $("clock-box").replaceChildren(clockEls.svg, h("ul", { class: "eons" }, ...unitsOf("eon").map((eon) => { const swatch = h("span", { class: "swatch" }); swatch.style.setProperty("--unit", eon.colour); return h("li", {}, swatch, eon[lang]); })));
    const marker = s("g", { class: "runner" }, s("line", { x1: 0, x2: 0, y1: 2, y2: 66 }), s("path", { d: "M-5 -1h10l-5 7z" }));
    clockEls.runner = marker;
    clockEls.pitch = s("svg", { viewBox: "-6 -3 117 74", role: "img", class: "pitch" },
      s("rect", { x: 0, y: 0, width: 105, height: 68, class: "grass" }),
      s("path", { class: "chalk", d: "M52.5 0V68M0 13.8H16.5V54.2H0M105 13.8H88.5V54.2H105M0 24.8H5.5V43.2H0M105 24.8H99.5V43.2H105M43.35 34a9.15 9.15 0 1 0 18.3 0a9.15 9.15 0 1 0 -18.3 0" }),
      ...MILESTONES.map((entry, i) => s("circle", { cx: PITCH_METRES - metresLeft(entry.ma, EARTH_AGE), cy: 10 + (i % 6) * 9.6, r: 1.3, class: "dot" })), marker);
    $("pitch-box").replaceChildren(clockEls.pitch);
    $("day-rows").replaceChildren(...MILESTONES.map((entry) => h("tr", {},
      h("td", {}, h("button", { type: "button", class: "linkish", text: entry[lang].title, attrs: { "data-entry": entry.id } })),
      h("td", { text: clock(clockParts(secondOfDay(entry.ma, EARTH_AGE))) }), h("td", { text: duration(secondsLeft(entry.ma, EARTH_AGE), lang) }), h("td", { text: length(metresLeft(entry.ma, EARTH_AGE), lang) }))));
  }
  function drawDay() {
    const t = app.t();
    const { lang } = app;
    const ma = timeOfSecond(second, EARTH_AGE);
    const time = clock(clockParts(second));
    const latest = [...MILESTONES].reverse().find((entry) => entry.ma >= ma - 1e-9);
    const [x, y] = onRing(second, 74);
    clockEls.hand.setAttribute("x2", x.toFixed(2));
    clockEls.hand.setAttribute("y2", y.toFixed(2));
    clockEls.svg.setAttribute("aria-label", fill(t.clockLabel, { clock: time }));
    clockEls.runner.setAttribute("transform", `translate(${(PITCH_METRES - metresLeft(ma, EARTH_AGE)).toFixed(2)} 0)`);
    clockEls.pitch.setAttribute("aria-label", fill(t.pitchLabel, { left: length(metresLeft(ma, EARTH_AGE), lang) }));
    $("day-now").textContent = fill(t.dayNow, { clock: time, time: ago(ma, lang) });
    $("day-last").textContent = latest ? fill(t.dayLast, { title: latest[lang].title }) : t.dayNothing;
    $("day-slider").value = String(Math.round(second));
    $("day-slider").setAttribute("aria-valuetext", `${time}, ${ago(ma, lang)}`);
    $("day-play").textContent = playing ? t.dayPause : t.dayPlay;
    $("day").dataset.playing = String(playing);
  }
  let playing = false;
  let frame = 0;
  let before = 0;
  let wait = 0;
  function stopDay() { playing = false; window.cancelAnimationFrame(frame); drawDay(); }
  function tickDay(now) {
    if (!playing) return;
    const passed = Math.min(0.25, before ? (now - before) / 1000 : 0);
    before = now;
    if (app.calm()) { // no gliding: one jump of half an hour each second
      wait += passed;
      if (wait >= 1) { wait = 0; second = Math.min(DAY_SECONDS, second + 1800); drawDay(); }
    } else { second = Math.min(DAY_SECONDS, second + (passed * DAY_SECONDS) / PLAY_SECONDS); drawDay(); }
    if (second >= DAY_SECONDS) stopDay(); else frame = window.requestAnimationFrame(tickDay);
  }
  $("day-play").addEventListener("click", () => {
    if (playing) { stopDay(); return; }
    if (second >= DAY_SECONDS) second = 0;
    playing = true;
    before = 0;
    wait = 0;
    drawDay();
    frame = window.requestAnimationFrame(tickDay);
  });
  $("day-slider").addEventListener("input", (event) => { second = Number(event.target.value); if (playing) stopDay(); else drawDay(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && playing) stopDay(); });

  // ---- What lived then? --------------------------------------------------------------------------
  const SKY = { ember: "#5b1f18", haze: "#b98a5a", blue: "#8ec5e8", ice: "#cfe3ee", humid: "#a9d2c4", dust: "#e6c58f" };
  const LAND = { rock: "#8b6f5c", ice: "#eef6fa", moss: "#8d9a5b", forest: "#4f7d45", dry: "#c59a62", grass: "#a9a350", tundra: "#b8b48c" };
  // How wide each figure is drawn in the 400 × 200 picture. Only for looks; not to scale.
  const WIDTHS = { volcano: 130, meteor: 60, stromatolite: 90, bacterium: 34, seaweed: 34, amoeba: 34, iceberg: 110, dickinsonia: 46, frond: 24, jelly: 34, anomalocaris: 74, trilobite: 40, sponge: 28, lancelet: 34, orthocone: 90, seascorpion: 60, cooksonia: 34, tiktaalik: 84, treefern: 52, shark: 62, placoderm: 80, griffenfly: 60, scaletree: 62, arthropleura: 84, lizard: 58, dimetrodon: 104, conifer: 56, runner: 54, prosauropod: 104, turtle: 34, brachiosaur: 116, stegosaur: 84, pterosaur: 70, cycad: 44, theropod: 118, ceratops: 84, flower: 26, pakicetus: 74, snake: 88, palm: 62, horse: 56, hominin: 30, elephant: 92, acacia: 84, mammoth: 104, deer: 56, human: 26, hen: 26 };
  function drawScene(scene) {
    const { lang } = app;
    const shore = scene.sea ? 118 : 150; // where the land ends
    const picture = s("svg", { viewBox: "0 0 400 200", role: "img", preserveAspectRatio: "xMidYMid slice" }, s("rect", { width: 400, height: 200, fill: SKY[scene.sky] }), s("circle", { cx: 342, cy: 34, r: 15, fill: scene.sky === "ember" ? "#f2b27a" : "#fff6d8" }));
    const water = scene.sky === "ember" ? "#27506a" : scene.sky === "ice" ? "#5f9cb8" : "#2f7fa6";
    if (scene.sea) {
      picture.append(s("path", { d: "M0 104C60 92 130 96 190 108S330 122 400 114V200H0Z", fill: LAND[scene.land] }),
        s("path", { d: "M0 126C80 120 170 124 250 130S360 134 400 130V200H0Z", fill: water }), s("path", { d: "M0 184C90 176 190 190 270 182S370 180 400 186V200H0Z", fill: "#c9b07c" }));
    } else {
      picture.append(s("path", { d: "M0 128C50 110 110 118 170 124S310 104 400 122V200H0Z", fill: LAND[scene.land], opacity: 0.55 }), s("path", { d: "M0 146C80 138 170 150 250 142S360 140 400 148V200H0Z", fill: LAND[scene.land] }));
    }
    const counts = { sky: 0, land: 0, sea: 0, floor: 0 };
    const totals = { sky: 0, land: 0, sea: 0, floor: 0 };
    for (const [, , , layer] of scene.cast) totals[layer] += 1;
    // The back row first: on land the first figures of the cast stand in front.
    for (const [shape, , , layer] of [...scene.cast].reverse()) {
      const i = totals[layer] - 1 - counts[layer];
      counts[layer] += 1;
      const w = WIDTHS[shape] ?? 60;
      const height = (silhouette(shape).height / silhouette(shape).width) * w;
      const slot = 400 / totals[layer];
      const x = Math.min(396 - w, Math.max(4, slot * (i + 0.5) - w / 2 + (layer === "sea" ? 14 : 0)));
      const y = { sky: 22 + height + i * 14, land: scene.sea ? shore + (i % 2) * 4 : 186 - (i % 2) * 14, sea: Math.min(180, 150 + height / 2 + (i % 2) * 12), floor: 190 }[layer];
      picture.append(figure(shape, x, y, w, { class: `shape on-${layer}` }));
    }
    const names = scene.cast.map(([, sv, en]) => (lang === "sv" ? sv : en));
    const list = new Intl.ListFormat(lang === "sv" ? "sv-SE" : "en-GB").format(names);
    picture.setAttribute("aria-label", fill(app.t().sceneLabel, { title: scene[lang].title, cast: list }));
    $("scene").replaceChildren(picture);
    $("cast").replaceChildren(...scene.cast.map(([shape], i) => h("li", {}, icon(shape), names[i])));
  }
  const chip = (entry) => h("button", { type: "button", class: "btn chip", text: `${entry[app.lang].title}`, attrs: { "data-entry": entry.id } }, h("small", { text: ago(entry.ma, app.lang) }));
  let sceneKey = "";
  function drawThen() {
    const t = app.t();
    const { lang } = app;
    const ma = st().then;
    const scene = sceneAt(ma);
    const p = position(ma, "readable");
    $("then-slider").value = String(Math.round(p * 1000));
    const units = unitPath(ma).map((unit) => unit[lang]).join(" › ");
    $("then-time").textContent = `${ago(ma, lang)}${units ? ` · ${units}` : ""}`;
    $("then-slider").setAttribute("aria-valuetext", `${ago(ma, lang)}. ${scene[lang].title}`);
    $("then-prev").disabled = scene === SCENES[0];
    $("then-next").disabled = scene === SCENES[SCENES.length - 1];
    const percent = (v, l) => num(v, l, v < 1 ? 2 : 0);
    const about = (pair, write) => (pair.includes(null) ? range(pair, write, lang) : `${t.about} ${range(pair, write, lang)}`);
    const hours = dayLength(ma);
    const f = t.then;
    const w = scene[lang];
    $("then-facts").replaceChildren(
      app.fact(f.span, ageRange(scene.from, scene.to, lang)), app.fact(f.life, w.life), app.fact(f.climate, w.climate), app.fact(f.continents, w.continents),
      app.fact(f.oxygen, !scene.o2 ? t.unknown : scene.o2[1] === 0 ? t.oxygenNone : fill(t.oxygenText, { value: about(scene.o2, percent) })),
      app.fact(f.co2, scene.co2 ? fill(t.co2Text, { value: about(scene.co2, num) }) : t.unknown),
      app.fact(f.air, w.air), app.fact(f.day, hours === null ? t.dayUnknown : fill(t.dayText, { value: num(Math.round(hours * 4) / 4, lang, 1) })));
    if (sceneKey !== scene.id + lang) {
      sceneKey = scene.id + lang;
      $("scene-title").textContent = w.title;
      drawScene(scene);
      $("then-sources").replaceChildren(...cites(scene.sources));
    }
    $("near").replaceChildren(...nearest(ENTRIES, (e) => Math.abs(position(e.ma, "readable") - p), 3).map(chip));
    const living = DINOSAURS.filter((d) => d.from >= ma && d.to <= ma);
    $("then-dinos").replaceChildren(...living.map((d) => h("button", { type: "button", class: "btn chip", attrs: { "data-dino": d.id } }, icon(d.shape), d.name)));
    if (!living.length) $("then-dinos").append(h("p", { text: t.dinosNone }));
  }
  /** Short references: [name (year)] with links down to the list of sources. */
  function cites(ids) {
    const t = app.t();
    const out = [`${t.detail.sources}: `];
    ids.forEach((id, i) => { const source = getSource(id); out.push(i ? ", " : "", h("a", { href: `#src-${id}`, text: id === "memory" ? t.checkShort.memory : [source.by, source.year].filter(Boolean).join(" "), attrs: { "data-source": id } })); });
    return [...out, "."];
  }
  $("then-slider").addEventListener("input", (event) => { st().then = significant(timeAt(Number(event.target.value) / 1000, "readable"), 4); drawThen(); app.changed(); });
  const stepScene = (by) => { const next = SCENES[SCENES.indexOf(sceneAt(st().then)) + by]; if (!next) return; st().then = next.at; drawThen(); app.changed(); app.say(`${next[app.lang].title}. ${ago(next.at, app.lang)}.`); };
  $("then-prev").addEventListener("click", () => stepScene(-1));
  $("then-next").addEventListener("click", () => stepScene(1));

  // ---- Mass extinctions --------------------------------------------------------------------------
  function setupExtinctions() {
    const t = app.t();
    const { lang } = app;
    $("ext-list").replaceChildren(...EXTINCTIONS.map((x) => {
      const bar = h("div", { class: "loss", attrs: { "aria-hidden": "true" } }, h("div", { class: "loss-sure" }), h("div", { class: "loss-maybe" }));
      bar.firstChild.style.setProperty("width", `${x.lossFrom}%`);
      bar.lastChild.style.setProperty("width", `${x.lossTo - x.lossFrom}%`);
      return h("li", { class: "ext-card" }, h("h3", {}, h("button", { type: "button", class: "linkish", text: x.entry[lang].title, attrs: { "data-entry": x.id } })), h("p", { class: "ext-when", text: ago(x.entry.ma, lang) }),
        h("p", {}, h("strong", { text: fill(t.lossShort, { loss: `${num(x.lossFrom, lang)}–${num(x.lossTo, lang)}` }) }), ` ${t.thLoss.toLowerCase()}`), bar, h("p", { text: x[lang].cause }), h("p", { class: "note", text: x[lang].note }));
    }));
    const now = getEntry("today-loss");
    $("ext-now").textContent = now[lang].text;
    $("ext-now-open").textContent = now[lang].title;
    $("ext-now-open").dataset.entry = now.id;
  }

  // ---- Dinosaurs ---------------------------------------------------------------------------------
  const metres = (pair) => range(pair, (v, l) => `${num(v, l, 2)} m`, app.lang);
  const long = (d) => d.length[1];
  const sorted = [...DINOSAURS].sort((a, b) => (a.name < b.name ? -1 : 1));
  function setupDinos() {
    const t = app.t();
    const { lang } = app;
    const options = () => sorted.map((d) => h("option", { value: d.id, text: d.name }));
    $("dino").replaceChildren(...options());
    $("dino2").replaceChildren(h("option", { value: "", text: t.dinoNobody }), ...options());
    $("dino-caption").textContent = fill(t.dinoCaption, { n: DINOSAURS.length });
    $("dino-head").replaceChildren(...[t.thName, t.dino.time, t.dino.length, t.dino.mass, t.dino.place, t.dino.diet, t.dino.feathers].map((text) => h("th", { text, attrs: { scope: "col" } })));
    $("dino-rows").replaceChildren(...[...DINOSAURS].sort((a, b) => b.from - a.from || b.to - a.to).map((d) => h("tr", {},
      h("td", {}, h("button", { type: "button", class: "linkish", text: d.name, attrs: { "data-dino": d.id } })), h("td", { text: ageRange(d.from, d.to, lang) }), h("td", { text: metres(d.length) }), h("td", { text: range(d.mass, mass, lang) }),
      h("td", { text: d[lang].place }), h("td", { text: t.diets[d.diet] }), h("td", { text: t.feathers[d.feathers].split(",")[0] }))));
    $("myths").replaceChildren(...MYTHS.map((m) => h("details", { class: "myth", id: m.id }, h("summary", { text: m[lang][0] }), h("p", {}, h("strong", { text: `${m.holds ? t.mythTrue : t.mythFalse}. ` }), expand(m[lang][1], lang)), h("p", { class: "cites" }, ...cites(m.sources)))));
  }
  function drawDinos() {
    const t = app.t();
    const { lang } = app;
    const d = getDinosaur(st().dino);
    const other = st().dino2 ? getDinosaur(st().dino2) : null;
    $("dino").value = d.id;
    $("dino2").value = other?.id ?? "";
    for (const option of $("dino2").options) option.disabled = option.value === d.id;
    const cast = [{ shape: "human", width: (PERSON * silhouette("human").width) / silhouette("human").height, cls: "person" }, ...[d, other].filter(Boolean).map((x, i) => ({ shape: x.shape, width: long(x), cls: i ? "dino-b" : "dino-a", name: x.name }))]
      .map((c) => ({ ...c, height: (c.width * silhouette(c.shape).height) / silhouette(c.shape).width }));
    const widest = cast.reduce((sum, c) => sum + c.width, 0);
    const gap = widest * 0.03;
    const pad = widest * 0.02;
    const tall = Math.max(...cast.map((c) => c.height));
    const w = widest + gap * (cast.length - 1) + pad * 2;
    const step = [0.1, 0.5, 1, 5, 10].find((m) => w / m <= 12) ?? 10;
    const unit = w / 400;
    const svg = s("svg", { viewBox: `0 0 ${w.toFixed(3)} ${(tall + pad + unit * 34).toFixed(3)}`, role: "img", preserveAspectRatio: "xMidYMax", "aria-label": fill(t.dinoFigure, { name: d.name, length: metres(d.length), other: other ? fill(t.dinoFigureOther, { name: other.name, length: metres(other.length) }) : "" }) });
    const ground = tall + pad;
    for (let m = 0; m * step <= w; m += 1) if (m % 2 === 0) svg.append(s("rect", { x: m * step, y: ground, width: Math.min(step, w - m * step), height: unit * 5, class: "ruler" }));
    svg.append(s("rect", { x: 0, y: ground, width: w, height: unit * 1.2, class: "ground" }));
    let x = pad;
    for (const c of cast) {
      svg.append(figure(c.shape, x, ground, c.width, { class: `shape ${c.cls}` }));
      x += c.width + gap;
    }
    $("dino-stage").replaceChildren(svg, h("p", { class: "ruler-text" }, h("span", { class: "ruler-mark", attrs: { "aria-hidden": "true" } }), `= ${length(step, lang)}`, ...cast.slice(1).map((c) => h("span", { class: `key ${c.cls}` }, icon(c.shape), ` ${c.name}`))));
    $("dino-note").textContent = d[lang].note;
    const people = d.mass.map((kg) => significant(kg / 70, 2));
    $("dino-facts").replaceChildren(app.fact(t.dino.time, ageRange(d.from, d.to, lang)), app.fact(t.dino.length, metres(d.length)), app.fact(t.dino.mass, range(d.mass, mass, lang)),
      ...(d.mass[0] >= 140 ? [app.fact(t.dino.times, fill(t.dino.timesText, { n: range(people, (v, l) => num(v, l), lang) }))] : []),
      app.fact(t.dino.place, d[lang].place), app.fact(t.dino.diet, t.diets[d.diet]), app.fact(t.dino.feathers, t.feathers[d.feathers]));
    $("dino-sources").replaceChildren(...cites(d.sources));
  }
  function pickDino(id) { if (st().dino2 === id) st().dino2 = null; st().dino = id; drawDinos(); app.changed(); }
  $("dino").addEventListener("change", (event) => pickDino(event.target.value));
  $("dino2").addEventListener("change", (event) => { st().dino2 = event.target.value || null; drawDinos(); app.changed(); });
  const stepDino = (by) => { pickDino(sorted[(sorted.findIndex((d) => d.id === st().dino) + by + sorted.length) % sorted.length].id); app.say(getDinosaur(st().dino).name); };
  $("dino-prev").addEventListener("click", () => stepDino(-1));
  $("dino-next").addEventListener("click", () => stepDino(1));
  document.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-dino]");
    if (button) { pickDino(button.dataset.dino); $("dino-core").scrollIntoView({ block: "nearest" }); $("dino").focus({ preventScroll: true }); }
    const link = event.target.closest?.("[data-source]");
    if (link) { const target = $(`src-${link.dataset.source}`); target?.closest("details")?.setAttribute("open", ""); }
  });

  // ---- The tree ----------------------------------------------------------------------------------
  const ROW = 46;
  let next = 1; // which of the two choices the next press on the tree replaces
  function setupTree() {
    const t = app.t();
    const { lang } = app;
    for (const id of ["leaf-a", "leaf-b"]) $(id).replaceChildren(...LEAVES.map((leaf) => h("option", { value: leaf.id, text: leaf[lang] })));
    $("tree-rows").replaceChildren(...[...TREE_NODES].sort((a, b) => b.ma - a.ma).map((node) => h("tr", {}, h("td", { text: node[lang] }), h("td", { text: ago(node.ma, lang) }), h("td", { text: ageRange(node.older, node.younger, lang) }), h("td", {}, app.badge(node.certainty)))));
  }
  function drawTree() {
    const t = app.t();
    const { lang } = app;
    const [a, b] = st().pair.map((id) => LEAVES.find((leaf) => leaf.id === id));
    const shared = sharedAncestor(a.id, b.id, TREE_NODES, LEAVES);
    $("leaf-a").value = a.id;
    $("leaf-b").value = b.id;
    const answer = shared ? fill(t.treeAnswer, { a: a[lang], b: b[lang].toLowerCase(), time: age(shared.ma, lang) }) : t.treeSame;
    $("tree-answer").textContent = answer;
    $("tree-more").replaceChildren(...(shared ? [`${fill(t.treeLimits, { range: ageRange(shared.older, shared.younger, lang) })} ${fill(t.treeGroup, { group: shared[lang] })} `, app.badge(shared.certainty), " ", ...cites(shared.sources)] : [""]));
    // The drawing: time runs to the right, one row for each living thing.
    const W = 200;
    const x = (ma) => 8 + position(ma, "readable") * (W - 12);
    const rowOf = new Map(LEAVES.map((leaf, i) => [leaf.id, (i + 0.5) * ROW]));
    const children = new Map(TREE_NODES.map((node) => [node.id, [...TREE_NODES, ...LEAVES].filter((n) => n.parent === node.id)]));
    const yOf = (n) => { if (rowOf.has(n.id)) return rowOf.get(n.id); const ys = children.get(n.id).map(yOf); const y = (Math.min(...ys) + Math.max(...ys)) / 2; rowOf.set(n.id, y); return y; };
    yOf(TREE_NODES[0]);
    const on = new Set();
    if (shared) for (const leaf of [a, b]) for (const id of pathUp(leaf.id, TREE_NODES, LEAVES)) { if (id === shared.id) break; on.add(id); }
    const lines = [];
    for (const n of [...TREE_NODES.slice(1), ...LEAVES]) {
      const parent = TREE_NODES.find((p) => p.id === n.parent);
      const end = rowOf.has(n.id) && !children.has(n.id) ? W : x(n.ma);
      lines.push(s("path", { d: `M${x(parent.ma).toFixed(1)} ${rowOf.get(parent.id)}V${rowOf.get(n.id)}H${end.toFixed(1)}`, class: on.has(n.id) ? "branch on" : "branch" }));
    }
    lines.sort((p, q) => p.classList.contains("on") - q.classList.contains("on"));
    const height = LEAVES.length * ROW;
    const svg = s("svg", { viewBox: `0 0 ${W} ${height}`, role: "img", preserveAspectRatio: "none", "aria-label": fill(t.treeFigure, { n: LEAVES.length, answer }) }, ...lines,
      // A point is a line without length and with round ends, so that it stays round when the drawing is stretched.
      ...TREE_NODES.map((node) => s("path", { d: `M${x(node.ma).toFixed(1)} ${rowOf.get(node.id)}h0.001`, class: node === shared ? "node on" : "node" })));
    const focused = document.activeElement?.dataset?.leaf;
    $("tree-box").replaceChildren(svg, h("div", { class: "leaves" }, ...LEAVES.map((leaf) => h("button", { type: "button", class: "leaf", attrs: { "data-leaf": leaf.id, "aria-pressed": String(leaf === a || leaf === b), "aria-label": fill(t.treePick, { name: leaf[lang] }), title: leaf.latin } }, icon(leaf.shape), h("span", { text: leaf[lang] })))));
    if (focused) document.querySelector(`[data-leaf="${focused}"]`)?.focus({ preventScroll: true });
  }
  const setPair = (pair) => { st().pair = pair; drawTree(); app.changed(); };
  $("leaf-a").addEventListener("change", (event) => setPair([event.target.value, st().pair[1]]));
  $("leaf-b").addEventListener("change", (event) => setPair([st().pair[0], event.target.value]));
  $("tree-box").addEventListener("click", (event) => {
    const id = event.target.closest("[data-leaf]")?.dataset.leaf;
    if (!id || st().pair.includes(id)) return;
    const pair = [...st().pair];
    pair[next] = id;
    next = 1 - next;
    setPair(pair);
  });

  // ---- Dating ------------------------------------------------------------------------------------
  const TREX_YEARS = getEntry("trex-time").ma * 1e6;
  const PRESETS = { mammoth: ["c14", getEntry("sweden-mammoth").ma * 1e6], rex: ["u238", TREX_YEARS], earth: ["u238", EARTH_AGE * 1e6] };
  const EARTH_ATOMS = 1e50; // roughly, from memory
  const share = (value) => { const p = value * 100; return p < 0.001 ? (app.lang === "sv" ? "mindre än 0,001 %" : "less than 0.001%") : `${num(significant(p, 4), app.lang, 4)}${app.lang === "sv" ? " " : ""}%`; };
  const years = (value) => age(value / 1e6, app.lang);
  function setupDating() {
    const t = app.t();
    const { lang } = app;
    $("isotope").replaceChildren(...ISOTOPES.map((x) => h("option", { value: x.id, text: t.isotopes[x.id] })));
    const c14 = getIsotope("c14").halfLife;
    $("c14-text").textContent = fill(t.c14Text, { age: years(TREX_YEARS), halves: num(significant(TREX_YEARS / c14, 3), lang), gone: years(significant(Math.log2(EARTH_ATOMS) * c14, 2)) });
    const [upper, lower] = [getEntry("trex-time").younger, getEntry("trex-time").older].map((ma) => age(ma, lang));
    const strata = [["#c9b98f", 30], ["#8f8a83", 16, fill(t.layersUpper, { age: upper })], ["#b98f63", 54, t.layersFossil], ["#8f8a83", 16, fill(t.layersLower, { age: lower })], ["#94785c", 34, t.layersRule]];
    const svg = s("svg", { viewBox: "0 0 260 150", role: "img", "aria-label": fill(t.layersLabel, { upper, lower }) });
    let y = 0;
    for (const [colour, height, text] of strata) {
      svg.append(s("rect", { x: 0, y, width: 260, height, fill: colour }));
      if (text) svg.append(s("text", { x: 10, y: y + (height > 40 ? 16 : height / 2 + 4) }, text));
      y += height;
    }
    svg.append(figure("theropod", 150, 97, 90, { class: "shape bone" }));
    $("layers").replaceChildren(svg);
    $("share-out").textContent = "";
  }
  function drawDating() {
    const t = app.t();
    const { lang } = app;
    const x = getIsotope(st().isotope);
    const value = st().years;
    const left = shareLeft(value, x.halfLife);
    $("isotope").value = x.id;
    $("half-slider").value = String(sliderAtYears(value));
    $("half-slider").setAttribute("aria-valuetext", years(value));
    $("half-age").textContent = years(value);
    const use = usefulness(value, x);
    $("half-facts").replaceChildren(app.fact(t.halfLife, `${x.parent} → ${x.daughter}: ${years(x.halfLife)}`), app.fact(t.halfCount, num(significant(value / x.halfLife, 3), lang, 5)), app.fact(t.halfLeft, share(left)),
      app.fact(t.halfFor, `${years(x.useful[0])} – ${years(x.useful[1])}`));
    $("half-verdict").textContent = { young: t.halfYoung, ok: t.halfOk, old: t.halfOld }[use];
    $("half-verdict").dataset.use = use;
    // Six half-lives wide; an older sample sits at the right edge.
    const px = (n) => 34 + Math.min(6, n) * 41;
    const py = (v) => 150 - v * 130;
    const points = Array.from({ length: 61 }, (_, i) => `${i ? "L" : "M"}${px(i / 10).toFixed(1)} ${py(0.5 ** (i / 10)).toFixed(1)}`).join("");
    $("half-curve").replaceChildren(s("svg", { viewBox: "0 0 300 186", role: "img", class: "curve", "aria-label": fill(t.halfCurve, { parent: x.parent, age: years(value), share: share(left) }) },
      ...[1, 0.5, 0.25].flatMap((v) => [s("line", { x1: 34, x2: 290, y1: py(v), y2: py(v), class: "grid" }), s("text", { x: 30, y: py(v) + 4, "text-anchor": "end" }, `${num(v * 100, lang)}%`)]),
      s("line", { x1: 34, x2: 290, y1: 150, y2: 150, class: "base" }), ...[1, 2, 3, 4, 5, 6].map((n) => s("text", { x: px(n), y: 164, "text-anchor": "middle" }, String(n))),
      s("text", { x: 162, y: 178, "text-anchor": "middle" }, t.halfCount), s("path", { d: points, class: "decay" }),
      s("circle", { cx: px(value / x.halfLife), cy: py(left), r: 6, class: "point" })));
  }
  const setHalf = (id, value) => { st().isotope = id; st().years = Math.round(Math.min(4.6e9, Math.max(100, value))); $("share-out").textContent = ""; drawDating(); app.changed(); };
  $("isotope").addEventListener("change", (event) => setHalf(event.target.value, st().years));
  $("half-slider").addEventListener("input", (event) => setHalf(st().isotope, yearsAtSlider(Math.min(SLIDER_MAX, Number(event.target.value)))));
  for (const b of document.querySelectorAll("[data-preset]")) b.addEventListener("click", () => setHalf(...PRESETS[b.dataset.preset]));
  $("share-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const t = app.t();
    const text = $("share").value.trim().replace(",", ".").replace(/\s*%$/, "");
    const percent = /^\d{1,3}(\.\d{1,8})?$/.test(text) ? Number(text) : NaN;
    if (!(percent > 0 && percent <= 100)) { $("share-out").textContent = t.shareBad; $("share").setAttribute("aria-invalid", "true"); return; }
    $("share").removeAttribute("aria-invalid");
    const x = getIsotope(st().isotope);
    const found = ageFromShare(percent / 100, x.halfLife);
    if (found >= 100 && found <= 4.6e9) setHalf(x.id, found);
    $("share-out").textContent = fill(t.shareAnswer, { share: num(percent, app.lang, 8), parent: x.parent, age: found === 0 ? age(0, app.lang) : years(found) });
  });

  // ---- The ordering game -------------------------------------------------------------------------
  let cards = [];
  let checked = null;
  const seedNow = () => (Date.now() ^ Math.floor(Math.random() * 2 ** 31)) >>> 0;
  function newRound(seed = seedNow()) { cards = deal(ENTRIES, seed); checked = null; drawGame(); }
  function drawGame() {
    const t = app.t();
    const { lang } = app;
    const active = document.activeElement?.dataset?.move;
    $("cards").replaceChildren(...cards.map((id, i) => {
      const entry = getEntry(id);
      const title = entry[lang].title;
      return h("li", { class: `card${checked ? (checked[i] ? " good" : " bad") : ""}`, attrs: { "data-card": id } }, icon(CATEGORY_ICONS[entry.cat]),
        h("div", { class: "card-text" }, h("strong", { text: title }), ...(checked ? [h("span", { class: "card-mark", text: `${checked[i] ? "✓" : "✗"} ${checked[i] ? t.gameOk : t.gameNo}` })] : []), ...(checked?.every(Boolean) ? [h("span", { text: ago(entry.ma, lang) })] : [])),
        h("button", { type: "button", class: "btn icon-btn", text: "↑", disabled: i === 0, attrs: { "data-move": `${id}:-1`, "aria-label": fill(t.gameUp, { title }) } }), h("button", { type: "button", class: "btn icon-btn", text: "↓", disabled: i === CARDS - 1, attrs: { "data-move": `${id}:1`, "aria-label": fill(t.gameDown, { title }) } }));
    }));
    if (active) {
      const same = document.querySelector(`[data-move="${active}"]`);
      (same?.disabled ? document.querySelector(`[data-move="${active.split(":")[0]}:${active.endsWith("-1") ? "1" : "-1"}"]`) : same)?.focus({ preventScroll: true });
    }
    const right = checked?.filter(Boolean).length ?? 0;
    $("game-out").textContent = !checked ? "" : right === CARDS ? t.gameRight : fill(t.gameSome, { n: right });
    $("game-check").disabled = Boolean(checked) && right === CARDS;
    $("game-solved").textContent = fill(t.gameSolved, { n: num(app.progress.solved, lang) });
  }
  $("cards").addEventListener("click", (event) => {
    const button = event.target.closest("[data-move]");
    if (!button) return;
    const [id, step] = button.dataset.move.split(":");
    cards = move(cards, cards.indexOf(id), Number(step));
    checked = null;
    drawGame();
    app.say(fill(app.t().gameMoved, { title: getEntry(id)[app.lang].title, n: cards.indexOf(id) + 1 }));
  });
  $("game-check").addEventListener("click", () => {
    checked = check(cards.map(getEntry));
    if (checked.every(Boolean)) { app.progress.solved = Math.min(ROUNDS_MAX, app.progress.solved + 1); app.saveProgress(); }
    drawGame();
    if ($("game-check").disabled) $("game-new").focus({ preventScroll: true });
  });
  $("game-new").addEventListener("click", () => newRound());

  // ---- The quiz ----------------------------------------------------------------------------------
  function setupQuiz() {
    const { lang } = app;
    $("quiz-list").replaceChildren(...QUIZ.map((q) => h("li", { attrs: { "data-question": q.id } }, h("fieldset", {}, h("legend", { text: q[lang].q }),
      ...q[lang].options.map((text, i) => h("label", { class: "option" }, h("input", { type: "radio", name: q.id, value: String(i) }), h("span", { text })))), h("p", { class: "why", attrs: { role: "status" } }))));
  }
  function drawQuiz() {
    const t = app.t();
    const { lang } = app;
    const { answers } = app.progress;
    for (const q of QUIZ) {
      const item = document.querySelector(`[data-question="${q.id}"]`);
      const chosen = answers[q.id];
      item.className = chosen === undefined ? "" : chosen === q.right ? "good" : "bad";
      for (const input of item.querySelectorAll("input")) { input.checked = Number(input.value) === chosen; input.closest("label").classList.toggle("answer-right", chosen !== undefined && Number(input.value) === q.right); }
      item.querySelector(".why").textContent = chosen === undefined ? "" : `${chosen === q.right ? t.quizRight : `${t.quizWrong} ${fill(t.quizShow, { answer: q[lang].options[q.right] })}`} ${expand(q[lang].why, lang)}`;
    }
    const answered = Object.keys(answers).length;
    $("quiz-score").textContent = fill(t.quizScore, { right: quizScore(answers), answered, total: QUIZ.length });
    $("quiz-reset").disabled = answered === 0;
  }
  $("quiz-list").addEventListener("change", (event) => { app.progress.answers[event.target.name] = Number(event.target.value); app.saveProgress(); drawQuiz(); });
  $("quiz-reset").addEventListener("click", () => { app.progress.answers = {}; app.saveProgress(); drawQuiz(); document.querySelector("#quiz-list input").focus(); });

  // ---- Glossary and sources ----------------------------------------------------------------------
  function drawGlossary() {
    const t = app.t();
    const { lang } = app;
    const q = $("glossary-q").value.trim().toLocaleLowerCase(lang);
    const words = GLOSSARY.map((g) => g[lang]).filter((g) => `${g.term} ${g.text}`.toLocaleLowerCase(lang).includes(q)).sort((a, b) => a.term.localeCompare(b.term, lang));
    $("glossary-list").replaceChildren(...words.map((g) => app.fact(g.term, g.text)));
    $("glossary-count").textContent = words.length ? fill(t.glossaryCount, { n: words.length }) : t.glossaryNone;
  }
  $("glossary-q").addEventListener("input", drawGlossary);
  function setupSources() {
    const t = app.t();
    $("chart-note").append(" ", ...cites(NOTE_SOURCES.chart));
    $("climate-note").replaceChildren(t.climateNote, " ", ...cites(NOTE_SOURCES.climate));
    $("mass-note").replaceChildren(t.dinoMass, " ", ...cites(NOTE_SOURCES.mass));
    const open = new Set([...document.querySelectorAll("#source-groups details[open]")].map((el) => el.dataset.check));
    $("source-groups").replaceChildren(...CHECKS.map((kind) => {
      const list = SOURCES.filter((x) => x.check === kind);
      return h("details", { open: open.has(kind), attrs: { "data-check": kind } }, h("summary", { text: fill(t.sourcesGroup, { check: t.checks[kind], n: list.length }) }), h("ul", { class: "source-list" }, ...list.map((x) => h("li", { id: `src-${x.id}` }, app.sourceLine(x.id)))));
    }));
    $("related").replaceChildren(...Object.entries(t.related).map(([slug, text]) => h("li", {}, h("a", { href: `../${slug}/`, text }))));
  }

  return {
    drawThen,
    setup() { setupDay(); setupExtinctions(); setupDinos(); setupTree(); setupDating(); setupQuiz(); setupSources(); if (!cards.length) cards = deal(ENTRIES, seedNow()); },
    draw() { drawDay(); drawThen(); drawDinos(); drawTree(); drawDating(); drawGame(); drawQuiz(); drawGlossary(); },
  };
}
