// DOM wiring for the palette explorer. Colour maths lives in color.js,
// palette generation in palette.js, typography in type.js and export /
// storage validation in tokens.js.
import { CVD_TYPES, formatOklch, formatRatio, oklchToHex, simulateHex } from "./color.js";
import { RAINBOW, ROLES, ROLE_NAMES, SCHEMES, contrastPairs, generatePalette, shufflePalette, tonalRamp } from "./palette.js";
import { DEFAULT_TYPE, PAIRINGS, SCALES, fontStack, pairingById, parseBase, parseLineHeight, parseRatio, typeScale } from "./type.js";
import { MAX_FAVOURITES, STORAGE_KEY, cleanName, colorsFromHex, cssVariables, designTokens, newId, parseFavourites, serializeFavourites } from "./tokens.js";

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const body = document.body;

const state = {
  palette: generatePalette({ band: "blue", scheme: "complementary" }),
  locked: [],
  cvd: "none",
  type: { ...DEFAULT_TYPE },
  favourites: [],
  saveBlocked: false,
};

function make(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

const shown = (hex) => (state.cvd === "none" ? hex : simulateHex(hex, state.cvd));

// ---------- Controls ----------

function buildBandPicker() {
  const list = $("bands");
  for (const band of RAINBOW) {
    const input = make("input", { type: "radio", name: "band", value: band.id });
    const dot = make("span", { className: "band-dot", "aria-hidden": "true" });
    dot.style.setProperty("--dot", oklchToHex([0.65, 0.16, band.hue]));
    const label = make("label", { className: "band", dataset: { band: band.id } }, [input, dot, make("span", { text: band.name })]);
    input.addEventListener("change", () => {
      if (!input.checked) return;
      state.palette = generatePalette({ band: band.id, scheme: state.palette.scheme, previous: state.palette, locked: state.locked });
      renderAll();
    });
    list.append(label);
  }
}

function buildSchemePicker() {
  const list = $("schemes");
  for (const scheme of SCHEMES) {
    const input = make("input", { type: "radio", name: "scheme", value: scheme.id });
    input.addEventListener("change", () => {
      if (!input.checked) return;
      state.palette = generatePalette({ band: state.palette.band, scheme: scheme.id, previous: state.palette, locked: state.locked });
      renderAll();
    });
    list.append(make("label", {}, [input, document.createTextNode(` ${scheme.name}`)]));
  }
}

function buildTypeControls() {
  const pairings = $("pairings");
  for (const p of PAIRINGS) {
    const input = make("input", { type: "radio", name: "pairing", value: p.id });
    const heading = make("span", { className: "pairing-heading", text: p.name });
    heading.style.setProperty("--pf", fontStack(p.heading.family));
    heading.style.setProperty("--pw", String(p.heading.weight));
    const bodyText = make("span", { className: "pairing-body", text: `${p.heading.label} + ${p.body.label}` });
    bodyText.style.setProperty("--pf", fontStack(p.body.family));
    const note = make("span", { className: "pairing-note", text: p.note });
    input.addEventListener("change", () => {
      if (!input.checked) return;
      state.type.pairing = p.id;
      renderType();
      renderExports();
    });
    pairings.append(make("label", { className: "pairing", dataset: { pairing: p.id } }, [input, heading, bodyText, note]));
  }
  const ratio = $("ratio");
  for (const s of SCALES) ratio.append(make("option", { value: String(s.ratio), text: `${s.name} (${s.ratio})` }));
  ratio.addEventListener("change", () => {
    const r = parseRatio(ratio.value);
    if (r !== null) state.type.ratio = r;
    renderType();
    renderExports();
  });
  $("base").addEventListener("input", () => {
    const b = parseBase($("base").value);
    if (b !== null) state.type.base = b;
    renderType();
    renderExports();
  });
  $("line-height").addEventListener("input", () => {
    const lh = parseLineHeight($("line-height").value);
    if (lh !== null) state.type.lineHeight = lh;
    renderType();
    renderExports();
  });
}

// ---------- Rendering ----------

function renderControls() {
  for (const input of document.querySelectorAll('input[name="band"]')) input.checked = input.value === state.palette.band;
  for (const input of document.querySelectorAll('input[name="scheme"]')) input.checked = input.value === state.palette.scheme;
  body.dataset.band = state.palette.band;
  body.dataset.scheme = state.palette.scheme;
}

function renderSwatches() {
  const list = $("swatches");
  list.replaceChildren(
    ...ROLES.map((role) => {
      const color = state.palette.colors[role];
      const locked = state.locked.includes(role);
      const chip = make("span", { className: "swatch-color", "aria-hidden": "true" });
      chip.style.setProperty("--swatch", shown(color.hex));
      const lock = make("button", { type: "button", className: "lock", "aria-pressed": String(locked), "aria-label": `Lock ${ROLE_NAMES[role]}`, text: locked ? "Locked" : "Lock" });
      lock.addEventListener("click", () => {
        state.locked = locked ? state.locked.filter((r) => r !== role) : [...state.locked, role];
        renderSwatches();
        $("swatches").querySelector(`[data-role="${role}"] .lock`)?.focus();
      });
      return make("li", { className: "swatch", dataset: { role, hex: color.hex, locked: String(locked) } }, [
        chip,
        make("span", { className: "swatch-name", text: ROLE_NAMES[role] }),
        make("code", { className: "swatch-hex", text: color.hex }),
        make("code", { className: "swatch-oklch", text: formatOklch(color.mapped) }),
        lock,
      ]);
    }),
  );
}

function renderRamp() {
  const ramp = tonalRamp(state.palette.band);
  $("ramp").replaceChildren(
    ...ramp.map(({ step, hex }) => {
      const chip = make("span", { className: "ramp-color", "aria-hidden": "true" });
      chip.style.setProperty("--swatch", shown(hex));
      return make("li", { dataset: { step: String(step) } }, [chip, make("span", { className: "ramp-step", text: String(step) }), make("code", { text: hex })]);
    }),
  );
  return ramp;
}

function badge(label, pass) {
  return make("li", { className: `badge ${pass ? "pass" : "fail"}`, dataset: { pass: String(pass) } }, [
    make("span", { "aria-hidden": "true", text: pass ? "✓ " : "✗ " }),
    document.createTextNode(`${label}: ${pass ? "pass" : "fail"}`),
  ]);
}

function renderPairs() {
  const pairs = contrastPairs(state.palette.colors).sort((p, q) => q.ratio - p.ratio);
  $("pairs").replaceChildren(
    ...pairs.map(({ a, b, ratio, rating }) => {
      // Draw the darker colour as text on the lighter one.
      const [fg, bg] = state.palette.colors[a].mapped[0] < state.palette.colors[b].mapped[0] ? [a, b] : [b, a];
      const sample = make("p", { className: "pair-sample", "aria-hidden": "true" }, [make("span", { className: "big", text: "Aa" }), document.createTextNode(" Sample text")]);
      sample.style.setProperty("--fg", shown(state.palette.colors[fg].hex));
      sample.style.setProperty("--bg", shown(state.palette.colors[bg].hex));
      return make("li", { className: "pair", dataset: { pair: `${a}-${b}`, ratio: ratio.toFixed(4) } }, [
        sample,
        make("p", { className: "pair-title" }, [
          make("strong", { text: `${ROLE_NAMES[fg]} on ${ROLE_NAMES[bg]}` }),
          make("span", { className: "pair-ratio", text: formatRatio(ratio) }),
        ]),
        make("ul", { className: "badges", "aria-label": "WCAG results" }, [
          badge("AA normal", rating.aaNormal),
          badge("AA large", rating.aaLarge),
          badge("AAA normal", rating.aaaNormal),
          badge("AAA large", rating.aaaLarge),
        ]),
      ]);
    }),
  );
}

function renderPreviewColors() {
  for (const role of ROLES) root.style.setProperty(`--p-${role}`, shown(state.palette.colors[role].hex));
}

const SCALE_USES = { "-1": "Small print", 0: "Body", 1: "Heading 5", 2: "Heading 4", 3: "Heading 3", 4: "Heading 2", 5: "Heading 1" };

function renderType() {
  const pairing = pairingById(state.type.pairing) ?? PAIRINGS[0];
  for (const input of document.querySelectorAll('input[name="pairing"]')) input.checked = input.value === pairing.id;
  $("ratio").value = String(state.type.ratio);
  $("base").value = String(state.type.base);
  $("base-value").textContent = `${state.type.base} px`;
  $("line-height").value = String(state.type.lineHeight);
  $("line-height-value").textContent = state.type.lineHeight.toFixed(2);
  const scale = typeScale(state.type.base, state.type.ratio);
  const preview = $("preview");
  preview.style.setProperty("--font-heading", fontStack(pairing.heading.family));
  preview.style.setProperty("--font-heading-weight", String(pairing.heading.weight));
  preview.style.setProperty("--font-body", fontStack(pairing.body.family));
  preview.style.setProperty("--line-height", String(state.type.lineHeight));
  for (const { step, px } of scale) preview.style.setProperty(`--size-${step < 0 ? "m1" : step}`, `${px}px`);
  $("scale-body").replaceChildren(
    ...scale.map(({ step, px, rem }) =>
      make("tr", {}, [make("th", { scope: "row", text: SCALE_USES[step] }), make("td", { text: String(step) }), make("td", { text: px.toFixed(2) }), make("td", { text: rem.toFixed(3) })]),
    ),
  );
  body.dataset.pairing = pairing.id;
}

let currentRamp = [];

function exportInput() {
  const colors = Object.fromEntries(ROLES.map((r) => [r, state.palette.colors[r].hex]));
  return { colors, ramp: currentRamp, band: state.palette.band, type: state.type };
}

function renderExports() {
  $("css-output").textContent = cssVariables(exportInput());
  $("json-output").textContent = JSON.stringify(designTokens(exportInput()), null, 2);
}

function renderAll() {
  renderControls();
  renderSwatches();
  currentRamp = renderRamp();
  renderPairs();
  renderPreviewColors();
  renderExports();
}

// ---------- Colour vision ----------

function setCvd(type) {
  if (!CVD_TYPES.includes(type)) return;
  state.cvd = type;
  body.dataset.cvd = type;
  renderSwatches();
  renderRamp();
  renderPairs();
  renderPreviewColors();
}

// ---------- Copy ----------

async function copyText(text, label) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    // The async clipboard API needs permission and a secure context; fall back to a hidden textarea.
    const area = make("textarea", { readonly: "", className: "visually-hidden" });
    area.value = text;
    document.body.append(area);
    area.select();
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
  }
  $("copy-status").textContent = ok ? `${label} copied to the clipboard.` : `Could not copy ${label}. Select the text and copy it manually.`;
  $("copy-status").dataset.ok = String(ok);
}

