// Undo/redo history. Each entry records file contents before and after a change, so it
// covers visual edits, code edits and multi-file operations (replace all, format project,
// global component sync) alike. Consecutive edits with the same mergeKey within a short
// window are merged (typing in a style field makes one undo step).

export class History {
  constructor({ limit = 100, mergeWindowMs = 1200, now = () => Date.now() } = {}) {
    this.limit = limit;
    this.mergeWindowMs = mergeWindowMs;
    this.now = now;
    this.undoStack = [];
    this.redoStack = [];
  }

  /**
   * entry: { label, changes: [{ path, before, after }], selBefore?, selAfter?, mergeKey?, extra? }
   * before/after may be null for created/deleted files.
   */
  push(entry) {
    const changes = (entry.changes || []).filter((c) => c.before !== c.after);
    if (!changes.length && !entry.extra) return false;
    const time = this.now();
    const top = this.undoStack[this.undoStack.length - 1];
    if (entry.mergeKey && top && top.mergeKey === entry.mergeKey && time - top.time <= this.mergeWindowMs) {
      for (const c of changes) {
        const existing = top.changes.find((x) => x.path === c.path);
        if (existing) existing.after = c.after;
        else top.changes.push({ ...c });
      }
      top.changes = top.changes.filter((c) => c.before !== c.after);
      top.selAfter = entry.selAfter ?? top.selAfter;
      top.time = time;
      if (!top.changes.length && !top.extra) this.undoStack.pop();
      this.redoStack = [];
      return true;
    }
    this.undoStack.push({ ...entry, changes: changes.map((c) => ({ ...c })), time });
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
    return true;
  }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  get undoLabel() { return this.canUndo ? this.undoStack[this.undoStack.length - 1].label : ""; }
  get redoLabel() { return this.canRedo ? this.redoStack[this.redoStack.length - 1].label : ""; }

  /** Returns the entry to revert (apply each change's `before`), or null. */
  undo() {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    this.redoStack.push(entry);
    return entry;
  }

  /** Returns the entry to re-apply (apply each change's `after`), or null. */
  redo() {
    const entry = this.redoStack.pop();
    if (!entry) return null;
    this.undoStack.push(entry);
    return entry;
  }

  /** Labels, newest first, for the history list. */
  labels() {
    return {
      undo: this.undoStack.map((e) => e.label).reverse(),
      redo: this.redoStack.map((e) => e.label).reverse(),
    };
  }

  clear() {
    this.undoStack = [];
    this.redoStack = [];
  }

  /** Stop merging into the latest entry (e.g. when a field loses focus). */
  seal() {
    const top = this.undoStack[this.undoStack.length - 1];
    if (top) top.mergeKey = null;
  }
}
