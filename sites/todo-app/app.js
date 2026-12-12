import {
  LIMITS,
  addTodo,
  applyOrder,
  clearCompleted,
  countActive,
  filterHash,
  filterTodos,
  isDueToday,
  isOverdue,
  moveTodo,
  normalizeTitle,
  parseFilter,
  parseSort,
  parseStore,
  removeTodo,
  restoreTodos,
  serialize,
  setAllDone,
  sortTodos,
  tasksLeftText,
  todayString,
  toggleTodo,
  updateTodo,
  validateDraft,
} from "./todos.js";

// All sites share one origin, so every key is prefixed with this site's slug.
const NS = "sites.todo-app";
const KEY_TODOS = `${NS}.todos`;
const KEY_SORT = `${NS}.sort`;
const TOAST_MS = 8000;

const $ = (id) => document.getElementById(id);
const els = {
  notice: $("notice"),
  noticeText: $("notice-text"),
  noticeClose: $("notice-close"),
  form: $("add-form"),
  title: $("new-title"),
  due: $("new-due"),
  priority: $("new-priority"),
  addError: $("add-error"),
  filters: [...document.querySelectorAll("[data-filter]")],
  sort: $("sort"),
  list: $("todo-list"),
  empty: $("empty"),
  count: $("count"),
  toggleAll: $("toggle-all"),
  clearDone: $("clear-done"),
  announcer: $("announcer"),
  toast: $("toast"),
  toastText: $("toast-text"),
  toastUndo: $("toast-undo"),
  toastClose: $("toast-close"),
};

const state = {
  todos: [],
  filter: "all",
  sort: "manual",
  today: todayString(),
  editing: null, // { id, title, due, priority, error }
  saveBlocked: false, // corrupt data could not be backed up: never overwrite it
  saveFailed: false,
  noticeKind: null,
  undo: null,
  toastTimer: 0,
  toastPaused: false,
  drag: null,
  renderPending: false,
};

// --- storage ------------------------------------------------------------------

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null; // storage disabled by the browser
  }
}

function read(key) {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    const store = storage();
    if (!store) return false;
    store.setItem(key, value);
    return true;
  } catch {
    return false; // quota exceeded or storage blocked
  }
}

function save() {
  if (state.saveBlocked) {
    showNotice(
      "Changes are not being saved, because the stored task list could not be backed up and would be overwritten. They will be lost when you close or reload this page.",
      "storage",
    );
    return false;
  }
  if (!write(KEY_TODOS, serialize(state.todos))) {
    state.saveFailed = true;
    showNotice(
      "Changes were not saved: this browser's storage is full or unavailable. They will be lost when you close or reload this page.",
      "storage",
    );
    return false;
  }
  if (state.saveFailed) {
    state.saveFailed = false;
    if (state.noticeKind === "storage") hideNotice();
    announce("Changes saved again.");
  }
  return true;
}

function backupCorrupt(raw, reason) {
  const key = `${KEY_TODOS}.corrupt-${Date.now()}`;
  if (write(key, raw)) {
    showNotice(`Your saved tasks were ${reason}. The original data was backed up under the localStorage key "${key}".`, "corrupt");
    return true;
  }
  state.saveBlocked = true;
  showNotice(
    `Your saved tasks were ${reason} and could not be backed up. Changes will not be saved, so the original data is not overwritten.`,
    "corrupt",
  );
  return false;
}

function load() {
  const raw = read(KEY_TODOS);
  const result = parseStore(raw);
  let backedUp = false;
  if (result.error) {
    backedUp = backupCorrupt(raw, `unreadable (${result.error})`);
  } else if (result.dropped) {
    const n = result.dropped;
    backedUp = backupCorrupt(raw, `partly invalid (${n} ${n === 1 ? "entry was" : "entries were"} skipped)`);
  }
  state.todos = result.todos;
  state.sort = parseSort(read(KEY_SORT));
  // Replace the bad copy with the clean list only once the original is safe.
  if (backedUp) write(KEY_TODOS, serialize(state.todos));
}

