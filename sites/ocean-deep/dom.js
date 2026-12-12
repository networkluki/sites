// Small DOM helpers shared by the page modules.

const SVG_NS = "http://www.w3.org/2000/svg";

// Create an HTML element. props: text, className, dataset, style (via setProperty, so
// custom properties work), anything else becomes an attribute; false/null/undefined skip.
export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    // setProperty also handles custom properties (--x), which assignment silently drops.
    else if (key === "style") for (const [prop, v] of Object.entries(value)) node.style.setProperty(prop, v);
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  node.append(...children);
  return node;
}

// Create an SVG element with attributes, built with DOM APIs (no markup strings).
export function svgEl(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  node.append(...children);
  return node;
}
