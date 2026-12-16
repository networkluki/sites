// What the page may keep in this browser, and how it is read back. Pure: the localStorage calls
// live in app.js, wrapped in try/catch. The visitor's code is stored only after they tick
// "remember my code"; unticking deletes it. Stored data is untrusted and validated here.
import { limitInput, MAX_CHARS } from "./tokenizer.js?v=b61332b924";

export const NS = "sites.code-art";
export const KEYS = Object.freeze({
  lang: `${NS}.lang`,
  remember: `${NS}.remember`,
  code: `${NS}.code`,
  backup: (stamp) => `${NS}.code.backup-${stamp}`,
});

/** True for a key written by KEYS.backup: unreadable saved code moved aside. */
export const isBackupKey = (key) => typeof key === "string" && /^sites\.code-art\.code\.backup-\d+$/.test(key);

/** The stored code record: { status: "none" | "ok" | "corrupt", code }. */
export function parseStoredCode(raw) {
  if (raw === null || raw === undefined) return { status: "none", code: "" };
  try {
    const value = JSON.parse(raw);
    if (value && typeof value === "object" && !Array.isArray(value) && value.v === 1 && typeof value.code === "string" && value.code.length <= MAX_CHARS) {
      return { status: "ok", code: value.code };
    }
  } catch {
    // Not JSON: reported as corrupt below.
  }
  return { status: "corrupt", code: "" };
}

export const serialiseCode = (code) => JSON.stringify({ v: 1, code: limitInput(code).text });

export const isRemembered = (raw) => raw === "1";
