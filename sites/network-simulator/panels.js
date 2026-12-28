// The tool tabs. Each function builds one panel from the current state; app.js puts it on the page.
import { h } from "./dom.js?v=f20a57e8e7";
import { MAX_RULES, SERVICES, activeRoutes, forwards, hostRoutes, ipsOf, isHost, isOutside, linksOf, nodeById, otherEnd, BUILDABLE, ROLES } from "./net.js?v=f20a57e8e7";
import { aliases, toNft } from "./firewall.js?v=f20a57e8e7";
import { PRESETS } from "./presets.js?v=f20a57e8e7";
import { review } from "./review.js?v=f20a57e8e7";
import { ATTACKS, LIMITS, publicHosts } from "./sim.js?v=f20a57e8e7";

export const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, k) => values[k] ?? "");
let ids = 0;

/** Form parts. data-k names a control so that focus can return to it after a redraw. */
export const button = (text, k, onclick, more = {}) => h("button", { type: "button", "data-k": k, onclick, ...more }, text);
export function select(label, k, options, value, onchange, more = {}) {
  ids += 1;
  const id = `f${ids}`;
  const box = h("select", { id, "data-k": k, onchange: (e) => onchange(e.target.value), ...more }, options.map(([v, text]) => h("option", { value: v, selected: v === value }, text)));
  return h("div", { class: "field" }, h("label", { for: id }, label), box);
}
export function check(label, k, checked, onchange, more = {}) {
  return h("label", { class: "check" }, h("input", { type: "checkbox", "data-k": k, checked, onchange: (e) => onchange(e.target.checked), ...more }), h("span", {}, label));
}
const names = (net, list) => list.map((id) => nodeById(net, id)?.name).filter(Boolean).join(", ");
export const linkName = (net, id) => {
  const l = net.links.find((x) => x.id === id);
  return l ? `${nodeById(net, l.a).name} – ${nodeById(net, l.b).name}` : "";
};
const byName = (net, list) => list.map((n) => [n.id, n.name]);

