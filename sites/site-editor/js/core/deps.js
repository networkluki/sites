// Dependency catalog and helpers. Every catalog entry pins a version, a cdn.jsdelivr.net URL
// and an SRI hash computed as sha384 over the exact file in the package's npm tarball
// (see vendor/README.md and data/sri-sources.json). jsDelivr's /npm/ path serves those bytes
// unchanged, so the hash matches the CDN file.

import { escapeHTML } from "./html.js";

export const CATALOG = [
  {
    id: "bootstrap-css", lib: "bootstrap", name: "Bootstrap CSS", version: "5.3.9", kind: "css",
    url: "https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css",
    integrity: "sha384-yEPZ7jP9S0QKiUQ0m3jjsO4ProIW7wvR9gXkI7JOGa2XVsw53Yke2bsdkBbjmmiX",
    vendored: "vendor/bootstrap/bootstrap.min.css", license: "MIT", file: "dist/css/bootstrap.min.css",
  },
  {
    id: "bootstrap-js", lib: "bootstrap", name: "Bootstrap JS bundle (with Popper)", version: "5.3.9", kind: "js",
    url: "https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/js/bootstrap.bundle.min.js",
    integrity: "sha384-WyOxWvTyr1QaMPfiPJSv76iReVthorl5uWlFtZPyK0IEB0hGzo9y5Bp9mYanr8Bu",
    vendored: "vendor/bootstrap/bootstrap.bundle.min.js", license: "MIT", file: "dist/js/bootstrap.bundle.min.js",
  },
  {
    id: "bootstrap-icons", lib: "bootstrap-icons", name: "Bootstrap Icons", version: "1.13.2", kind: "css",
    url: "https://cdn.jsdelivr.net/npm/bootstrap-icons@1.13.2/font/bootstrap-icons.min.css",
    integrity: "sha384-nWN3KqaaVcbEsCjLSV+2jMjh62Iny/+mN3srM8TZeM8N6aj7eDl5wwYggjAJ4/sJ",
    vendored: null, license: "MIT", file: "font/bootstrap-icons.min.css",
  },
  {
    id: "alpinejs", lib: "alpinejs", name: "Alpine.js", version: "3.17.6", kind: "js", defer: true,
    url: "https://cdn.jsdelivr.net/npm/alpinejs@3.17.6/dist/cdn.min.js",
    integrity: "sha384-xIMl+lkjsDN8G/RIDBscY4bn6EwDgUiYfxXAt02gtaARqjJCvekwd9j1fMnY6n5x",
    vendored: "vendor/alpinejs/cdn.min.js", license: "MIT", file: "dist/cdn.min.js",
  },
  {
    id: "chartjs", lib: "chart.js", name: "Chart.js", version: "4.6.3", kind: "js",
    url: "https://cdn.jsdelivr.net/npm/chart.js@4.6.3/dist/chart.umd.min.js",
    integrity: "sha384-15+MaZPOQzB6LgzespevqKOM2SRE6r5627BhWsFOtm0OQQS0adbw35Gsmt3mxPVE",
    vendored: null, license: "MIT", file: "dist/chart.umd.min.js",
  },
  {
    id: "aos-css", lib: "aos", name: "AOS (Animate on scroll) CSS", version: "2.3.4", kind: "css",
    url: "https://cdn.jsdelivr.net/npm/aos@2.3.4/dist/aos.css",
    integrity: "sha384-/rJKQnzOkEo+daG0jMjU1IwwY9unxt1NBw3Ef2fmOJ3PW/TfAg2KXVoWwMZQZtw9",
    vendored: "vendor/aos/aos.css", license: "MIT", file: "dist/aos.css",
  },
  {
    id: "aos-js", lib: "aos", name: "AOS (Animate on scroll) JS", version: "2.3.4", kind: "js",
    url: "https://cdn.jsdelivr.net/npm/aos@2.3.4/dist/aos.js",
    integrity: "sha384-n1AULnKdMJlK1oQCLNDL9qZsDgXtH6jRYFCpBtWFc+a9Yve0KSoMn575rk755NJZ",
    vendored: "vendor/aos/aos.js", license: "MIT", file: "dist/aos.js",
  },
];

export const DEFAULT_DEPS = [
  { id: "bootstrap-css", mode: "bundle" },
  { id: "bootstrap-js", mode: "bundle" },
];

export const CROSSORIGIN = ["anonymous", "use-credentials", ""];
const SRI_LENGTHS = { sha256: 32, sha384: 48, sha512: 64 };

export function catalogEntry(id) {
  return CATALOG.find((c) => c.id === id) || null;
}

/** Validate one SRI token: sha256/384/512 + base64 of the right digest length. */
export function isValidSRI(value) {
  if (typeof value !== "string") return false;
  const m = /^(sha256|sha384|sha512)-([A-Za-z0-9+/]+={0,2})$/.exec(value.trim());
  if (!m) return false;
  const b64 = m[2];
  if (b64.length % 4 !== 0) return false;
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return (b64.length / 4) * 3 - pad === SRI_LENGTHS[m[1]];
}

/** An integrity attribute may hold several space-separated hashes. */
export function isValidIntegrity(value) {
  const parts = String(value || "").trim().split(/\s+/).filter(Boolean);
  return parts.length > 0 && parts.length <= 3 && parts.every(isValidSRI);
}

