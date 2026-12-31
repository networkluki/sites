// Fetch, index, weigh the links and search: four views of the same small web.
import { $, h } from "./dom.js?v=690a119c93";
import { BY, GOALS, makeCrawler, makeIndex, pageRank, search, snippet, stem, split, WAYS, words } from "./engine.js?v=690a119c93";
import { makePainter } from "./paint.js?v=690a119c93";
import { drawWeb, hit } from "./scene.js?v=690a119c93";
import { clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=690a119c93";
import { SOURCES } from "./sources.js?v=690a119c93";
import { EN } from "./text-en.js?v=690a119c93";
import { SV } from "./text-sv.js?v=690a119c93";
import { PAGES } from "./web.js?v=690a119c93";

const VIEWS = ["fetch", "index", "links", "search"];
const RATE = 1.5; // pages per second
const G = { view: "fetch", crawler: makeCrawler(), part: 0, extra: false, chosen: "portal", filter: "", query: "", shown: null, set: { ...WAYS.words }, done: new Set(), index: null, rank: {} };
const shell = makeShell({ slug: "search-engine", SV, EN, SOURCES, build });
const { S } = shell;
let painter = null;
let hud = null;
const num = (x, d = 0) => x.toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const percent = (x) => x.toLocaleString(S.t.locale, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
for (const id of (shell.load("goals") ?? "").split(",")) if (GOALS.some((g) => g.id === id)) G.done.add(id);

const lang = () => S.t.code;
/** Works out the index, the value of the links and the results again after any change. */
function think() {
  G.index = makeIndex(G.crawler.order, lang());
  G.rank = pageRank(G.crawler.order, G.crawler.links, { trust: G.set.trust });
  G.shown = split(G.query).length ? search(G.query, G.index, G.rank, { mix: G.set, fair: G.set.fair, clean: G.set.clean }) : null;
  for (const g of GOALS) if (!G.done.has(g.id) && g.test({ crawler: G.crawler, shown: G.shown })) {
    G.done.add(g.id);
    shell.save("goals", [...G.done].join(","));
    shell.announce(fill(S.t.goalDone, { name: S.t.goals[g.id][0] }));
  }
}
function fetchOne() {
  const e = G.crawler.step();
  if (!e) return;
  G.chosen = e.id;
}
function begin() {
  G.crawler = makeCrawler({ extra: G.extra ? { portal: ["hidden"] } : {} });
  G.part = 0;
  G.chosen = "portal";
  clock.set(false);
}
function draw() {
  if (!painter?.w) return;
  const marks = {};
  let lit = null;
  let size = null;
  if (G.view === "links") {
    const most = Math.max(1e-9, ...Object.values(G.rank));
    size = Object.fromEntries(Object.entries(G.rank).map(([id, v]) => [id, v / most]));
  } else if (G.view === "search" && G.shown) {
    lit = new Set(G.shown.list.map((r) => r.id));
    G.shown.list.slice(0, 9).forEach((r, i) => {
      marks[r.id] = String(i + 1);
    });
  } else if (G.view === "index" && G.filter) lit = new Set(rows().flatMap(([, pages]) => [...pages.keys()]));
  drawWeb(painter, { crawler: G.crawler, chosen: G.chosen, size, marks, lit, names: S.t.nick });
}
const clock = makeClock({
  step: (dt) => {
    G.part += dt * RATE;
    while (G.part >= 1 && G.crawler.queue.length) {
      fetchOne();
      G.part -= 1;
    }
    if (!G.crawler.queue.length) G.part = 0;
    think();
  }, draw, slow, done: () => !G.crawler.queue.length,
});

// ---- In words -------------------------------------------------------------------------------------

function told() {
  const w = S.t.say;
  const c = G.crawler;
  if (G.view === "search" && c.order.length) {
    if (!G.shown) return [w.ask, ""];
    if (!G.shown.list.length) return [w.none, "warn"];
    if (G.shown.list[0].id === "spam") return [w.spam, "bad"];
    return [fill(w.found, { n: num(G.shown.list.length), first: S.t.nick[G.shown.list[0].id] }), "good"];
  }
  if (!c.log.length) return [w.start, ""];
  if (!c.queue.length) return [fill(G.extra ? w.allFound : w.all, { n: num(c.order.length) }), "good"];
  const e = c.log.at(-1);
  return [fill(w[e.what], { name: S.t.nick[e.id], n: num(e.found.length) }), e.what === "kept" ? "" : "warn"];
}
/** The words of the index that fit what the visitor writes. */
function rows() {
  const asked = split(G.filter)[0] ?? "";
  const list = [...G.index.list].filter(([w]) => [...G.index.forms.get(w)].some((f) => f.startsWith(asked)) || (asked && w === stem(asked, lang())));
  return list.sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0], S.t.locale)).slice(0, 8);
}
const pageButton = (id, text) => h("button", { type: "button", class: "link", onclick: () => {
  G.chosen = id;
  refresh();
} }, text ?? S.t.nick[id]);
/** The chosen page, with its words treated the way the index treats them. */
function pageCard() {
  const { t } = S;
  const id = G.chosen;
  const state = G.crawler.state[id];
  const [title, text] = BY[id][lang()];
  const open = state === "kept" || state === "copy";
  const body = G.view === "index" && open
    ? words(`${title}. ${text}`, lang()).map(([raw, w]) => (w ? h("span", { class: "word", title: w }, raw === w ? raw : [w, h("small", {}, raw)]) : h("s", {}, raw)))
    : [open ? text : state ? t.closedText[state] : t.unknown];
  $("page").replaceChildren(
    h("h3", {}, open ? title : BY[id].host), h("p", { class: "host" }, BY[id].host), h("p", { class: G.view === "index" && open ? "tokens" : "" }, body),
    ...(open ? [h("p", { class: "out" }, `${t.linksTo} `, ...G.crawler.links(id).map((n) => pageButton(n, G.crawler.state[n] || G.crawler.queue.includes(n) ? undefined : BY[n].host)))] : []));
}
function results() {
  const { t } = S;
  const list = G.shown?.list ?? [];
  const fixed = G.shown?.asked.some((w, i) => w !== G.shown.used[i]);
  $("fixed").hidden = !fixed;
  if (fixed) put($("fixed"), fill(t.corrected, { words: G.shown.used.join(" ") }));
  const most = Math.max(1e-9, ...list.map((r) => r.score));
  $("results").replaceChildren(...list.slice(0, 8).map((r) => {
    const bar = h("div", { class: "meter", "aria-hidden": "true" }, ["text", "title", "links"].map((k) => {
      const part = h("i", { class: k });
      part.style.inlineSize = `${(r.parts[k] / most) * 100}%`;
      return part;
    }));
    return h("li", {}, h("span", { class: "host" }, BY[r.id].host), h("strong", {}, pageButton(r.id, BY[r.id][lang()][0])), h("p", {}, snippet(r.id, G.shown.terms, lang()).map(([text, on]) => (on ? h("mark", {}, text) : text))), bar,
      h("small", {}, `${t.points} ${num(r.score, 2)} (${["text", "title", "links"].map((k) => `${t.parts[k]} ${num(r.parts[k], 2)}`).join(", ")})`));
  }));
}
function slow() {
  const { t } = S;
  const c = G.crawler;
  hud.update({
    kept: [num(c.order.length), t.hud.keptNote],
    queue: [num(c.queue.length), t.hud.queueNote],
    words: [num(G.index.list.size), t.hud.wordsNote],
    skipped: [num(c.log.length - c.order.length), t.hud.skippedNote],
  });
  const [text, tone] = told();
  put($("say"), text);
  $("say").className = `say ${tone}`;
  put($("play"), t.ui[clock.playing ? "pause" : "play"]);
  $("play").disabled = !c.queue.length;
  $("canvas").setAttribute("aria-label", `${t.scene.title}. ${fill(t.scene.alt, { a: num(c.order.length), b: num(c.queue.length) })}`);
  for (const el of $("views").children) el.setAttribute("aria-pressed", String(el.dataset.k === `view-${G.view}`));
  for (const v of VIEWS) $(`panel-${v}`).hidden = v !== G.view;
  if (G.view === "fetch") {
    $("queue").replaceChildren(...c.queue.slice(0, 6).map((id) => h("li", {}, BY[id].host)));
    $("log").replaceChildren(...c.log.slice(-6).reverse().map((e) => h("li", { class: e.what }, h("b", {}, t.nick[e.id]), ` ${fill(t.log[e.what], { n: num(e.found.length) })}`)));
  } else if (G.view === "index") {
    $("rows").replaceChildren(...rows().map(([w, pages]) => h("tr", {}, h("th", { scope: "row" }, w), h("td", {}, [...pages].map(([id, { n }]) => pageButton(id, `${t.nick[id]}${n > 1 ? ` ×${n}` : ""}`))))));
  } else if (G.view === "links") {
    const list = Object.entries(G.rank).sort((a, b) => b[1] - a[1]);
    $("ranks").replaceChildren(...list.slice(0, 12).map(([id, v]) => {
      const bar = h("i", {});
      bar.style.inlineSize = `${(v / list[0][1]) * 100}%`;
      return h("li", {}, pageButton(id), h("span", {}, percent(v)), h("div", { class: "meter", "aria-hidden": "true" }, bar));
    }));
  } else results();
  pageCard();
  const way = Object.entries(WAYS).find(([, set]) => Object.keys(set).every((k) => set[k] === G.set[k]))?.[0];
  for (const el of $("ways").children) el.setAttribute("aria-pressed", String(el.dataset.k === `way-${way}`));
  $("all").disabled = !c.queue.length;
  for (const g of GOALS) {
    $(`goal-${g.id}`).className = G.done.has(g.id) ? "done" : "";
    put($(`mark-${g.id}`), G.done.has(g.id) ? "✓" : "○");
    $(`mark-${g.id}`).setAttribute("aria-label", G.done.has(g.id) ? t.reached : t.notReached);
  }
  ui.sync();
}
const refresh = () => {
  think();
  draw();
  slow();
};
const ui = makeUi(refresh);
function show(view) {
  G.view = view;
  shell.save("view", view);
  refresh();
}
function ask(query) {
  G.query = query.slice(0, 60);
  $("query").value = G.query;
  refresh();
  shell.announce(told()[0]);
}
const fetchAll = () => {
  while (G.crawler.queue.length) fetchOne();
  G.chosen = "portal";
  clock.set(false);
};

