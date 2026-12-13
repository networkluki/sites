// Snippet library: collapsible categories (bodies rendered lazily on first expand),
// favourites, recently used, debounced search with chunked result rendering, a
// "jump to category" index, "Surprise me" and the custom snippet form.

import { newId } from "./document.js";
import { $, debounce, el, scrollIntoViewIfNeeded } from "./dom.js";
import { CUSTOM_GROUP_ID, STARTER_GROUP_ID, randomIndex, searchItems } from "./library.js";
import { templateSummary, validateCustomDraft } from "./template.js";

const FAVOURITES_ID = "favourites";
const CHUNK = 40;
const SEARCH_DELAY_MS = 150;

export function createLibrary(ctx) {
  const { catalogue, state } = ctx;
  const els = {
    search: $("lib-search"),
    category: $("lib-category"),
    status: $("lib-status"),
    count: $("library-count"),
    groups: $("lib-groups"),
    results: $("lib-results"),
    resultsList: $("results-list"),
    more: $("results-more"),
    showHidden: $("show-hidden"),
    hiddenCount: $("hidden-count"),
    surprise: $("surprise"),
    surpriseScope: $("surprise-scope"),
    jump: $("jump"),
    jumpList: $("jump-list"),
    recentList: $("recent-list"),
    recentEmpty: $("recent-empty"),
    form: $("custom-form"),
    formWrap: $("custom-wrap"),
    cTemplate: $("c-template"),
    cKind: $("c-kind"),
    cDescription: $("c-description"),
    cExample: $("c-example"),
    cError: $("c-error"),
    cPreview: $("c-preview"),
    cSave: $("c-save"),
    cCancel: $("c-cancel"),
    exportBtn: $("export-snippets"),
    importInput: $("import-snippets"),
  };

  const expanded = new Set([FAVOURITES_ID, CUSTOM_GROUP_ID, STARTER_GROUP_ID]);
  const groupEls = new Map(); // id -> { section, toggle, countEl, body, list, rendered }
  let hiddenSet = new Set(state.library.hidden);
  let query = "";
  let category = "";
  let results = [];
  let shown = 0;
  let editingId = null;

  // --- data helpers ----------------------------------------------------------------------

  const customItems = () => [...state.customItems.values()];
  const isHidden = (item) => item.builtin && hiddenSet.has(item.id);
  const visible = (items) => (els.showHidden.checked ? items : items.filter((i) => !isHidden(i)));

  function groupDefs() {
    return [
      { id: FAVOURITES_ID, name: "Favourites", items: state.library.favourites.map((id) => ctx.itemById(id)).filter(Boolean), virtual: true },
      { id: CUSTOM_GROUP_ID, name: "Your snippets", items: customItems(), virtual: true },
      ...catalogue.groups,
    ];
  }

  function groupById(id) {
    return groupDefs().find((g) => g.id === id) ?? null;
  }

  const displayName = (g) => (g.number ? `${g.number}. ${g.name}` : g.name);

  // --- cards ------------------------------------------------------------------------------

  function templateText(item) {
    const p = el("p", { className: "card-text" });
    const parts = item.master ? item.parts.slice(0, 3) : item.parts;
    for (const part of parts) {
      if (part.type === "text") p.append(item.master ? part.value.replace(/\n$/, "") : part.value);
      else p.append(el("span", { className: "slot", text: `{${part.name}}` }));
      if (item.master && part.type === "slot") break;
    }
    return p;
  }

  function card(item, { showGroup = false } = {}) {
    const hidden = isHidden(item);
    const fav = state.library.favourites.includes(item.id);
    const badges = [];
    if (showGroup) badges.push(el("span", { className: "badge group-badge", text: item.groupName }));
    if (item.kind) badges.push(el("span", { className: "badge", text: item.kind }));
    if (!item.builtin) badges.push(el("span", { className: "badge custom", text: "Custom" }));
    if (hidden) badges.push(el("span", { className: "badge hidden-badge", text: "Hidden" }));

    const body = [];
    if (item.fields) {
      body.push(
        el("p", { className: "combo" }, [
          el("span", { className: "fields", text: item.fields }),
          el("span", { className: "arrow", "aria-hidden": "true", text: " → " }),
          el("span", { className: "visually-hidden", text: " results in " }),
          el("span", { className: "system", text: item.system }),
        ]),
      );
      const p = templateText(item);
      p.classList.add("small");
      body.push(p);
    } else if (item.master) {
      body.push(el("p", { className: "card-title", text: item.title }));
      body.push(templateText(item));
      body.push(el("p", { className: "muted small", text: "A 7-line prompt with a large text area for your idea." }));
    } else {
      body.push(templateText(item));
    }
    if (item.label) {
      body.push(
        el("p", { className: "fn-label small" }, [
          el("span", { className: "muted", text: "Function: " }),
          el("span", { lang: "sv", text: item.label }),
          el("span", { className: "muted", text: ` (${item.labelEn})` }),
        ]),
      );
    }
    if (item.description) body.push(el("p", { className: "desc small", text: item.description }));
    if (item.example) body.push(el("p", { className: "example small" }, [el("span", { className: "muted", text: "Example: " }), item.example]));

    const actions = [
      el("button", { type: "button", className: "primary", dataset: { act: "insert" }, "aria-label": `Insert “${item.title}”`, text: "Insert" }),
      el("button", {
        type: "button",
        className: "star",
        dataset: { act: "star", starId: item.id },
        "aria-pressed": String(fav),
        "aria-label": `Favourite “${item.title}”`,
        title: fav ? "Remove from favourites" : "Add to favourites",
        text: fav ? "★" : "☆",
      }),
    ];
    if (item.link) actions.push(el("a", { className: "button example-link", href: item.link, "aria-label": `Example site for “${item.title}”`, text: "Example site" }));
    if (item.builtin) {
      actions.push(el("button", { type: "button", dataset: { act: hidden ? "unhide" : "hide" }, "aria-label": `${hidden ? "Unhide" : "Hide"} “${item.title}”`, text: hidden ? "Unhide" : "Hide" }));
    } else {
      actions.push(el("button", { type: "button", dataset: { act: "edit" }, "aria-label": `Edit “${item.title}”`, text: "Edit" }));
      actions.push(el("button", { type: "button", className: "danger", dataset: { act: "delete" }, "aria-label": `Delete “${item.title}”`, text: "Delete" }));
    }

    return el("li", { className: `card${hidden ? " is-hidden" : ""}${item.master ? " is-master" : ""}`, dataset: { id: item.id } }, [
      badges.length ? el("div", { className: "badges" }, badges) : null,
      ...body,
      el("div", { className: "card-actions" }, actions),
    ]);
  }

  // --- groups ------------------------------------------------------------------------------

  function note(sv, en) {
    return el("div", { className: "note" }, [
      el("p", { lang: "sv", text: sv }),
      el("p", { className: "translation" }, [el("span", { className: "muted", text: "English: " }), en]),
    ]);
  }

  function groupName(g) {
    const parts = [];
    if (g.number) parts.push(`${g.number}. `);
    if (g.nameLang) {
      parts.push(el("span", { lang: g.nameLang, text: g.name }), el("span", { className: "muted name-en", text: ` (${g.nameEn})` }));
    } else if (g.nameNote) {
      const plain = g.name.slice(0, g.name.length - g.nameNote.text.length);
      parts.push(plain, el("span", { lang: g.nameNote.lang, text: g.nameNote.text }), el("span", { className: "muted name-en", text: ` (${g.nameNote.en})` }));
    } else {
      parts.push(g.name);
    }
    return parts;
  }

  function emptyText(id) {
    if (id === FAVOURITES_ID) return "Star a snippet (☆) to keep it here.";
    if (id === CUSTOM_GROUP_ID) return "You have no snippets of your own yet. Create one with the form below.";
    return els.showHidden.checked ? "No snippets." : "All snippets in this category are hidden. Tick “Show hidden snippets” to see them.";
  }

  function renderGroupBody(id) {
    const entry = groupEls.get(id);
    const g = groupById(id);
    if (!entry || !g) return;
    entry.rendered = true;
    const children = [];
    if (g.note) children.push(note(g.note.sv, g.note.en));
    const items = visible(g.items);
    const list = el("ul", { className: "cards" }, items.map((item) => card(item)));
    children.push(items.length ? list : el("p", { className: "muted small empty-group", text: emptyText(id) }));
    if (g.principle) {
      children.push(note(g.principle.sv, g.principle.en));
      children.push(el("p", { className: "pipeline-line small" }, [el("span", { className: "muted", text: "Pipeline: " }), "Idea → Research → Design → Engineering → Prototype → Implementation → Verification → Optimization"]));
    }
    entry.body.replaceChildren(...children);
  }

  function setExpanded(id, open) {
    const entry = groupEls.get(id);
    if (!entry) return;
    if (open) expanded.add(id);
    else expanded.delete(id);
    entry.toggle.setAttribute("aria-expanded", String(open));
    entry.body.hidden = !open;
    if (open && !entry.rendered) renderGroupBody(id);
  }

  function buildGroups() {
    const nodes = [];
    let lastBatch = null;
    for (const g of groupDefs()) {
      if (!g.virtual && g.batch !== lastBatch && g.batch > 0) {
        nodes.push(el("p", { className: "batch-label", text: g.batch === 1 ? "Snippet library – first batch" : "Second batch" }));
      }
      if (!g.virtual) lastBatch = g.batch;
      const bodyId = `cat-${g.id}-body`;
      const countEl = el("span", { className: "count" });
      const toggle = el("button", { type: "button", className: "group-toggle", "aria-expanded": "false", "aria-controls": bodyId, dataset: { group: g.id } }, [
        el("span", { className: "chev", "aria-hidden": "true" }),
        el("span", { className: "group-name" }, groupName(g)),
        countEl,
      ]);
      const body = el("div", { className: "group-body", id: bodyId, hidden: true });
      const section = el("section", { className: `group group-${g.id}`, id: `cat-${g.id}`, dataset: { group: g.id } }, [el("h3", { className: "group-head" }, [toggle]), body]);
      groupEls.set(g.id, { section, toggle, countEl, body, rendered: false });
      nodes.push(section);
    }
    els.groups.replaceChildren(...nodes);
    for (const id of expanded) setExpanded(id, true);
  }

  function updateCounts() {
    hiddenSet = new Set(state.library.hidden);
    let total = 0;
    for (const g of groupDefs()) {
      const n = visible(g.items).length;
      if (!g.virtual || g.id === CUSTOM_GROUP_ID) total += n;
      const entry = groupEls.get(g.id);
      if (entry) {
        entry.countEl.replaceChildren(el("span", { className: "visually-hidden", text: ", " }), String(n), el("span", { className: "visually-hidden", text: n === 1 ? " snippet" : " snippets" }));
      }
    }
    els.hiddenCount.textContent = String(state.library.hidden.length);
    els.count.textContent = `${total} snippets · ${catalogue.groups.length} categories`;
    renderJump();
    renderCategoryOptions();
  }

  function renderJump() {
    els.jumpList.replaceChildren(
      ...groupDefs().map((g) =>
        el("li", {}, [
          el("a", { href: `#cat-${g.id}`, dataset: { jump: g.id } }, [el("span", { className: "jump-name", text: displayName(g) }), el("span", { className: "count", text: String(visible(g.items).length) })]),
        ]),
      ),
    );
  }

  function renderCategoryOptions() {
    const current = els.category.value;
    const option = (g) => el("option", { value: g.id, text: `${displayName(g)} (${visible(g.items).length})` });
    const defs = groupDefs();
    els.category.replaceChildren(
      el("option", { value: "", text: "All categories" }),
      ...defs.filter((g) => g.virtual || g.batch === 0).map(option),
      el("optgroup", { label: "First batch" }, defs.filter((g) => g.batch === 1).map(option)),
      el("optgroup", { label: "Second batch" }, defs.filter((g) => g.batch === 2).map(option)),
    );
    els.category.value = defs.some((g) => g.id === current) ? current : "";
  }

  // Re-render bodies that have been rendered (others render on first expand).
  function refreshBodies(ids = null) {
    for (const [id, entry] of groupEls) {
      if (entry.rendered && (!ids || ids.includes(id))) renderGroupBody(id);
    }
  }

  // --- recently used ----------------------------------------------------------------------------

  function refreshRecent() {
    const items = state.library.recent.map((id) => ctx.itemById(id)).filter(Boolean);
    els.recentList.replaceChildren(
      ...items.map((item) =>
        el("li", {}, [
          el("button", { type: "button", className: "recent-insert", dataset: { id: item.id }, "aria-label": `Insert “${item.title}” again`, title: item.title }, [
            el("span", { className: "recent-text", text: item.title }),
          ]),
        ]),
      ),
    );
    els.recentEmpty.hidden = items.length > 0;
    els.recentList.hidden = items.length === 0;
  }

  // --- search and filter (results mode) -----------------------------------------------------------

  function poolForCategory(id) {
    if (!id) return [...customItems(), ...catalogue.items];
    return groupById(id)?.items ?? [];
  }

  function appendChunk() {
    const next = results.slice(shown, shown + CHUNK);
    els.resultsList.append(...next.map((item) => card(item, { showGroup: true })));
    shown += next.length;
    const left = results.length - shown;
    els.more.hidden = left <= 0;
    els.more.textContent = `Show ${Math.min(left, CHUNK)} more (${left} left)`;
  }

  function applyFilter() {
    query = els.search.value.trim();
    category = els.category.value;
    const filtering = Boolean(query || category);
    els.groups.hidden = filtering;
    els.results.hidden = !filtering;
    if (!filtering) {
      results = [];
      els.resultsList.replaceChildren();
      const total = visible([...customItems(), ...catalogue.items]).length;
      els.status.textContent = `${total} snippets in ${catalogue.groups.length} categories.`;
      return;
    }
    const pool = visible(poolForCategory(category));
    results = searchItems(pool, query);
    shown = 0;
    els.resultsList.replaceChildren();
    appendChunk();
    const where = category ? ` in ${displayName(groupById(category) ?? { name: "this category" })}` : "";
    if (!query) els.status.textContent = `${results.length} snippet${results.length === 1 ? "" : "s"}${where}.`;
    else if (!results.length) els.status.textContent = `No snippets${where} match “${query}”.`;
    else els.status.textContent = `${results.length} of ${pool.length} snippets${where} match “${query}”.`;
  }

  const applyFilterSoon = debounce(applyFilter, SEARCH_DELAY_MS);

  // --- refresh after data changes -----------------------------------------------------------------

  function refreshStars(id) {
    const on = state.library.favourites.includes(id);
    for (const button of document.querySelectorAll(`button[data-star-id="${id}"]`)) {
      button.setAttribute("aria-pressed", String(on));
      button.textContent = on ? "★" : "☆";
      button.title = on ? "Remove from favourites" : "Add to favourites";
    }
  }

  function refreshAll() {
    updateCounts();
    refreshBodies();
    refreshRecent();
    applyFilter();
  }

  // --- card actions ----------------------------------------------------------------------------------

  function setHidden(item, hidden) {
    ctx.libOps.setHidden(item.id, hidden);
    updateCounts();
    refreshBodies([item.groupId, FAVOURITES_ID]);
    if (!els.results.hidden) applyFilter();
  }

  function onCardClick(event) {
    const button = event.target.closest("button[data-act]");
    const li = button?.closest("li.card");
    if (!li) return;
    const item = ctx.itemById(li.dataset.id);
    if (!item) return;
    const act = button.dataset.act;
    if (act === "insert") {
      ctx.ops.insertItem(item);
    } else if (act === "star") {
      ctx.libOps.toggleFavourite(item.id);
      refreshStars(item.id);
      updateCounts();
      refreshBodies([FAVOURITES_ID]);
    } else if (act === "hide") {
      const focusNext = li.nextElementSibling?.querySelector('[data-act="insert"]') ?? li.previousElementSibling?.querySelector('[data-act="insert"]');
      setHidden(item, true);
      if (focusNext?.isConnected) focusNext.focus();
      else els.search.focus();
      ctx.showToast(`Hid “${item.title}”.`, () => setHidden(item, false));
    } else if (act === "unhide") {
      setHidden(item, false);
      ctx.announce(`“${item.title}” is visible again.`);
    } else if (act === "edit") {
      startEdit(item.id);
    } else if (act === "delete") {
      deleteCustom(item);
    }
  }

  // --- custom snippet form ---------------------------------------------------------------------------

  function formError(message, field) {
    els.cError.textContent = message || "";
    els.cError.hidden = !message;
    for (const input of [els.cTemplate, els.cDescription, els.cExample, els.cKind]) input.removeAttribute("aria-invalid");
    const target = { template: els.cTemplate, description: els.cDescription, example: els.cExample, kind: els.cKind }[field];
    if (message && target) {
      target.setAttribute("aria-invalid", "true");
      target.focus();
    }
  }

  function livePreview() {
    els.cPreview.textContent = templateSummary(els.cTemplate.value);
  }

  function resetForm() {
    editingId = null;
    els.form.reset();
    formError("");
    livePreview();
    els.cSave.textContent = "Save snippet";
    els.cCancel.hidden = true;
  }

  function startEdit(id) {
    const snippet = state.library.custom.find((s) => s.id === id);
    if (!snippet) return;
    editingId = id;
    els.formWrap.open = true;
    els.cTemplate.value = snippet.template;
    els.cKind.value = snippet.kind;
    els.cDescription.value = snippet.description;
    els.cExample.value = snippet.example;
    els.cSave.textContent = "Update snippet";
    els.cCancel.hidden = false;
    formError("");
    livePreview();
    scrollIntoViewIfNeeded(els.form);
    els.cTemplate.focus();
  }

  function submitForm() {
    const checked = validateCustomDraft({
      template: els.cTemplate.value,
      kind: els.cKind.value,
      description: els.cDescription.value,
      example: els.cExample.value,
    });
    if (!checked.ok) {
      formError(checked.error, checked.field);
      return;
    }
    const duplicate = [...catalogue.items, ...customItems()].find((i) => i.template.toLowerCase() === checked.value.template.toLowerCase() && i.id !== editingId);
    if (duplicate) {
      formError(`That snippet already exists in “${duplicate.groupName}”.`, "template");
      return;
    }
    const wasEditing = Boolean(editingId);
    const snippet = { id: editingId ?? newId("c"), ...checked.value };
    const problem = ctx.libOps.saveCustom(snippet);
    if (problem) {
      formError(problem);
      return;
    }
    resetForm();
    setExpanded(CUSTOM_GROUP_ID, true);
    updateCounts();
    refreshBodies([CUSTOM_GROUP_ID, FAVOURITES_ID]);
    refreshRecent();
    if (!els.results.hidden) applyFilter();
    ctx.announce(wasEditing ? "Snippet updated." : "Snippet saved to Your snippets.");
    ctx.showToast(wasEditing ? `Updated “${snippet.template}”.` : `Saved “${snippet.template}” to Your snippets.`);
  }

  function deleteCustom(item) {
    const undo = ctx.libOps.deleteCustom(item.id);
    if (!undo) return;
    if (editingId === item.id) resetForm();
    refreshAll();
    ctx.showToast(`Deleted “${item.title}”.`, () => {
      undo();
      refreshAll();
    });
  }

  // --- surprise me -------------------------------------------------------------------------------------

  function surprise() {
    const scoped = els.surpriseScope.checked && els.category.value;
    const pool = visible(poolForCategory(scoped ? els.category.value : "")).filter((i) => !isHidden(i));
    if (!pool.length) {
      ctx.showToast("There are no visible snippets to choose from.");
      return;
    }
    const item = pool[randomIndex(pool.length)];
    ctx.ops.insertItem(item);
  }

  // --- wiring ---------------------------------------------------------------------------------------------

  els.groups.addEventListener("click", (event) => {
    const toggle = event.target.closest("button.group-toggle");
    if (toggle) {
      const id = toggle.dataset.group;
      setExpanded(id, !expanded.has(id));
      return;
    }
    onCardClick(event);
  });
  els.resultsList.addEventListener("click", onCardClick);
  els.recentList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-id]");
    const item = button && ctx.itemById(button.dataset.id);
    if (item) ctx.ops.insertItem(item);
  });
  els.jumpList.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-jump]");
    if (!link) return;
    event.preventDefault();
    const id = link.dataset.jump;
    if (els.search.value || els.category.value) {
      els.search.value = "";
      els.category.value = "";
      applyFilter();
    }
    setExpanded(id, true);
    const entry = groupEls.get(id);
    entry.section.scrollIntoView({ block: "start" });
    entry.toggle.focus({ preventScroll: true });
  });
  els.search.addEventListener("input", applyFilterSoon);
  els.search.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      applyFilterSoon.cancel();
      applyFilter();
    } else if (event.key === "Escape" && els.search.value) {
      els.search.value = "";
      applyFilter();
    }
  });
  els.category.addEventListener("change", applyFilter);
  els.showHidden.addEventListener("change", () => {
    updateCounts();
    refreshBodies();
    applyFilter();
  });
  // Only an explicit click loads more. Loading when the button scrolls into view would
  // push it down just as someone reaches for it and put a card's Insert under the pointer.
  els.more.addEventListener("click", appendChunk);
  els.surprise.addEventListener("click", surprise);

  els.form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitForm();
  });
  els.form.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && editingId) resetForm();
  });
  els.cTemplate.addEventListener("input", livePreview);
  els.cCancel.addEventListener("click", resetForm);
  els.exportBtn.addEventListener("click", () => ctx.libOps.exportCustom());
  els.importInput.addEventListener("change", async () => {
    const [file] = els.importInput.files;
    els.importInput.value = "";
    if (file) await ctx.libOps.importCustom(file);
  });

  buildGroups();
  updateCounts();
  refreshRecent();
  livePreview();
  applyFilter();

  return { refreshRecent, refreshAll };
}