export function kindFromUrl(url) {
  const path = (() => { try { return new URL(url).pathname.toLowerCase(); } catch { return ""; } })();
  if (path.endsWith(".css")) return "css";
  if (path.endsWith(".js") || path.endsWith(".mjs")) return "js";
  return "";
}

/** Validate a custom library. Returns { ok, errors: {field: msg}, value }. */
export function validateCustomDep(input) {
  const errors = {};
  const name = String(input.name || "").trim();
  const url = String(input.url || "").trim();
  const integrity = String(input.integrity || "").trim();
  const crossorigin = input.crossorigin === undefined ? "anonymous" : String(input.crossorigin);
  if (!name || name.length > 60 || /[<>]/.test(name)) errors.name = "Give the library a name (up to 60 characters).";
  let parsed = null;
  try { parsed = new URL(url); } catch { /* handled below */ }
  if (!parsed || parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password || url.length > 1000 || /\s/.test(url)) {
    errors.url = "Use a full https:// address.";
  }
  const kind = input.kind === "css" || input.kind === "js" ? input.kind : kindFromUrl(url);
  if (!kind) errors.kind = "Choose whether this is a stylesheet or a script.";
  if (integrity && !isValidIntegrity(integrity)) errors.integrity = "Use sha256-, sha384- or sha512- followed by the base64 hash.";
  if (!CROSSORIGIN.includes(crossorigin)) errors.crossorigin = "Choose anonymous, use-credentials or none.";
  if (integrity && !crossorigin) errors.crossorigin = "SRI on a cross-origin file needs crossorigin (anonymous).";
  const ok = Object.keys(errors).length === 0;
  return { ok, errors, value: ok ? { name, url, integrity, crossorigin, kind, custom: true } : null };
}

/** Normalise a stored dependency list: known catalog ids and valid custom entries only. */
export function normalizeDeps(list) {
  const out = [];
  const seen = new Set();
  for (const d of Array.isArray(list) ? list : []) {
    if (!d || typeof d !== "object") continue;
    if (d.custom) {
      const { ok, value } = validateCustomDep(d);
      const id = /^custom-[a-z0-9]{1,16}$/.test(d.id) ? d.id : null;
      if (ok && id && !seen.has(id)) { out.push({ ...value, id, mode: "cdn" }); seen.add(id); }
      continue;
    }
    const entry = catalogEntry(d.id);
    if (!entry || seen.has(d.id)) continue;
    const mode = d.mode === "bundle" && entry.vendored ? "bundle" : "cdn";
    out.push({ id: d.id, mode });
    seen.add(d.id);
  }
  return out;
}

/** Resolve stored deps into full records. */
export function resolveDeps(list) {
  return normalizeDeps(list).map((d) => {
    if (d.custom) return { ...d, defer: false };
    const entry = catalogEntry(d.id);
    return { ...entry, mode: d.mode, crossorigin: "anonymous" };
  });
}

/**
 * Element descriptions for a page: [{ kind, url, integrity, crossorigin, defer, id }].
 * preferVendored: use the vendored copy whenever one exists (the preview does this so it
 * works offline and does not depend on the CDN).
 */
export function depElements(list, { prefix = "", preferVendored = false } = {}) {
  return resolveDeps(list).map((d) => {
    const bundled = Boolean(d.vendored) && (d.mode === "bundle" || preferVendored);
    return {
      id: d.id, kind: d.kind, url: bundled ? prefix + d.vendored : d.url,
      integrity: !bundled && d.integrity ? d.integrity : null,
      crossorigin: !bundled && d.crossorigin ? d.crossorigin : null,
      defer: Boolean(d.defer),
    };
  });
}

/**
 * Tags for a page. prefix: path from the page to the project root ("" or "../").
 * vendorBase: where vendored files live, relative to the root ("vendor/").
 */
export function depTags(list, { prefix = "" } = {}) {
  const head = [];
  const bodyEnd = [];
  for (const d of resolveDeps(list)) {
    const bundled = d.mode === "bundle" && d.vendored;
    const src = bundled ? prefix + d.vendored : d.url;
    const sri = !bundled && d.integrity ? ` integrity="${escapeHTML(d.integrity)}"` : "";
    const cors = !bundled && d.crossorigin ? ` crossorigin="${escapeHTML(d.crossorigin)}"` : "";
    if (d.kind === "css") head.push(`<link rel="stylesheet" href="${escapeHTML(src)}"${sri}${cors}>`);
    else bodyEnd.push(`<script src="${escapeHTML(src)}"${sri}${cors}${d.defer ? " defer" : ""}></script>`);
  }
  return { head, bodyEnd };
}

/** Vendored files that an export must include for the chosen deps. */
export function bundledFiles(list) {
  return resolveDeps(list).filter((d) => d.mode === "bundle" && d.vendored).map((d) => d.vendored);
}

/** sha-N SRI string of bytes, using Web Crypto (browser and Node). */
export async function computeSRI(bytes, algo = "sha384") {
  const name = { sha256: "SHA-256", sha384: "SHA-384", sha512: "SHA-512" }[algo];
  if (!name) throw new Error("Unknown algorithm");
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest(name, bytes));
  let bin = "";
  for (const b of digest) bin += String.fromCharCode(b);
  return `${algo}-${globalThis.btoa(bin)}`;
}