// ---- Building the page ----------------------------------------------------------------------------

function build(t) {
  ui.clear();
  hud = makeHud(t.hud.title, ["kept", "queue", "words", "skipped"].map((k) => [k, t.hud[k]]));
  const bar = clockBar(t, clock, {
    play: () => {
      clock.set(!clock.playing);
      refresh();
    },
    restart: () => {
      begin();
      refresh();
    }, speeds: [0.5, 1, 2, 4],
  });
  const weight = (key) => ui.slider(key, t.weights[key], { min: 0, max: 2, step: 0.1, value: () => G.set[key], text: (v) => num(v, 1), set: (v) => {
    G.set[key] = v;
  } });
  const rule = (key) => ui.check(key, t.rules[key], () => G.set[key], (v) => {
    G.set[key] = v;
  });
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.viewsTitle), h("div", { class: "seg", id: "views" }, VIEWS.map((v) => h("button", { type: "button", "data-k": `view-${v}`, onclick: () => show(v) }, t.views[v])))),
    h("div", { class: "sim" },
      h("section", { class: "stage" },
        h("canvas", { id: "canvas", role: "img", "aria-label": t.scene.title }), bar, h("p", { class: "say", id: "say" }), hud.el,
        h("div", { class: "card", id: "page" })),
      h("div", { class: "column" },
        h("section", { class: "card side", id: "panel-fetch" }, h("h2", {}, t.fetchTitle), h("p", {}, t.fetchText),
          h("div", { class: "seg" }, h("button", { type: "button", id: "all", "data-k": "all", class: "primary", onclick: () => {
            fetchAll();
            refresh();
          } }, t.all)),
          ui.check("extra", t.extra, () => G.extra, (v) => {
            G.extra = v;
            const had = Boolean(G.crawler.log.length) && !G.crawler.queue.length;
            begin();
            if (had) fetchAll();
          }), h("h3", {}, t.logTitle), h("ul", { id: "log" }), h("h3", {}, t.queueTitle), h("ol", { id: "queue" })),
        h("section", { class: "card side", id: "panel-index" }, h("h2", {}, t.indexTitle), h("p", {}, t.indexText),
          h("label", { class: "field" }, h("span", {}, t.filter), h("input", { id: "filter", "data-k": "filter", type: "search", maxlength: "30", autocomplete: "off", spellcheck: "false", value: G.filter, oninput: (e) => {
            G.filter = e.target.value;
            refresh();
          } })),
          h("div", { class: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, t.columns.map((c) => h("th", { scope: "col" }, c)))), h("tbody", { id: "rows" })))),
        h("section", { class: "card side", id: "panel-links" }, h("h2", {}, t.linksTitle), h("p", {}, t.linksText),
          ui.check("trust2", t.rules.trust, () => G.set.trust, (v) => {
            G.set.trust = v;
          }), h("ol", { id: "ranks" })),
        h("section", { class: "card side", id: "panel-search" }, h("h2", {}, t.searchTitle),
          h("form", { id: "form", onsubmit: (e) => {
            e.preventDefault();
            ask($("query").value);
          } }, h("label", { class: "sr", for: "query" }, t.query), h("input", { id: "query", "data-k": "query", type: "search", maxlength: "60", autocomplete: "off", spellcheck: "false", value: G.query, placeholder: t.query }), h("button", { type: "submit", class: "primary", "data-k": "go" }, t.go)),
          h("div", { class: "seg", id: "tips" }, t.tips.map((tip, i) => h("button", { type: "button", "data-k": `tip-${i}`, onclick: () => ask(tip) }, tip))),
          h("p", { id: "fixed", hidden: true }), h("ol", { id: "results" }),
          h("h3", {}, t.waysTitle), h("div", { class: "seg", id: "ways" }, Object.keys(WAYS).map((k) => h("button", { type: "button", "data-k": `way-${k}`, onclick: () => {
            Object.assign(G.set, WAYS[k]);
            refresh();
          } }, t.ways[k]))),
          h("p", { class: "legend" }, ["text", "title", "links"].map((k) => h("span", {}, h("i", { class: k }), ` ${t.parts[k]} `))),
          weight("text"), weight("title"), weight("links"), rule("fair"), rule("trust"), rule("clean")),
        h("section", { class: "card side" }, h("h2", {}, t.goalsTitle), h("ul", { id: "goals" }, GOALS.map((g) => h("li", { id: `goal-${g.id}` }, h("span", { id: `mark-${g.id}`, class: "mark", role: "img" }), h("div", {}, h("strong", {}, t.goals[g.id][0]), h("p", {}, t.goals[g.id][1])))))))),
    h("p", { class: "card short" }, t.short),
  );
  painter = makePainter($("canvas"));
  $("canvas").addEventListener("click", (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const id = hit(painter, e.clientX - box.left, e.clientY - box.top);
    if (!id) return;
    G.chosen = id;
    refresh();
  });
  watch.disconnect();
  watch.observe($("canvas"));
  painter.resize();
  refresh();
}
const watch = new ResizeObserver(() => {
  if (painter?.resize()) draw();
});
const asked = new URLSearchParams(location.search);
if (split(asked.get("q") ?? "").length) {
  G.query = asked.get("q").slice(0, 60);
  G.view = "search";
  fetchAll();
} else if (VIEWS.includes(shell.load("view"))) {
  G.view = shell.load("view");
  if (G.view !== "fetch") fetchAll();
}
shell.start();
document.fonts.ready.then(draw);
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => ({ view: G.view, kept: [...G.crawler.order], states: { ...G.crawler.state }, queue: G.crawler.queue.length, chosen: G.chosen, results: G.shown?.list.map((r) => r.id) ?? null, set: { ...G.set }, goals: [...G.done], pages: PAGES.length }),
};
