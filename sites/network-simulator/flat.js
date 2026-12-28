// The flat map: the same network from above as SVG. Used when the visitor prefers it, and when the
// browser cannot draw in 3D.
import { svg } from "./dom.js?v=f20a57e8e7";
import { AREA, nodeById, works } from "./net.js?v=f20a57e8e7";

const K = 40; // SVG units per floor unit
const at = (n) => [(n.x + AREA + 1.6) * K, (n.z + AREA + 1.6) * K];
const SHAPES = {
  internet: () => [svg("circle", { r: 34 }), svg("path", { d: "M-34 0H34M0-34V34M-24-24Q0-8 24-24M-24 24Q0 8 24 24", class: "ink" })],
  cloud: () => [svg("path", { d: "M-32 18A16 16 0 0 1-26-12A22 22 0 0 1 14-18A18 18 0 0 1 28 18Z" })],
  visitor: () => [svg("circle", { cy: -12, r: 13 }), svg("path", { d: "M-24 26Q0-10 24 26Z" })],
  attacker: () => [svg("path", { d: "M0-32L28 0L0 32L-28 0Z", class: "foe" })],
  firewall: () => [svg("rect", { x: -34, y: -24, width: 68, height: 48 }), svg("path", { d: "M-34-8H34M-34 8H34M-12-24V-8M12-24V-8M0-8V8M-24-8V8M24-8V8M-12 8V24M12 8V24", class: "ink" })],
  router: () => [svg("circle", { r: 28 }), svg("path", { d: "M-18 0H18M0-18V18M12-6L18 0L12 6M-12-6L-18 0L-12 6M-6-12L0-18L6-12M-6 12L0 18L6 12", class: "ink" })],
  switch: () => [svg("rect", { x: -36, y: -17, width: 72, height: 34, rx: 4 }), svg("path", { d: "M-24-6H18L10-12M24 6H-18L-10 12", class: "ink" })],
  server: () => [svg("rect", { x: -20, y: -32, width: 40, height: 64, rx: 3 }), svg("path", { d: "M-20-12H20M-20 8H20M8-22H13M8-2H13M8 18H13", class: "ink" })],
  pc: () => [svg("rect", { x: -28, y: -24, width: 56, height: 38, rx: 3 }), svg("path", { d: "M-14 26H14M0 14V26", class: "ink" })],
  iot: () => [svg("circle", { r: 22 }), svg("circle", { r: 9, class: "ink" })],
};

export function createFlat(root, { onPick }) {
  let net = null;
  let status = {};
  let trace = null;
  let selected = null;

  function draw() {
    if (!net) return;
    const [xs, zs] = [net.nodes.map((n) => at(n)[0]), net.nodes.map((n) => at(n)[1])];
    const box = [Math.min(...xs) - 90, Math.min(...zs) - 60];
    const view = [...box, Math.max(...xs) + 90 - box[0], Math.max(...zs) + 80 - box[1]];
    const lines = net.links.map((l) => {
      const [[x1, y1], [x2, y2]] = [at(nodeById(net, l.a)), at(nodeById(net, l.b))];
      const busy = status.load?.[l.id] ?? 0;
      const cls = trace?.has(l.id) ? "path" : !works(net, l) ? "down" : busy > 1 ? "full" : busy > 0.7 ? "busy" : "";
      return svg("line", { x1, y1, x2, y2, class: `cable ${cls}` });
    });
    const things = net.nodes.map((n) => {
      const [x, y] = at(n);
      const sick = status.infected?.includes(n.id) || status.broken?.includes(n.id);
      const g = svg("g", { transform: `translate(${x} ${y})`, class: `dev${sick ? " sick" : ""}${n.on ? "" : " off"}${n.id === selected ? " sel" : ""}`, "data-id": n.id }, svg("rect", { x: -46, y: -40, width: 92, height: 92, class: "hit" }), ...SHAPES[n.kind](), svg("text", { y: 54 }, document.createTextNode(n.name)));
      if (sick) g.append(svg("text", { y: -36, class: "alarm" }, document.createTextNode("!")));
      g.addEventListener("click", () => onPick(n.id));
      return g;
    });
    root.replaceChildren(svg("svg", { viewBox: view.join(" "), "aria-hidden": "true", focusable: "false" }, ...lines, ...things));
  }
  return {
    setNet(next) {
      net = next;
      draw();
    },
    setStatus(next) {
      status = next;
      draw();
    },
    setTrace(next) {
      trace = next ? new Set(next.hops.slice(0, next.index).map((x) => x.link)) : null;
      draw();
    },
    select(id) {
      selected = id;
      draw();
    },
    dispose: () => root.replaceChildren(),
  };
}
