// The four experiments on the page. Nothing here flashes: every change happens once, and calmly.
import { $, h, s, setText } from "./dom.js?v=6dd9f9a108";
import { fill, fixed } from "./format.js?v=6dd9f9a108";
import { makeRandom } from "./prng.js?v=6dd9f9a108";
import { refs } from "./sections.js?v=6dd9f9a108";
import { ARROWS, BLIND_ANGLE, CARD_CM, DEFAULT_PX_PER_CM, EXPERIMENTS, STARE_SECONDS, TRIALS, arrowError, arrowStart, median, newRun, pixelsPerCm, react, viewingDistance, waitTime } from "./senses.js?v=6dd9f9a108";
import { VIEW_SOURCES } from "./sources.js?v=6dd9f9a108";

export function makeSenses(ctx) {
  const { state } = ctx;
  const random = makeRandom(Date.now());

  // --- Blind spot ---
  let leftEye = false;
  let pxPerCm = DEFAULT_PX_PER_CM;
  function drawBlind() {
    const { t, lang } = ctx;
    setText($("blind-how"), leftEye ? t.blindHowLeft : t.blindHow);
    $("blind-swap").setAttribute("aria-pressed", String(leftEye));
    const width = $("blind-paper").clientWidth;
    if (!width) return;
    const height = 130;
    const gap = (width - 60) * (Number($("blind-gap").value) / 100);
    const start = (width - gap) / 2;
    const [cross, dot] = leftEye ? [start + gap, start] : [start, start + gap];
    const radius = Math.min(16, Math.max(6, gap * 0.045));
    const svg = $("blind-svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.replaceChildren(s("path", { class: "ink-line", d: `M${cross - 10} 65h20M${cross} 55v20` }), s("circle", { class: "ink", cx: dot, cy: 65, r: radius }));
    const cm = gap / pxPerCm;
    const at = (angle) => fixed(viewingDistance(cm, angle), lang);
    setText($("blind-label"), fill(t.blindPicture, { gap: fixed(cm, lang, 1) }));
    setText($("blind-result"), fill(t.blindResult, { mid: at(BLIND_ANGLE.mid), near: at(BLIND_ANGLE.high), far: at(BLIND_ANGLE.low), gap: fixed(cm, lang, 1) }));
  }
  function drawCard() {
    const px = Number($("card-width").value);
    pxPerCm = pixelsPerCm(px);
    $("card-svg").setAttribute("width", String(px));
    $("card-svg").querySelector("rect").setAttribute("width", String(px - 2));
    drawBlind();
  }
  $("card-width").value = String(Math.round(CARD_CM * DEFAULT_PX_PER_CM));
  $("card-width").addEventListener("input", drawCard);
  $("blind-gap").addEventListener("input", drawBlind);
  $("blind-swap").addEventListener("click", () => { leftEye = !leftEye; drawBlind(); });
  new ResizeObserver(drawBlind).observe($("blind-paper"));

  // --- Reaction time ---
  let run = newRun();
  let timer = 0;
  let signalAt = 0;
  let handledAt = -Infinity;
  function drawReaction() {
    const { t, lang } = ctx;
    const pad = $("reaction-pad");
    pad.dataset.phase = run.phase;
    const texts = { idle: t.reactionIdle, waiting: t.reactionWait, signal: t.reactionNow, early: t.reactionEarly };
    setText($("reaction-text"), texts[run.phase] ?? fill(t.reactionResult, { n: fixed(run.last, lang) }));
    setText($("reaction-start"), run.phase === "done" ? t.reactionNew : run.results.length || run.phase === "early" ? t.reactionAgain : t.reactionStart);
    $("reaction-start").disabled = run.phase === "waiting" || run.phase === "signal";
    setText($("reaction-list"), run.results.length ? fill(t.reactionTries, { list: `${run.results.map((v) => fixed(v, lang)).join(", ")} ms (${run.results.length}/${TRIALS})` }) : t.reactionNone);
    setText($("reaction-out"), run.phase === "done" ? fill(t.reactionMedian, { n: fixed(median(run.results), lang), early: run.falseStarts }) : "");
  }
  function startTry() {
    clearTimeout(timer);
    run = react(run, "start");
    drawReaction();
    $("reaction-pad").focus();
    timer = setTimeout(() => requestAnimationFrame(() => {
      if (run.phase !== "waiting") return;
      run = react(run, "signal");
      drawReaction();
      signalAt = performance.now();
    }), waitTime(random));
  }
  function press(time) {
    handledAt = performance.now();
    if (run.phase === "waiting" || run.phase === "signal") {
      clearTimeout(timer);
      run = react(run, "press", time - signalAt);
      drawReaction();
    } else if (run.phase === "idle") startTry();
  }
  function stopReaction() {
    clearTimeout(timer);
    if (run.phase === "waiting" || run.phase === "signal") { run = { ...run, phase: "idle" }; drawReaction(); }
  }
  $("reaction-pad").addEventListener("pointerdown", (event) => { if (event.button === 0) press(performance.now()); });
  $("reaction-pad").addEventListener("keydown", (event) => { if ((event.key === " " || event.key === "Enter") && !event.repeat) press(performance.now()); });
  // A click without a pointer or a key (assistive technology) counts too, but never twice.
  $("reaction-pad").addEventListener("click", () => { if (performance.now() - handledAt > 1000) press(performance.now()); });
  $("reaction-start").addEventListener("click", startTry);

  // --- Afterimage ---
  let stare = 0;
  let left = 0;
  function drawAfter(phase) {
    const { t } = ctx;
    $("after-paper").dataset.phase = phase;
    setText($("after-label"), phase === "grey" ? t.afterGrey : t.afterPicture);
    setText($("after-start"), phase === "stare" ? t.afterStop : t.afterStart);
    setText($("after-count"), phase === "stare" ? fill(t.afterLeft, { n: left }) : "");
    setText($("after-out"), phase === "grey" ? t.afterNow : "");
  }
  function stopAfter(phase = "idle") { clearInterval(stare); stare = 0; drawAfter(phase); }
  $("after-start").addEventListener("click", () => {
    if (stare) { stopAfter(); return; }
    left = STARE_SECONDS;
    stare = setInterval(() => { left -= 1; if (left > 0) drawAfter("stare"); else stopAfter("grey"); }, 1000);
    drawAfter("stare");
  });
  $("after-show").addEventListener("click", () => stopAfter("grey"));

  // --- Arrow illusion ---
  let arrowTold = null;
  function drawArrows() {
    const { t, lang } = ctx;
    const value = Number($("arrows-range").value);
    const line = (cx, y, length, fin) => { const [a, b] = [cx - length / 2, cx + length / 2]; return `M${a} ${y}H${b}M${a + fin} ${y - 14}L${a} ${y}L${a + fin} ${y + 14}M${b - fin} ${y - 14}L${b} ${y}L${b - fin} ${y + 14}`; };
    $("arrows-svg").replaceChildren(s("path", { class: "ink-line", d: line(150, 45, 140, 22) }), s("path", { class: "ink-line", id: "arrows-own", d: line(168, 125, 1.4 * value, -22) }));
    if (arrowTold !== null) {
      const error = arrowError(arrowTold);
      setText($("arrows-out"), error === 0 ? t.arrowsExact : fill(t.arrowsResult, { n: fixed(Math.abs(error), lang), way: error < 0 ? t.arrowsShort : t.arrowsLong }));
    } else setText($("arrows-out"), "");
    setText($("arrows-check"), arrowTold === null ? t.arrowsCheck : t.arrowsAgain);
  }
  Object.assign($("arrows-range"), { min: ARROWS.min, max: ARROWS.max, step: 1 });
  $("arrows-range").value = String(arrowStart(random));
  const setArrow = (value) => { $("arrows-range").value = String(value); arrowTold = null; drawArrows(); };
  $("arrows-range").addEventListener("input", () => setArrow($("arrows-range").value));
  $("arrows-less").addEventListener("click", () => setArrow(Number($("arrows-range").value) - 1));
  $("arrows-more").addEventListener("click", () => setArrow(Number($("arrows-range").value) + 1));
  $("arrows-check").addEventListener("click", () => {
    if (arrowTold !== null) { setArrow(arrowStart(random)); return; }
    arrowTold = Number($("arrows-range").value);
    drawArrows();
  });

  function show() {
    for (const id of EXPERIMENTS) $(`ex-${id}`).hidden = id !== state.experiment;
    for (const b of $("experiments").children) b.setAttribute("aria-pressed", String(b.dataset.experiment === state.experiment));
    if (state.experiment === "blind") drawBlind();
  }
  function stop() { stopReaction(); if (stare) stopAfter(); }
  $("experiments").addEventListener("click", (event) => {
    const id = event.target.closest("[data-experiment]")?.dataset.experiment;
    if (!id || id === state.experiment) return;
    stop();
    state.experiment = id;
    show();
    ctx.changed();
  });

  return {
    /** Ends what is running: when another view or experiment is opened. */
    stop,
    show,
    refresh() {
      const { t } = ctx;
      $("experiments").replaceChildren(...EXPERIMENTS.map((id) => h("button", { type: "button", class: "btn", text: t.experiments[id], attrs: { "data-experiment": id } })));
      setText($("after-how"), fill(t.afterHow, { n: STARE_SECONDS }));
      $("se-refs").replaceChildren(refs(VIEW_SOURCES.senses, t));
      drawReaction();
      drawAfter($("after-paper").dataset.phase);
      drawArrows();
      drawCard();
      show();
    },
  };
}