/* ---- Device ---- */
export function devicePanel(S, act) {
  const { net, t } = S;
  const n = nodeById(net, S.sel);
  const d = t.device;
  const out = [select(d.pick, "pick", byName(net, net.nodes), n.id, act.select)];
  out.push(h("p", { class: "kind" }, h("strong", {}, t.kinds[n.kind] + (n.role ? ` · ${t.roles[n.role]}` : "")), " ", t.kindHelp[n.kind]));
  out.push(h("div", { id: "dev-live", class: "live" }));
  if (!isOutside(n)) {
    ids += 1;
    out.push(h("div", { class: "field" }, h("label", { for: `f${ids}` }, d.name), h("input", { type: "text", id: `f${ids}`, maxlength: "24", value: n.name, "data-k": "name", autocomplete: "off", onchange: (e) => act.rename(n.id, e.target.value) })));
    out.push(check(d.on, "on", n.on, (on) => act.node(n.id, { on })));
  }
  if (n.kind === "server" || n.kind === "pc") {
    out.push(h("fieldset", {}, h("legend", {}, d.protect),
      n.kind === "server" && check(d.keysOnly, "keysOnly", n.keysOnly, (keysOnly) => act.node(n.id, { keysOnly })),
      n.kind === "server" && check(d.autoblock, "autoblock", n.autoblock, (autoblock) => act.node(n.id, { autoblock })),
      check(d.patched, "patched", n.patched, (patched) => act.node(n.id, { patched }))));
  }
  if (isHost(n) && !isOutside(n)) {
    out.push(h("fieldset", {}, h("legend", {}, d.services), Object.keys(SERVICES).map((s) => check(t.services[s], `svc-${s}`, n.svc.includes(s), (on) => act.node(n.id, { svc: on ? [...n.svc, s] : n.svc.filter((x) => x !== s) })))));
  }
  const ips = ipsOf(net, n.id);
  out.push(h("h3", {}, d.addresses), n.kind === "switch" ? h("p", { class: "help" }, d.noAddress) : h("p", { class: "mono" }, ips.join(", ") || t.hud.none));
  out.push(h("h3", {}, d.cables), h("ul", { class: "rows" }, linksOf(net, n.id).map((l) => {
    const to = nodeById(net, otherEnd(l, n.id));
    const routed = forwards(n) && forwards(to) && n.kind !== "internet" && to.kind !== "internet";
    ids += 1;
    return h("li", {}, h("strong", {}, fill(d.cableTo, { name: to.name })), h("span", { class: "help", "data-load": l.id }),
      l.cut ? h("p", { class: "help" }, d.dug) : check(d.up, `up-${l.id}`, l.up, (up) => act.link(l.id, { up })),
      routed && h("div", { class: "field short" }, h("label", { for: `f${ids}` }, d.cost), h("input", { type: "number", id: `f${ids}`, min: "1", max: "1000", step: "1", value: String(l.cost), "data-k": `cost-${l.id}`, onchange: (e) => act.cost(l.id, e.target) })));
  })));
  if (forwards(n)) out.push(h("p", { class: "help" }, d.costHelp));
  if (n.kind !== "switch") {
    const table = forwards(n) ? activeRoutes(net)[n.id] ?? [] : hostRoutes(net, n.id);
    out.push(h("h3", {}, d.routes), h("p", { class: "help" }, d.routesHelp));
    out.push(table.length ? h("div", { class: "scroll", tabindex: "0", role: "region", "aria-label": d.routes }, h("table", {}, h("thead", {}, h("tr", {}, [d.routeNet, d.routeVia, d.routeCost].map((x) => h("th", { scope: "col" }, x)))), h("tbody", {}, table.map((r) => h("tr", {}, h("td", {}, r.net), h("td", {}, r.via ?? d.direct), h("td", {}, String(r.cost))))))) : h("p", {}, d.noRoutes));
  }
  return out;
}
/** The part of the device panel that follows the clock: [signature, build]. */
export function deviceLive(S, act) {
  const { t, net } = S;
  const n = nodeById(net, S.sel);
  const x = S.sim.hosts[S.sel] ?? {};
  const state = !n.on ? "off" : x.infected ? "infected" : x.broken ? "broken" : "ok";
  return [`${S.sel}|${state}|${t.code}`, () => [h("p", { class: `state ${state}` }, t.device[state]), ["infected", "broken"].includes(state) && button(state === "infected" ? t.device.restore : t.device.clean, "restore", () => act.restore(n.id))]];
}

