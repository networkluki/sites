// Small DOM helpers. All user-provided text goes through textContent; attributes are set
// with setAttribute. Nothing here parses HTML.

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "text") el.textContent = value;
    else if (key === "dataset") Object.assign(el.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === "style" && typeof value === "object") for (const [p, v] of Object.entries(value)) el.style.setProperty(p, v);
    else if (value === true) el.setAttribute(key, "");
    else el.setAttribute(key, String(value));
  }
  append(el, children);
  return el;
}

export function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

export function icon(name, label) {
  const span = h("span", { class: `i i-${name}`, "aria-hidden": "true" });
  if (!label) return span;
  return [span, h("span", { class: "visually-hidden", text: label })];
}

export function iconButton(name, label, onClick, extra = {}) {
  return h("button", { type: "button", class: `btn icon ${extra.class || ""}`.trim(), "aria-label": label, title: extra.title ?? label, onclick: onClick, ...extra.attrs }, icon(name));
}

export function button(text, onClick, extra = {}) {
  return h("button", { type: "button", class: `btn ${extra.class || ""}`.trim(), onclick: onClick, ...extra.attrs }, extra.icon ? icon(extra.icon) : null, h("span", { text }));
}

let uid = 0;
export function nextId(prefix = "u") {
  uid += 1;
  return `${prefix}-${uid}`;
}

/** A labelled field: <label class="field"><span>Label</span>control<p class=hint></p></label> */
export function field(label, control, hintText = "") {
  const id = control.id || nextId("f");
  control.id = id;
  const hint = h("p", { class: "hint", id: `${id}-hint`, text: hintText });
  if (hintText !== null) control.setAttribute("aria-describedby", hint.id);
  const wrap = h("div", { class: "field" }, h("label", { for: id, class: "field-label", text: label }), control, hintText !== null ? hint : null);
  return { wrap, control, hint };
}

export function select(options, value, props = {}) {
  const el = h("select", props);
  for (const opt of options) {
    const [v, t] = Array.isArray(opt) ? opt : [opt, opt];
    const o = h("option", { value: v, text: t });
    if (String(v) === String(value)) o.selected = true;
    el.append(o);
  }
  return el;
}

export function debounce(fn, ms) {
  let t = null;
  const wrapped = (...args) => {
    clearTimeout(t);
    t = setTimeout(() => { t = null; fn(...args); }, ms);
  };
  wrapped.flush = (...args) => { if (t !== null) { clearTimeout(t); t = null; fn(...args); } };
  wrapped.cancel = () => { clearTimeout(t); t = null; };
  wrapped.pending = () => t !== null;
  return wrapped;
}

/** Arrow-key navigation for an ARIA tablist; calls onSelect(tabElement). */
export function tablistKeys(list, onSelect) {
  list.addEventListener("keydown", (e) => {
    const tabs = [...list.querySelectorAll('[role="tab"]:not([hidden])')];
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let next = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = tabs[(i + 1) % tabs.length];
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = tabs[(i - 1 + tabs.length) % tabs.length];
    else if (e.key === "Home") next = tabs[0];
    else if (e.key === "End") next = tabs[tabs.length - 1];
    if (next) {
      e.preventDefault();
      next.focus();
      onSelect(next);
    }
  });
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

export function formatTime(ts) {
  try {
    return new Date(ts).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return String(ts);
  }
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function readFileAsBytes(file) {
  return file.arrayBuffer().then((b) => new Uint8Array(b));
}

export const PHONE_QUERY = "(max-width: 759px), (max-height: 500px) and (max-width: 1099px)";
export const isPhone = () => window.matchMedia(PHONE_QUERY).matches;
export const isTabletOrPhone = () => window.matchMedia("(max-width: 1099px)").matches;
export const isCoarse = () => window.matchMedia("(pointer: coarse)").matches;
