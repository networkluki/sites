// DOM and canvas for the print-failure detector toy. Logic lives in detector.js.
import { $, el, loop, managedCanvas } from "./dom.js";
import { num, percent } from "./format.js";
import { FAILURES, FRAME, FRAMES_PER_LAYER, PERSISTENCE, PX, THRESHOLD, TOTAL_FRAMES, createDetector, detectStep, layersAt, normalizeScenario, renderFrame } from "./detector.js";

const FPS = 8;
const LATEST_FAIL_AT = FRAME.layers - 6;
const CAMERA_COLORS = { [PX.bg]: [16, 21, 27], [PX.bed]: [92, 100, 112], [PX.plastic]: [245, 158, 11], [PX.nozzle]: [203, 213, 225] };

export function initDetector(app) {
  const canvasEl = $("cam-canvas");
  const failureSel = $("cam-failure");
  const noiseIn = $("cam-noise");
  const thresholdIn = $("cam-threshold");
  const state = {
    scenario: normalizeScenario({ failure: "none", noise: Number(noiseIn.value), seed: 1 }),
    frame: 0,
    det: createDetector({ threshold: Number(thresholdIn.value) }),
    current: null,
    playing: false,
    acc: 0,
    ignored: new Set(),
    injectedAt: null,
    message: "ready",
  };
  const image = new ImageData(FRAME.w, FRAME.h);
  const off = document.createElement("canvas");
  off.width = FRAME.w;
  off.height = FRAME.h;

  const view = managedCanvas(canvasEl, draw, { aspect: FRAME.h / FRAME.w, minHeight: 180, maxHeight: 420 });
  const runner = loop((dt) => {
    if (!state.playing || !view.visible) return false;
    state.acc += dt;
    while (state.acc >= 1 / FPS && state.playing) {
      state.acc -= 1 / FPS;
      nextFrame();
    }
    return state.playing;
  });
  view.onVisible = (visible) => {
    if (visible && state.playing) runner.start();
  };

  function draw(ctx, width, height) {
    const frame = state.current ?? renderFrame(state.scenario, state.frame);
    for (let i = 0; i < frame.px.length; i += 1) {
      const [r, g, b] = CAMERA_COLORS[frame.px[i]];
      image.data[i * 4] = r;
      image.data[i * 4 + 1] = g;
      image.data[i * 4 + 2] = b;
      image.data[i * 4 + 3] = 255;
    }
    off.getContext("2d").putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, width, height);
    const sx = width / FRAME.w;
    const sy = height / FRAME.h;
    // The printer's plan: where the part should be.
    const done = Math.floor(layersAt(state.frame));
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = "rgba(122, 180, 245, 0.8)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(FRAME.x0 * sx, (FRAME.bedY - done) * sy, (FRAME.x1 - FRAME.x0) * sx, done * sy);
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.font = `${Math.max(11, Math.round(height / 22))}px ui-monospace, monospace`;
    ctx.fillText(`CAM 1 · ${app.ui().readLayer} ${Math.min(FRAME.layers, done + 1)}`, 8, 18);
    if (state.det.alarm) {
      ctx.fillStyle = "rgba(179, 38, 30, 0.9)";
      ctx.fillRect(0, height - 30, width, 30);
      ctx.fillStyle = "#fff";
      ctx.fillText(`⚠ ${app.ui().failures[state.det.alarm.kind]}`, 8, height - 10);
    }
  }

  function nextFrame() {
    if (state.frame >= TOTAL_FRAMES) {
      state.message = "done";
      setPlaying(false);
      render();
      return;
    }
    state.frame += 1;
    state.current = renderFrame(state.scenario, state.frame);
    let det = detectStep(state.det, state.current);
    if (det.alarm && state.ignored.has(det.alarm.kind)) {
      const other = FAILURES.find((k) => !state.ignored.has(k) && det.streak[k] >= PERSISTENCE);
      det = { ...det, alarm: other ? { kind: other, confidence: det.confidences[other], frame: state.frame } : null };
    }
    state.det = det;
    if (det.alarm) {
      state.message = "alarm";
      setPlaying(false);
    } else if (state.frame >= TOTAL_FRAMES) {
      state.message = "done";
      setPlaying(false);
    } else state.message = "printing";
    render();
  }

  function setPlaying(on) {
    state.playing = on && !state.det.alarm && state.frame < TOTAL_FRAMES;
    $("cam-play").textContent = state.playing ? app.ui().camPause : app.ui().camPlay;
    $("cam-play").setAttribute("aria-pressed", String(state.playing));
    if (state.playing) runner.start();
    else runner.stop();
  }

  function restart() {
    setPlaying(false);
    state.scenario = normalizeScenario({ failure: "none", noise: Number(noiseIn.value), seed: (state.scenario.seed % 1000) + 1 });
    state.frame = 0;
    state.current = null;
    state.det = createDetector({ threshold: Number(thresholdIn.value) });
    state.ignored = new Set();
    state.injectedAt = null;
    state.message = "ready";
    render();
  }

  function render() {
    const ui = app.ui();
    const lang = app.lang();
    const layer = Math.min(FRAME.layers, Math.floor(layersAt(state.frame)) + 1);
    let status = "";
    if (state.message === "ready") status = ui.camReady;
    else if (state.message === "done") status = ui.camDone;
    else if (state.message === "alarm" && state.det.alarm) {
      const a = state.det.alarm;
      status = ui.camAlarm(ui.failures[a.kind], percent(a.confidence * 100, lang), num(Math.floor(a.frame / FRAMES_PER_LAYER) + 1, lang));
    } else status = ui.camPrinting(num(layer, lang), num(FRAME.layers, lang));
    $("cam-status").textContent = status;
    $("cam-status").classList.toggle("error", state.message === "alarm");
    $("cam-resume").hidden = state.message !== "alarm";
    $("cam-inject").disabled = state.injectedAt !== null || state.message === "done";
    canvasEl.setAttribute("aria-label", ui.camCanvasLabel(num(layer, lang), status));
    $("cam-noise-out").textContent = percent(Number(noiseIn.value) * 100, lang);
    $("cam-threshold-out").textContent = percent(Number(thresholdIn.value) * 100, lang);
    const threshold = state.det.threshold;
    $("cam-meters").replaceChildren(
      ...FAILURES.map((kind) => {
        const c = state.det.confidences[kind] ?? 0;
        const fill = el("span", { className: `meter-fill${c >= threshold ? " hot" : ""}` });
        fill.style.setProperty("inline-size", `${Math.round(c * 100)}%`);
        const mark = el("span", { className: "meter-mark", "aria-hidden": "true" });
        mark.style.setProperty("inset-inline-start", `${Math.round(threshold * 100)}%`);
        return el("li", { dataset: { kind } }, [
          el("span", { text: ui.failures[kind] }),
          el("span", { className: "meter-value", text: percent(c * 100, lang) }),
          el("span", { className: "meter-bar", "aria-hidden": "true" }, [fill, mark]),
        ]);
      }),
    );
    view.request();
  }

  $("cam-play").addEventListener("click", () => {
    if (state.frame >= TOTAL_FRAMES) restart();
    if (state.message === "ready") state.message = "printing";
    setPlaying(!state.playing);
    render();
  });
  $("cam-step").addEventListener("click", () => {
    setPlaying(false);
    if (state.det.alarm) return;
    nextFrame();
    view.flush();
  });
  $("cam-restart").addEventListener("click", restart);
  $("cam-resume").addEventListener("click", () => {
    if (state.det.alarm) state.ignored.add(state.det.alarm.kind);
    state.det = { ...state.det, alarm: null, streak: Object.fromEntries(FAILURES.map((k) => [k, 0])) };
    state.message = "printing";
    render();
    setPlaying(true);
  });
  $("cam-inject").addEventListener("click", () => {
    const ui = app.ui();
    const kind = FAILURES.includes(failureSel.value) ? failureSel.value : null;
    const failAt = Math.max(6, Math.floor(layersAt(state.frame)) + 1);
    if (!kind) return;
    if (failAt > LATEST_FAIL_AT) {
      $("cam-injected").textContent = ui.camTooLate;
      return;
    }
    state.scenario = normalizeScenario({ ...state.scenario, failure: kind, failAt });
    state.injectedAt = failAt;
    $("cam-injected").textContent = ui.injected(ui.failures[kind], num(failAt + 1, app.lang()));
    render();
  });
  noiseIn.addEventListener("input", () => {
    state.scenario = normalizeScenario({ ...state.scenario, noise: Number(noiseIn.value) });
    render();
  });
  thresholdIn.addEventListener("input", () => {
    state.det = { ...state.det, threshold: Math.min(THRESHOLD.max, Math.max(THRESHOLD.min, Number(thresholdIn.value) || THRESHOLD.initial)) };
    render();
  });

  function renderOptions() {
    const ui = app.ui();
    const value = failureSel.value || "spaghetti";
    failureSel.replaceChildren(...FAILURES.map((f) => el("option", { value: f, text: ui.failures[f] })));
    failureSel.value = value;
    $("cam-play").textContent = state.playing ? ui.camPause : ui.camPlay;
    if (state.injectedAt !== null) $("cam-injected").textContent = ui.injected(ui.failures[state.scenario.failure], num(state.injectedAt + 1, app.lang()));
  }

  return {
    setLang() {
      renderOptions();
      render();
      const rules = document.querySelector('[data-list="camRules"]');
      rules.replaceChildren(...app.text("camRules").map((t) => el("li", { text: t })));
    },
    state,
  };
}