/* ---- Firewall ---- */
export function firewallPanel(S, act) {
  const { net, t } = S;
  const w = t.fw;
  const walls = net.nodes.filter((n) => n.fw);
  if (!walls.length) return [h("p", {}, w.none)];
  const n = walls.find((x) => x.id === S.wall) ?? walls[0];
  const { fw } = n;
  const set = (change) => act.node(n.id, { fw: { ...fw, ...change } });
  const alias = (a) => (a === "any" ? w.any : a === "internet" ? w.internet : a.startsWith("net:") ? fill(w.netAlias, { net: a.slice(4) }) : nodeById(net, a.slice(5))?.name ?? a);
  const list = aliases(net);
  const choices = (now) => [...list, ...(list.includes(now) ? [] : [now])].map((a) => [a, alias(a)]);
  const put = (i, change) => set({ rules: fw.rules.map((r, k) => (k === i ? { ...r, ...change } : r)) });
  const swap = (i, j) => {
    const rules = [...fw.rules];
    [rules[i], rules[j]] = [rules[j], rules[i]];
    S.focus = `rule-${j}-${j < i ? "up" : "down"}`;
    set({ rules });
  };
  return [
    select(w.pick, "wall", byName(net, walls), n.id, act.wall),
    h("p", { class: "help" }, w.intro),
    h("ol", { class: "rules" }, fw.rules.map((r, i) => {
      const N = { n: i + 1 };
      return h("li", { class: `rule ${r.act}${r.on ? "" : " off"}` },
        h("div", { class: "rule-top" }, h("strong", {}, fill(w.rule, N)), check(w.on, `rule-${i}-on`, r.on, (on) => put(i, { on }))),
        h("div", { class: "rule-grid" },
          select(w.act, `rule-${i}-act`, [["allow", w.allow], ["deny", w.deny]], r.act, (v) => put(i, { act: v })),
          select(w.svc, `rule-${i}-svc`, ["any", "icmp", ...Object.keys(SERVICES)].map((s) => [s, t.services[s]]), r.svc, (svc) => put(i, { svc })),
          select(w.src, `rule-${i}-src`, choices(r.src), r.src, (src) => put(i, { src })),
          select(w.dst, `rule-${i}-dst`, choices(r.dst), r.dst, (dst) => put(i, { dst }))),
        h("div", { class: "chips" },
          button("↑", `rule-${i}-up`, () => swap(i, i - 1), { "aria-label": fill(w.up, N), disabled: i === 0 }),
          button("↓", `rule-${i}-down`, () => swap(i, i + 1), { "aria-label": fill(w.down, N), disabled: i === fw.rules.length - 1 }),
          button("×", `rule-${i}-del`, () => { S.focus = "add-rule"; set({ rules: fw.rules.filter((_, k) => k !== i) }); }, { "aria-label": fill(w.remove, N) })));
    })),
    button(w.add, "add-rule", () => {
      if (fw.rules.length >= MAX_RULES) return act.say(w.full);
      S.focus = "rule-0-act";
      set({ rules: [{ act: "deny", src: "any", dst: "any", svc: "https", on: false }, ...fw.rules] });
    }, { class: "primary" }),
    select(w.policy, "policy", [["deny", w.deny], ["allow", w.allow]], fw.policy, (policy) => set({ policy })),
    check(w.nat, "nat", fw.nat, (nat) => set({ nat })),
    check(w.limit, "limit", fw.limit, (limit) => set({ limit })),
    check(w.ids, "ids", fw.ids, (v) => set({ ids: v })),
    h("details", { open: S.nftOpen, ontoggle: (e) => { S.nftOpen = e.target.open; } }, h("summary", { "data-k": "nft" }, w.nft), h("p", { class: "help" }, w.nftHelp),
      h("pre", { class: "code", tabindex: "0", id: "nft" }, toNft(net, n.id)), button(w.copy, "copy-nft", () => act.copy(toNft(net, n.id)))),
  ];
}

/* ---- Packet ---- */
/** A test result's steps as sentences: [{ text, bad, hop, leg }]. */
export function stepTexts(net, t, p) {
  const s = t.packet.step;
  const name = (id) => nodeById(net, id)?.name ?? id;
  return p.steps.map((x) => {
    const v = { ...x, node: name(x.node), n: (x.rule ?? 0) + 1 };
    let text;
    if (x.type === "route") text = x.via ? s.routeVia : s.routeDirect;
    else if (x.type === "allow") text = x.rule < 0 ? s.allowPolicy : s.allow;
    else if (x.type === "drop") text = x.reason === "firewall" ? (x.rule < 0 ? s.dropPolicy : s.dropRule) : fill(s.drop, { reason: fill(t.packet.fail[x.reason], { at: name(x.node) }) });
    else text = s[x.type];
    return { text: fill(text, v), bad: ["drop", "closed", "refused"].includes(x.type), hop: x.hop, leg: x.leg };
  });
}
export function resultText(net, t, p, to) {
  const v = { to: nodeById(net, to)?.name ?? to, at: nodeById(net, p.at)?.name ?? p.at };
  if (p.ok) return fill(t.packet.ok, v);
  return fill(p.result === "closed" ? t.packet.closed : t.packet.fail[p.result], v);
}
export function packetPanel(S, act) {
  const { net, t, packet } = S;
  const w = t.packet;
  const hosts = byName(net, net.nodes.filter((n) => isHost(n)));
  const out = [
    h("p", { class: "help" }, w.intro),
    select(w.from, "from", hosts, packet.from, (from) => act.packet({ from })),
    select(w.to, "to", hosts, packet.to, (to) => act.packet({ to })),
    select(w.svc, "psvc", ["icmp", ...Object.keys(SERVICES)].map((s) => [s, t.services[s]]), packet.svc, (svc) => act.packet({ svc })),
    h("div", { class: "chips" }, button(w.send, "send", act.send, { class: "primary" }), button(w.swap, "swap", () => act.packet({ from: packet.to, to: packet.from }))),
  ];
  if (S.trace) {
    const p = S.trace.probe;
    out.push(h("p", { class: `verdict ${p.ok ? "good" : "bad"}`, id: "verdict" }, `${p.ok ? "✓" : "✗"} ${resultText(S.trace.net, t, p, S.trace.to)}`));
    out.push(h("h3", {}, w.steps), h("ol", { class: "steps", id: "steps" }, stepTexts(S.trace.net, t, p).map((x) => h("li", { class: `${x.bad ? "bad" : ""} ${x.leg}`, "data-hop": String(x.hop) }, h("span", { class: "tag" }, x.leg === "back" ? w.backLeg : w.out), " ", x.text))));
    out.push(button(w.again, "again", act.replay));
  }
  return out;
}

