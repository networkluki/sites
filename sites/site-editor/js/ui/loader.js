// Lazy loading of the vendored CodeMirror 5 and js-beautify browser builds (classic scripts
// from this site's own folder, allowed by the editor's script-src 'self').

const loaded = new Map();

function script(src) {
  if (loaded.has(src)) return loaded.get(src);
  const p = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = false;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Could not load ${src}`));
    document.head.append(s);
  });
  loaded.set(src, p);
  return p;
}

function style(href) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = href;
  document.head.insertBefore(l, document.querySelector('link[href="css/editor.css"]'));
}

const CM = "vendor/codemirror/";
const CM_FILES = [
  "lib/codemirror.js", "mode/xml/xml.js", "mode/javascript/javascript.js", "mode/css/css.js", "mode/htmlmixed/htmlmixed.js",
  "addon/hint/show-hint.js", "addon/hint/xml-hint.js", "addon/hint/html-hint.js", "addon/hint/css-hint.js", "addon/hint/javascript-hint.js",
  "addon/edit/closetag.js", "addon/edit/closebrackets.js", "addon/edit/matchbrackets.js", "addon/fold/xml-fold.js", "addon/edit/matchtags.js",
  "addon/search/searchcursor.js",
];

let cmPromise = null;
export function loadCodeMirror() {
  if (cmPromise) return cmPromise;
  style(`${CM}lib/codemirror.css`);
  style(`${CM}addon/hint/show-hint.css`);
  cmPromise = (async () => {
    for (const f of CM_FILES) await script(CM + f);
    if (!window.CodeMirror) throw new Error("CodeMirror did not load");
    return window.CodeMirror;
  })();
  return cmPromise;
}

let fmtPromise = null;
export function loadBeautifier() {
  if (!fmtPromise) fmtPromise = script("vendor/js-beautify/beautifier.min.js").then(() => {
    if (!window.beautifier) throw new Error("js-beautify did not load");
    return window.beautifier;
  });
  return fmtPromise;
}