// ---------- Favourites ----------

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function showNotice(text) {
  const notice = $("fav-notice");
  notice.textContent = text;
  notice.hidden = !text;
}

function backupCorrupt(raw, reason) {
  const key = `${STORAGE_KEY}.corrupt-${Date.now()}`;
  if (write(key, raw)) {
    showNotice(`Saved favourites were ${reason}. The original data was backed up under the localStorage key "${key}".`);
  } else {
    state.saveBlocked = true;
    showNotice(`Saved favourites were ${reason} and could not be backed up, so new favourites will not be saved over them.`);
  }
}

function loadFavourites() {
  const raw = read(STORAGE_KEY);
  const result = parseFavourites(raw);
  if (result.error) backupCorrupt(raw, `unreadable (${result.error})`);
  else if (result.dropped) backupCorrupt(raw, `partly invalid (${result.dropped} entr${result.dropped === 1 ? "y was" : "ies were"} skipped)`);
  state.favourites = result.favourites;
}

function saveFavourites() {
  if (state.saveBlocked) return false;
  if (!write(STORAGE_KEY, serializeFavourites(state.favourites))) {
    $("fav-status").textContent = "Could not save: browser storage is full or blocked.";
    return false;
  }
  return true;
}

function renderFavourites() {
  const list = $("favourites");
  list.replaceChildren(
    ...state.favourites.map((fav) => {
      const strip = make(
        "span",
        { className: "fav-strip", "aria-hidden": "true" },
        ROLES.map((role) => {
          const s = make("span");
          s.style.setProperty("--swatch", fav.colors[role]);
          return s;
        }),
      );
      const load = make("button", { type: "button", text: "Load", "aria-label": `Load ${fav.name}` });
      load.addEventListener("click", () => applyFavourite(fav));
      const del = make("button", { type: "button", className: "quiet", text: "Delete", "aria-label": `Delete ${fav.name}` });
      del.addEventListener("click", () => {
        state.favourites = state.favourites.filter((f) => f.id !== fav.id);
        saveFavourites();
        renderFavourites();
        $("fav-status").textContent = `Deleted “${fav.name}”.`;
      });
      const name = make("span", { className: "fav-name", text: fav.name });
      const meta = make("span", { className: "fav-meta", text: `${RAINBOW.find((b) => b.id === fav.band).name}, ${SCHEMES.find((s) => s.id === fav.scheme).name}, ${pairingById(fav.type.pairing).name}` });
      return make("li", { className: "favourite", dataset: { id: fav.id } }, [strip, make("span", { className: "fav-text" }, [name, meta]), load, del]);
    }),
  );
  $("fav-empty").hidden = state.favourites.length > 0;
}

