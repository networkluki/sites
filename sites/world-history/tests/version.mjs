// Cache-busting version for the page's own scripts and styles (same pattern as sites/exoplanet-timeline).
// index.html and every relative import carry "?v=<token>", a hash of all scripts (data/ included)
// and styles with the tokens left out, so a browser always loads one consistent set after a deploy.
//
// After changing a script, a data file or the stylesheet, run:
//   node sites/world-history/tests/version.mjs --write
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SITE = new URL("../", import.meta.url);
const TOKEN_RE = /(\.(?:js|css))\?v=[0-9a-f]*/g;
const IMPORT_RE = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.\/(?:data\/)?[\w.-]+\.js)(\?v=[0-9a-f]*)?\2/g;
const HTML_RE = /(\b(?:src|href)=")([\w.-]+\.(?:js|css))(\?v=[0-9a-f]*)?(")/g;

export function assetFiles() {
  const top = readdirSync(SITE).filter((name) => /\.(js|css)$/.test(name));
  const data = readdirSync(new URL("data/", SITE)).filter((name) => name.endsWith(".js")).map((name) => `data/${name}`);
  return [...top, ...data].sort();
}
const read = (name) => readFileSync(new URL(name, SITE), "utf8");

export function computeToken() {
  const hash = createHash("sha256");
  for (const name of assetFiles()) hash.update(`${name}\0${read(name).replace(TOKEN_RE, "$1")}\0`);
  return hash.digest("hex").slice(0, 10);
}

export function references() {
  const found = [];
  for (const name of assetFiles().filter((n) => n.endsWith(".js"))) {
    for (const m of read(name).matchAll(IMPORT_RE)) found.push({ file: name, target: m[3], token: m[4] ? m[4].slice(3) : null });
  }
  for (const m of read("index.html").matchAll(HTML_RE)) found.push({ file: "index.html", target: m[2], token: m[3] ? m[3].slice(3) : null });
  return found;
}

export function writeToken(token = computeToken()) {
  for (const name of assetFiles().filter((n) => n.endsWith(".js"))) {
    const text = read(name);
    const next = text.replace(IMPORT_RE, (_, lead, quote, target) => `${lead}${quote}${target}?v=${token}${quote}`);
    if (next !== text) writeFileSync(new URL(name, SITE), next);
  }
  const html = read("index.html");
  const nextHtml = html.replace(HTML_RE, (_, lead, target, _old, end) => `${lead}${target}?v=${token}${end}`);
  if (nextHtml !== html) writeFileSync(new URL("index.html", SITE), nextHtml);
  return token;
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === "--write") {
  const token = writeToken();
  if (computeToken() !== token) throw new Error("token changed while writing; run again");
  console.log(`world-history version ${token}`);
}