// --- feedback ------------------------------------------------------------------

function showNotice(text, kind) {
  state.noticeKind = kind;
  els.noticeText.textContent = text;
  els.notice.hidden = false;
}

function hideNotice() {
  state.noticeKind = null;
  els.notice.hidden = true;
}

function announce(text) {
  // Clear first so the same message is announced again.
  els.announcer.textContent = "";
  requestAnimationFrame(() => {
    els.announcer.textContent = text;
  });
}

function startToastTimer() {
  clearTimeout(state.toastTimer);
  if (!state.toastPaused) state.toastTimer = setTimeout(hideToast, TOAST_MS);
}

function showToast(text, undo = null) {
  state.undo = undo;
  els.toastText.textContent = text;
  els.toastUndo.hidden = !undo;
  els.toast.hidden = false;
  startToastTimer();
}

function hideToast() {
  clearTimeout(state.toastTimer);
  state.undo = null;
  state.toastPaused = false;
  els.toast.hidden = true;
}

// --- rendering -----------------------------------------------------------------

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key === "value") node.value = value;
    else if (key === "checked") node.checked = Boolean(value);
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children);
  return node;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });

function formatDate(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(2000, m - 1, d));
  date.setUTCFullYear(y);
  return dateFormat.format(date);
}

const PRIORITY_LABEL = { low: "Low priority", normal: "", high: "High priority" };

function visibleTodos() {
  return sortTodos(filterTodos(state.todos, state.filter), state.sort);
}

function renderMeta(todo) {
  const parts = [];
  if (PRIORITY_LABEL[todo.priority]) {
    parts.push(el("span", { className: `badge priority-${todo.priority}`, text: PRIORITY_LABEL[todo.priority] }));
  }
  if (todo.due) {
    let label = `Due ${formatDate(todo.due)}`;
    let className = "due";
    if (isOverdue(todo, state.today)) {
      label = `Overdue: due ${formatDate(todo.due)}`;
      className += " due-overdue";
    } else if (isDueToday(todo, state.today)) {
      label = "Due today";
      className += " due-today";
    }
    parts.push(el("span", { className }, [el("time", { datetime: todo.due, text: label })]));
  }
  return parts.length ? el("span", { className: "meta" }, parts) : "";
}

function renderTodo(todo) {
  const reorderable = state.sort === "manual";
  const classes = ["todo"];
  if (todo.done) classes.push("done");
  if (isOverdue(todo, state.today)) classes.push("overdue");
  const titleId = `title-${todo.id}`;
  return el("li", { className: classes.join(" "), dataset: { id: todo.id } }, [
    reorderable
      ? el("button", {
          type: "button",
          className: "handle",
          dataset: { control: "handle" },
          "aria-label": `Move ${todo.title}`,
          "aria-describedby": "reorder-hint",
          title: "Drag to reorder, or press Alt+Up / Alt+Down",
        }, [el("span", { className: "grip", "aria-hidden": "true" })])
      : "",
    el("input", {
      type: "checkbox",
      className: "toggle",
      dataset: { control: "toggle" },
      checked: todo.done,
      "aria-labelledby": titleId,
    }),
    el("div", { className: "body" }, [el("span", { className: "title", id: titleId, text: todo.title }), renderMeta(todo)]),
    el("div", { className: "item-actions" }, [
      el("button", { type: "button", dataset: { control: "edit" }, text: "Edit", "aria-label": `Edit ${todo.title}` }),
      el("button", {
        type: "button",
        className: "danger",
        dataset: { control: "delete" },
        text: "Delete",
        "aria-label": `Delete ${todo.title}`,
      }),
    ]),
  ]);
}