function applyFavourite(fav) {
  state.palette = { band: fav.band, scheme: fav.scheme, colors: colorsFromHex(fav.colors) };
  state.locked = [...fav.locked];
  state.type = { ...fav.type };
  renderAll();
  renderType();
  renderExports();
  $("fav-status").textContent = `Loaded “${fav.name}”.`;
}

$("fav-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = cleanName($("fav-name").value);
  if (!name) {
    $("fav-status").textContent = "Give the favourite a name first.";
    return;
  }
  if (state.favourites.length >= MAX_FAVOURITES) {
    $("fav-status").textContent = `You can keep up to ${MAX_FAVOURITES} favourites. Delete one first.`;
    return;
  }
  const fav = {
    id: newId(),
    name,
    band: state.palette.band,
    scheme: state.palette.scheme,
    colors: Object.fromEntries(ROLES.map((r) => [r, state.palette.colors[r].hex])),
    locked: [...state.locked],
    type: { ...state.type },
    savedAt: Date.now(),
  };
  state.favourites = [fav, ...state.favourites];
  if (saveFavourites()) {
    $("fav-status").textContent = `Saved “${name}”.`;
    $("fav-name").value = "";
  } else if (state.saveBlocked) {
    $("fav-status").textContent = "Not saved, to protect the unreadable data already stored.";
  }
  renderFavourites();
});

// ---------- Boot ----------

$("shuffle").addEventListener("click", () => {
  state.palette = shufflePalette(state.palette, state.locked);
  renderAll();
});
$("regenerate").addEventListener("click", () => {
  state.palette = generatePalette({ band: state.palette.band, scheme: state.palette.scheme, previous: state.palette, locked: state.locked });
  renderAll();
});
for (const input of document.querySelectorAll('input[name="cvd"]')) input.addEventListener("change", () => input.checked && setCvd(input.value));
$("copy-css").addEventListener("click", () => copyText($("css-output").textContent, "CSS"));
$("copy-json").addEventListener("click", () => copyText($("json-output").textContent, "JSON"));

buildBandPicker();
buildSchemePicker();
buildTypeControls();
loadFavourites();
renderAll();
renderType();
renderExports();
renderFavourites();
body.dataset.ready = "true";

