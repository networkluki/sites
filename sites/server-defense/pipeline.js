// The picture of the server: eleven stages as buttons in a grid, wires between them, and packets
// that slide along the wires. The stages are ordinary buttons; the drawing on top is decoration.
import { $, h } from "./dom.js?v=37851ccf2d";
import { fill } from "./format.js?v=37851ccf2d";
import { localJails, STAGES } from "./sim.js?v=37851ccf2d";
import { isHostile } from "./scenarios.js?v=37851ccf2d";

const SVG = "http://www.w3.org/2000/svg";
export const s = (tag, attrs = {}, ...children) => {
  const el = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.append(...children);
  return el;
};
/** Column and row of every stage: right, then left, then right again. */
const PLACE = { nic: [1, 1], prerouting: [2, 1], f2b: [3, 1], input: [4, 1], later: [4, 2], socket: [3, 2], app: [2, 2], log: [1, 2], filter: [1, 3], jail: [2, 3], set: [3, 3] };
export const MAX_TOKENS = 12;

/** What a stage's box says about the server right now. */
export function stageValue(id, sim, t) {
  const { kernel, jails } = sim;
  const b = t.box;
  const locals = localJails(sim);
  const banned = locals.reduce((n, jail) => n + jail.bans.size, 0);
  if (id === "nic") return fill(b.sent, { n: sim.sent });
  if (id === "prerouting") return kernel.config.early ? fill(b.rules, { n: kernel.hits.prerouting.length }) : fill(b.conn, { n: kernel.connections.size });
  if (id === "f2b") return locals.some((jail) => jail.history.size) ? fill(b.bans, { n: banned }) : b.noTable;
  if (id === "input") return fill(b.policy, { n: kernel.config.rules.length, policy: kernel.config.policy });
  if (id === "later") return kernel.config.later ? fill(b.rules, { n: kernel.hits.later.length }) : b.off;
  if (id === "socket") return b.ports;
  if (id === "app") return fill(b.handled, { n: sim.score.handled });
  if (id === "log") return fill(b.lines, { n: sim.lines });
  if (!sim.f2b.sshd && !sim.f2b.apache) return b.off;
  if (id === "filter") return fill(b.matches, { n: sim.matches });
  if (id === "jail") return fill(b.best, { n: Math.max(0, ...Object.values(jails).flatMap((jail) => [...jail.failures.values()].map((f) => f.n))), max: sim.f2b.maxretry });
  return fill(b.bans, { n: Object.values(jails).reduce((n, jail) => n + jail.bans.size, 0) });
}
/** The stages a packet met: [[stage, "pass" | "stop"], …]. */
export const marksOf = (record) => record.path.map((id) => [id, id === record.stop || (record.end === "overload" && id === "app") ? "stop" : "pass"]);

export function buildStages(t, chosen) {
  for (const old of document.querySelectorAll(".stage")) old.remove();
  $("cell").before(
    ...STAGES.map((id) =>
      h("button", { type: "button", class: `stage at-${PLACE[id].join("-")}`, id: `stage-${id}`, attrs: { "data-stage": id, "aria-pressed": String(id === chosen) } },
        h("span", { class: "stage-name", text: t.stageNames[id] }), " ", h("span", { class: "stage-value" }))),
  );
}
export function updateStages(sim, t) {
  for (const id of STAGES) {
    const value = $(`stage-${id}`).lastElementChild;
    const text = stageValue(id, sim, t);
    if (value.textContent !== text) value.textContent = text;
    $(`stage-${id}`).classList.toggle("is-off", text === t.box.off);
  }
}
/** Shows the first `count` marks of a packet's way (all of them if count is left out). */
export function markStages(record, count = Infinity) {
  const marks = new Map(record ? marksOf(record).slice(0, count) : []);
  for (const id of STAGES) {
    const { dataset } = $(`stage-${id}`);
    const mark = marks.get(id);
    if (mark === undefined) delete dataset.mark;
    else if (dataset.mark !== mark) dataset.mark = mark;
  }
}