function renderEditor(todo) {
  const draft = state.editing;
  const base = `edit-${todo.id}`;
  const priority = el(
    "select",
    { id: `${base}-priority`, dataset: { control: "edit-priority", field: "priority" } },
    ["low", "normal", "high"].map((p) =>
      el("option", { value: p, text: p[0].toUpperCase() + p.slice(1), selected: p === draft.priority }),
    ),
  );
  const errorId = `${base}-error`;
  return el("li", { className: "todo editing", dataset: { id: todo.id } }, [
    el("form", { className: "edit-form", novalidate: true, "aria-label": `Edit task ${todo.title}` }, [
      el("label", { className: "field grow" }, [
        el("span", { text: "Title" }),
        el("input", {
          className: "edit-title",
          dataset: { control: "edit-title", field: "title" },
          maxlength: String(LIMITS.title),
          autocomplete: "off",
          value: draft.title,
          "aria-describedby": draft.error ? errorId : undefined,
          "aria-invalid": draft.error ? "true" : undefined,
        }),
      ]),
      el("label", { className: "field" }, [
        el("span", { text: "Due date" }),
        el("input", {
          type: "date",
          min: "1000-01-01",
          max: "9999-12-31",
          dataset: { control: "edit-due", field: "due" },
          value: draft.due ?? "",
        }),
      ]),
      el("label", { className: "field" }, [el("span", { text: "Priority" }), priority]),
      el("div", { className: "edit-buttons" }, [
        el("button", { type: "submit", className: "primary", dataset: { control: "save" }, text: "Save" }),
        el("button", { type: "button", dataset: { control: "cancel" }, text: "Cancel" }),
      ]),
      draft.error ? el("p", { className: "form-error", id: errorId, role: "alert", text: draft.error }) : "",
      el("p", { className: "hint", text: "Enter saves, Esc cancels. Saving an empty title deletes the task." }),
    ]),
  ]);
}

function captureFocus() {
  const active = document.activeElement;
  const li = active?.closest?.("li[data-id]");
  if (!li || !els.list.contains(li)) return null;
  return { id: li.dataset.id, control: active.dataset?.control ?? null, index: [...els.list.children].indexOf(li) };
}

function restoreFocus(info) {
  if (!info) return;
  const items = [...els.list.children];
  let li = items.find((item) => item.dataset.id === info.id);
  if (!li) li = items[Math.min(info.index, items.length - 1)];
  if (!li) {
    els.title.focus();
    return;
  }
  const target =
    (info.control && li.querySelector(`[data-control="${info.control}"]`)) ||
    li.querySelector('[data-control="toggle"]') ||
    li.querySelector("input, button");
  target?.focus();
}

