// The transliterator, the tables of runes and the stones. What the reader writes goes in as text only.
import { claimsAt } from "./claims.js?v=655997b2db";
import { $, h } from "./dom.js?v=655997b2db";
import { fill, fixed, percent } from "./format.js?v=655997b2db";
import { glyph } from "./glyphs.js?v=655997b2db";
import { UI } from "./i18n.js?v=655997b2db";
import { LEXICON } from "./lexicon.js?v=655997b2db";
import { ELDER, RUNE_IDS, YOUNGER, clean, hear, matches, parseRunes, spell, spellable } from "./runes.js?v=655997b2db";
import { sourceNumber } from "./sources.js?v=655997b2db";
import { COUNTED, SPELLINGS, TESTED } from "./spelling.js?v=655997b2db";
import { STONES, stoneOf } from "./stones.js?v=655997b2db";
import { choices, fillClaims, fillTable, tags } from "./view.js?v=655997b2db";

/** A line of drawn runes with a text for screen readers. */
export function runeLine(translit, style, lang) {
  const line = h("span", { class: "rune-line", attrs: { role: "img", "aria-label": fill(UI[lang].runeReader, { letters: translit }), "data-runes": translit } });
  for (const id of translit) {
    if (/[a-zþR]/.test(id)) line.append(glyph(id, style));
    else line.append(h("span", { class: "rune-gap", text: "·", attrs: { "aria-hidden": "true" } }));
  }
  return line;
}
const letters = (text) => h("span", { class: "translit", text, attrs: { translate: "no" } });
const quoted = (text) => `”${text}”`;

