// Draws the way of one packet, who gets in, and the rules.
import { $, h } from "./dom.js?v=c8717b70ed";
import { fill } from "./format.js?v=c8717b70ed";
import { options } from "./layersview.js?v=c8717b70ed";
import { BACKENDS, FIREWALLS, FROM, PUBLISH, firewallRules, lookFirst, route, target, timedUndo, undoRules } from "./net.js?v=c8717b70ed";

/** The boxes in the drawing. The place in the grid is in the style sheet. */
export const BOXES = Object.freeze(["nic", "raw", "dnat", "input", "proxy", "forward", "bridge", "app"]);
const BOX_OF = { bridge0: "bridge", lo: "nic" };

export function buildNet(net, t) {
  options($("publish"), PUBLISH.map((id) => [id, t.publish[id]]), net.publish);
  options($("from"), FROM.map((id) => [id, t.from[id]]), net.from);
  options($("fw"), FIREWALLS.map((id) => [id, t.fw[id]]), net.fw);
  options($("backend"), BACKENDS.map((id) => [id, id]), net.backend);
  $("way").replaceChildren(...BOXES.map((id) => h("div", { class: `box box-${id}`, attrs: { "data-box": id } }, h("span", { class: "box-name", text: t.boxes[id] }), h("span", { class: "box-step" }))));
}
export function drawNet(net, t) {
  const { open, path } = route(net);
  const aim = target(net.publish, net.from);
  for (const box of $("way").children) {
    const steps = path.map((stop, i) => ({ ...stop, n: i + 1 })).filter((stop) => (BOX_OF[stop.at] ?? stop.at) === box.dataset.box);
    box.dataset.mark = !steps.length ? "" : steps.some((stop) => !stop.ok) ? "stop" : "pass";
    box.querySelector(".box-step").textContent = steps.length ? `${steps.map((stop) => stop.n).join(", ")} ${steps.some((stop) => !stop.ok) ? "✕" : "✓"}` : "\u00a0";
  }
  const name = (at) => t.boxes[BOX_OF[at] ?? at];
  $("net-verdict").className = `verdict ${open ? "through" : "stopped"}`;
  $("net-verdict").textContent = `${open ? "→" : "✕"} ${fill(open ? t.netOpen : t.netClosed, { from: t.from[net.from], target: aim, stop: name(path.at(-1).at) })}`;
  $("stops").replaceChildren(...path.map((stop) => h("li", { class: stop.ok ? "" : "stop" }, h("strong", { text: `${name(stop.at)}:` }), ` ${fill(t.stops[stop.why], { target: aim })}`)));
  $("who-list").replaceChildren(...FROM.map((from) => {
    const yes = route({ ...net, from }).open;
    return h("li", { class: yes ? "in" : "out" }, h("span", { text: t.from[from] }), h("span", { class: "why", text: `${yes ? "→" : "✕"} ${yes ? t.openWord : t.closedWord}` }));
  }));
  const parts = firewallRules(net.fw, net.backend);
  const code = (lines) => h("pre", { class: "code", tabIndex: 0, text: lines.join("\n") });
  const first = lookFirst(net.fw, net.backend);
  const timer = timedUndo(net.fw);
  const text = (words) => h("p", { text: words });
  $("rules").replaceChildren(
    ...(first.length ? [h("h4", { text: t.rulesFirst }), code(first), text(first.includes("ss -tlnp") ? t.rulesFirstText : t.rulesFirstShort), ...(first.includes("ip route show default") ? [text(t.rulesCard)] : []), ...(first.includes("ip6tables -S DOCKER-USER") ? [text(t.rulesNoChain)] : [])] : []),
    ...(timer ? [h("h4", { text: t.rulesTimer }), code(timer.set), text(t.rulesTimerText)] : []),
    ...(parts.length ? [h("h4", { text: t.rulesPut })] : []),
    ...(parts.length ? parts.flatMap((part) => [h("p", { class: "why", text: t.rulesHow[part.how] }), code(part.lines)]) : [h("p", { text: t.noRules })]),
    ...(parts.length ? [h("h4", { text: t.rulesTest }), text(t.rulesTestText)] : []),
    ...(timer ? [h("h4", { text: t.rulesTimerOff }), code(timer.stop), text(t.rulesTimerOffText)] : []),
    ...(parts.length ? [h("h4", { text: t.rulesUndo }), code(undoRules(net.fw, net.backend))] : []),
  );
}
