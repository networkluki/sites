// Sonar tab of the lab panel: echo times from the current depth to the seafloor and to
// the surface, an echo-sounder trace and a "ping" button. update() runs in the scroll
// frame and only writes to the DOM.
import { SONAR_PLAYBACK, TRACE_MAX_SECONDS, echoWrites, sonarReadings, traceX } from "./sonar.js";
import { svgEl } from "./dom.js";

const W = 240;
const BASE = 50; // y of the time axis in the 240×66 viewBox

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

// deps: sound (OceanSound), depth() -> current depth
export function createSonar(t, deps) {
  const $ = (id) => document.getElementById(id);
  const els = {
    ping: $("sonar-ping"),
    trace: $("sonar-trace"),
    bottom: $("sonar-bottom"),
    surface: $("sonar-surface"),
    status: $("sonar-status"),
  };
  let shown = { s: -1, b: -1 };

  const spike = (cls, h) => svgEl("g", { class: cls }, [svgEl("path", { d: `M0 ${BASE} L0 ${BASE - h}` })]);
  const ticks = [];
  for (let s = 0; s <= TRACE_MAX_SECONDS; s += 5) {
    const x = traceX(s, W - 12) + 6;
    ticks.push(svgEl("path", { class: "sonar-tick", d: `M${x} ${BASE} L${x} ${BASE + 4}` }));
    const label = svgEl("text", { class: "sonar-tick-label", x, y: BASE + 14, "text-anchor": s === 0 ? "start" : s === TRACE_MAX_SECONDS ? "end" : "middle" });
    label.textContent = s === TRACE_MAX_SECONDS ? `${s} s` : String(s);
    ticks.push(label);
  }
  const surfaceEcho = spike("echo echo-surface", 18);
  const bottomEcho = spike("echo echo-bottom", 30);
  const sweep = svgEl("path", { class: "sonar-sweep", d: `M0 ${BASE - 40} L0 ${BASE}` });
  const sweepGroup = svgEl("g", { transform: "translate(6 0)" }, [sweep]);
  els.trace.append(
    svgEl("svg", { viewBox: `0 0 ${W} 66`, "aria-hidden": "true", focusable: "false" }, [
      svgEl("path", { class: "sonar-axis", d: `M6 ${BASE} L${W - 6} ${BASE}` }),
      ...ticks,
      svgEl("g", { transform: "translate(6 0)" }, [spike("echo echo-out", 40), surfaceEcho, bottomEcho]),
      sweepGroup,
    ]),
  );

  function format(r) {
    const ui = t.ui();
    return {
      bottom: ui.sonarReading(t.metres(r.toBottom), ui.seconds(t.fmt(r.bottomSeconds, 1))),
      surface: ui.sonarReading(t.metres(r.toSurface), ui.seconds(t.fmt(r.surfaceSeconds, 1))),
    };
  }

  function update(depth) {
    const r = sonarReadings(depth);
    const text = format(r);
    setText(els.bottom, text.bottom);
    setText(els.surface, text.surface);
    const s = traceX(r.surfaceSeconds, W - 12);
    const b = traceX(r.bottomSeconds, W - 12);
    const next = echoWrites(shown, s, b);
    if (next.writeS) surfaceEcho.setAttribute("transform", `translate(${s.toFixed(1)} 0)`);
    if (next.writeB) bottomEcho.setAttribute("transform", `translate(${b.toFixed(1)} 0)`);
    shown = next.shown;
  }

  function ping() {
    const r = sonarReadings(deps.depth());
    const surfaceDelay = r.surfaceSeconds / SONAR_PLAYBACK;
    const bottomDelay = r.bottomSeconds / SONAR_PLAYBACK;
    const trace = els.trace;
    trace.style.setProperty("--sweep-x", `${traceX(r.bottomSeconds, W - 12).toFixed(1)}px`);
    trace.style.setProperty("--sweep-dur", `${Math.max(0.05, bottomDelay).toFixed(3)}s`);
    trace.style.setProperty("--echo-s", `${surfaceDelay.toFixed(3)}s`);
    trace.style.setProperty("--echo-b", `${bottomDelay.toFixed(3)}s`);
    trace.classList.remove("pinging");
    void trace.getBoundingClientRect(); // restart the CSS animations (click only, not per frame)
    trace.classList.add("pinging");
    const played = deps.sound.ping([
      [surfaceDelay, 0.06],
      [bottomDelay, 0.09],
    ]);
    const ui = t.ui();
    const text = ui.sonarPinged(ui.seconds(t.fmt(r.bottomSeconds, 1)), ui.seconds(t.fmt(r.surfaceSeconds, 1)));
    els.status.textContent = played ? text : `${text} ${ui.sonarSoundOff}`;
    els.status.dataset.played = String(played);
  }

  els.ping.addEventListener("click", ping);

  return {
    render: (depth) => {
      els.status.textContent = "";
      update(depth);
    },
    update,
  };
}