// --- The drawing --------------------------------------------------------------------------------------------
const boxes = {};
const tokens = [];
let layer = null;

const centre = (id) => ({ x: (boxes[id].left + boxes[id].right) / 2, y: (boxes[id].top + boxes[id].bottom) / 2 });
const head = (x, y, dir) => ({ right: `M${x} ${y}l-7 -4v8z`, left: `M${x} ${y}l7 -4v8z`, down: `M${x} ${y}l-4 -7h8z`, up: `M${x} ${y}l-4 7h8z` })[dir];

/** Measures the stages and draws the wires between them. */
export function layoutPipe() {
  const pipe = $("pipe").getBoundingClientRect();
  if (!pipe.width) return;
  for (const id of STAGES) {
    const r = $(`stage-${id}`).getBoundingClientRect();
    boxes[id] = { left: r.left - pipe.left, right: r.right - pipe.left, top: r.top - pipe.top, bottom: r.bottom - pipe.top };
  }
  const svg = $("wires");
  svg.setAttribute("viewBox", `0 0 ${pipe.width} ${pipe.height}`);
  const wires = [];
  for (const [i, id] of STAGES.slice(0, -1).entries()) {
    const [a, b] = [boxes[id], boxes[STAGES[i + 1]]];
    const [from, to] = [centre(id), centre(STAGES[i + 1])];
    const dir = to.x > from.x + 1 ? "right" : to.x < from.x - 1 ? "left" : "down";
    const [x1, y1, x2, y2] = { right: [a.right, from.y, b.left, from.y], left: [a.left, from.y, b.right, from.y], down: [from.x, a.bottom, from.x, b.top] }[dir];
    wires.push(s("path", { class: "wire", d: `M${x1} ${y1}L${x2} ${y2}` }), s("path", { class: "wire-head", d: head(x2, y2, dir) }));
  }
  // From the set back to fail2ban's chain, through the gap between the third and the fourth column.
  const gap = (boxes.f2b.right + boxes.input.left) / 2 - 1;
  const [start, end] = [centre("set").y, boxes.f2b.bottom - 9];
  wires.push(s("path", { class: "wire back", d: `M${boxes.set.right} ${start}H${gap}V${end}H${boxes.f2b.right}` }), s("path", { class: "wire-head back", d: head(boxes.f2b.right, end, "left") }));
  layer = s("g", { id: "tokens" });
  svg.replaceChildren(...wires, layer);
  tokens.length = 0;
}

/** Sends a packet along the wires. Circles are friends, triangles attackers. */
export function addToken(record, now, duration) {
  if (!layer) return;
  if (tokens.length >= MAX_TOKENS) tokens.shift().el.remove();
  const el = isHostile(record.event.role) ? s("path", { class: "foe", d: "M0 -8 7 6H-7z" }) : s("circle", { class: "friend", r: 7 });
  const points = record.path.map(centre);
  tokens.push({ el, points, start: now, duration: (duration * Math.max(3, points.length)) / STAGES.length, record });
  layer.append(el);
}
/** Moves the packets; returns { record, count }: how many stages the newest one has reached. */
export function moveTokens(now) {
  let newest = null;
  for (const token of [...tokens]) {
    const done = Math.min(1, Math.max(0, (now - token.start) / token.duration));
    const place = done * (token.points.length - 1);
    const i = Math.min(token.points.length - 1, Math.floor(place));
    const [a, b] = [token.points[i], token.points[Math.min(token.points.length - 1, i + 1)]];
    token.el.setAttribute("transform", `translate(${(a.x + (b.x - a.x) * (place - i)).toFixed(1)} ${(a.y + (b.y - a.y) * (place - i)).toFixed(1)})`);
    newest = { record: token.record, count: done >= 1 ? Infinity : i + 1 };
    if (done >= 1) {
      token.el.remove();
      tokens.splice(tokens.indexOf(token), 1);
    }
  }
  return newest;
}
export function clearTokens() {
  for (const { el } of tokens.splice(0)) el.remove();
}
export const tokenCount = () => tokens.length;
