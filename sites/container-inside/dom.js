// Small DOM helpers. Text always goes in as text, never as markup.
export const $ = (id) => document.getElementById(id);

const FLAG = /(?<![\w-])(--?[a-z][a-z0-9-]{0,18})(?![\w-])/gi;
const EXACT = new Set(["pre", "code", "option", "textarea", "title"]);
/** Running text as nodes: a short flag such as -p or --pids-limit is never broken over two lines. */
export function prose(text) {
  const parts = String(text).split(FLAG);
  return parts.length === 1 ? parts : parts.map((part, i) => (i % 2 ? h("span", { class: "flag" }, part) : part)).filter((part) => part !== "");
}

/** Creates an element: h("p", { class: "x", id: "y", text: "…", attrs: {…} }, ...children). */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined) continue;
    if (key === "class") el.className = value;
    else if (key === "text") el.append(...(EXACT.has(tag) ? [value] : prose(value)));
    else if (key === "attrs") for (const [name, v] of Object.entries(value)) el.setAttribute(name, v);
    else el[key] = value;
  }
  el.append(...children.filter((child) => child !== null && child !== undefined).flatMap((child) => (typeof child === "string" && !EXACT.has(tag) && props.class !== "flag" ? prose(child) : [child])));
  return el;
}

/**
 * Texts of which one is shown at a time. All of them lie in the same place, the others invisible, so the place is
 * always high enough and nothing below it moves. list: [[key, ...children], …]
 */
export const variants = (el, list) => el.replaceChildren(...list.map(([key, ...children]) => h("div", { attrs: { "data-key": key } }, ...children)));
export function showVariant(el, key) {
  for (const child of el.children) child.classList.toggle("on", child.dataset.key === key);
}
/** The text of the variant that is shown. */
export const shownText = (el) => el.querySelector(":scope > .on")?.textContent ?? "";
