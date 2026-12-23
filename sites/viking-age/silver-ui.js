// The scales: the task on the left, the reader's silver on the right.
import { claimsAt } from "./claims.js?v=655997b2db";
import { $, h, s } from "./dom.js?v=655997b2db";
import { fill, fixed, grams } from "./format.js?v=655997b2db";
import { UI } from "./i18n.js?v=655997b2db";
import { DIRHAM, MAX_PIECES, MIN_CUT, TASK_IDS, balance, cut, heap, taskOf, weigh } from "./silver.js?v=655997b2db";
import { fillClaims } from "./view.js?v=655997b2db";

const ICON = { dirham: "M12 3A9 9 0 1 0 12 21A9 9 0 1 0 12 3Z", half: "M3 12A9 9 0 0 1 21 12Z", bit: "M12 12V3A9 9 0 0 1 21 12Z", rod: "M3 10H21V14H3Z", ring: "M12 3A9 9 0 1 0 12 21A9 9 0 1 0 12 3ZM12 7A5 5 0 1 1 12 17A5 5 0 1 1 12 7Z", brooch: "M4 6L18 4L20 14L10 20Z", hack: "M5 8H15L18 13L8 16Z" };

export function makeScales({ state, changed }) {
  let seed = 7;
  let task = "ore";
  let pieces = heap(task, seed);
  let chosen = new Set();
  const t = () => UI[state.lang];

  function picture(tilt) {
    const angle = tilt * 14; // degrees; the right pan holds the reader's silver
    const rad = (angle * Math.PI) / 180;
    const arm = 78;
    const [lx, ly, rx, ry] = [120 - arm * Math.cos(rad), 34 - arm * Math.sin(rad), 120 + arm * Math.cos(rad), 34 + arm * Math.sin(rad)].map((v) => Number(v.toFixed(1)));
    const pan = (x, y) => s("path", { class: "c-pan", d: `M${x} ${y}L${x - 28} ${y + 58}M${x} ${y}L${x + 28} ${y + 58}M${x - 32} ${y + 58}H${x + 32}Q${x + 22} ${y + 74} ${x} ${y + 74}T${x - 32} ${y + 58}Z` });
    const svg = s("svg", { viewBox: "0 0 240 140", class: "scale-svg", role: "img" },
      s("path", { class: "c-beam", d: `M${lx} ${ly}L${rx} ${ry}` }), s("path", { class: "c-post", d: "M120 14V34M112 14H128" }), pan(lx, ly), pan(rx, ry),
      s("path", { class: "c-weight", d: `M${lx - 11} ${ly + 58}V${ly + 44}H${lx + 11}V${ly + 58}Z` }));
    const on = pieces.filter((p) => chosen.has(p.id)).slice(0, 9);
    on.forEach((p, i) => svg.append(s("path", { class: "c-silver", d: ICON[p.kind], transform: `translate(${(rx - 27 + (i % 3) * 18).toFixed(1)} ${(ry + 41 - Math.floor(i / 3) * 13).toFixed(1)}) scale(0.72)` })));
    return svg;
  }
  function update(speak) {
    const total = weigh(pieces, chosen);
    const result = balance(total, task);
    const need = taskOf(task).grams;
    const word = t().states[result.state];
    const svg = picture(result.tilt);
    svg.setAttribute("aria-label", fill(t().scaleLabel, { state: word }));
    $("scale-picture").replaceChildren(svg);
    $("scale-state").replaceChildren(h("strong", { text: `${word}. ` }), fill(t().pan, { g: grams(total, state.lang), need: grams(need, state.lang) }));
    $("scales").dataset.state = result.state;
    $("silver-coins").textContent = fill(t().silverCoins, { n: fixed(Math.round(need / DIRHAM), state.lang) });
    if (speak) changed("silver", { state: result.state });
  }
  function list(focus) {
    $("heap").replaceChildren(
      ...pieces.map((p) => {
        const on = chosen.has(p.id);
        const name = `${t().pieces[p.kind]}, ${grams(p.grams, state.lang)}`;
        const put = h("button", { type: "button", class: "btn put", attrs: { "aria-pressed": String(on), "data-piece": p.id, "aria-label": `${name}: ${on ? t().takeOff : t().putOn}` } },
          s("svg", { viewBox: "0 0 24 24", class: `piece piece-${p.kind}`, "aria-hidden": "true" }, s("path", { d: ICON[p.kind], "fill-rule": "evenodd" })),
          h("span", {}, t().pieces[p.kind], h("br"), h("small", { text: `${grams(p.grams, state.lang)}${on ? " ✓" : ""}` })));
        put.addEventListener("click", () => {
          if (chosen.has(p.id)) chosen.delete(p.id);
          else chosen.add(p.id);
          list(`[data-piece="${p.id}"]`);
          update(true);
        });
        const snip = h("button", { type: "button", class: "btn cut", text: t().cutIt, disabled: p.grams < 2 * MIN_CUT || pieces.length >= MAX_PIECES, attrs: { "data-cut": p.id, "aria-label": `${name}: ${t().cutIt}` } });
        snip.addEventListener("click", () => {
          const was = chosen.has(p.id);
          const before = new Set(pieces.map((x) => x.id));
          pieces = cut(pieces, p.id);
          if (was) for (const x of pieces) if (!before.has(x.id)) chosen.add(x.id); // both halves stay on the pan
          list(`[data-piece="${p.id}"]`);
          update(true);
        });
        return h("li", {}, put, snip);
      }),
    );
    if (focus) $("heap").querySelector(focus)?.focus();
  }
  function fresh() {
    pieces = heap(task, seed);
    chosen = new Set();
    list();
    update(true);
  }
  $("task").addEventListener("change", () => {
    task = TASK_IDS.includes($("task").value) ? $("task").value : "ore";
    fresh();
  });
  $("heap-new").addEventListener("click", () => {
    seed += 1;
    fresh();
  });
  $("pan-clear").addEventListener("click", () => {
    chosen = new Set();
    list();
    update(true);
  });
  return {
    build() {
      $("task").replaceChildren(...TASK_IDS.map((id) => h("option", { value: id, text: t().tasks[id] })));
      $("task").value = task;
      list();
      update(false);
    },
    claims: () => fillClaims($("silver-claims"), claimsAt("silver"), state),
  };
}