function render({ focus } = {}) {
  if (state.drag) {
    state.renderPending = true;
    return;
  }
  const focusInfo = focus === undefined ? captureFocus() : focus;
  const shown = visibleTodos();
  els.list.replaceChildren(...shown.map((todo) => (state.editing?.id === todo.id ? renderEditor(todo) : renderTodo(todo))));
  els.list.classList.toggle("reorderable", state.sort === "manual");

  const total = state.todos.length;
  const active = countActive(state.todos);
  const done = total - active;
  if (!shown.length) {
    els.empty.textContent = !total
      ? "No tasks yet. Add your first one above."
      : state.filter === "active"
        ? "Nothing left to do. Well done!"
        : "No completed tasks yet.";
  }
  els.empty.hidden = shown.length > 0;
  els.count.textContent = tasksLeftText(active);
  els.toggleAll.textContent = total && !active ? "Mark all undone" : "Mark all done";
  els.toggleAll.disabled = total === 0;
  els.clearDone.textContent = done ? `Clear completed (${done})` : "Clear completed";
  els.clearDone.disabled = done === 0;
  for (const link of els.filters) {
    if (link.dataset.filter === state.filter) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (els.sort.value !== state.sort) els.sort.value = state.sort;

  if (focusInfo) restoreFocus(focusInfo);
  if (focusInfo?.select) els.list.querySelector('[data-control="edit-title"]')?.select();
}

// --- actions --------------------------------------------------------------------

function findTodo(id) {
  return state.todos.find((t) => t.id === id);
}

function setAddError(message) {
  els.addError.textContent = message || "";
  els.addError.hidden = !message;
  if (message) els.title.setAttribute("aria-invalid", "true");
  else els.title.removeAttribute("aria-invalid");
}

function addFromForm() {
  const draft = { title: els.title.value, due: els.due.value || null, priority: els.priority.value };
  const checked = validateDraft(draft);
  if (!checked.ok) {
    setAddError(checked.error);
    els.title.focus();
    return;
  }
  try {
    state.todos = addTodo(state.todos, draft);
  } catch (error) {
    setAddError(error.message);
    return;
  }
  setAddError("");
  save();
  els.title.value = "";
  els.due.value = "";
  els.priority.value = "normal";
  render({ focus: null });
  els.title.focus();
  announce(state.filter === "done" ? `Added "${checked.value.title}". It is hidden by the Done filter.` : `Added "${checked.value.title}".`);
}

function toggle(id) {
  state.todos = toggleTodo(state.todos, id);
  save();
  render();
}

function removeWithUndo(removal, message) {
  if (!removal.removed.length) return;
  state.todos = removal.todos;
  save();
  render();
  showToast(message, () => {
    state.todos = restoreTodos(state.todos, removal.removed);
    save();
    render({ focus: null });
    announce("Restored.");
  });
}

function deleteTask(id) {
  const todo = findTodo(id);
  if (!todo) return;
  if (state.editing?.id === id) state.editing = null;
  removeWithUndo(removeTodo(state.todos, id), `Deleted "${todo.title}".`);
}

function startEdit(id) {
  const todo = findTodo(id);
  if (!todo) return;
  if (state.editing && state.editing.id !== id) {
    // Keep what was typed in the other editor if it is valid; otherwise leave it open.
    if (!commitEdit({ quiet: true })) {
      render({ focus: { id: state.editing.id, control: "edit-title", index: 0 } });
      return;
    }
  }
  state.editing = { id, title: todo.title, due: todo.due, priority: todo.priority, error: "" };
  render({ focus: { id, control: "edit-title", index: 0, select: true } });
}

function cancelEdit() {
  const id = state.editing?.id;
  state.editing = null;
  render({ focus: id ? { id, control: "edit", index: 0 } : null });
}

// Returns true when the editor was closed.
function commitEdit({ quiet = false } = {}) {
  const draft = state.editing;
  if (!draft) return true;
  const { id } = draft;
  if (!findTodo(id)) {
    state.editing = null;
    render();
    return true;
  }
  if (!normalizeTitle(draft.title)) {
    if (quiet) {
      state.editing = null;
      return true;
    }
    deleteTask(id);
    return true;
  }
  try {
    state.todos = updateTodo(state.todos, id, { title: draft.title, due: draft.due || null, priority: draft.priority });
  } catch (error) {
    state.editing = { ...draft, error: error.message };
    if (!quiet) render({ focus: { id, control: "edit-title", index: 0 } });
    return false;
  }
  state.editing = null;
  save();
  if (!quiet) render({ focus: { id, control: "edit", index: 0 } });
  return true;
}

function toggleAll() {
  const allDone = state.todos.length > 0 && countActive(state.todos) === 0;
  state.todos = setAllDone(state.todos, !allDone);
  save();
  render();
  announce(allDone ? "All tasks marked as not done." : "All tasks marked as done.");
}

function clearDone() {
  const removal = clearCompleted(state.todos);
  const n = removal.removed.length;
  if (state.editing && removal.removed.some((r) => r.todo.id === state.editing.id)) state.editing = null;
  removeWithUndo(removal, `Cleared ${n} completed ${n === 1 ? "task" : "tasks"}.`);
}

function positionText(id) {
  const shown = visibleTodos();
  const index = shown.findIndex((t) => t.id === id);
  return `position ${index + 1} of ${shown.length}`;
}

function moveByKeyboard(id, delta) {
  if (state.sort !== "manual") {
    announce("Switch the sort to Manual order to reorder tasks.");
    return;
  }
  const visibleIds = visibleTodos().map((t) => t.id);
  const next = moveTodo(state.todos, id, delta, visibleIds);
  if (next === state.todos) {
    announce(delta < 0 ? "Already at the top." : "Already at the bottom.");
    return;
  }
  state.todos = next;
  save();
  render();
  announce(`Moved "${findTodo(id).title}" to ${positionText(id)}.`);
}

// --- drag and drop (pointer events: mouse, pen and touch) -------------------------

function onPointerDown(event) {
  const handle = event.target.closest('[data-control="handle"]');
  if (!handle || state.sort !== "manual" || (event.pointerType === "mouse" && event.button !== 0)) return;
  const li = handle.closest("li[data-id]");
  event.preventDefault();
  handle.focus();
  try {
    handle.setPointerCapture(event.pointerId);
  } catch {
    // capture is an optimisation; document listeners below still work
  }
  state.drag = { id: li.dataset.id, li, handle, pointerId: event.pointerId, moved: false };
  li.classList.add("dragging");
  document.addEventListener("pointermove", onPointerMove);
  document.addEventListener("pointerup", onPointerUp);
  document.addEventListener("pointercancel", onPointerCancel);
  document.addEventListener("keydown", onDragKey, true);
}

function onPointerMove(event) {
  const drag = state.drag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const { li } = drag;
  const y = event.clientY;
  const items = [...els.list.children];
  // Index the dragged item should take: the number of other items whose middle is above the pointer.
  let target = 0;
  for (const item of items) {
    if (item === li) continue;
    const rect = item.getBoundingClientRect();
    if (y > rect.top + rect.height / 2) target += 1;
  }
  let current = items.indexOf(li);
  // Move the neighbours instead of the dragged node, so it keeps pointer capture.
  while (current < target) {
    li.parentNode.insertBefore(li.nextElementSibling, li);
    current += 1;
    drag.moved = true;
  }
  while (current > target) {
    li.after(li.previousElementSibling);
    current -= 1;
    drag.moved = true;
  }
}

function endDrag(commit) {
  const drag = state.drag;
  if (!drag) return;
  document.removeEventListener("pointermove", onPointerMove);
  document.removeEventListener("pointerup", onPointerUp);
  document.removeEventListener("pointercancel", onPointerCancel);
  document.removeEventListener("keydown", onDragKey, true);
  drag.li.classList.remove("dragging");
  state.drag = null;
  state.renderPending = false;
  if (commit && drag.moved) {
    const order = [...els.list.children].map((item) => item.dataset.id);
    const next = applyOrder(state.todos, order);
    if (next !== state.todos) {
      state.todos = next;
      save();
      announce(`Moved "${findTodo(drag.id)?.title ?? "task"}" to ${positionText(drag.id)}.`);
    }
  }
  render({ focus: { id: drag.id, control: "handle", index: 0 } });
}

function onPointerUp(event) {
  if (state.drag && event.pointerId === state.drag.pointerId) endDrag(true);
}

function onPointerCancel(event) {
  if (state.drag && event.pointerId === state.drag.pointerId) endDrag(false);
}

function onDragKey(event) {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    endDrag(false);
  }
}