/* ---- Attacks ---- */
export function attackPanel(S, act) {
  const { net, t, sim } = S;
  const w = t.attack;
  return [
    h("p", { class: "help" }, w.intro),
    !net.nodes.some((n) => n.fw?.ids && n.on) && h("p", { class: "note" }, w.blind),
    h("ul", { class: "rows" }, ATTACKS.map((id) => h("li", {}, check(w.items[id][0], `attack-${id}`, Boolean(sim.attacks[id]), (on) => act.attack(id, on)), h("p", { class: "help" }, w.items[id][1]), h("p", { class: "live-line", "data-attack": id })))),
    h("div", { class: "field" }, check(w.upstream, "upstream", net.upstream, (upstream) => act.net({ upstream })), h("p", { class: "help" }, w.upstreamHelp)),
    button(w.stop, "stop", act.calm),
  ];
}
export function attackStatus(S, id) {
  const { t, sim, net, f } = S;
  const w = t.attack.status;
  if (!sim.attacks[id]) return "";
  const last = sim.last;
  const flows = last?.flows.filter((x) => x.cls === id) ?? [];
  if (id === "scan") {
    if (!publicHosts(net).length) return t.attack.noTarget;
    const list = sim.found.filter((x) => nodeById(net, x.split(":")[0])).map((x) => `${nodeById(net, x.split(":")[0]).name} ${SERVICES[x.split(":")[1]].port}`);
    return list.length ? fill(w.scan, { list: list.join(", ") }) : w.scanNone;
  }
  if (id === "login") {
    if (last && !flows.some((x) => x.probe.ok)) return w.login0;
    const most = Math.max(0, ...publicHosts(net).map((n) => sim.hosts[n.id]?.guesses ?? 0));
    return `${fill(w.login, { n: f.int(Math.min(LIMITS.guessesToBreak, most)) })}${flows.some((x) => x.banned) ? ` ${w.banned}` : ""}`;
  }
  if (id === "httpflood" || id === "pipeflood") return last ? fill(w.flood, { share: f.share(last.availability) }) : "";
  if (id === "worm") return last?.infected.length ? fill(w.worm, { list: names(net, last.infected) }) : w.worm0;
  if (last && !flows.length) return t.attack.noTarget;
  return fill(flows.length && !flows.some((x) => x.probe.ok) ? w.theftStop : w.theft, { mb: f.int(sim.leaked) });
}

