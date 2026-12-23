// The small experiments under "How do we know?". Each keeps its own state and can be drawn again in
// the other language without losing it.
import { biteChart, bonePicture, trackPicture } from "./charts.js?v=f4486934cb";
import { $, h } from "./dom.js?v=f4486934cb";
import { fill, fixed, massRange, metres, sig } from "./format.js?v=f4486934cb";
import { BITES, DEFAULT_ODDS, MASS_ERROR, MASS_EXAMPLES, PUBLISHED_TRACKS, STEPS, STEP_ODDS, TRACKS, chain, expected, fossilRange, layerAge, massOnFour, massOnTwo, measure, newBone, newSandwich, readTrack, runChain } from "./models.js?v=f4486934cb";
import { refs, segmented } from "./sections.js?v=f4486934cb";

export function makeKnow(random) {
  const state = { odds: { ...DEFAULT_ODDS }, run: null, sandwich: newSandwich(random), shown: false, bone: newBone(random), ring: null, foot: TRACKS.stroll.foot, stride: TRACKS.stroll.stride, kind: "two", girth: MASS_EXAMPLES.sue.girth };
  let lang = "en";
  let t = null;
  const whole = (v) => sig(v, lang, 3);
  const count = (v) => (v >= 10 ? whole(Math.round(v)) : sig(v, lang, 2));

  // --- Becoming a fossil
  function fossil() {
    for (const id of STEPS) {
      const select = $(`odds-${id}`);
      select.value = String(state.odds[id]);
    }
    $("odds-total").textContent = fill(t.oddsTotal, { n: fixed(chain(state.odds), lang) });
    const mean = expected(state.odds);
    $("fossil-table").replaceChildren(h("thead", {}, h("tr", {}, ...t.fossilCols.map((text) => h("th", { text, attrs: { scope: "col" } })))),
      h("tbody", {}, ...STEPS.map((id, i) => h("tr", {}, h("th", { text: t.steps[id], attrs: { scope: "row" } }), h("td", { text: count(mean[i]) }), h("td", { text: state.run ? fixed(state.run[i], lang) : "–" })))));
    $("fossil-text").textContent = state.run ? fill(t.fossilText, { n: fixed(state.run.at(-1), lang), mean: count(mean.at(-1)) }) : t.fossilFirst;
  }
  function buildFossil() {
    $("odds").replaceChildren(...STEPS.map((id) => h("label", { class: "field", attrs: { for: `odds-${id}` } }, h("span", { text: t.steps[id] }),
      h("select", { id: `odds-${id}`, attrs: { "data-odds": id } }, ...STEP_ODDS.map((n) => h("option", { value: String(n), text: fill(t.oddsValue, { n: fixed(n, lang) }) }))))));
    $("fossil-sources").replaceChildren(t.fossilNote, " ", refs(["marshall"], t));
    fossil();
  }

  // --- Dating
  function dating() {
    const { sandwich } = state;
    const row = (id) => {
      if (id === "fossil") {
        const range = fossilRange(sandwich);
        return h("div", { class: "layer fossil", attrs: { "data-layer": id } }, h("strong", { text: t.layers.fossil }), h("span", { text: range ? "↑ ↓" : "?" , attrs: { "aria-hidden": "true" } }));
      }
      const found = layerAge(sandwich.crystals[id]);
      const lead = sandwich.crystals[id].reduce((a, b) => a + b, 0) / Math.max(1, sandwich.crystals[id].length);
      return h("div", { class: "layer ash", attrs: { "data-layer": id } }, h("strong", { text: t.layers[id] }),
        h("span", { text: found ? fill(t.layerValue, { age: fixed(found.age, lang, 2), error: fixed(found.error, lang, 2), n: found.n }) : t.layerEmpty }),
        h("span", { class: "note", text: found ? fill(t.layerLead, { n: fixed(lead * 1000, lang, 2) }) : "" }));
    };
    $("sandwich").replaceChildren(row("above"), row("fossil"), row("below"));
    const range = fossilRange(sandwich);
    const parts = [range ? fill(t.datingRange, { young: fixed(range.youngest, lang, 1), old: fixed(range.oldest, lang, 1) }) : t.datingStart];
    if (state.shown) {
      parts.push(fill(t.datingTruth, { age: fixed(sandwich.fossil, lang, 1) }));
      if (range) parts.push(sandwich.fossil >= range.youngest && sandwich.fossil <= range.oldest ? t.datingIn : t.datingOut);
    }
    $("dating-text").textContent = parts.join(" ");
    $("sandwich").dataset.truth = sandwich.fossil.toFixed(3);
  }

  // --- Growth rings
  function rings() {
    $("ring-picture").replaceChildren(bonePicture(state.bone, t));
    $("rings").dataset.age = String(state.bone.age);
    const { age, lost } = state.bone;
    const answer = fill(t.ringAnswer, { n: age - lost, lost, age });
    const off = Math.abs((state.ring ?? 0) - age);
    $("ring-text").textContent = state.ring === null ? t.ringStart : state.ring === 0 ? t.ringEmpty : `${off === 0 ? t.ringRight : off <= 2 ? t.ringNear : t.ringFar} ${answer}`;
  }

  // --- Speed
  function track(moved = null) {
    const r = readTrack(state.foot, state.stride);
    if (moved !== "foot") $("foot").value = String(state.foot * 100);
    if (moved !== "stride") $("stride").value = String(Math.round(state.stride * 100));
    $("foot-value").textContent = `${fixed(state.foot * 100, lang, 1)} cm`;
    $("stride-value").textContent = metres(state.stride, lang);
    for (const id of ["foot", "stride"]) $(id).setAttribute("aria-valuetext", $(`${id}-value`).textContent);
    const both = (v) => fill(t.speedUnit, { ms: fixed(v, lang, 1), kmh: fixed(v * 3.6, lang) });
    const values = { hip: metres(r.hip, lang), relative: fixed(r.relative, lang, 1), alexander: both(r.alexander), ruiz: both(r.ruiz) };
    $("speed-out").replaceChildren(...Object.entries(values).map(([id, text]) => h("div", {}, h("dt", { text: t.speedOut[id] }), h("dd", { text, attrs: { "data-out": id } }))));
    const example = Object.keys(TRACKS).find((id) => TRACKS[id].foot === state.foot && TRACKS[id].stride === state.stride) ?? null;
    const paper = example && PUBLISHED_TRACKS[example];
    const text = [fill(t.speedText, { low: fixed(r.low, lang, 1), high: fixed(r.high, lang, 1), gait: t.gaits[r.gait] })];
    if (r.relative < 0.5 || r.relative > 5.5) text.push(t.speedOdd);
    if (paper) text.push(fill(t.speedCheck, Object.fromEntries(Object.entries(paper).map(([k, v]) => [k, fixed(v, lang, 1)]))));
    $("speed-text").textContent = text.join(" ");
    for (const button of $("track-examples").children) button.setAttribute("aria-pressed", String(button.dataset.track === example));
    $("track-picture").replaceChildren(trackPicture(state.foot, state.stride, Math.max(240, $("track-picture").clientWidth), lang, t));
  }

  // --- Mass
  function mass(moved = false) {
    const value = state.kind === "two" ? massOnTwo(state.girth) : massOnFour(state.girth);
    const one = (v) => massRange([Number(v.toPrecision(3)), Number(v.toPrecision(3))], lang, { about: "{v}" });
    if (!moved) $("girth").value = String(state.girth);
    $("girth-label").textContent = state.kind === "two" ? t.girthTwo : t.girthFour;
    $("girth-value").textContent = state.girth < 100 ? `${state.girth} mm` : `${fixed(state.girth / 10, lang, 1)} cm`;
    $("girth").setAttribute("aria-valuetext", $("girth-value").textContent);
    const example = Object.keys(MASS_EXAMPLES).find((id) => MASS_EXAMPLES[id].kind === state.kind && MASS_EXAMPLES[id].girth === state.girth) ?? null;
    $("mass-text").textContent = [fill(t.massText, { mass: one(value), low: one(value * (1 - MASS_ERROR)), high: one(value * (1 + MASS_ERROR)) }), example ? fill(t.massCheck, { mass: massRange([MASS_EXAMPLES[example].published, MASS_EXAMPLES[example].published], lang, { about: "{v}" }) }) : null].filter(Boolean).join(" ");
    for (const button of $("mass-examples").children) button.setAttribute("aria-pressed", String(button.dataset.mass === example));
    for (const input of $("mass-kind").querySelectorAll("input")) input.checked = input.value === state.kind;
  }

  function bite() {
    $("bite-chart").replaceChildren(biteChart(Math.max(240, $("bite-chart").clientWidth), lang, t));
    $("bite-list").replaceChildren(...BITES.map((b, i) => h("li", {}, `${i + 1}. ${t.bites[b.id]}: ${b.low === null ? fill(t.biteUpTo, { n: fixed(b.high, lang) }) : fill(t.biteRange, { low: fixed(b.low, lang), high: fixed(b.high, lang) })}. `, refs([b.id], t))));
  }

  // --- Events
  $("odds").addEventListener("change", (event) => {
    const id = event.target.dataset.odds;
    if (!id) return;
    state.odds[id] = Number(event.target.value);
    state.run = null;
    fossil();
  });
  $("fossil-run").addEventListener("click", () => { state.run = runChain(state.odds, random); fossil(); });
  $("fossil-reset").addEventListener("click", () => { state.odds = { ...DEFAULT_ODDS }; state.run = null; fossil(); });
  for (const button of document.querySelectorAll("[data-measure]")) button.addEventListener("click", () => {
    state.sandwich = measure(state.sandwich, button.dataset.measure, 3, random);
    dating();
  });
  $("dating-show").addEventListener("click", () => { state.shown = true; dating(); });
  $("dating-new").addEventListener("click", () => { state.sandwich = newSandwich(random); state.shown = false; dating(); });
  const checkRing = () => {
    const value = Number($("ring-guess").value);
    state.ring = Number.isInteger(value) && value >= 1 && value <= 60 ? value : 0;
    rings();
  };
  $("ring-check").addEventListener("click", checkRing);
  $("ring-guess").addEventListener("keydown", (event) => { if (event.key === "Enter") checkRing(); });
  $("ring-new").addEventListener("click", () => { state.bone = newBone(random); state.ring = null; $("ring-guess").value = ""; rings(); });
  $("foot").addEventListener("input", (event) => { state.foot = Number(event.target.value) / 100; track("foot"); });
  $("stride").addEventListener("input", (event) => { state.stride = Number(event.target.value) / 100; track("stride"); });
  $("track-examples").addEventListener("click", (event) => {
    const id = event.target.closest("button")?.dataset.track;
    if (id) { Object.assign(state, TRACKS[id]); track(); }
  });
  $("girth").addEventListener("input", (event) => { state.girth = Number(event.target.value); mass(true); });
  $("mass-kind").addEventListener("change", (event) => { state.kind = event.target.value; mass(); });
  $("mass-examples").addEventListener("click", (event) => {
    const id = event.target.closest("button")?.dataset.mass;
    if (id) { state.kind = MASS_EXAMPLES[id].kind; state.girth = MASS_EXAMPLES[id].girth; mass(); }
  });

  return {
    render(nextLang, nextT) {
      [lang, t] = [nextLang, nextT];
      buildFossil();
      dating();
      $("dating-sources").replaceChildren(t.datingNote, " ", h("a", { href: "../life-on-earth/", text: t.halfLifeLink }), " ", refs(["yixiandate"], t));
      rings();
      $("ring-sources").replaceChildren(refs(["erickson", "woodward"], t));
      $("track-examples").replaceChildren(...Object.keys(TRACKS).map((id) => h("button", { type: "button", class: "btn", text: t.tracks[id], attrs: { "data-track": id } })));
      track();
      $("speed-sources").replaceChildren(refs(["alexander", "latorre", "guineafowl"], t));
      segmented($("mass-kind"), "mass-kind", t.massKinds, t.massNames, state.kind);
      $("mass-examples").replaceChildren(...Object.keys(MASS_EXAMPLES).map((id) => h("button", { type: "button", class: "btn", text: t.massExamples[id], attrs: { "data-mass": id } })));
      mass();
      $("girth-sources").replaceChildren(refs(["campione", "campione14", "scotty", "girth"], t));
      bite();
      $("bite-sources").replaceChildren(refs(["allobite"], t));
    },
    resize() { if (t) { track(); bite(); } },
  };
}
