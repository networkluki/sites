// DOM for the combinations explorer. Data and logic live in combos.js.
import { $, el } from "./dom.js";
import { ITEMS, MAX_PICK, idsForFields, keyFor, scenarioFor } from "./combos.js";
import { PROMPT_GROUPS } from "./prompts-data.js";
import { COMBINE_GROUP } from "./prompts.js";

const ROWS = PROMPT_GROUPS.find((g) => g.number === COMBINE_GROUP)?.rows ?? [];

export function initCombos(app) {
  const state = { picked: ["ai", "print"] };

  function renderPicks() {
    const ui = app.ui();
    const lang = app.lang();
    const box = $("combo-items");
    const legend = box.querySelector("legend");
    const full = state.picked.length >= MAX_PICK;
    box.replaceChildren(
      legend,
      ...ITEMS.map((item) => {
        const input = el("input", { type: "checkbox", value: item.id, id: `combo-${item.id}` });
        input.checked = state.picked.includes(item.id);
        input.disabled = full && !input.checked;
        input.addEventListener("change", () => toggle(item.id, input.checked));
        return el("label", { className: "chip" }, [input, el("span", { text: item.label[lang] })]);
      }),
    );
    $("combo-hint").textContent = state.picked.length < 2 ? ui.combosHint : full ? ui.combosMax : "";
  }

  function toggle(id, on) {
    const next = on ? [...state.picked, id] : state.picked.filter((x) => x !== id);
    state.picked = keyFor(next).split("+").filter(Boolean).slice(0, MAX_PICK);
    render();
    // Keep keyboard focus on the same checkbox after the re-render.
    $(`combo-${id}`)?.focus();
  }

  function badges(s, ui) {
    return el("ul", { className: "tags" }, [
      el("li", { className: `tag mat-${s.maturity}`, text: `${ui.combosMaturity}: ${ui.maturityLevels[s.maturity]}` }),
      s.speculative ? el("li", { className: "tag spec", text: ui.speculative }) : null,
    ]);
  }

  function scenarioBlock(s, ui, lang, heading = "h3") {
    return [
      el(heading, { text: s.title[lang] }),
      badges(s, ui),
      el("dl", {}, [
        el("dt", { text: ui.combosPossible }),
        el("dd", { text: s.possible[lang] }),
        el("dt", { text: ui.combosExample }),
        el("dd", {}, [s.illustrative ? el("span", { className: "tag", text: ui.illustrative }) : null, s.illustrative ? " " : null, s.example[lang]]),
        el("dt", { text: ui.combosRisks }),
        el("dd", { text: s.risks[lang] }),
      ]),
    ];
  }

  function render() {
    const ui = app.ui();
    const lang = app.lang();
    renderPicks();
    const s = scenarioFor(state.picked);
    const box = $("combo-result");
    if (s.kind === "none") {
      box.replaceChildren(el("p", { className: "muted", text: ui.combosHint }));
      box.dataset.key = "";
      return;
    }
    box.dataset.key = s.key;
    const parts = [];
    if (s.kind === "written") parts.push(...scenarioBlock(s, ui, lang));
    else {
      const names = s.ids.map((id) => ITEMS.find((i) => i.id === id).label[lang]).join(" + ");
      parts.push(el("h3", { text: names }), badges(s, ui), el("p", { text: ui.combosComposed }));
      for (const pair of s.pairs) parts.push(el("div", { className: "pair" }, scenarioBlock(pair, ui, lang, "h4")));
    }
    const rows = ROWS.map((row, i) => ({ row, i })).filter(({ row }) => keyFor(idsForFields(row[0])) === s.key);
    for (const { row, i } of rows) {
      parts.push(
        el("p", { className: "prompt-idea" }, [el("strong", { text: `${ui.combosPromptIdea}: ` }), `${row[0]} → ${row[1]}`]),
        el("button", { type: "button", text: ui.combosOpenPrompt, onclick: () => app.prompts.focusCombo(i) }),
      );
    }
    box.replaceChildren(...parts);
  }

  return {
    setLang: render,
    /** Select fields from outside (the prompt library's Combine view) and show the result. */
    select(ids) {
      state.picked = keyFor(ids).split("+").filter(Boolean).slice(0, MAX_PICK);
      render();
      $("combos").scrollIntoView({ block: "start" });
      $("combo-result").setAttribute("tabindex", "-1");
      $("combo-result").focus({ preventScroll: true });
    },
    state,
  };
}
