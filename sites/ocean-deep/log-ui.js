// Discovery log (bestiary): a modal dialog listing every animal and place with its
// discovered state, depth and a "show me" jump, the progress, and the deepest point
// each vessel reached. Stored in localStorage under KEY; unreadable or partly invalid
// data is backed up under a separate key before it is replaced.
import { CREATURES, MARKERS, VESSELS } from "./content.js";
import { buildCatalogue, parseLog, serializeLog, updateRecord, vesselReach } from "./discoveries.js";
import { el } from "./dom.js";

export const KEY = "sites.ocean-deep.discoveries.v1";
const SAVE_DELAY_MS = 800; // records change on every scroll frame: save them in batches

// deps: storage { get, set } with full keys, jump(depth), target(id) -> element to focus
// after "show me", firstDepth(id) -> depth of the shallowest of a species on the page,
// onChange() after a discovery or a reset
export function createLog(t, deps) {
  const $ = (id) => document.getElementById(id);
  const els = {
    dialog: $("log"),
    close: $("log-close"),
    notice: $("log-notice"),
    progressText: $("log-progress-text"),
    progress: $("log-progress"),
    animals: $("log-animals"),
    places: $("log-places"),
    records: $("log-records"),
    reset: $("log-reset"),
    confirm: $("log-reset-confirm"),
    yes: $("log-reset-yes"),
    no: $("log-reset-no"),
    count: $("log-count"),
    status: $("log-status"),
    openers: [$("log-open"), $("log-open-after")],
  };
  const catalogue = buildCatalogue(CREATURES, MARKERS);
  const ids = catalogue.map((e) => e.id);
  let found = new Set();
  let deepest = {};
  let notice = "";
  let saveTimer = 0;
  let opener = null;
  let returnFocus = true;

  function save() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    deps.storage.set(KEY, serializeLog({ found, deepest }));
  }

  function load() {
    const raw = deps.storage.get(KEY);
    const parsed = parseLog(raw, { ids, vessels: VESSELS.map((v) => v.id) });
    found = new Set(parsed.found);
    deepest = parsed.deepest;
    if (parsed.status === "corrupt" || parsed.status === "partial") {
      // Keep what was there, then store a clean log so the next visit starts clean.
      deps.storage.set(`${KEY}.backup-${Date.now()}`, String(raw));
      notice = parsed.status;
      save();
    }
  }

  const name = (entry) => t.tr(entry.name);

  function depthText(entry) {
    if (entry.depthNote) return t.tr(entry.depthNote);
    if (entry.range) return t.ui().infoDepth(t.fmt(entry.range[0]), t.metres(entry.range[1]));
    return t.ui().logDepth(t.metres(entry.depth));
  }

  function renderCount() {
    const ui = t.ui();
    els.count.textContent = ui.logCount(found.size, ids.length);
    els.progressText.textContent = ui.logProgress(found.size, ids.length);
    els.progress.max = ids.length;
    els.progress.value = found.size;
  }

  function item(entry) {
    const ui = t.ui();
    const isFound = found.has(entry.id);
    return el("li", { className: "log-item", dataset: { id: entry.id, state: isFound ? "found" : "missing" } }, [
      el("span", { className: "log-mark", "aria-hidden": "true", text: isFound ? "✓" : "?" }),
      el("span", { className: "log-main" }, [
        el("span", { className: "log-name", text: name(entry) }),
        el("span", { className: "log-state", text: isFound ? ui.logFound : ui.logMissing }),
        el("span", { className: "log-depth", text: depthText(entry) }),
      ]),
      el("button", { type: "button", className: "text-btn log-show", dataset: { id: entry.id }, "aria-label": ui.logShowLabel(name(entry)), text: ui.logShow }),
    ]);
  }

  function renderRecords() {
    const ui = t.ui();
    els.records.replaceChildren(
      ...VESSELS.map((v) =>
        el("div", { dataset: { vessel: v.id } }, [
          el("dt", { text: t.tr(v.name) }),
          el("dd", { text: deepest[v.id] === undefined ? ui.logRecordNone : t.metres(deepest[v.id]) }),
        ]),
      ),
    );
  }

  function renderList() {
    els.animals.replaceChildren(...catalogue.filter((e) => e.kind === "animal").map(item));
    els.places.replaceChildren(...catalogue.filter((e) => e.kind === "place").map(item));
    renderRecords();
  }

  function render() {
    renderCount();
    const ui = t.ui();
    els.notice.textContent = notice === "corrupt" ? ui.logCorrupt : notice === "partial" ? ui.logPartial : "";
    els.notice.hidden = !notice;
    if (els.dialog.open) renderList();
  }

  // Mark an animal or place as discovered. Returns true if it was new.
  function discover(id) {
    if (!ids.includes(id) || found.has(id)) return false;
    found.add(id);
    save();
    renderCount();
    if (els.dialog.open) renderList();
    const entry = catalogue.find((e) => e.id === id);
    els.status.textContent = t.ui().logAdded(name(entry), found.size, ids.length);
    deps.onChange();
    return true;
  }

  // Called from the scroll frame with the current vessel and depth.
  function reach(vessel, depth) {
    const next = updateRecord(deepest, vessel.id, vesselReach(vessel, depth));
    if (!next) return;
    deepest = next;
    if (!saveTimer) saveTimer = setTimeout(save, SAVE_DELAY_MS);
    if (els.dialog.open) renderRecords();
  }

  function open(from) {
    opener = from ?? document.activeElement;
    returnFocus = true;
    els.confirm.hidden = true;
    els.reset.hidden = false;
    renderList();
    els.dialog.showModal();
  }

  function showMe(id) {
    const entry = catalogue.find((e) => e.id === id);
    if (!entry) return;
    returnFocus = false;
    els.dialog.close();
    deps.jump(deps.firstDepth(id) ?? entry.depth);
    deps.target(id)?.focus({ preventScroll: true });
  }

  for (const button of els.openers) button.addEventListener("click", () => open(button));
  els.close.addEventListener("click", () => els.dialog.close());
  els.dialog.addEventListener("close", () => {
    if (returnFocus && opener?.isConnected) opener.focus();
  });
  els.dialog.addEventListener("click", (event) => {
    // The box is filled by .log-inner, so a click on the dialog itself is on the backdrop.
    if (event.target === els.dialog) els.dialog.close();
    const show = event.target.closest(".log-show");
    if (show) showMe(show.dataset.id);
  });
  els.reset.addEventListener("click", () => {
    els.reset.hidden = true;
    els.confirm.hidden = false;
    els.no.focus();
  });
  els.no.addEventListener("click", () => {
    els.confirm.hidden = true;
    els.reset.hidden = false;
    els.reset.focus();
  });
  els.yes.addEventListener("click", () => {
    found = new Set();
    deepest = {};
    notice = "";
    save();
    render();
    renderList();
    els.confirm.hidden = true;
    els.reset.hidden = false;
    els.reset.focus();
    els.status.textContent = t.ui().logResetDone;
    deps.onChange();
  });
  // Records are saved in batches: do not lose the last one when the page goes away.
  window.addEventListener("pagehide", () => saveTimer && save());
  document.addEventListener("visibilitychange", () => document.hidden && saveTimer && save());

  load();
  return {
    render,
    discover,
    reach,
    has: (id) => found.has(id),
    get count() {
      return found.size;
    },
    total: ids.length,
  };
}
