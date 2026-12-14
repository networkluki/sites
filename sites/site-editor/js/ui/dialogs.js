// Modal dialogs on the native <dialog> element (focus trap, Escape and backdrop handled by
// the browser). Content is built with DOM nodes, never HTML strings.

import { h, clear, iconButton } from "./dom.js";

const dlg = () => document.getElementById("dialog");
let current = null;

/**
 * Open a dialog. actions: [{ label, kind: "primary"|"danger"|"", value, run?() }]. Resolves with
 * the chosen action's value (or null when dismissed). run() may return false to keep it open.
 */
export function openDialog({ title, body, actions = [{ label: "Close", value: null }], wide = false, onOpen = null, initialFocus = null }) {
  const d = dlg();
  if (current) current.resolve(null);
  clear(d);
  d.className = `dialog${wide ? " wide" : ""}`;
  return new Promise((resolve) => {
    const finish = (value) => {
      if (current?.resolve !== finishRef) return;
      current = null;
      if (d.open) d.close();
      resolve(value);
    };
    const finishRef = finish;
    current = { resolve: finish };
    const titleEl = h("h2", { id: "dialog-title", text: title });
    const foot = h("div", { class: "dialog-foot" });
    for (const a of actions) {
      foot.append(h("button", {
        type: "button",
        class: `btn ${a.kind || ""}`,
        "data-action": a.label,
        onclick: async () => {
          if (a.run) {
            const keep = await a.run();
            if (keep === false) return;
          }
          finish(a.value ?? a.label);
        },
      }, a.label));
    }
    d.append(h("div", { class: "dialog-inner" },
      h("div", { class: "dialog-head" }, titleEl, iconButton("close", "Close dialog", () => finish(null))),
      h("div", { class: "dialog-body" }, body),
      actions.length ? foot : null));
    d.onclose = () => finish(null);
    d.oncancel = (e) => { e.preventDefault(); finish(null); };
    d.showModal();
    if (onOpen) onOpen(d);
    const focusTarget = initialFocus ? d.querySelector(initialFocus) : d.querySelector(".dialog-body input, .dialog-body textarea, .dialog-body select, .dialog-foot .btn.primary");
    (focusTarget || titleEl).focus?.();
  });
}

export function closeDialog() {
  if (current) current.resolve(null);
}

export async function confirmDialog(message, { title = "Are you sure?", ok = "Delete", kind = "danger solid" } = {}) {
  const v = await openDialog({ title, body: h("p", { text: message }), actions: [{ label: "Cancel", value: false }, { label: ok, kind, value: true }], initialFocus: ".dialog-foot .btn:first-child" });
  return v === true;
}

/** Ask for one value. validate(value) returns an error message or "". */
export async function promptDialog({ title, label, value = "", validate = () => "", ok = "OK", hint = "", multiline = false }) {
  const input = multiline ? h("textarea", { rows: 10, spellcheck: "false" }) : h("input", { type: "text", autocomplete: "off", spellcheck: "false" });
  input.value = value;
  input.id = "prompt-input";
  const msg = h("p", { class: "hint", id: "prompt-hint", text: hint });
  input.setAttribute("aria-describedby", "prompt-hint");
  let result = null;
  const submit = () => {
    const err = validate(input.value);
    if (err) {
      msg.textContent = err;
      msg.classList.add("error");
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return false;
    }
    result = input.value;
    return true;
  };
  if (!multiline) input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (submit()) closeWith(); } });
  let closeWith = () => {};
  const p = openDialog({
    title,
    body: h("div", { class: "field" }, h("label", { for: "prompt-input", class: "field-label", text: label }), input, msg),
    actions: [{ label: "Cancel", value: null }, { label: ok, kind: "primary", value: "ok", run: submit }],
    wide: multiline,
  });
  closeWith = () => { if (current) current.resolve("ok"); };
  const v = await p;
  return v === "ok" ? result ?? input.value : null;
}
