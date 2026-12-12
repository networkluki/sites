// Pure to-do logic: creation, validation, updates, ordering, filtering,
// sorting and (de)serialisation. No DOM or storage access, so every function
// can be unit-tested in Node. All functions return new arrays/objects and
// never mutate their input.

export const STORE_VERSION = 1;
export const PRIORITIES = Object.freeze(["low", "normal", "high"]);
export const FILTERS = Object.freeze(["all", "active", "done"]);
export const SORTS = Object.freeze(["manual", "due", "priority"]);
export const LIMITS = Object.freeze({
  title: 200,
  todos: 1000,
});

// Largest timestamp a JavaScript Date can represent (ms since the epoch).
const MAX_DATE_MS = 8.64e15;
const ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
// C0/C1 control characters except tab and newlines (those become spaces).
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;

// --- ids ---------------------------------------------------------------------

function uuidFromBytes(bytes) {
  // RFC 9562 version 4 layout: set the version and variant bits.
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// crypto.randomUUID only exists in secure contexts (https, localhost);
// crypto.getRandomValues also works on plain http.
export function newId(cryptoImpl = globalThis.crypto) {
  if (typeof cryptoImpl?.randomUUID === "function") {
    try {
      return cryptoImpl.randomUUID();
    } catch {
      // fall through to getRandomValues
    }
  }
  return uuidFromBytes(cryptoImpl.getRandomValues(new Uint8Array(16)));
}

// --- dates -------------------------------------------------------------------

// "YYYY-MM-DD" for the given moment in the local time zone.
export function todayString(date = new Date()) {
  const y = String(date.getFullYear()).padStart(4, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// True for a real calendar date in "YYYY-MM-DD" form with a 4-digit year.
export function isValidDate(value) {
  if (typeof value !== "string") return false;
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1 || mo < 1 || mo > 12 || d < 1) return false;
  const probe = new Date(Date.UTC(2000, mo - 1, d));
  probe.setUTCFullYear(y);
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === mo - 1 && probe.getUTCDate() === d;
}

export function isOverdue(todo, today) {
  return !todo.done && typeof todo.due === "string" && todo.due < today;
}

export function isDueToday(todo, today) {
  return !todo.done && todo.due === today;
}

// --- validation --------------------------------------------------------------

export function normalizeTitle(title) {
  if (typeof title !== "string") return "";
  return title.replace(/[\t\r\n]+/g, " ").replace(CONTROL_RE, "").trim();
}

// Returns { ok: true, value } with normalised fields, or { ok: false, error }.
export function validateDraft({ title, due = null, priority = "normal" } = {}) {
  const t = normalizeTitle(title);
  if (!t) return { ok: false, error: "Enter a task title." };
  if (t.length > LIMITS.title) return { ok: false, error: `Task titles can be at most ${LIMITS.title} characters.` };
  const d = due === "" || due === undefined ? null : due;
  if (d !== null && !isValidDate(d)) return { ok: false, error: "Enter the due date as a valid date (YYYY-MM-DD)." };
  if (!PRIORITIES.includes(priority)) return { ok: false, error: "Choose a priority: low, normal or high." };
  return { ok: true, value: { title: t, due: d, priority } };
}

function isTimestamp(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_DATE_MS;
}

// Validate one stored to-do. Returns a clean copy or null.
// Stored titles must already be normalised: a title that changes on
// normalisation was not written by this app and is rejected.
export function normalizeTodo(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (typeof raw.id !== "string" || !ID_RE.test(raw.id)) return null;
  if (typeof raw.done !== "boolean") return null;
  if (!isTimestamp(raw.createdAt) || !isTimestamp(raw.updatedAt)) return null;
  const draft = validateDraft({ title: raw.title, due: raw.due ?? null, priority: raw.priority });
  if (!draft.ok || draft.value.title !== raw.title) return null;
  return {
    id: raw.id,
    ...draft.value,
    done: raw.done,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

// --- create / update ---------------------------------------------------------

export function createTodo(draft, { id = newId(), now = Date.now() } = {}) {
  const checked = validateDraft(draft);
  if (!checked.ok) throw new Error(checked.error);
  return { id, ...checked.value, done: false, createdAt: now, updatedAt: now };
}

export function addTodo(todos, draft, options = {}) {
  if (todos.length >= LIMITS.todos) throw new Error(`You can keep at most ${LIMITS.todos} tasks.`);
  return [...todos, createTodo(draft, options)];
}

// Apply a partial change ({ title, due, priority, done }) to one task.
// Throws on invalid input; returns the same array when nothing changed.
export function updateTodo(todos, id, patch, { now = Date.now() } = {}) {
  const index = todos.findIndex((t) => t.id === id);
  if (index < 0) return todos;
  const current = todos[index];
  const merged = { title: current.title, due: current.due, priority: current.priority, ...patch };
  const checked = validateDraft(merged);
  if (!checked.ok) throw new Error(checked.error);
  const done = typeof patch.done === "boolean" ? patch.done : current.done;
  const next = { ...current, ...checked.value, done };
  const changed = ["title", "due", "priority", "done"].some((key) => next[key] !== current[key]);
  if (!changed) return todos;
  next.updatedAt = Math.max(now, current.updatedAt);
  const copy = [...todos];
  copy[index] = next;
  return copy;
}

export function toggleTodo(todos, id, options = {}) {
  const todo = todos.find((t) => t.id === id);
  return todo ? updateTodo(todos, id, { done: !todo.done }, options) : todos;
}

export function setAllDone(todos, done, { now = Date.now() } = {}) {
  if (todos.every((t) => t.done === done)) return todos;
  return todos.map((t) => (t.done === done ? t : { ...t, done, updatedAt: Math.max(now, t.updatedAt) }));
}

// Remove one task. Returns { todos, removed: [{ todo, index }] } for undo.
export function removeTodo(todos, id) {
  const index = todos.findIndex((t) => t.id === id);
  if (index < 0) return { todos, removed: [] };
  return { todos: todos.filter((t) => t.id !== id), removed: [{ todo: todos[index], index }] };
}

export function clearCompleted(todos) {
  const removed = [];
  todos.forEach((todo, index) => {
    if (todo.done) removed.push({ todo, index });
  });
  return { todos: todos.filter((t) => !t.done), removed };
}

// Undo a removal: put each task back at its old index (clamped), skipping any
// task whose id is present again (for example restored by another tab).
export function restoreTodos(todos, removed) {
  const next = [...todos];
  const ids = new Set(next.map((t) => t.id));
  for (const { todo, index } of [...removed].sort((a, b) => a.index - b.index)) {
    if (ids.has(todo.id) || next.length >= LIMITS.todos) continue;
    next.splice(Math.min(Math.max(index, 0), next.length), 0, todo);
    ids.add(todo.id);
  }
  return next;
}

// --- ordering ----------------------------------------------------------------

// Rearrange a subset of tasks: `orderedIds` is a permutation of some task ids.
// Those tasks keep the positions (slots) the subset occupies in the full list,
// filled in the new order; every other task stays where it is. This makes
// reordering inside a filtered view well defined. Invalid input returns `todos`.
export function applyOrder(todos, orderedIds) {
  const byId = new Map(todos.map((t) => [t.id, t]));
  const wanted = new Set(orderedIds);
  if (wanted.size !== orderedIds.length || orderedIds.some((id) => !byId.has(id))) return todos;
  const slots = [];
  todos.forEach((t, i) => {
    if (wanted.has(t.id)) slots.push(i);
  });
  const next = [...todos];
  slots.forEach((slot, k) => {
    next[slot] = byId.get(orderedIds[k]);
  });
  return next.every((t, i) => t === todos[i]) ? todos : next;
}

// Move one task by `delta` places among `visibleIds` (default: all tasks).
export function moveTodo(todos, id, delta, visibleIds = todos.map((t) => t.id)) {
  const from = visibleIds.indexOf(id);
  const to = from + delta;
  if (from < 0 || !Number.isInteger(delta) || to < 0 || to >= visibleIds.length) return todos;
  const order = [...visibleIds];
  order.splice(from, 1);
  order.splice(to, 0, id);
  return applyOrder(todos, order);
}

// --- views -------------------------------------------------------------------

// "#/active" -> "active", "#/done" -> "done", anything else -> "all".
export function parseFilter(hash) {
  const value = String(hash ?? "").replace(/^#\/?/, "").toLowerCase();
  return value === "active" || value === "done" ? value : "all";
}

export function filterHash(filter) {
  return filter === "all" ? "#/" : `#/${filter}`;
}

export function filterTodos(todos, filter) {
  if (filter === "active") return todos.filter((t) => !t.done);
  if (filter === "done") return todos.filter((t) => t.done);
  return [...todos];
}

const PRIORITY_RANK = { high: 0, normal: 1, low: 2 };

// Stable sort; ties keep the manual order. Tasks without a due date go last.
export function sortTodos(todos, sort) {
  const indexed = todos.map((todo, index) => ({ todo, index }));
  if (sort === "due") {
    indexed.sort((a, b) => {
      if (a.todo.due !== b.todo.due) {
        if (a.todo.due === null) return 1;
        if (b.todo.due === null) return -1;
        return a.todo.due < b.todo.due ? -1 : 1;
      }
      return a.index - b.index;
    });
  } else if (sort === "priority") {
    indexed.sort((a, b) => PRIORITY_RANK[a.todo.priority] - PRIORITY_RANK[b.todo.priority] || a.index - b.index);
  }
  return indexed.map((entry) => entry.todo);
}

export function countActive(todos) {
  return todos.reduce((n, t) => n + (t.done ? 0 : 1), 0);
}

export function tasksLeftText(n) {
  return `${n} ${n === 1 ? "task" : "tasks"} left`;
}

// --- storage format ----------------------------------------------------------

export function serialize(todos) {
  return JSON.stringify({ version: STORE_VERSION, todos });
}

// Parse stored JSON. Never throws.
// Returns { todos, dropped, error }: error is set when the text is unusable,
// dropped counts entries that failed validation (duplicates included).
export function parseStore(text) {
  if (text === null || text === undefined || text === "") return { todos: [], dropped: 0, error: null };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { todos: [], dropped: 0, error: "not valid JSON" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { todos: [], dropped: 0, error: "not a saved task list" };
  }
  if (data.version !== STORE_VERSION) {
    return { todos: [], dropped: 0, error: `an unsupported version (${JSON.stringify(data.version) ?? "missing"})` };
  }
  if (!Array.isArray(data.todos)) return { todos: [], dropped: 0, error: "missing the task list" };
  const seen = new Set();
  const todos = [];
  let dropped = 0;
  for (const raw of data.todos) {
    const clean = normalizeTodo(raw);
    if (!clean || seen.has(clean.id) || todos.length >= LIMITS.todos) {
      dropped += 1;
      continue;
    }
    seen.add(clean.id);
    todos.push(clean);
  }
  return { todos, dropped, error: null };
}

export function parseSort(value) {
  return SORTS.includes(value) ? value : "manual";
}
