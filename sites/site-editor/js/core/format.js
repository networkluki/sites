// Code formatting with the vendored js-beautify 2.0.3 (vendor/js-beautify/beautifier.min.js,
// which defines globalThis.beautifier with html, css and js functions).

export const FORMAT_OPTIONS = {
  indent_size: 2,
  indent_char: " ",
  end_with_newline: true,
  preserve_newlines: true,
  max_preserve_newlines: 2,
  wrap_line_length: 0,
};

export function formatterFor(path) {
  if (/\.html?$/i.test(path)) return "html";
  if (/\.css$/i.test(path)) return "css";
  if (/\.(js|mjs|json)$/i.test(path)) return "js";
  return null;
}

/** Format text for a path. beautifier defaults to globalThis.beautifier. */
export function formatText(path, text, beautifier = globalThis.beautifier) {
  const kind = formatterFor(path);
  if (!kind) return text;
  if (!beautifier || typeof beautifier[kind] !== "function") throw new Error("The formatter is not loaded.");
  const opts = { ...FORMAT_OPTIONS };
  if (kind === "html") Object.assign(opts, { indent_inner_html: false, extra_liners: [], unformatted: ["code", "pre", "textarea", "svg"], indent_scripts: "keep" });
  const out = beautifier[kind](String(text), opts);
  return out.endsWith("\n") ? out : `${out}\n`;
}
