// DOM for the advanced prompt library: grouped or filtered list, favourites, the workbench
// (fill-in, 3D-printing context, copy) and the section-17 Combine view. All text is rendered
// with textContent; stored data is validated and corrupt data is backed up, never trusted.
import { $, NS, el, storageGet, storageSet } from "./dom.js";
import { num } from "./format.js";
import { PROMPT_GROUPS } from "./prompts-data.js";
import {
  COMBINE_GROUP,
  HIGHLIGHT_GROUP,
  MATERIALS,
  PAGE_SIZE,
  PRINTER_IDS,
  buildCatalogue,
  buildPrompt,
  canFill,
  filterPrompts,
  orderedGroups,
  parseFavourites,
  parseVolume,
  toggleFavourite,
} from "./prompts.js";
import { idsForFields } from "./combos.js";

export const KEY_FAVOURITES = `${NS}.favourites`;

export function initPrompts(app) {
  const catalogue = buildCatalogue();
  const byId = new Map(catalogue.map((item) => [item.id, item]));
  const state = {
    query: "",
    group: "all",
    favOnly: false,
    limit: PAGE_SIZE,
    open: new Set([HIGHLIGHT_GROUP]),
    favourites: [],
    storageNote: null,
    selected: null,
    copyState: null,
  };

  // --- favourites ----------------------------------------------------------------------------
  const loaded = parseFavourites(storageGet(KEY_FAVOURITES), catalogue.map((i) => i.id));
  state.favourites = loaded.ids;
  if (loaded.status === "corrupt") {
    storageSet(`${KEY_FAVOURITES}.corrupt-${Date.now()}`, storageGet(KEY_FAVOURITES) ?? "");
    storageSet(KEY_FAVOURITES, "[]");
    state.storageNote = "favCorrupt";
  } else if (loaded.status === "partial") {
    storageSet(KEY_FAVOURITES, JSON.stringify(state.favourites));
    state.storageNote = "favPartial";
  }

  function toggleFav(id) {
    state.favourites = toggleFavourite(state.favourites, id);
    storageSet(KEY_FAVOURITES, JSON.stringify(state.favourites));
  }

  // --- list ----------------------------------------------------------------------------------
  const filtering = () => state.query.trim() !== "" || state.group !== "all" || state.favOnly;

  function itemRow(item, ui, showGroup) {
    const fav = state.favourites.includes(item.id);
    const favBtn = el("button", {
      type: "button",
      className: "fav",
      "aria-pressed": String(fav),
      "aria-label": fav ? ui.favRemove(item.text) : ui.favAdd(item.text),
      text: fav ? "★" : "☆",
      dataset: { id: item.id },
    });
    favBtn.addEventListener("click", () => {
      toggleFav(item.id);
      renderList({ focusFav: item.id });
    });
    const useBtn = el("button", { type: "button", text: ui.promptUse, "aria-label": ui.promptUseLabel(item.text), dataset: { use: item.id } });
    useBtn.addEventListener("click", () => select(item.id));
    return el("li", { className: "prompt-item", dataset: { id: item.id } }, [
      showGroup ? el("span", { className: "prompt-group-name", text: `${item.group}. ${item.groupName}` }) : null,
      el("p", { className: "prompt-text", text: item.text }),
      el("div", { className: "prompt-actions" }, [favBtn, useBtn]),
    ]);
  }

  function groupIntro(g, lang) {
    if (!g.intro) return null;
    return el("div", { className: "group-intro" }, [
      el("p", { lang: "sv", text: g.intro }),
      lang === "en" && g.english ? el("p", { className: "muted", lang: "en", text: g.english }) : null,
    ]);
  }

  function renderGrouped(ui, lang) {
    const groups = orderedGroups().filter((g) => g.number !== COMBINE_GROUP);
    return groups.map((g) => {
      const items = catalogue.filter((i) => i.group === g.number);
      const details = el("details", { className: `prompt-group${g.number === HIGHLIGHT_GROUP ? " highlight" : ""}`, dataset: { group: g.number } });
      details.open = state.open.has(g.number);
      const summary = el("summary", {}, [
        el("span", { lang: g.intro || g.english ? "sv" : "en", text: `${g.number}. ${g.name}` }),
        el("span", { className: "muted", text: `(${num(items.length, lang)})` }),
        g.number === HIGHLIGHT_GROUP ? el("span", { className: "badge", text: ui.promptsHighlight }) : null,
      ]);
      details.append(summary);
      // Items are only built when the group is opened.
      const fill = () => {
        if (details.querySelector(".prompt-items")) return;
        details.append(...[groupIntro(g, lang), el("ul", { className: "prompt-items" }, items.map((i) => itemRow(i, ui, false)))].filter(Boolean));
      };
      if (details.open) fill();
      details.addEventListener("toggle", () => {
        if (details.open) {
          state.open.add(g.number);
          fill();
        } else state.open.delete(g.number);
      });
      return details;
    });
  }

  function renderList({ focusFav = null, focusIndex = null } = {}) {
    const ui = app.ui();
    const lang = app.lang();
    const list = $("prompt-list");
    if (!filtering()) {
      list.replaceChildren(...renderGrouped(ui, lang));
      $("prompt-count").textContent = "";
    } else {
      const results = filterPrompts(catalogue, { query: state.query, group: state.group, favouritesOnly: state.favOnly, favourites: state.favourites });
      const shown = results.slice(0, state.limit);
      const parts = [];
      if (!results.length) parts.push(el("p", { className: "muted", text: ui.promptsNoMatch }));
      else parts.push(el("ul", { className: "prompt-items flat" }, shown.map((i) => itemRow(i, ui, true))));
      const rest = results.length - shown.length;
      if (rest > 0) {
        const more = el("button", { type: "button", className: "more", id: "prompt-more", text: ui.promptsShowMore(num(Math.min(PAGE_SIZE, rest), lang)) });
        more.addEventListener("click", () => {
          const first = state.limit;
          state.limit += PAGE_SIZE;
          renderList({ focusIndex: first });
        });
        parts.push(more);
      }
      list.replaceChildren(...parts);
      $("prompt-count").textContent = ui.promptsCount(num(shown.length, lang), num(results.length, lang));
      if (focusIndex !== null) list.querySelectorAll(".prompt-item [data-use]")[focusIndex]?.focus();
    }
    if (focusFav) list.querySelector(`.fav[data-id="${CSS.escape(focusFav)}"]`)?.focus();
  }

  // --- workbench -----------------------------------------------------------------------------
  function context() {
    const volume = parseVolume({ x: $("bench-x").value, y: $("bench-y").value, z: $("bench-z").value });
    return {
      volumeOk: volume.ok,
      ctx: { printer: $("bench-printer").value, material: $("bench-material").value, volume: volume.volume, constraints: $("bench-constraints").value },
    };
  }

  function renderBench() {
    const ui = app.ui();
    const item = state.selected ? byId.get(state.selected) : null;
    $("bench-prompt").textContent = item ? item.text : ui.benchEmpty;
    const fillable = item ? canFill(item.text) : true;
    $("bench-fill-field").hidden = !fillable;
    $("bench-fill-done").hidden = fillable;
    const { volumeOk, ctx } = context();
    $("bench-volume-error").hidden = volumeOk;
    for (const id of ["bench-x", "bench-y", "bench-z"]) $(id).setAttribute("aria-invalid", String(!volumeOk));
    $("bench-result").value = item ? buildPrompt(item.text, $("bench-fill").value, ctx) : "";
    $("bench-copy").disabled = !item;
    const status = $("bench-status");
    status.textContent = state.copyState === "ok" ? ui.copied : state.copyState === "fallback" ? ui.copyFallback : "";
  }

  function renderMaterials() {
    const ui = app.ui();
    const lang = app.lang();
    const printer = $("bench-printer").value;
    const sel = $("bench-material");
    const value = sel.value;
    const list = PRINTER_IDS.includes(printer) ? Object.entries(MATERIALS[printer]) : [];
    sel.replaceChildren(el("option", { value: "", text: ui.notSpecified }), ...list.map(([id, label]) => el("option", { value: id, text: label[lang] })));
    sel.value = list.some(([id]) => id === value) ? value : "";
  }

  function select(id) {
    if (!byId.has(id)) return;
    state.selected = id;
    state.copyState = null;
    renderBench();
    const target = canFill(byId.get(id).text) ? $("bench-fill") : $("prompt-bench");
    $("prompt-bench").scrollIntoView({ block: "nearest" });
    target.focus({ preventScroll: true });
  }

  async function copy() {
    const text = $("bench-result").value;
    if (!text) return;
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") throw new Error("no clipboard");
      await navigator.clipboard.writeText(text);
      state.copyState = "ok";
    } catch {
      state.copyState = "fallback";
      const area = $("bench-result");
      area.focus();
      area.select();
    }
    renderBench();
  }

  // --- combine view -------------------------------------------------------------------------
  const combineGroup = PROMPT_GROUPS.find((g) => g.number === COMBINE_GROUP);

  function renderCombine() {
    const ui = app.ui();
    const lang = app.lang();
    $("combine-heading").replaceChildren(
      ...[
        el("span", { text: `${combineGroup.number}. ${combineGroup.name}` }),
        lang === "en" && combineGroup.english ? el("span", { className: "muted", lang: "en", text: ` (${combineGroup.english})` }) : null,
      ].filter(Boolean),
    );
    const combos = catalogue.filter((i) => i.kind === "combo");
    $("prompt-combos").replaceChildren(
      ...combos.map((item, i) => {
        const ids = idsForFields(item.fields);
        const fav = state.favourites.includes(item.id);
        return el("li", { className: "card", id: `combine-${i}`, dataset: { id: item.id } }, [
          el("span", { className: "label", text: ui.combineFields }),
          el("p", { className: "combine-fields", text: item.fields }),
          el("span", { className: "label", text: ui.combineSystem }),
          el("p", { className: "combine-system", text: item.system }),
          el("div", { className: "toolbar" }, [
            el("button", {
              type: "button",
              className: "fav",
              "aria-pressed": String(fav),
              "aria-label": fav ? ui.favRemove(item.text) : ui.favAdd(item.text),
              text: fav ? "★" : "☆",
              onclick: () => {
                toggleFav(item.id);
                renderCombine();
                renderList();
                $(`combine-${i}`).querySelector(".fav")?.focus();
              },
            }),
            el("button", { type: "button", text: ui.promptUse, "aria-label": ui.promptUseLabel(item.text), dataset: { use: item.id }, onclick: () => select(item.id) }),
            ids.length >= 2 ? el("button", { type: "button", text: ui.combineInExplorer, dataset: { explore: ids.join("+") }, onclick: () => app.combos.select(ids) }) : null,
          ]),
        ]);
      }),
    );
  }

  function renderStatic() {
    const ui = app.ui();
    const lang = app.lang();
    const sel = $("prompt-category");
    sel.replaceChildren(
      el("option", { value: "all", text: ui.promptsAll }),
      ...orderedGroups().map((g) => el("option", { value: String(g.number), text: `${g.number}. ${g.name}` })),
    );
    sel.value = String(state.group);
    const promptCount = catalogue.filter((i) => i.kind !== "combo").length;
    const groupCount = PROMPT_GROUPS.filter((g) => g.items?.length).length;
    $("prompt-summary").textContent = ui.promptsSummary(num(promptCount, lang), num(groupCount, lang), num(catalogue.length - promptCount, lang));
    const note = $("prompt-storage-note");
    note.hidden = !state.storageNote;
    note.textContent = state.storageNote ? ui[state.storageNote] : "";
    const printer = $("bench-printer");
    const value = printer.value;
    printer.replaceChildren(el("option", { value: "", text: ui.notSpecified }), ...PRINTER_IDS.map((p) => el("option", { value: p, text: ui.printerTypes[p] })));
    printer.value = value;
    renderMaterials();
  }

  // --- events --------------------------------------------------------------------------------
  $("prompt-search").addEventListener("input", (e) => {
    state.query = String(e.target.value).slice(0, 100);
    state.limit = PAGE_SIZE;
    renderList();
  });
  $("prompt-category").addEventListener("change", (e) => {
    const v = e.target.value;
    state.group = v === "all" || PROMPT_GROUPS.some((g) => String(g.number) === v) ? (v === "all" ? "all" : Number(v)) : "all";
    state.limit = PAGE_SIZE;
    renderList();
  });
  $("prompt-favonly").addEventListener("change", (e) => {
    state.favOnly = e.target.checked;
    state.limit = PAGE_SIZE;
    renderList();
  });
  for (const id of ["bench-fill", "bench-x", "bench-y", "bench-z", "bench-constraints"]) {
    $(id).addEventListener("input", () => {
      state.copyState = null;
      renderBench();
    });
  }
  $("bench-printer").addEventListener("change", () => {
    renderMaterials();
    renderBench();
  });
  $("bench-material").addEventListener("change", renderBench);
  $("bench-copy").addEventListener("click", copy);

  return {
    setLang() {
      renderStatic();
      renderList();
      renderBench();
      renderCombine();
    },
    /** Called from the combinations explorer: show and focus a section-17 card. */
    focusCombo(index) {
      const card = $(`combine-${index}`);
      if (!card) return;
      card.scrollIntoView({ block: "center" });
      card.querySelector("[data-use]")?.focus({ preventScroll: true });
    },
    state,
  };
}