export function makeRunes({ state, changed }) {
  const t = () => UI[state.lang];
  const nb = (n) => fixed(n, state.lang);

  function resultTo() {
    const { words, dropped } = clean(state.runes.to);
    const out = [];
    if (!words.length) return { nodes: [h("p", { text: t().runeEmpty })], ways: 0, line: "" };
    const spelled = words.map(spell);
    const line = spelled.map((w) => w.guess).join(" ");
    const ways = spelled.reduce((n, w) => Math.min(1e6, n * w.ways), 1);
    out.push(h("p", { class: "small-title", text: t().runeResult }), h("p", { class: "rune-big" }, runeLine(line, state.runes.style, state.lang)), h("p", {}, letters(line)));
    out.push(h("p", { class: "ways", text: ways === 1 ? t().waysOne : ways >= 1e6 ? t().waysHuge : fill(t().waysMany, { n: nb(ways) }) }));
    if (dropped.length) out.push(h("p", { class: "note", text: fill(t().noteDropped, { list: dropped.map(quoted).join(" ") }) }));
    out.push(h("h3", { text: t().stepsTitle }));
    for (const w of spelled) {
      const notes = w.notes.map((n) => fill(t().noteReplaced, { from: quoted(n.from), to: quoted(n.to) }));
      if (w.units.some((u) => u.doubled)) notes.push(t().noteDoubled.replace(/\.$/, ""));
      const table = h("table", { class: "steps" });
      fillTable(table, t().headSpell, w.units.map((u) => {
        const [first, ...rest] = u.options;
        const show = (o) => (o.runes ? letters(o.runes) : h("em", { text: t().leftOut }));
        const others = h("span", {});
        rest.forEach((o, i) => others.append(...(i ? [", "] : []), show(o)));
        const why = [...new Set(u.options.map((o) => o.why))].map((id) => t().whys[id]).join("; ");
        return [letters(u.text), h("span", { class: "rune-cell" }, runeLine(first.runes, state.runes.style, state.lang), show(first)), rest.length ? others : "–", why];
      }));
      out.push(
        h("div", { class: "word" },
          h("h4", {}, w.word),
          h("p", {}, h("strong", { text: `${t().stepLetters}: ` }), `${notes.length ? `${notes.join("; ")}.` : t().noteNone} `, letters(w.sounds), w.ending ? ` ${t().noteEnding}` : ""),
          h("p", {}, h("strong", { text: t().stepRunes })),
          h("div", { class: "table-wrap", tabIndex: 0, attrs: { role: "region", "aria-label": `${t().stepRunes}: ${w.word}` } }, table)),
      );
    }
    return { nodes: out, ways, line };
  }
  function resultFrom() {
    const { runes, changed: swapped } = parseRunes(state.runes.from);
    if (!runes) return { nodes: [h("p", { text: t().runeEmpty })], ways: 0, line: "" };
    const words = runes.split(" ").map(hear);
    const ways = words.reduce((n, w) => Math.min(1e6, n * w.ways), 1);
    const out = [h("p", { class: "rune-big" }, runeLine(runes, state.runes.style, state.lang)), h("p", {}, letters(runes))];
    if (swapped.length) out.push(h("p", { class: "note", text: swapped.map((c) => fill(t().hearChanged, { from: quoted(c.from), to: c.to })).join(" ") }));
    out.push(h("p", { class: "ways", text: ways >= 1e6 ? t().hearWaysHuge : fill(t().hearWays, { n: nb(ways) }) }));
    for (const w of words) {
      const table = h("table", { class: "steps" });
      fillTable(table, t().headHear, w.parts.map((p) => [h("span", { class: "rune-cell" }, runeLine(p.id, state.runes.style, state.lang), letters(p.id)), letters(p.sounds.join(", "))]));
      const found = matches(w.runes, LEXICON);
      out.push(
        h("div", { class: "word" },
          h("h4", {}, letters(w.runes)),
          h("div", { class: "table-wrap", tabIndex: 0, attrs: { role: "region", "aria-label": w.runes } }, table),
          h("p", {}, h("strong", { text: t().hearMatches })),
          found.length
            ? h("ul", { class: "found" }, ...found.map((e) => h("li", {}, letters(e.word), `: ${e[state.lang]} (`, letters(e.runes), `, ${e.signum})`)))
            : h("p", { text: fill(t().hearNone, { n: LEXICON.length }) })),
      );
    }
    out.push(h("p", { class: "note", text: t().hearNote }));
    return { nodes: out, ways, line: runes };
  }
  function result() {
    const { nodes, ways, line } = state.runes.direction === "to" ? resultTo() : resultFrom();
    $("rune-out").replaceChildren(...nodes);
    $("rune-tool").dataset.line = line;
    $("rune-tool").dataset.ways = String(ways);
    return ways;
  }
  let speaking = 0;
  function edited() {
    const ways = result();
    changed("runes", { ways });
    clearTimeout(speaking);
    speaking = setTimeout(() => {
      $("rune-live").textContent = $("rune-tool").dataset.line ? `${$("rune-tool").dataset.line}. ${$("rune-out").querySelector(".ways")?.textContent ?? ""}` : "";
    }, 700);
  }
  function controls() {
    const { direction, style } = state.runes;
    const group = (title, words, key, chosen) => {
      const row = h("div", { class: "row", attrs: { role: "group", "aria-label": title } });
      choices(row, Object.entries(words).map(([id, text]) => ({ id, text })), chosen, (id) => {
        state.runes[key] = id;
        controls();
        result();
        changed("runes", { ways: 0 });
        $("rune-options").querySelector(`[data-${key}="${id}"]`).focus();
      }, `data-${key}`);
      return row;
    };
    $("rune-options").replaceChildren(group(t().direction, t().directions, "direction", direction), group(t().runeStyle, t().runeStyles, "style", style));
    $("rune-text-label").textContent = direction === "to" ? t().toLabel : t().fromLabel;
    $("rune-text").value = state.runes[direction];
    $("rune-keys").hidden = direction === "to";
    const key = (id, content, name) => {
      const button = h("button", { type: "button", class: "btn rune-key", attrs: { "data-rune": id, "aria-label": name } }, content);
      button.addEventListener("click", () => {
        const now = $("rune-text").value;
        $("rune-text").value = id === "erase" ? [...now].slice(0, -1).join("") : (now + (id === "space" ? " " : id)).slice(0, 60);
        state.runes.from = $("rune-text").value;
        edited();
      });
      return button;
    };
    $("rune-keys").replaceChildren(
      ...RUNE_IDS.map((id) => key(id, h("span", { class: "rune-cell" }, glyph(id, style), h("small", { text: id })), id)),
      key("space", t().space, t().space), key("erase", t().erase, t().erase));
  }
  $("rune-text").addEventListener("input", () => {
    state.runes[state.runes.direction] = $("rune-text").value;
    edited();
  });

  function tables() {
    fillTable($("younger-table"), t().tableHead, YOUNGER.map((r) => [letters(r.id), letters(r.name), glyph(r.id, "long"), glyph(r.id, "short"), letters(r.sounds.join(", "))]));
    $("elder-list").replaceChildren(...ELDER.map((r) => h("li", {}, glyph(r.id, "elder"), letters(r.id))));
    $("proof-text").textContent = fill(t().proofText, { pairs: nb(COUNTED.pairs), inscriptions: nb(COUNTED.inscriptions), inside: percent(TESTED.inside, state.lang), first: percent(TESTED.first, state.lang) });
    $("proof-sources").replaceChildren(...tags({ evidence: ["rune", "research"], sources: ["rundata"] }, state.lang));
    $("spellings").replaceChildren(
      ...SPELLINGS.map((w) => {
        const rest = w.total - w.top.reduce((sum, [, n]) => sum + n, 0);
        const bar = (text, n, own) => {
          const fillBar = h("span", { class: "bar" });
          fillBar.style.setProperty("inline-size", `${Math.max(1, (n / w.total) * 100).toFixed(1)}%`);
          return h("li", {}, h("span", { class: "bar-name" }, own ? letters(text) : text), h("span", { class: "bar-track" }, fillBar), h("span", { class: "bar-count", text: nb(n) }));
        };
        return h("section", { class: "card" }, h("h4", {}, letters(w.word), ` – ${w[state.lang]}`), h("ul", { class: "bars" }, ...w.top.map(([text, n]) => bar(text, n, true)), rest > 0 ? bar(t().spellingsOther, rest, false) : null));
      }),
    );
  }
  function claims() {
    fillClaims($("rune-claims"), claimsAt("runes"), state);
    fillClaims($("misuse-claims"), claimsAt("misuse"), { ...state, only: false }); // about today, not about the Viking Age
  }

  function stoneList() {
    $("stones-intro").textContent = fill(t().stonesIntro, { n: STONES.length });
    $("stone").replaceChildren(...STONES.map((x) => h("option", { value: x.id, text: `${x.signum} – ${x.theme[state.lang]}` })));
  }
  function stone() {
    const x = stoneOf(state.stone);
    $("stone").value = x.id;
    const table = h("table", { class: "steps" });
    fillTable(table, t().stoneHead, x.words.map(([runes, normal, sv, en]) => [runeLine(runes, x.style, state.lang), letters(runes), letters(normal), state.lang === "sv" ? sv : en]));
    const ok = x.words.filter(([runes, normal]) => spellable(normal, runes)).length;
    $("stone-card").dataset.stone = x.id;
    $("stone-card").replaceChildren(
      h("h3", {}, `${x.signum}, ${x.place}`), h("p", { class: "note", text: x.date[state.lang] }),
      h("h4", { text: t().stoneMeaning }), h("p", { class: "meaning", text: x[state.lang] }),
      h("p", { class: "tags" }, ...tags({ evidence: ["rune"], sources: ["rundata"] }, state.lang)),
      h("p", { text: state.lang === "sv" ? x.noteSv : x.noteEn }),
      h("p", { class: "tags" }, ...tags({ evidence: ["research"], sources: ["general"], memory: true }, state.lang)),
      h("h4", { text: t().stoneWords }),
      h("div", { class: "table-wrap", tabIndex: 0, attrs: { role: "region", "aria-label": t().stoneWords } }, table),
      h("p", { class: "note" }, h("strong", { text: `${t().stoneRule} ` }), fill(t().stoneRuleText, { yes: ok, all: x.words.length })),
      h("p", { class: "note", text: fill(t().stoneSource, { n: sourceNumber("rundata") }) }),
    );
  }
  $("stone").addEventListener("change", () => {
    state.stone = $("stone").value;
    stone();
    changed("stone", { id: state.stone });
  });
  return {
    build() {
      controls();
      result();
      tables();
      claims();
      stoneList();
      stone();
    },
    claims, stone,
  };
}
