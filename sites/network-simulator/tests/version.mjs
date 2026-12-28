// Cache-busting version for the page's own scripts, styles and data files.
//
// GitHub Pages, and any CDN in front of it, may keep .js, .css and .json files longer than
// index.html. After a deploy a browser could then run the new page with old scripts, or mix old
// and new modules, and the page stops working. index.html, every relative import and every data
// URL in the scripts therefore carry "?v=<token>", where the token is a hash of all scripts,
// styles and data files with the tokens themselves left out. A new version gets new URLs, so a
// browser always loads one consistent set. (Pattern from sites/asteroid-impact/tests/version.mjs.)
//
// After changing a script, style or data file, run:  node sites/network-simulator/tests/version.mjs --write
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SITE = new URL("../", import.meta.url);
// A token right after an own .js, .css or .json file name; removed before hashing.
const TOKEN_RE = /(\.(?:js|css|json))\?v=[0-9a-f]*/g;

// Relative imports in scripts: `from "./x.js"`, `import "./x.js"`, `import("./x.js")`.
const IMPORT_RE = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.\/[\w.-]+\.js)(\?v=[0-9a-f]*)?\2/g;
// Data files named in scripts as string literals: "./x.json".
const DATA_RE = /(["'])(\.\/[\w.-]+\.json)(\?v=[0-9a-f]*)?\1/g;
// The page's own stylesheet and scripts in index.html (plain file names, no scheme or path).
const HTML_RE = /(\b(?:src|href)=")([\w.-]+\.(?:js|css))(\?v=[0-9a-f]*)?(")/g;

/** The site's scripts, styles and data files (not tests, not site.json), sorted. */
export function assetFiles() {
  return readdirSync(SITE)
    .filter((name) => /\.(js|css|json)$/.test(name) && name !== "site.json")
    .sort();
}

const read = (name) => readFileSync(new URL(name, SITE), "utf8");

/** Ten hex digits of a SHA-256 over every script, style and data file, with "?v=…" removed. */
export function computeToken() {
  const hash = createHash("sha256");
  for (const name of assetFiles()) {
    hash.update(`${name}\0${read(name).replace(TOKEN_RE, "$1")}\0`);
  }
  return hash.digest("hex").slice(0, 10);
}

/** Every reference to an own file: { file, target, token } (token without "?v=", or null). */
export function references() {
  const found = [];
  for (const name of assetFiles().filter((n) => n.endsWith(".js"))) {
    const text = read(name);
    for (const m of text.matchAll(IMPORT_RE)) found.push({ file: name, target: m[3], token: m[4] ? m[4].slice(3) : null });
    for (const m of text.matchAll(DATA_RE)) found.push({ file: name, target: m[2], token: m[3] ? m[3].slice(3) : null });
  }
  for (const m of read("index.html").matchAll(HTML_RE)) found.push({ file: "index.html", target: m[2], token: m[3] ? m[3].slice(3) : null });
  return found;
}

/** Writes the current token into index.html, every relative import and every data URL. */
export function writeToken(token = computeToken()) {
  for (const name of assetFiles().filter((n) => n.endsWith(".js"))) {
    const text = read(name);
    const next = text
      .replace(IMPORT_RE, (_, lead, quote, target) => `${lead}${quote}${target}?v=${token}${quote}`)
      .replace(DATA_RE, (_, quote, target) => `${quote}${target}?v=${token}${quote}`);
    if (next !== text) writeFileSync(new URL(name, SITE), next);
  }
  const html = read("index.html");
  const nextHtml = html.replace(HTML_RE, (_, lead, target, _old, end) => `${lead}${target}?v=${token}${end}`);
  if (nextHtml !== html) writeFileSync(new URL("index.html", SITE), nextHtml);
  return token;
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === "--write") {
  const token = writeToken();
  // Writing the tokens does not change the hash, because tokens are removed before hashing.
  if (computeToken() !== token) throw new Error("token changed while writing; run again");
  console.log(`network-simulator version ${token}`);
}
