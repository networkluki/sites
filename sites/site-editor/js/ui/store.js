// Storage: projects, snapshots, user blocks and backups in IndexedDB ("sites.site-editor"),
// small preferences in localStorage ("sites.site-editor.*"). Corrupt project records are
// copied to the backups store before anything else happens to them, and reported.

import { validateProject } from "../core/project.js";

export const DB_NAME = "sites.site-editor";
export const DB_VERSION = 2;
const PREFIX = "sites.site-editor.";
const SNAPSHOT_LIMIT = 20;

/** Versioned schema: each step upgrades from the previous version. */
const MIGRATIONS = {
  1(db) {
    db.createObjectStore("projects", { keyPath: "id" });
    const snaps = db.createObjectStore("snapshots", { keyPath: "key", autoIncrement: true });
    snaps.createIndex("projectId", "projectId");
    db.createObjectStore("blocks", { keyPath: "id" });
  },
  2(db) {
    db.createObjectStore("backups", { keyPath: "key", autoIncrement: true });
  },
};

export class StorageError extends Error {
  constructor(message, { quota = false } = {}) {
    super(message);
    this.quota = quota;
  }
}

function isQuota(error) {
  return Boolean(error) && (error.name === "QuotaExceededError" || error.code === 22 || /quota/i.test(String(error.message)));
}

function req(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
    tx.onerror = () => reject(tx.error || new Error("Transaction failed"));
  });
}

export class Store {
  constructor() {
    this.db = null;
    this.available = typeof indexedDB !== "undefined";
  }

  async open() {
    if (!this.available) throw new StorageError("This browser has no IndexedDB, so projects cannot be saved.");
    if (this.db) return this.db;
    this.db = await new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = (e) => {
        const db = r.result;
        for (let v = e.oldVersion + 1; v <= DB_VERSION; v += 1) MIGRATIONS[v](db, r.transaction);
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(new StorageError("Close other tabs with the Site editor and reload."));
    });
    this.db.onversionchange = () => { this.db.close(); this.db = null; };
    return this.db;
  }

  async tx(stores, mode, fn) {
    const db = await this.open();
    const t = db.transaction(stores, mode);
    const result = await fn(t);
    try {
      await done(t);
    } catch (error) {
      if (isQuota(error)) throw new StorageError("The browser's storage is full.", { quota: true });
      throw error;
    }
    return result;
  }

  /**
   * Load every project. Invalid records are copied to backups and removed from the project
   * list; partly damaged ones are repaired, with the original kept in backups.
   * Returns { projects, notices: [string] }.
   */
  async loadProjects() {
    const raw = await this.tx(["projects"], "readonly", (t) => req(t.objectStore("projects").getAll()));
    const projects = [];
    const notices = [];
    for (const rec of raw) {
      const result = validateProject(rec);
      if (result.ok && !result.problems.length) {
        projects.push(result.project);
        continue;
      }
      const name = rec && typeof rec.name === "string" ? rec.name.slice(0, 60) : "a project";
      await this.backup(rec, result.problems.join(" ") || "invalid record");
      if (result.ok) {
        projects.push(result.project);
        await this.saveProject(result.project).catch(() => {});
        notices.push(`“${name}” had damaged parts that were removed (${result.problems.length} problem${result.problems.length === 1 ? "" : "s"}). The original record is kept in Backups.`);
      } else {
        const key = rec && rec.id !== undefined ? rec.id : null;
        if (key !== null) await this.tx(["projects"], "readwrite", (t) => req(t.objectStore("projects").delete(key))).catch(() => {});
        notices.push(`“${name}” could not be read (${result.problems[0] || "invalid record"}). It was moved to Backups so nothing is lost; you can download it from Projects → Backups.`);
      }
    }
    projects.sort((a, b) => b.updated - a.updated);
    return { projects, notices };
  }

  async backup(record, reason) {
    let copy;
    try {
      copy = structuredClone(record);
    } catch {
      copy = String(record);
    }
    return this.tx(["backups"], "readwrite", (t) => req(t.objectStore("backups").add({ time: Date.now(), reason: String(reason).slice(0, 500), record: copy })));
  }

  async listBackups() {
    return this.tx(["backups"], "readonly", (t) => req(t.objectStore("backups").getAll()));
  }

  async deleteBackup(key) {
    return this.tx(["backups"], "readwrite", (t) => req(t.objectStore("backups").delete(key)));
  }

  async saveProject(project) {
    const { bytes, ...rec } = project;
    rec.updated = Date.now();
    project.updated = rec.updated;
    try {
      await this.tx(["projects"], "readwrite", (t) => req(t.objectStore("projects").put(rec)));
    } catch (error) {
      if (error instanceof StorageError) throw error;
      if (isQuota(error)) throw new StorageError("The browser's storage is full.", { quota: true });
      throw new StorageError(`Saving failed: ${error.message || error}`);
    }
  }

  async deleteProject(id) {
    await this.tx(["projects", "snapshots"], "readwrite", async (t) => {
      t.objectStore("projects").delete(id);
      const idx = t.objectStore("snapshots").index("projectId");
      const keys = await req(idx.getAllKeys(id));
      for (const k of keys) t.objectStore("snapshots").delete(k);
    });
  }

  async addSnapshot(projectId, label, files) {
    const key = await this.tx(["snapshots"], "readwrite", (t) => req(t.objectStore("snapshots").add({ projectId, time: Date.now(), label: String(label).slice(0, 80), files })));
    const all = await this.listSnapshots(projectId);
    if (all.length > SNAPSHOT_LIMIT) {
      const old = all.slice(SNAPSHOT_LIMIT);
      await this.tx(["snapshots"], "readwrite", (t) => { for (const s of old) t.objectStore("snapshots").delete(s.key); });
    }
    return key;
  }

  /** Snapshots of a project, newest first. */
  async listSnapshots(projectId) {
    const list = await this.tx(["snapshots"], "readonly", (t) => req(t.objectStore("snapshots").index("projectId").getAll(projectId)));
    return list.sort((a, b) => b.time - a.time);
  }

  async listBlocks() {
    const list = await this.tx(["blocks"], "readonly", (t) => req(t.objectStore("blocks").getAll()));
    return list.filter((b) => b && typeof b.html === "string" && typeof b.name === "string").sort((a, b) => a.name.localeCompare(b.name));
  }

  async saveBlock(block) {
    return this.tx(["blocks"], "readwrite", (t) => req(t.objectStore("blocks").put(block)));
  }

  async deleteBlock(id) {
    return this.tx(["blocks"], "readwrite", (t) => req(t.objectStore("blocks").delete(id)));
  }
}

// --- preferences (localStorage) ------------------------------------------------------------------

export const prefs = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(PREFIX + key);
      if (v === null) return fallback;
      const parsed = JSON.parse(v);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
};