/* ---- Build ---- */
export function buildPanel(S, act) {
  const { net, t, draft } = S;
  const w = t.build;
  const n = nodeById(net, S.sel);
  const set = (key) => (v) => act.draft({ [key]: v });
  const parents = byName(net, net.nodes.filter((x) => !isHost(x)));
  const all = byName(net, net.nodes);
  ids += 1;
  const nameId = `f${ids}`;
  ids += 1;
  const fileId = `f${ids}`;
  const step = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  const arrows = { left: "←", right: "→", up: "↑", down: "↓" };
  return [
    h("p", { class: "help" }, w.intro),
    h("div", { class: "chips" }, button(w.undo, "undo", act.undo, { disabled: S.undo.length === 0 })),
    h("fieldset", {}, h("legend", {}, w.add),
      select(w.kind, "kind", BUILDABLE.map((k) => [k, t.kinds[k]]), draft.kind, set("kind")),
      draft.kind === "server" && select(w.role, "role", ROLES.map((r) => [r, t.roles[r]]), draft.role, set("role")),
      h("div", { class: "field" }, h("label", { for: nameId }, w.name), h("input", { type: "text", id: nameId, maxlength: "24", value: draft.name, "data-k": "newname", autocomplete: "off", oninput: (e) => { draft.name = e.target.value; } })),
      select(w.parent, "parent", parents, draft.parent, set("parent")),
      button(w.addBtn, "add", act.add, { class: "primary" })),
    h("fieldset", {}, h("legend", {}, w.connect), select(w.a, "ca", all, draft.a, set("a")), select(w.b, "cb", all, draft.b, set("b")), button(w.connectBtn, "connect", act.connect)),
    h("fieldset", {}, h("legend", {}, fill(w.selected, { name: n.name })), select(t.device.pick, "pick2", all, n.id, act.select),
      h("div", { class: "chips", role: "group", "aria-label": w.move }, Object.keys(step).map((k) => button(arrows[k], `move-${k}`, () => act.nudge(n.id, ...step[k]), { "aria-label": w.moves[k] }))),
      !isOutside(n) && linksOf(net, n.id).map((l) => button(fill(w.removeCable, { name: nodeById(net, otherEnd(l, n.id)).name }), `cut-${l.id}`, () => act.removeLink(l.id), { disabled: l.cut === true })),
      !isOutside(n) && button(w.remove, "remove", () => act.remove(n.id), { class: "danger" })),
    select(w.routing, "routing", [["dynamic", w.dynamic], ["static", w.static]], net.routing, (routing) => act.net({ routing })),
    h("fieldset", {}, h("legend", {}, w.load), h("div", { class: "chips" }, PRESETS.map((p) => button(w.presets[p], `load-${p}`, () => act.load(p))))),
    h("fieldset", {}, h("legend", {}, w.file), h("div", { class: "chips" }, button(w.save, "save", act.save),
      h("label", { class: "btn", for: fileId }, w.open), h("input", { type: "file", id: fileId, class: "sr", accept: ".json,application/json", "data-k": "open", onchange: (e) => act.open(e.target) }))),
  ];
}

/* ---- Review and log ---- */
export function reviewPanel(S) {
  const { net, t } = S;
  const w = t.review;
  const list = review(net);
  return [
    h("p", { class: "help" }, w.intro),
    h("p", { class: "score" }, fill(w.score, { a: list.filter((x) => x.ok).length, b: list.length })),
    h("ul", { class: "rows" }, [...list].sort((a, b) => a.ok - b.ok).map((x) => {
      const where = [names(net, x.nodes), ...x.links.map((l) => linkName(net, l))].filter(Boolean).join(", ");
      return h("li", { class: x.ok ? "good" : "bad", "data-point": x.id }, h("span", { class: "tag" }, x.ok ? `✓ ${w.good}` : `✗ ${w.bad}`), h("strong", {}, w.items[x.id][x.ok ? 0 : 1]), !x.ok && h("p", {}, w.items[x.id][2]), !x.ok && where && h("p", { class: "help" }, fill(w.where, { list: where })));
    })),
  ];
}
export function logPanel(S) {
  const { net, t, sim, f } = S;
  if (!sim.log.length) return [h("p", {}, t.log.empty)];
  return [h("ol", { class: "log" }, sim.log.map((e) => {
    const v = { ...e.p, node: nodeById(net, e.p.node)?.name ?? "–", svc: t.services[e.p.svc], link: linkName(net, e.p.link), share: e.p.share === undefined ? "" : f.share(e.p.share) };
    return h("li", { class: e.sev }, h("span", { class: "tag" }, `${f.clock(e.t)} · ${t.log.sev[e.sev]}`), " ", fill(t.log.events[e.key], v));
  }))];
}