// --- wiring ------------------------------------------------------------------------

function initList() {
  els.list.addEventListener("click", (event) => {
    const control = event.target.closest("[data-control]");
    const id = control?.closest("li[data-id]")?.dataset.id;
    if (!id) return;
    const action = control.dataset.control;
    if (action === "edit") startEdit(id);
    else if (action === "delete") deleteTask(id);
    else if (action === "cancel") cancelEdit();
  });
  els.list.addEventListener("change", (event) => {
    if (event.target.dataset?.control === "toggle") {
      const id = event.target.closest("li[data-id]")?.dataset.id;
      if (id) toggle(id);
    }
  });
  els.list.addEventListener("dblclick", (event) => {
    const title = event.target.closest(".title");
    const id = title?.closest("li[data-id]")?.dataset.id;
    if (id) {
      window.getSelection()?.removeAllRanges();
      startEdit(id);
    }
  });
  els.list.addEventListener("input", (event) => {
    const field = event.target.dataset?.field;
    if (state.editing && field) state.editing[field] = event.target.value;
  });
  els.list.addEventListener("submit", (event) => {
    event.preventDefault();
    commitEdit();
  });
  els.list.addEventListener("keydown", (event) => {
    const li = event.target.closest("li[data-id]");
    if (!li) return;
    if (event.key === "Escape" && li.classList.contains("editing")) {
      event.preventDefault();
      cancelEdit();
      return;
    }
    const arrow = event.key === "ArrowUp" || event.key === "ArrowDown";
    if (arrow && event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !li.classList.contains("editing")) {
      event.preventDefault();
      moveByKeyboard(li.dataset.id, event.key === "ArrowUp" ? -1 : 1);
    }
  });
  els.list.addEventListener("pointerdown", onPointerDown);
}

