// The game on the page: name the marked part, or find the part with a given name.
import { $, h, s, setText } from "./dom.js?v=6c142c7041";
import { REGIONS, REGION_IDS, sides } from "./figure.js?v=6c142c7041";
import { buildFigure, pickPart, showFigure } from "./figureview.js?v=6c142c7041";
import { fill } from "./format.js?v=6c142c7041";
import { MODES, isRight, makeRound } from "./game.js?v=6c142c7041";
import { LAYERS, getPart } from "./parts.js?v=6c142c7041";

export function makeGame(ctx) {
  const figure = buildFigure($("ga-figure"));
  let seed = Date.now() >>> 0;
  let mode = "name";
  let layer = "all";
  let round = [];
  let index = 0;
  let right = 0;
  let answer = null; // the part that was chosen, or null
  let hint = false;
  const question = () => round[index];
  const name = (id) => getPart(id)[ctx.lang].name;

  /** What a part takes up on the figure (one side of a pair), as seen from this side. */
  const boxes = (id, back) => [...figure.groups.get(id).children].filter((el) => !el.matches('[class*="deco"]') && !el.matches(back ? ".only-front" : ".only-back") && !el.hasAttribute("transform")).map((el) => {
    const { x, y, width, height } = el.getBBox();
    return [back ? 400 - x - width : x, y, width, height];
  });
  /**
   * Where a number goes: { on, at }. `on` lies on the part, as near its middle as it can be without the
   * number covering another one. Where parts are too close for that, the number stands beside, at `at`.
   */
  function spotOn(id, back, used, gap) {
    const spots = [];
    for (const el of figure.groups.get(id).children) {
      if (el.matches('[class*="deco"]') || el.matches(back ? ".only-front" : ".only-back")) continue;
      const box = el.getBBox();
      const middle = [box.x + box.width / 2, box.y + box.height / 2];
      const line = el.classList.contains("line");
      for (let i = 0; i < 121; i += 1) {
        const p = line ? el.getPointAtLength((i / 120) * el.getTotalLength()) : new DOMPoint(box.x + ((i % 11) / 10) * box.width, box.y + (Math.floor(i / 11) / 10) * box.height);
        if (!line && !el.isPointInFill(p)) continue;
        const mirrored = el.hasAttribute("transform") !== back;
        spots.push([Math.hypot(p.x - middle[0], p.y - middle[1]), mirrored ? 400 - p.x : p.x, p.y]);
      }
    }
    spots.sort((a, b) => a[0] - b[0]);
    const free = ([x, y]) => used.every(([a, b]) => Math.hypot(a - x, b - y) >= gap);
    const spot = spots.map(([, x, y]) => [x, y]).find(free);
    if (spot) return { on: spot, at: spot };
    const [, cx, cy] = spots[0];
    for (let i = 0; i < 64; i += 1) {
      const far = gap * (1.2 + 0.5 * Math.floor(i / 16));
      const beside = [cx + far * Math.cos((i * Math.PI) / 8), cy + far * Math.sin((i * Math.PI) / 8)];
      if (free(beside)) return { on: [cx, cy], at: beside };
    }
    return { on: [cx, cy], at: [cx, cy] };
  }
  /** The closest view of the figure that has room for all these parts. */
  function regionFor(ids, back) {
    const all = ids.flatMap((id) => boxes(id, back));
    return REGION_IDS.find((r) => r !== "whole" && all.every(([x, y, w, height]) => x >= REGIONS[r][0] && y >= REGIONS[r][1] && x + w <= REGIONS[r][0] + REGIONS[r][2] && y + height <= REGIONS[r][1] + REGIONS[r][3])) ?? "whole";
  }

  function draw(speak = false) {
    const { t } = ctx;
    const q = question();
    const part = getPart(q.part);
    const over = answer !== null;
    const back = !sides(q.part).front;
    const choices = mode === "name" || hint;
    const others = hint && !over ? q.options.map((id) => getPart(id).layer) : [part.layer];
    const layers = LAYERS.filter((l) => others.includes(l));
    const selected = mode === "name" || over ? q.part : null;
    showFigure(figure, { layers, selected, back }); // a part must be shown to be measured
    const region = mode === "name" ? regionFor([q.part], back) : hint ? regionFor(q.options, back) : "whole";
    showFigure(figure, { layers, selected, back, region });
    const size = REGIONS[region][3] / 900;
    figure.svg.querySelector(".tags")?.remove();
    if (mode === "find" && hint && !over) {
      const tags = s("g", { class: "tags" });
      const used = [];
      q.options.forEach((id, i) => {
        const { on, at: [x, y] } = spotOn(id, back, used, 36 * size);
        used.push([x, y]);
        tags.append(s("g", { class: "tag" }, on[0] === x && on[1] === y ? null : s("path", { d: `M${x} ${y}L${on[0]} ${on[1]}`, "data-x": on[0], "data-y": on[1] }), s("circle", { cx: x, cy: y, r: 17 * size }), s("text", { x, y: y + 8 * size, "font-size": 23 * size, "text-anchor": "middle", text: String(i + 1) })));
      });
      figure.svg.append(tags);
    }
    setText($("ga-label"), mode === "name" ? t.gameFigure : t.gameFigureFind);
    setText($("ga-n"), fill(t.gameQuestion, { n: index + 1, total: round.length }));
    setText($("ga-score"), fill(t.gameScore, { n: right, done: index + (over ? 1 : 0) }));
    setText($("ga-q"), mode === "name" ? t.gameNameQ : fill(t.gameFindQ, { name: name(q.part) }));
    setText($("ga-clue"), mode === "name" ? fill(t.gameClue, { does: part[ctx.lang].does }) : hint ? t.gameChoices : "");
    $("ga-options").replaceChildren(...(choices ? q.options : []).map((id, i) => {
      const state = !over ? "" : isRight(q, id) ? " good" : id === answer ? " bad" : "";
      const mark = state === " good" ? "✓ " : state === " bad" ? "✗ " : "";
      return h("button", { type: "button", class: `btn option-btn${state}`, disabled: over, text: `${mark}${mode === "name" ? name(id) : `${i + 1}. ${getPart(id)[ctx.lang].does}`}`, attrs: { "data-option": id } });
    }));
    const last = index === round.length - 1;
    const verdict = !over ? "" : isRight(q, answer) ? fill(t.gameRight, { name: name(q.part) }) : mode === "find" && !hint ? fill(t.gameWrongFind, { picked: name(answer), name: name(q.part) }) : fill(t.gameWrong, { name: name(q.part) });
    setText($("ga-feedback"), over && last ? `${verdict} ${fill(t.gameDone, { n: right, total: round.length })}` : verdict);
    setText($("ga-next"), last ? t.gameStart : t.gameNext);
    $("ga-next").disabled = !over;
    $("ga-hint").hidden = mode === "name";
    $("ga-hint").disabled = hint || over;
    $("view-game").dataset.asked = q.part;
    $("view-game").dataset.mode = mode;
    if (speak) $("ga-q").focus({ preventScroll: true });
  }
  function start() {
    seed = (seed + 1) >>> 0;
    round = makeRound(seed, mode, layer);
    index = 0;
    right = 0;
    answer = null;
    hint = false;
    draw();
  }
  function choose(id) {
    if (answer !== null) return;
    answer = id;
    if (isRight(question(), id)) right += 1;
    draw();
    $("ga-next").focus({ preventScroll: true });
  }
  $("ga-options").addEventListener("click", (event) => { const b = event.target.closest("[data-option]"); if (b && !b.disabled) choose(b.dataset.option); });
  $("ga-figure").addEventListener("click", (event) => { if (mode !== "find" || answer !== null) return; const id = pickPart($("ga-figure"), event.clientX, event.clientY); if (id) choose(id); });
  $("ga-hint").addEventListener("click", () => { hint = true; draw(); $("ga-options").firstElementChild.focus({ preventScroll: true }); });
  $("ga-next").addEventListener("click", () => {
    if (index === round.length - 1) { start(); $("ga-q").focus({ preventScroll: true }); return; }
    index += 1;
    answer = null;
    hint = false;
    draw(true);
  });
  $("ga-start").addEventListener("click", start);
  $("ga-mode").addEventListener("change", () => { if (MODES.includes($("ga-mode").value)) { mode = $("ga-mode").value; start(); } });
  $("ga-layer").addEventListener("change", () => { const v = $("ga-layer").value; if (v === "all" || LAYERS.includes(v)) { layer = v; start(); } });

  return {
    refresh() {
      const { t } = ctx;
      $("ga-mode").replaceChildren(...MODES.map((id) => h("option", { value: id, text: t.modes[id] })));
      $("ga-mode").value = mode;
      $("ga-layer").replaceChildren(h("option", { value: "all", text: t.allLayers }), ...LAYERS.map((id) => h("option", { value: id, text: t.layers[id] })));
      $("ga-layer").value = layer;
      if (round.length) draw();
      else start();
    },
    /** The numbers on the figure need its size, so it is drawn again when the view is opened. */
    show: () => draw(),
  };
}
