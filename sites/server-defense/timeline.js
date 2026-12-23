// The timeline of fail2ban: a cross for every failure and a bar for every ban, one row for each address.
import { h } from "./dom.js?v=9f23131f69";
import { clock, fill } from "./format.js?v=9f23131f69";
import { s } from "./pipeline.js?v=9f23131f69";

export const MAX_ROWS = 8;
const ROW = 36;
const LEFT = 6;

/** The rows: the addresses in the order of their first failure, with their failures and bans. Pure. */
export function timelineRows({ failures, bans }) {
  const rows = new Map();
  for (const f of failures) {
    const key = `${f.jail} ${f.ip}`;
    if (!rows.has(key)) rows.set(key, { ip: f.ip, jail: f.jail, failures: [], bans: [] });
    rows.get(key).failures.push(f.t);
  }
  for (const b of bans) rows.get(`${b.jail} ${b.ip}`)?.bans.push(b);
  return [...rows.values()];
}
/** The latest failures and bans as text, newest first. Pure. */
export function eventTexts({ failures, bans }, t, count = 6) {
  const all = [...failures.map((f) => ({ t: f.t, order: 0, text: `${f.ip} (${f.jail}): ${t.tlFail}` })), ...bans.map((b) => ({ t: b.start, order: 1, text: `${b.ip} (${b.jail}): ${fill(b.count > 1 ? t.tlLonger : t.tlBan, { n: b.count, end: clock(b.end) })}` }))];
  return all.sort((a, b) => b.t - a.t || b.order - a.order).slice(0, count).map((e) => `${clock(e.t)} ${e.text}`);
}

export function drawTimeline(box, sim, t) {
  const rows = timelineRows(sim.marks);
  if (!rows.length) return box.replaceChildren(h("p", { class: "note", text: t.timelineEmpty }));
  const shown = rows.slice(0, MAX_ROWS);
  const style = getComputedStyle(box);
  const width = Math.max(200, Math.floor(box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)));
  const height = shown.length * ROW + 20;
  const span = width - 2 * LEFT;
  const x = (time) => (LEFT + (Math.min(time, sim.traffic.end) / sim.traffic.end) * span).toFixed(1);
  const label = fill(t.timelineLabel, { n: sim.marks.failures.length, m: sim.marks.bans.length, k: rows.length });
  const svg = s("svg", { class: "timeline", viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": label });
  shown.forEach((row, i) => {
    const y = i * ROW + 26;
    const text = s("text", { x: LEFT, y: y - 12 });
    text.textContent = `${row.ip} (${row.jail})`;
    svg.append(text, s("path", { class: "axis", d: `M${LEFT} ${y}H${width - LEFT}` }));
    for (const b of row.bans) svg.append(s("rect", { class: "ban", x: x(b.start), y: y - 6, width: Math.max(2, x(b.end) - x(b.start)).toFixed(1), height: 12, rx: 2 }));
    svg.append(s("path", { class: "fail", d: row.failures.map((time) => `M${x(time)} ${y}m-3 -3l6 6m0 -6l-6 6`).join("") }));
  });
  for (const [time, anchor] of [[0, "start"], [sim.traffic.end, "end"]]) {
    const text = s("text", { x: x(time), y: height - 4, "text-anchor": anchor });
    text.textContent = clock(time);
    svg.append(text);
  }
  box.replaceChildren(svg);
  if (rows.length > MAX_ROWS) box.append(h("p", { class: "note", text: t.tlMore }));
  return undefined;
}
