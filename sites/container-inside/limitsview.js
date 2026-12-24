// Draws the three meters of the limits part.
import { $, h, showVariant, variants } from "./dom.js?v=c8717b70ed";
import { fill, number } from "./format.js?v=c8717b70ed";
import { options } from "./layersview.js?v=c8717b70ed";
import { CPU, HOST, LOADS, MEMORY, PIDS, level, limitFiles, limitFlags } from "./limits.js?v=c8717b70ed";

const METERS = ["memory", "cpu", "pids"];
const SVG = "http://www.w3.org/2000/svg";
const svg = (tag, attrs) => {
  const el = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
};
export function buildLimits(s, lang, t) {
  options($("load"), LOADS.map((id) => [id, t.loads[id]]), s.load);
  options($("memory"), MEMORY.map((n) => [n, n ? `${n} MB` : t.noLimit]), s.memory);
  options($("cpu"), CPU.map((n) => [n, n ? number(n, lang, 1) : t.noLimit]), s.cpu);
  options($("pids"), PIDS.map((n) => [n, n || t.noLimit]), s.pids);
  $("meters").replaceChildren(...METERS.map((id) => {
    const drawing = svg("svg", { class: "bar", viewBox: "0 0 100 6", preserveAspectRatio: "none", "aria-hidden": "true", focusable: "false" });
    drawing.append(svg("rect", { class: "bar-room", width: 100, height: 6 }), svg("rect", { class: "bar-fill", width: 0, height: 6 }));
    return h("div", { class: "meter", attrs: { "data-meter": id } }, h("dt", { text: t[id] }), h("dd", {}, h("span", { class: "meter-text" }), drawing));
  }));
  variants($("limit-state"), Object.entries(t.limitState).map(([id, text]) => [id, h("p", { class: `verdict ${KIND[id] ?? "plain"}`, text })]));
}
const KIND = { ready: "good", calm: "good", downMemory: "bad", downPids: "bad", slow: "bad", killing: "bad" };
/** Which sentence tells what is going on. */
export function limitState(s) {
  if (s.step === 0) return "ready";
  if (s.host === "down") return s.memory || s.load === "bomb" ? "downPids" : "downMemory";
  if (s.kills && s.ended) return "oom";
  if (s.kills) return "killing";
  if (s.refused) return "capped";
  if (s.cpu && s.waitedPeriods) return "throttled";
  return s.host === "slow" ? "slow" : "calm";
}
export function drawLimits(s, lang, t) {
  const all = s.cpu || HOST.cpus;
  const values = {
    memory: [level(s.used, s.memory || HOST.memory), fill(t.meter.memory, { used: number(s.used, lang), roof: number(s.memory || HOST.memory, lang) })],
    cpu: [level(s.share, all), fill(t.meter.cpu, { share: number(s.share, lang, 1), all: number(all, lang, 1) })],
    pids: [level(s.procs, s.pids || HOST.pids), fill(t.meter.pids, { n: number(s.procs, lang), roof: number(s.pids || HOST.pids, lang) })],
  };
  for (const id of METERS) {
    const meter = $("meters").querySelector(`[data-meter="${id}"]`);
    meter.querySelector(".bar-fill").setAttribute("width", (values[id][0] * 100).toFixed(2));
    meter.classList.toggle("full", values[id][0] >= 0.995);
    meter.querySelector(".meter-text").textContent = values[id][1];
  }
  showVariant($("limit-state"), limitState(s));
  $("limit-more").textContent = [s.waitedPeriods ? fill(t.waitedText, { n: s.waitedPeriods, total: s.step }) : "", s.refused ? fill(t.refusedText, { n: number(s.refused, lang) }) : ""].filter(Boolean).join(" ") || "\u00a0";
  $("limit-files").textContent = `docker run ${limitFlags(s)}`.trim() + `\n\n${limitFiles(s)}`;
}
