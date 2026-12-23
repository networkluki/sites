// The warning-signs game on the page. The volcano and the probability come from monitor.js.
import { $, h } from "./dom.js?v=6739e8b288";
import { trace } from "./figures.js?v=6739e8b288";
import { fill, percent, sig } from "./format.js?v=6739e8b288";
import { LEVELS, SIGNALS, SIGNAL_IDS, WEEKS, forecast, judge, makeCase } from "./monitor.js?v=6739e8b288";

const MARKS = Object.freeze(["●", "▲", "◆", "■"]); // the levels differ in shape, not only in colour
/** The scale of each instrument, and the band in which nine out of ten readings of a calm volcano lie. */
const RANGE = Object.freeze({ quakes: [0.3, 3000], swelling: [0.1, 400], gas: [10, 20000], heat: [20, 900] });
export const normalBand = (id) => [SIGNALS[id].base * Math.exp(-1.645 * SIGNALS[id].sd), SIGNALS[id].base * Math.exp(1.645 * SIGNALS[id].sd)];

/** page: { lang(), words(), tally(), finished(result), say(text) }. */
export function makeGame(page) {
  let game = null;
  let levels = [];
  let level = 0;

  const week = () => Math.min(levels.length + 1, game.readings.length);
  const seen = () => game.readings.slice(0, week());
  const over = () => levels.length >= game.readings.length;
  const short = (v) => sig(v, page.lang(), v < 10 ? 1 : 2);

  function draw() {
    const t = page.words();
    $("week").textContent = fill(t.week, { n: week(), all: WEEKS });
    $("game").dataset.seed = String(game.seed);
    $("game").dataset.week = String(week());
    $("game").dataset.over = String(over());
    $("instruments").replaceChildren(...SIGNAL_IDS.map((id) => {
      const values = seen().map((r) => r[id]);
      const [low, high] = normalBand(id);
      const label = fill(t.instrumentLabel, { name: t.instruments[id], values: values.map(short).join(", "), low: short(low), high: short(high) });
      return h("figure", { class: "instrument" },
        h("figcaption", {}, h("span", { text: t.instruments[id] }), " ", h("strong", { text: short(values.at(-1)), id: `now-${id}` })),
        trace(values, { low: RANGE[id][0], high: RANGE[id][1], normal: [low, high], weeks: WEEKS, label }));
    }));
    $("levels").replaceChildren(h("legend", { text: t.alertLabel }), ...LEVELS.map((id, i) =>
      h("label", { class: `level level-${id}` }, h("input", { type: "radio", name: "level", value: String(i), checked: i === level }), h("span", {}, h("span", { text: `${MARKS[i]} `, attrs: { "aria-hidden": "true" } }), h("strong", { text: t.levels[i][0] }), ` ${t.levels[i][1]}`))));
    $("next-week").textContent = over() ? t.newCase : t.nextWeek;
    $("levels").hidden = over();
    $("outcome").hidden = !over();
    if (over()) writeOutcome();
    writeChance();
    writeTally();
  }
  function writeOutcome() {
    const t = page.words();
    const { result, red } = judge(game, levels);
    const [head, text] = t.outcomes[result].map((words) => fill(words, { week: game.truth.week, red }));
    $("outcome").dataset.result = result;
    $("outcome").replaceChildren(h("h4", { text: head }), h("p", { text }), h("p", { text: t.truths[game.truth.kind] }), h("p", { text: fill(t.chanceAtEnd, { next: percent(forecast(game.readings).next, page.lang()) }) }));
  }
  function writeChance() {
    const { next, soon } = forecast(seen());
    $("chance").textContent = $("chance-on").checked && !over() ? fill(page.words().chance, { next: percent(next, page.lang()), soon: percent(soon, page.lang()) }) : "";
  }
  function writeTally() {
    const tally = page.tally();
    $("tally").textContent = fill(page.words().tally, { ...tally, n: Object.values(tally).reduce((s, n) => s + n, 0) });
  }
  function start(seed) {
    game = makeCase(seed);
    levels = [];
    level = 0;
    draw();
  }
  function next() {
    if (over()) {
      start(Math.floor(Math.random() * 2 ** 31));
      page.say($("week").textContent);
      return;
    }
    levels.push(level);
    if (over()) page.finished(judge(game, levels).result);
    draw();
    if (over()) $("outcome").focus();
    else page.say($("week").textContent);
  }

  $("next-week").addEventListener("click", next);
  $("levels").addEventListener("change", (event) => {
    const value = Number(event.target.value);
    if (LEVELS[value]) level = value;
  });
  $("chance-on").addEventListener("change", writeChance);
  return { start, language: draw, tally: writeTally };
}
