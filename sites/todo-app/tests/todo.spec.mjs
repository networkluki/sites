import { expect, test } from "@playwright/test";
import {
  LIMITS,
  STORE_VERSION,
  addTodo,
  applyOrder,
  clearCompleted,
  countActive,
  createTodo,
  filterHash,
  filterTodos,
  isOverdue,
  isValidDate,
  moveTodo,
  newId,
  normalizeTodo,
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
} from "../todos.js";

const URL = "/sites/todo-app/";
const KEY = "sites.todo-app.todos";
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const make = (title, extra = {}, n = 1) =>
  createTodo({ title, ...extra }, { id: `id-${title.toLowerCase().replace(/[^a-z0-9]/g, "")}-0000`, now: n });

// --- unit tests of the pure module (no browser) ---------------------------------

test.describe("todo logic", () => {
  test("validates and normalises drafts", () => {
    expect(validateDraft({ title: "  Buy milk \n" })).toEqual({
      ok: true,
      value: { title: "Buy milk", due: null, priority: "normal" },
    });
    expect(validateDraft({ title: "a\tb\u0007c" }).value.title).toBe("a bc");
    expect(validateDraft({ title: "x".repeat(200) }).ok).toBe(true);
    expect(validateDraft({ title: ` ${"x".repeat(200)} ` }).ok).toBe(true);
    expect(validateDraft({ title: "x".repeat(201) })).toEqual({ ok: false, error: "Task titles can be at most 200 characters." });
    expect(validateDraft({ title: "   " }).ok).toBe(false);
    expect(validateDraft({ title: 42 }).ok).toBe(false);
    expect(validateDraft({ title: "a", due: "2026-02-30" }).ok).toBe(false);
    expect(validateDraft({ title: "a", due: "" }).value.due).toBeNull();
    expect(validateDraft({ title: "a", priority: "urgent" }).ok).toBe(false);
  });

  test("checks calendar dates", () => {
    expect(isValidDate("2024-02-29")).toBe(true);
    expect(isValidDate("2026-02-29")).toBe(false);
    expect(isValidDate("2026-13-01")).toBe(false);
    expect(isValidDate("0000-01-01")).toBe(false);
    expect(isValidDate("26-01-01")).toBe(false);
    expect(isValidDate("2026-1-1")).toBe(false);
    expect(isValidDate(null)).toBe(false);
    expect(todayString(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });

  test("creates ids with randomUUID or the getRandomValues fallback", () => {
    expect(newId({ randomUUID: () => "11111111-2222-4333-8444-555555555555" })).toBe("11111111-2222-4333-8444-555555555555");
    const fallback = { getRandomValues: (bytes) => bytes.fill(0xff) };
    expect(newId(fallback)).toMatch(UUID_V4);
    const throwing = {
      randomUUID() {
        throw new TypeError("insecure context");
      },
      getRandomValues: (bytes) => bytes.fill(7),
    };
    expect(newId(throwing)).toMatch(UUID_V4);
    expect(newId()).toMatch(UUID_V4);
  });

  test("updates, toggles and marks all", () => {
    const a = make("A");
    const b = make("B");
    let todos = [a, b];
    expect(() => updateTodo(todos, a.id, { title: " " })).toThrow("Enter a task title.");
    expect(updateTodo(todos, a.id, { title: "A" })).toBe(todos);
    todos = updateTodo(todos, a.id, { title: " A2 ", due: "2026-05-01", priority: "high" }, { now: 10 });
    expect(todos[0]).toMatchObject({ title: "A2", due: "2026-05-01", priority: "high", updatedAt: 10 });
    expect(a.title).toBe("A");
    todos = toggleTodo(todos, b.id, { now: 11 });
    expect(todos[1].done).toBe(true);
    expect(countActive(todos)).toBe(1);
    todos = setAllDone(todos, true, { now: 12 });
    expect(todos.every((t) => t.done)).toBe(true);
    expect(setAllDone(todos, true)).toBe(todos);
    expect(countActive(setAllDone(todos, false))).toBe(2);
    expect(tasksLeftText(1)).toBe("1 task left");
    expect(tasksLeftText(0)).toBe("0 tasks left");
  });

  test("removal and clear completed can be undone in place", () => {
    const [a, b, c, d] = ["A", "B", "C", "D"].map((t) => make(t));
    const list = [a, { ...b, done: true }, c, { ...d, done: true }];
    const removal = removeTodo(list, c.id);
    expect(removal.todos.map((t) => t.title)).toEqual(["A", "B", "D"]);
    expect(restoreTodos(removal.todos, removal.removed)).toEqual(list);
    const cleared = clearCompleted(list);
    expect(cleared.todos.map((t) => t.title)).toEqual(["A", "C"]);
    expect(restoreTodos(cleared.todos, cleared.removed)).toEqual(list);
    // Already restored elsewhere (for example by another tab): no duplicate.
    expect(restoreTodos(list, cleared.removed)).toEqual(list);
    expect(removeTodo(list, "missing-id").removed).toEqual([]);
  });

  test("enforces the task limit", () => {
    const many = Array.from({ length: LIMITS.todos }, (_, i) => createTodo({ title: `t${i}` }, { id: `id-limit-${i}`, now: 1 }));
    expect(() => addTodo(many, { title: "one more" })).toThrow(/at most 1000/);
  });

  test("reorders all tasks or a filtered subset", () => {
    const [a, b, c, d] = ["A", "B", "C", "D"].map((t) => make(t));
    const list = [a, b, c, d];
    const titles = (todos) => todos.map((t) => t.title).join("");
    expect(titles(moveTodo(list, c.id, -1))).toBe("ACBD");
    expect(titles(moveTodo(list, a.id, 1))).toBe("BACD");
    expect(moveTodo(list, a.id, -1)).toBe(list);
    expect(moveTodo(list, d.id, 1)).toBe(list);
    // Only A and C are visible: moving C up swaps the two slots they occupy.
    expect(titles(moveTodo(list, c.id, -1, [a.id, c.id]))).toBe("CBAD");
    expect(titles(applyOrder(list, [d.id, a.id]))).toBe("DBCA");
    expect(applyOrder(list, [a.id, a.id])).toBe(list);
    expect(applyOrder(list, ["nope"])).toBe(list);
  });

  test("filters by hash and sorts stably", () => {
    expect(["", "#", "#/", "#/active", "#/done", "#/DONE", "#/x", "#active"].map(parseFilter)).toEqual([
      "all",
      "all",
      "all",
      "active",
      "done",
      "done",
      "all",
      "active",
    ]);
    expect(filterHash("all")).toBe("#/");
    expect(filterHash("done")).toBe("#/done");
    const a = make("A", { due: "2026-03-01", priority: "low" });
    const b = make("B", { priority: "high" });
    const c = { ...make("C", { due: "2026-01-01" }), done: true };
    const d = make("D", { due: "2026-03-01", priority: "high" });
    const list = [a, b, c, d];
    expect(filterTodos(list, "active").map((t) => t.title)).toEqual(["A", "B", "D"]);
    expect(filterTodos(list, "done").map((t) => t.title)).toEqual(["C"]);
    expect(sortTodos(list, "due").map((t) => t.title)).toEqual(["C", "A", "D", "B"]);
    expect(sortTodos(list, "priority").map((t) => t.title)).toEqual(["B", "D", "C", "A"]);
    expect(sortTodos(list, "manual")).toEqual(list);
    expect(parseSort("due")).toBe("due");
    expect(parseSort("__proto__")).toBe("manual");
  });

  test("detects overdue tasks", () => {
    const t = make("A", { due: "2026-06-14" });
    expect(isOverdue(t, "2026-06-15")).toBe(true);
    expect(isOverdue(t, "2026-06-14")).toBe(false);
    expect(isOverdue({ ...t, done: true }, "2026-06-15")).toBe(false);
    expect(isOverdue(make("B"), "2026-06-15")).toBe(false);
  });

  test("serialises with a version and parses defensively", () => {
    const a = make("A", { due: "2026-01-02" });
    expect(JSON.parse(serialize([a]))).toEqual({ version: STORE_VERSION, todos: [a] });
    expect(parseStore(serialize([a]))).toEqual({ todos: [a], dropped: 0, error: null });
    expect(parseStore(null)).toEqual({ todos: [], dropped: 0, error: null });
    expect(parseStore("{nope").error).toBe("not valid JSON");
    expect(parseStore("[]").error).toBe("not a saved task list");
    expect(parseStore('{"version":2,"todos":[]}').error).toMatch(/unsupported version/);
    expect(parseStore('{"todos":[]}').error).toMatch(/unsupported version/);
    expect(parseStore('{"version":1}').error).toBe("missing the task list");
    const bad = [
      { ...a },
      { ...a, id: "short" },
      { ...a, id: "id-other-0001", title: " padded " },
      { ...a, id: "id-other-0002", done: "yes" },
      { ...a, id: "id-other-0003", due: "2026-02-31" },
      { ...a, id: "id-other-0004", priority: "urgent" },
      { ...a, id: "id-other-0005", createdAt: Number.MAX_SAFE_INTEGER },
      { ...a, id: "id-other-0006", title: "<b>ok</b>" },
      "junk",
      null,
    ];
    const result = parseStore(JSON.stringify({ version: 1, todos: [a, ...bad] }));
    expect(result.todos.map((t) => t.id)).toEqual([a.id, "id-other-0006"]);
    expect(result.dropped).toBe(9);
    expect(normalizeTodo({ ...a, extra: "dropped" })).toEqual(a);
  });
});

// --- end-to-end tests ----------------------------------------------------------

async function addTask(page, title, { due, priority } = {}) {
  await page.getByLabel("New task").fill(title);
  if (due) await page.locator("#new-due").fill(due);
  if (priority) await page.locator("#new-priority").selectOption(priority);
  await page.getByRole("button", { name: "Add task" }).click();
}

const titles = (page) => page.locator("#todo-list .title");

test.describe("page", () => {
  test.beforeEach(async ({ page }) => {
    const problems = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" || msg.type() === "warning") problems.push(msg.text());
    });
    page.on("pageerror", (error) => problems.push(error.message));
    page.problems = problems;
  });

  test.afterEach(async ({ page }) => {
    expect(page.problems).toEqual([]);
  });

  test("add, toggle, edit, delete and undo", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator("#empty")).toHaveText("No tasks yet. Add your first one above.");
    await expect(page.locator("#count")).toHaveText("0 tasks left");

    await page.getByRole("button", { name: "Add task" }).click();
    await expect(page.locator("#add-error")).toHaveText("Enter a task title.");
    await page.getByLabel("New task").fill("    ");
    await page.getByLabel("New task").press("Enter");
    await expect(page.locator("#add-error")).toBeVisible();

    await addTask(page, "  Buy milk  ");
    await addTask(page, "Walk the dog");
    await expect(page.locator("#add-error")).toBeHidden();
    await expect(titles(page)).toHaveText(["Buy milk", "Walk the dog"]);
    await expect(page.locator("#count")).toHaveText("2 tasks left");
    await expect(page.getByLabel("New task")).toBeFocused();
    await expect(page.getByLabel("New task")).toHaveValue("");

    await page.getByRole("checkbox", { name: "Buy milk" }).check();
    await expect(page.locator("#count")).toHaveText("1 task left");
    await expect(page.locator("li.todo").first()).toHaveClass(/done/);

    // Double-click to edit, Enter saves.
    await titles(page).getByText("Walk the dog", { exact: true }).dblclick();
    const editTitle = page.locator("li.editing").getByLabel("Title");
    await expect(editTitle).toBeFocused();
    await editTitle.fill("Walk the dog twice");
    await editTitle.press("Enter");
    await expect(titles(page)).toHaveText(["Buy milk", "Walk the dog twice"]);
    await expect(page.getByRole("button", { name: "Edit Walk the dog twice" })).toBeFocused();

    // Edit button, Esc cancels.
    await page.getByRole("button", { name: "Edit Buy milk" }).click();
    await page.locator("li.editing").getByLabel("Title").fill("changed");
    await page.locator("li.editing").getByLabel("Title").press("Escape");
    await expect(titles(page)).toHaveText(["Buy milk", "Walk the dog twice"]);

    // Edit due date and priority inline.
    await page.getByRole("button", { name: "Edit Buy milk" }).click();
    await page.locator("li.editing").getByLabel("Priority").selectOption("high");
    await page.locator("li.editing").getByRole("button", { name: "Save" }).click();
    await expect(page.locator("li.todo").first().locator(".badge")).toHaveText("High priority");

    // Delete with undo.
    await page.getByRole("button", { name: "Delete Buy milk" }).click();
    await expect(titles(page)).toHaveText(["Walk the dog twice"]);
    await expect(page.locator("#toast-text")).toHaveText('Deleted "Buy milk".');
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(titles(page)).toHaveText(["Buy milk", "Walk the dog twice"]);
    await expect(page.locator("#toast")).toBeHidden();

    // Saving an empty title deletes the task, with undo.
    await titles(page).getByText("Walk the dog twice", { exact: true }).dblclick();
    await page.locator("li.editing").getByLabel("Title").fill("   ");
    await page.locator("li.editing").getByLabel("Title").press("Enter");
    await expect(titles(page)).toHaveText(["Buy milk"]);
    await expect(page.locator("#toast-text")).toHaveText('Deleted "Walk the dog twice".');
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(titles(page)).toHaveText(["Buy milk", "Walk the dog twice"]);

    await page.reload();
    await expect(titles(page)).toHaveText(["Buy milk", "Walk the dog twice"]);
    await expect(page.getByRole("checkbox", { name: "Buy milk" })).toBeChecked();
    await expect(page.locator("li.todo").first().locator(".badge")).toHaveText("High priority");
  });

  test("mark all, clear completed and undo", async ({ page }) => {
    await page.goto(URL);
    for (const t of ["One", "Two", "Three"]) await addTask(page, t);
    await expect(page.getByRole("button", { name: "Clear completed" })).toBeDisabled();
    await page.getByRole("button", { name: "Mark all done" }).click();
    await expect(page.locator("#count")).toHaveText("0 tasks left");
    await expect(page.getByRole("button", { name: "Mark all undone" })).toBeVisible();
    await page.getByRole("button", { name: "Mark all undone" }).click();
    await expect(page.locator("#count")).toHaveText("3 tasks left");

    await page.getByRole("checkbox", { name: "One" }).check();
    await page.getByRole("checkbox", { name: "Three" }).check();
    await page.getByRole("button", { name: "Clear completed (2)" }).click();
    await expect(titles(page)).toHaveText(["Two"]);
    await expect(page.locator("#toast-text")).toHaveText("Cleared 2 completed tasks.");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(titles(page)).toHaveText(["One", "Two", "Three"]);
    await page.reload();
    await expect(titles(page)).toHaveText(["One", "Two", "Three"]);
  });

  test("filters follow the URL hash", async ({ page }) => {
    await page.goto(URL);
    for (const t of ["Alpha", "Beta", "Gamma"]) await addTask(page, t);
    await page.getByRole("checkbox", { name: "Beta" }).check();

    await page.getByRole("link", { name: "Active" }).click();
    await expect(page).toHaveURL(/#\/active$/);
    await expect(titles(page)).toHaveText(["Alpha", "Gamma"]);
    await expect(page.getByRole("link", { name: "Active" })).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#count")).toHaveText("2 tasks left");

    // Completing a task in the Active view hides it.
    await page.getByRole("checkbox", { name: "Alpha" }).click();
    await expect(titles(page)).toHaveText(["Gamma"]);

    await page.goto(`${URL}#/done`);
    await expect(titles(page)).toHaveText(["Alpha", "Beta"]);
    await expect(page.getByRole("link", { name: "Done" })).toHaveAttribute("aria-current", "page");

    await page.goBack();
    await expect(titles(page)).toHaveText(["Gamma"]);

    await page.goto(`${URL}#/nonsense`);
    await expect(titles(page)).toHaveText(["Alpha", "Beta", "Gamma"]);
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "page");

    await page.goto(`${URL}#/active`);
    await page.getByRole("checkbox", { name: "Gamma" }).click();
    await expect(page.locator("#empty")).toHaveText("Nothing left to do. Well done!");
  });

  test("overdue tasks are highlighted and can be sorted by due date", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 5, 15, 12, 0, 0));
    await page.goto(URL);
    await addTask(page, "Later", { due: "2026-06-20" });
    await addTask(page, "Yesterday", { due: "2026-06-14", priority: "low" });
    await addTask(page, "Today", { due: "2026-06-15", priority: "high" });
    await addTask(page, "Someday");

    const item = (name) => page.locator("li.todo", { has: page.getByText(name, { exact: true }) });
    await expect(item("Yesterday")).toHaveClass(/overdue/);
    await expect(item("Yesterday").locator("time")).toHaveText(/^Overdue: due /);
    await expect(item("Yesterday").locator("time")).toHaveAttribute("datetime", "2026-06-14");
    await expect(item("Today")).not.toHaveClass(/overdue/);
    await expect(item("Today").locator("time")).toHaveText("Due today");
    await expect(item("Later")).not.toHaveClass(/overdue/);
    await expect(page.locator("li.overdue")).toHaveCount(1);

    // A completed task is no longer overdue.
    await page.getByRole("checkbox", { name: "Yesterday" }).check();
    await expect(page.locator("li.overdue")).toHaveCount(0);
    await page.getByRole("checkbox", { name: "Yesterday" }).uncheck();

    await page.getByLabel("Sort").selectOption("due");
    await expect(titles(page)).toHaveText(["Yesterday", "Today", "Later", "Someday"]);
    await expect(page.locator(".handle")).toHaveCount(0);
    await page.getByLabel("Sort").selectOption("priority");
    await expect(titles(page)).toHaveText(["Today", "Later", "Someday", "Yesterday"]);
    await page.reload();
    await expect(page.getByLabel("Sort")).toHaveValue("priority");
  });

  test("keyboard reordering is saved and survives a reload", async ({ page }) => {
    await page.goto(URL);
    for (const t of ["First", "Second", "Third"]) await addTask(page, t);

    const third = page.getByRole("checkbox", { name: "Third" });
    await third.focus();
    await page.keyboard.press("Alt+ArrowUp");
    await expect(titles(page)).toHaveText(["First", "Third", "Second"]);
    await expect(third).toBeFocused();
    await page.keyboard.press("Alt+ArrowUp");
    await expect(titles(page)).toHaveText(["Third", "First", "Second"]);
    await expect(page.locator("#announcer")).toHaveText('Moved "Third" to position 1 of 3.');
    await page.keyboard.press("Alt+ArrowUp");
    await expect(page.locator("#announcer")).toHaveText("Already at the top.");

    await page.getByRole("button", { name: "Move First" }).focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect(titles(page)).toHaveText(["Third", "Second", "First"]);
    await expect(page.getByRole("button", { name: "Move First" })).toBeFocused();

    await page.reload();
    await expect(titles(page)).toHaveText(["Third", "Second", "First"]);

    // Not available while sorted by something else.
    await page.getByLabel("Sort").selectOption("priority");
    await page.getByRole("checkbox", { name: "First" }).focus();
    await page.keyboard.press("Alt+ArrowUp");
    await expect(page.locator("#announcer")).toHaveText("Switch the sort to Manual order to reorder tasks.");
    await page.getByLabel("Sort").selectOption("manual");
    await expect(titles(page)).toHaveText(["Third", "Second", "First"]);
  });

  test("drag and drop reorders and persists", async ({ page }) => {
    await page.goto(URL);
    for (const t of ["Apples", "Bread", "Cheese"]) await addTask(page, t);
    const handle = page.getByRole("button", { name: "Move Apples" });
    const target = await page.locator("li.todo").nth(2).boundingBox();
    const box = await handle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, target.y + target.height - 4, { steps: 8 });
    await page.mouse.up();
    await expect(titles(page)).toHaveText(["Bread", "Cheese", "Apples"]);
    await page.reload();
    await expect(titles(page)).toHaveText(["Bread", "Cheese", "Apples"]);

    // Escape cancels a drag.
    const handle2 = await page.getByRole("button", { name: "Move Cheese" }).boundingBox();
    const top = await page.locator("li.todo").first().boundingBox();
    await page.mouse.move(handle2.x + 5, handle2.y + 5);
    await page.mouse.down();
    await page.mouse.move(handle2.x + 5, top.y + 2, { steps: 5 });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(titles(page)).toHaveText(["Bread", "Cheese", "Apples"]);
  });

  test("corrupt stored data is backed up and the user is told", async ({ page }) => {
    await page.goto(URL);
    await page.evaluate((key) => localStorage.setItem(key, "{corrupt"), KEY);
    await page.reload();
    await expect(page.locator("#notice-text")).toContainText("unreadable (not valid JSON)");
    const backups = await page.evaluate(
      (key) =>
        Object.keys(localStorage)
          .filter((k) => k.startsWith(`${key}.corrupt-`))
          .map((k) => localStorage.getItem(k)),
      KEY,
    );
    expect(backups).toEqual(["{corrupt"]);
    await expect(page.locator("#empty")).toBeVisible();
    await addTask(page, "Fresh start");
    await page.reload();
    await expect(titles(page)).toHaveText(["Fresh start"]);
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("partly invalid data keeps the valid tasks", async ({ page }) => {
    const good = createTodo({ title: "Valid task" }, { id: "id-valid-0001", now: 5 });
    await page.addInitScript(
      ([key, value]) => {
        if (!sessionStorage.getItem("seeded")) {
          localStorage.setItem(key, value);
          sessionStorage.setItem("seeded", "1");
        }
      },
      [KEY, JSON.stringify({ version: 1, todos: [good, { id: "bad" }] })],
    );
    await page.goto(URL);
    await expect(titles(page)).toHaveText(["Valid task"]);
    await expect(page.locator("#notice-text")).toContainText("partly invalid (1 entry was skipped)");
    await page.reload();
    await expect(page.locator("#notice")).toBeHidden();
    await expect(titles(page)).toHaveText(["Valid task"]);
  });

  test("user text is rendered as text, not HTML", async ({ page }) => {
    await page.goto(URL);
    const payload = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
    await addTask(page, payload);
    await expect(titles(page)).toHaveText([payload]);
    await expect(page.locator("#todo-list img, #todo-list script")).toHaveCount(0);
    await page.getByRole("button", { name: `Delete ${payload}` }).click();
    await expect(page.locator("#toast-text")).toHaveText(`Deleted "${payload}".`);
    await expect(page.locator("#toast img")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test("a full storage is reported instead of failing silently", async ({ page }) => {
    await page.goto(URL);
    await addTask(page, "Saved task");
    await page.evaluate(() => {
      window.__realSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function setItem() {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      };
    });
    await addTask(page, "Unsaved task");
    await expect(titles(page)).toHaveText(["Saved task", "Unsaved task"]);
    await expect(page.locator("#notice")).toBeVisible();
    await expect(page.locator("#notice-text")).toContainText("Changes were not saved");

    // Once storage works again the next change is saved and the warning goes away.
    await page.evaluate(() => {
      Storage.prototype.setItem = window.__realSetItem;
    });
    await page.getByRole("checkbox", { name: "Saved task", exact: true }).check();
    await expect(page.locator("#notice")).toBeHidden();
    await page.reload();
    await expect(titles(page)).toHaveText(["Saved task", "Unsaved task"]);
  });

  test("changes sync between tabs", async ({ page, context }) => {
    await page.goto(URL);
    const other = await context.newPage();
    await other.goto(URL);
    await addTask(page, "From tab one");
    await expect(other.locator("#todo-list .title")).toHaveText(["From tab one"]);
    await other.getByRole("checkbox", { name: "From tab one" }).check();
    await expect(page.getByRole("checkbox", { name: "From tab one" })).toBeChecked();
    await expect(page.locator("#count")).toHaveText("0 tasks left");
    await other.close();
  });
});
