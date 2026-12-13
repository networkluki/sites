// The HUD's colour strip and the lab panel (pressure demos, dive clock, sound settings).
// update(depth) runs inside the scroll frame and only writes to the DOM.
import { MAX_DEPTH } from "./depth.js";
import {
  COLOURS,
  CUSTOM_RATE,
  DIVE_RATES,
  balloonLitres,
  clampRate,
  colourVisibility,
  cupScale,
  diveMinutes,
  minutesToBottom,
  splitDuration,
} from "./lab.js";
import { el, svgEl } from "./dom.js";

const BALLOON_R = 20; // px in the 64×72 viewBox at the surface
const BALLOON_CY = 30;

// Skip DOM writes when nothing changed: most scroll frames move only a fraction of a metre.
function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

export function createLab(t, storage) {
  const $ = (id) => document.getElementById(id);
  const els = {
    swatches: $("swatches"),
    labToggle: $("lab-toggle"),
    labBody: $("lab-body"),
    tabs: [...document.querySelectorAll('.lab [role="tab"]')],
    balloonArt: $("balloon-art"),
    balloonVolume: $("balloon-volume"),
    cupArt: $("cup-art"),
    rate: $("dive-rate"),
    customField: $("custom-rate-field"),
    custom: $("custom-rate"),
    customValue: $("custom-rate-value"),
    here: $("clock-here"),
    left: $("clock-left"),
    total: $("clock-total"),
    rateNote: $("rate-note"),
    soundList: $("sound-list"),
  };
  const swatchStates = new Map();
  let depth = 0;
  let rateId = "alvin";
  let customRate = CUSTOM_RATE.fallback;

  // --- saved choices (validated: anything unexpected falls back to the default) -------
  const savedRate = storage.get("rate");
  if (savedRate === "custom" || DIVE_RATES.some((r) => r.id === savedRate)) rateId = savedRate;
  const savedCustom = Number(storage.get("customRate"));
  if (Number.isFinite(savedCustom) && savedCustom > 0) customRate = clampRate(savedCustom);
  els.custom.value = String(customRate);

  // --- pressure demos, drawn once with DOM APIs ----------------------------------------
  const balloon = {
    string: svgEl("path", { d: "", class: "balloon-string", fill: "none" }),
    body: svgEl("circle", { cx: 32, cy: BALLOON_CY, r: BALLOON_R, class: "balloon-body" }),
    shine: svgEl("ellipse", { cx: 26, cy: BALLOON_CY - 7, rx: 4, ry: 6, class: "balloon-shine" }),
    knot: svgEl("path", { d: "M29 0 L35 0 L32 -4 Z", class: "balloon-knot" }),
  };
  els.balloonArt.append(
    svgEl("svg", { viewBox: "0 0 64 72", "aria-hidden": "true", focusable: "false" }, [balloon.string, balloon.body, balloon.shine, balloon.knot]),
  );
  const cupGroup = svgEl("g", { class: "cup" }, [
    svgEl("path", { d: "M16 14 L48 14 L43 66 L21 66 Z", class: "cup-body" }),
    svgEl("path", { d: "M18 30 L46 30 L45 38 L19 38 Z", class: "cup-band" }),
    svgEl("ellipse", { cx: 32, cy: 14, rx: 16, ry: 3.5, class: "cup-rim" }),
  ]);
  els.cupArt.append(svgEl("svg", { viewBox: "0 0 64 72", "aria-hidden": "true", focusable: "false" }, [svgEl("path", { d: "M8 66 L56 66", class: "cup-floor" }), cupGroup]));

  function formatLitres(litres) {
    if (litres >= 0.1) return t.ui().litres(t.fmt(litres, 2));
    const ml = litres * 1000;
    return t.ui().millilitres(t.fmt(ml, ml < 10 ? 1 : 0));
  }

  function updatePressure(d) {
    const litres = balloonLitres(d);
    const r = BALLOON_R * Math.cbrt(litres);
    const bottom = BALLOON_CY + r;
    balloon.body.setAttribute("r", r.toFixed(2));
    balloon.shine.setAttribute("rx", (r * 0.2).toFixed(2));
    balloon.shine.setAttribute("ry", (r * 0.3).toFixed(2));
    balloon.shine.setAttribute("cx", (32 - r * 0.3).toFixed(2));
    balloon.shine.setAttribute("cy", (BALLOON_CY - r * 0.35).toFixed(2));
    balloon.knot.setAttribute("transform", `translate(0 ${(bottom + 3).toFixed(2)})`);
    balloon.string.setAttribute("d", `M32 ${(bottom + 3).toFixed(2)} Q28 60 33 70`);
    setText(els.balloonVolume, formatLitres(litres));
    const s = cupScale(d).toFixed(3);
    cupGroup.setAttribute("transform", `translate(32 66) scale(${s}) translate(-32 -66)`);
  }

  // --- colour strip ----------------------------------------------------------------
  function renderSwatches() {
    swatchStates.clear();
    els.swatches.replaceChildren(
      ...COLOURS.map((c) =>
        el("li", { className: `swatch${c.uncertain ? " uncertain" : ""}`, dataset: { colour: c.id }, style: { "--c": c.hex } }, [
          el("span", { className: "chip", "aria-hidden": "true" }),
          el("span", { className: "swatch-name", text: t.ui().colourNames[c.id] }),
          el("span", { className: "visually-hidden swatch-state" }),
        ]),
      ),
    );
  }

  function updateColours(d) {
    const list = els.swatches.children;
    colourVisibility(d).forEach((c, i) => {
      const li = list[i];
      li.style.setProperty("--vis", c.visibility.toFixed(3));
      if (swatchStates.get(c.id) !== c.state) {
        swatchStates.set(c.id, c.state);
        li.dataset.state = c.state;
        const extra = c.uncertain ? ` (${t.ui().colourUncertain})` : "";
        li.querySelector(".swatch-state").textContent = `: ${t.ui().colourStates[c.state]}${extra}`;
      }
    });
  }

  // --- dive clock ------------------------------------------------------------------
  function currentRate() {
    return rateId === "custom" ? customRate : DIVE_RATES.find((r) => r.id === rateId).mPerMin;
  }

  function duration(minutes) {
    const parts = splitDuration(minutes);
    return parts ? t.ui().duration(parts.hours, parts.minutes) : "–";
  }

  function renderRates() {
    els.rate.replaceChildren(
      ...DIVE_RATES.map((r) => el("option", { value: r.id, text: `${t.ui().rates[r.id]} – ${t.ui().perMinute(r.mPerMin)}`, selected: r.id === rateId })),
      el("option", { value: "custom", text: t.ui().rates.custom, selected: rateId === "custom" }),
    );
  }

  function updateClockStatic() {
    els.customField.hidden = rateId !== "custom";
    els.customValue.textContent = t.ui().perMinute(customRate);
    els.rateNote.textContent = t.ui().rateNotes[rateId];
    els.total.textContent = duration(diveMinutes(MAX_DEPTH, currentRate()));
  }

  function updateClock(d) {
    const rate = currentRate();
    setText(els.here, duration(diveMinutes(d, rate)));
    setText(els.left, duration(minutesToBottom(d, rate)));
  }

  els.rate.addEventListener("change", () => {
    const value = els.rate.value;
    if (value !== "custom" && !DIVE_RATES.some((r) => r.id === value)) return;
    rateId = value;
    storage.set("rate", rateId);
    updateClockStatic();
    updateClock(depth);
  });
  els.custom.addEventListener("input", () => {
    customRate = clampRate(els.custom.value);
    storage.set("customRate", String(customRate));
    updateClockStatic();
    updateClock(depth);
  });

  // --- lab disclosure and tabs (ARIA tabs pattern with roving tabindex) ---------------
  function setExpanded(expanded) {
    els.labToggle.setAttribute("aria-expanded", String(expanded));
    els.labBody.hidden = !expanded;
  }

  function selectTab(tab, focus = true) {
    for (const other of els.tabs) {
      const selected = other === tab;
      other.setAttribute("aria-selected", String(selected));
      other.tabIndex = selected ? 0 : -1;
      document.getElementById(other.getAttribute("aria-controls")).hidden = !selected;
    }
    if (focus) tab.focus();
  }

  els.labToggle.addEventListener("click", () => setExpanded(els.labToggle.getAttribute("aria-expanded") !== "true"));
  for (const tab of els.tabs) {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", (event) => {
      const i = els.tabs.indexOf(tab);
      const n = els.tabs.length;
      const target = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      selectTab(els.tabs[target]);
    });
  }
  // Collapsed by default where the panel would crowd the screen.
  setExpanded(window.matchMedia("(min-width: 1100px) and (min-height: 700px)").matches);

  // --- public ----------------------------------------------------------------------
  function render() {
    renderSwatches();
    renderRates();
    els.soundList.replaceChildren(...t.ui().soundItems.map((text) => el("li", { text })));
    updateClockStatic();
    update(depth);
  }

  function update(d) {
    depth = d;
    updatePressure(d);
    updateColours(d);
    updateClock(d);
  }

  return { render, update, rate: currentRate, selectTab: (id) => selectTab(document.getElementById(id), false) };
}