function initControls() {
  els.form.addEventListener("submit", (event) => {
    event.preventDefault();
    addFromForm();
  });
  els.title.addEventListener("input", () => {
    if (!els.addError.hidden) setAddError("");
  });
  els.sort.addEventListener("change", () => {
    state.sort = parseSort(els.sort.value);
    write(KEY_SORT, state.sort);
    render({ focus: null });
  });
  els.toggleAll.addEventListener("click", toggleAll);
  els.clearDone.addEventListener("click", clearDone);
  els.noticeClose.addEventListener("click", hideNotice);
  els.toastUndo.addEventListener("click", () => {
    const undo = state.undo;
    hideToast();
    undo?.();
  });
  els.toastClose.addEventListener("click", hideToast);
  // Keep the toast while the user is pointing at or tabbing through it.
  const pause = () => {
    state.toastPaused = true;
    clearTimeout(state.toastTimer);
  };
  const resume = () => {
    state.toastPaused = false;
    if (!els.toast.hidden) startToastTimer();
  };
  els.toast.addEventListener("pointerenter", pause);
  els.toast.addEventListener("pointerleave", resume);
  els.toast.addEventListener("focusin", pause);
  els.toast.addEventListener("focusout", (event) => {
    if (!els.toast.contains(event.relatedTarget)) resume();
  });
}

function initRouting() {
  const read = () => {
    state.filter = parseFilter(location.hash);
    // Canonicalise unknown hashes (for example "#/nonsense") without adding history.
    if (location.hash && location.hash !== filterHash(state.filter)) {
      history.replaceState(null, "", filterHash(state.filter));
    }
  };
  window.addEventListener("hashchange", () => {
    read();
    render();
  });
  read();
}

function initSync() {
  window.addEventListener("storage", (event) => {
    if (event.storageArea && event.storageArea !== storage()) return;
    if ((event.key === KEY_TODOS || event.key === null) && !state.saveBlocked) {
      const raw = event.key === null ? read(KEY_TODOS) : event.newValue;
      const result = parseStore(raw);
      if (result.error || result.dropped) {
        backupCorrupt(raw, "changed by another tab into an invalid state");
        return;
      }
      state.todos = result.todos;
      if (state.editing && !findTodo(state.editing.id)) state.editing = null;
      render();
    }
    if (event.key === KEY_SORT || event.key === null) {
      state.sort = parseSort(read(KEY_SORT));
      render();
    }
  });
}

function initClock() {
  const tick = () => {
    const today = todayString();
    if (today !== state.today) {
      state.today = today;
      render();
    }
  };
  setInterval(tick, 60_000);
  document.addEventListener("visibilitychange", tick);
}

load();
initRouting();
initList();
initControls();
initSync();
initClock();
render({ focus: null });
