// DOM and canvas for the layer-by-layer printer simulator. Logic lives in printer.js.
import { $, el, loop, managedCanvas, onMotionChange, reducedMotion } from "./dom.js";
import { duration, grams, metres, num, percent, unit } from "./format.js";
import { DEFAULTS, KIND, OBJECT_IDS, PATTERNS, gcodeFor, lastAtOrBelow, normalizeSettings, positionAt, slice } from "./printer.js";
import { TEXT } from "./content.js";

const RATES = [0.5, 1, 2, 4];
const PLAYBACK_SECONDS = 40; // the whole print takes this long at 1×
const KIND_COLOR = { [KIND.outer]: "c-outer", [KIND.inner]: "c-inner", [KIND.infill]: "c-infill", [KIND.solid]: "c-solid", [KIND.travel]: "c-travel" };

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return [136, 136, 136];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function shade(hex, factor, alpha = 1) {
  const [r, g, b] = hexToRgb(hex).map((c) => Math.round(Math.min(255, c * factor)));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Isometric projection helper fitted to a box of half-width `extent` and height `height`. */
export function isoProjector(width, height, extent, objHeight, pad = 14) {
  const c = Math.cos(Math.PI / 6);
  const s = 0.5;
  const E = extent * 1.25;
  // Screen extents: x − y spans 4E·cos30°, (x + y)·sin30° − z spans 2E·0.5·2 + height = 2E + height.
  const k = Math.min((width - 2 * pad) / (4 * E * c), (height - 2 * pad) / (4 * E * s + objHeight));
  const ox = width / 2;
  const oy = pad + (2 * E * s + objHeight) * k + Math.max(0, (height - 2 * pad - (4 * E * s + objHeight) * k) / 2);
  return { k, E, project: (x, y, z) => [ox + (x - y) * c * k, oy + ((x + y) * s - z) * k] };
}

export function drawPlate(ctx, iso, colors) {
  const { E, project } = iso;
  ctx.fillStyle = colors.plate;
  ctx.beginPath();
  for (const [x, y] of [[-E, -E], [E, -E], [E, E], [-E, E]]) ctx.lineTo(...project(x, y, 0));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = shade(colors.fg, 1, 0.12);
  ctx.lineWidth = 1;
  ctx.beginPath();
  const step = E / 4;
  for (let v = -E; v <= E + 1e-6; v += step) {
    ctx.moveTo(...project(v, -E, 0));
    ctx.lineTo(...project(v, E, 0));
    ctx.moveTo(...project(-E, v, 0));
    ctx.lineTo(...project(E, v, 0));
  }
  ctx.stroke();
}

/** Draw one solid slab (outline extruded from z0 to z1) with simple directional shading. */
export function drawSlab(ctx, iso, outline, z0, z1, baseHex, stripe = 1) {
  const { project } = iso;
  const n = outline.length;
  const faces = [];
  for (let i = 0; i < n; i += 1) {
    const [x0, y0] = outline[i];
    const [x1, y1] = outline[(i + 1) % n];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = (y1 - y0) / len; // outward normal of a CCW polygon
    const ny = -(x1 - x0) / len;
    if (nx + ny <= 0) continue; // faces pointing away from the viewer
    faces.push({ x0, y0, x1, y1, nx, ny, depth: x0 + x1 + y0 + y1 });
  }
  // Far faces first (the viewer looks from +x +y), so concave shapes overlap correctly.
  faces.sort((a, b) => a.depth - b.depth);
  for (const { x0, y0, x1, y1, nx, ny } of faces) {
    const light = 0.62 + 0.38 * Math.max(0, nx * 0.25 + ny * 0.97);
    ctx.fillStyle = shade(baseHex, light * stripe);
    ctx.beginPath();
    ctx.moveTo(...project(x0, y0, z0));
    ctx.lineTo(...project(x1, y1, z0));
    ctx.lineTo(...project(x1, y1, z1));
    ctx.lineTo(...project(x0, y0, z1));
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = shade(baseHex, 1.08 * stripe);
  ctx.beginPath();
  for (const [x, y] of outline) ctx.lineTo(...project(x, y, z1));
  ctx.closePath();
  ctx.fill();
}

export function initPrinter(app) {
  const ids = ["object", "layer", "infill", "pattern", "temp", "speed"].map((k) => $(`print-${k}`));
  const [objectSel, layerIn, infillIn, patternSel, tempIn, speedIn] = ids;
  const playBtn = $("print-play");
  const scrub = $("print-scrub");
  const rateSel = $("print-rate");
  const state = { result: slice(DEFAULTS), time: 0, playing: false, rate: 1, autoplayed: false, lastLayerLabel: -1 };
  const cache = { key: "", upto: 0, canvas: document.createElement("canvas") };

  const isoCanvas = managedCanvas($("print-iso"), drawIso, { aspect: 0.8, minHeight: 220, maxHeight: 420 });
  const layerCanvas = managedCanvas($("print-layerview"), drawLayer, { aspect: 0.8, minHeight: 220, maxHeight: 420 });

  const runner = loop((dt) => {
    if (!state.playing) return false;
    if (!isoCanvas.visible && !layerCanvas.visible) return false; // paused off-screen
    const total = state.result.totals.time;
    state.time = Math.min(total, state.time + (dt * state.rate * total) / PLAYBACK_SECONDS);
    if (state.time >= total) setPlaying(false);
    update();
    return state.playing;
  });

  const onVisible = (visible) => {
    if (visible && !state.autoplayed && !reducedMotion()) {
      state.autoplayed = true;
      setPlaying(true);
    }
    if (visible && state.playing) runner.start();
  };
  isoCanvas.onVisible = onVisible;
  layerCanvas.onVisible = onVisible;

  function settingsFromInputs() {
    return normalizeSettings({
      object: objectSel.value,
      pattern: patternSel.value,
      layerHeight: layerIn.value,
      infill: infillIn.value,
      temperature: tempIn.value,
      speed: speedIn.value,
    });
  }

  function reslice() {
    const fraction = state.result.totals.time ? state.time / state.result.totals.time : 0;
    state.result = slice(settingsFromInputs());
    state.time = fraction * state.result.totals.time;
    cache.key = "";
    update();
    renderWarnings();
  }

  function setPlaying(on) {
    state.playing = on;
    playBtn.textContent = on ? app.ui().pause : app.ui().play;
    playBtn.setAttribute("aria-pressed", String(on));
    if (on) {
      if (state.time >= state.result.totals.time) state.time = 0;
      runner.start();
    } else runner.stop();
  }

  function current() {
    return positionAt(state.result, state.time);
  }

  function update() {
    const { result } = state;
    const lang = app.lang();
    const ui = app.ui();
    const pos = current();
    const total = result.totals.layers;
    const shownLayer = pos.done ? total : pos.layer + 1;
    const z = (pos.done ? total : pos.layer + 1) * result.settings.layerHeight;
    $("read-layer").textContent = ui.readLayerValue(num(shownLayer, lang), num(total, lang), num(z, lang, 2));
    $("read-elapsed").textContent = ui.readElapsedValue(duration(state.time, lang), duration(result.totals.time, lang));
    $("read-time").textContent = duration(result.totals.time, lang);
    $("read-filament").textContent = metres(result.totals.filamentLength, lang);
    $("read-mass").textContent = grams(result.totals.mass, lang);
    $("read-flow").textContent = ui.readFlowValue(num(result.flow.demand, lang, 1), num(result.flow.capacity, lang, 1));
    const layer = result.layers[pos.layer];
    const move = Math.min(Math.max(1, pos.move), layer.xs.length - 1);
    $("print-gcode").textContent = gcodeFor(result, pos.layer, move) || "–";
    scrub.value = String(Math.round((state.time / result.totals.time) * 1000));
    scrub.setAttribute("aria-valuetext", ui.readLayerValue(num(shownLayer, lang), num(total, lang), num(z, lang, 2)));
    if (shownLayer !== state.lastLayerLabel) {
      state.lastLayerLabel = shownLayer;
      const name = ui.objects[result.settings.object];
      $("print-iso").setAttribute("aria-label", ui.isoCanvasLabel(num(pos.done ? total : pos.layer, lang), num(total, lang), name));
      $("print-layerview").setAttribute("aria-label", ui.layerCanvasLabel(num(shownLayer, lang), num(total, lang)));
    }
    isoCanvas.request();
    layerCanvas.request();
  }

  function renderWarnings() {
    const ui = app.ui();
    const list = $("print-warnings");
    const w = state.result.warnings;
    list.replaceChildren(...(w.length ? w.map((key) => el("li", { text: ui.warnings[key], dataset: { warning: key } })) : [el("li", { className: "ok", text: ui.noWarnings })]));
  }

  function drawIso(ctx, width, height, colors) {
    const { result } = state;
    const obj = result.object;
    const iso = isoProjector(width, height, obj.extent, obj.height);
    const pos = current();
    const doneLayers = pos.done ? result.layers.length : pos.layer;
    const dpr = $("print-iso").width / width;
    const key = [result.settings.object, result.settings.layerHeight, result.settings.infill, result.settings.pattern, width, height, dpr, colors.plate, colors["c-outer"]].join("|");
    const off = cache.canvas;
    const octx = off.getContext("2d");
    if (cache.key !== key || doneLayers < cache.upto) {
      off.width = Math.round(width * dpr);
      off.height = Math.round(height * dpr);
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawPlate(octx, iso, colors);
      cache.key = key;
      cache.upto = 0;
    }
    const h = result.settings.layerHeight;
    for (let i = cache.upto; i < doneLayers; i += 1) {
      const layer = result.layers[i];
      drawSlab(octx, iso, layer.outline, layer.z - h, layer.z, colors["c-outer"], i % 2 ? 0.94 : 1);
    }
    cache.upto = doneLayers;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(off, 0, 0);
    ctx.restore();
    if (pos.done) return;
    // The layer being printed: its toolpath so far, at its height.
    const layer = result.layers[pos.layer];
    const zTop = layer.z;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(1, iso.k * 0.45);
    let lastKind = -1;
    ctx.beginPath();
    for (let i = 1; i < Math.min(pos.move, layer.xs.length); i += 1) {
      const kind = layer.kinds[i];
      if (kind === KIND.travel) continue;
      if (kind !== lastKind) {
        ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle = colors[KIND_COLOR[kind]];
        lastKind = kind;
      }
      ctx.moveTo(...iso.project(layer.xs[i - 1], layer.ys[i - 1], zTop));
      ctx.lineTo(...iso.project(layer.xs[i], layer.ys[i], zTop));
    }
    ctx.stroke();
    // Nozzle.
    const [nx, ny] = iso.project(pos.x, pos.y, zTop);
    const s = Math.max(5, iso.k * 1.6);
    ctx.fillStyle = colors.fg;
    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.lineTo(nx - s * 0.6, ny - s);
    ctx.lineTo(nx + s * 0.6, ny - s);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(nx - s * 0.9, ny - s * 2.2, s * 1.8, s * 1.2);
  }

  function drawLayer(ctx, width, height, colors) {
    const { result } = state;
    const pos = current();
    const layer = result.layers[pos.done ? result.layers.length - 1 : pos.layer];
    const E = result.object.extent * 1.12;
    const k = Math.min(width, height) / (2 * E);
    const ox = width / 2;
    const oy = height / 2;
    const P = (x, y) => [ox + x * k, oy - y * k];
    ctx.fillStyle = colors.plate;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = shade(colors.fg, 1, 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [x, y] of layer.outline) ctx.lineTo(...P(x, y));
    ctx.closePath();
    ctx.stroke();
    const doneUpTo = pos.done ? layer.xs.length : pos.move;
    const pass = (from, to, alpha, width_) => {
      for (const kind of [KIND.travel, KIND.solid, KIND.infill, KIND.inner, KIND.outer]) {
        ctx.beginPath();
        ctx.strokeStyle = shade(colors[KIND_COLOR[kind]], 1, kind === KIND.travel ? alpha * 0.8 : alpha);
        ctx.lineWidth = kind === KIND.travel ? 1 : width_;
        ctx.setLineDash(kind === KIND.travel ? [3, 3] : []);
        for (let i = Math.max(1, from); i < to; i += 1) {
          if (layer.kinds[i] !== kind) continue;
          ctx.moveTo(...P(layer.xs[i - 1], layer.ys[i - 1]));
          ctx.lineTo(...P(layer.xs[i], layer.ys[i]));
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
    };
    ctx.lineCap = "round";
    pass(1, layer.xs.length, 0.18, Math.max(1, k * 0.45));
    pass(1, doneUpTo, 1, Math.max(1.2, k * 0.45));
    if (!pos.done) {
      const [nx, ny] = P(pos.x, pos.y);
      ctx.fillStyle = colors.fg;
      ctx.beginPath();
      ctx.arc(nx, ny, Math.max(3, k * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function jumpLayer(delta) {
    setPlaying(false);
    const { layers, totals } = state.result;
    const pos = current();
    const target = (pos.done ? layers.length : pos.layer) + delta;
    if (target >= layers.length) state.time = totals.time;
    else state.time = Math.max(0, layers[Math.max(0, target)].t[0]);
    update();
  }

  function renderOptions() {
    const ui = app.ui();
    const keep = (sel, values, label, current) => {
      sel.replaceChildren(...values.map((v) => el("option", { value: String(v), text: label(v) })));
      sel.value = String(current);
    };
    keep(objectSel, OBJECT_IDS, (v) => ui.objects[v], state.result.settings.object);
    keep(patternSel, PATTERNS, (v) => ui.patterns[v], state.result.settings.pattern);
    keep(rateSel, RATES, (v) => ui.playbackOption(num(v, app.lang(), v < 1 ? 1 : 0)), state.rate);
    $("print-legend").replaceChildren(
      ...["outer", "inner", "infill", "solid", "travel"].map((k) => el("li", {}, [el("span", { className: `swatch sw-${k}`, "aria-hidden": "true" }), el("span", { text: ui.legend[k] })])),
    );
    $("print-reduced").hidden = !reducedMotion();
  }

  function renderOutputs() {
    const lang = app.lang();
    $("print-layer-out").textContent = unit(Number(layerIn.value), "mm", lang, 2);
    $("print-infill-out").textContent = percent(Number(infillIn.value), lang);
    $("print-temp-out").textContent = unit(Number(tempIn.value), "°C", lang);
    $("print-speed-out").textContent = unit(Number(speedIn.value), "mm/s", lang);
  }

  for (const input of ids) {
    input.addEventListener(input.tagName === "SELECT" ? "change" : "input", () => {
      renderOutputs();
      reslice();
    });
  }
  playBtn.addEventListener("click", () => setPlaying(!state.playing));
  $("print-prev").addEventListener("click", () => jumpLayer(-1));
  $("print-next").addEventListener("click", () => jumpLayer(1));
  $("print-restart").addEventListener("click", () => {
    state.time = 0;
    update();
  });
  scrub.addEventListener("input", () => {
    setPlaying(false);
    state.time = (Number(scrub.value) / 1000) * state.result.totals.time;
    update();
  });
  rateSel.addEventListener("change", () => {
    state.rate = RATES.includes(Number(rateSel.value)) ? Number(rateSel.value) : 1;
  });
  onMotionChange((reduced) => {
    $("print-reduced").hidden = !reduced;
    if (reduced) setPlaying(false);
  });

  const assumptions = document.querySelector('[data-list="assumptions"]');
  return {
    setLang() {
      renderOptions();
      renderOutputs();
      renderWarnings();
      assumptions.replaceChildren(...TEXT.assumptions[app.lang()].map((t) => el("li", { text: t })));
      playBtn.textContent = state.playing ? app.ui().pause : app.ui().play;
      state.lastLayerLabel = -1;
      update();
    },
    /** For tests and debugging: the current slice and time. */
    state,
    layerAt: (t) => lastAtOrBelow(state.result.starts, t),
  };
}
