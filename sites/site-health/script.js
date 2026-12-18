/* Sajtens hälsopanel: checks every page of the site from the browser (status, time, size), grades what each page controls
   itself (CSP meta, inline code, SRI, mixed content …), grades the host's headers with the same rules as the MCP tool
   security_headers, and lists the latest commits from the GitHub API. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Sajtens hälsopanel", h: "Sajtens hälsopanel", back: "← Alla sidor", h1: "Hur mår sajten?",
    lead: "Panelen hämtar varje sida på sajten, mäter svarstiden och granskar koden. Varje sida får ett säkerhetsbetyg med konkreta förslag. Den visar också de senaste ändringarna i koden.",
    run: "Kör kontrollen igen", loadingS: "Laddar …", prog: "Kontrollerar {n} av {m} sidor …", progDone: "Klart: {m} sidor kontrollerade på {s} s.",
    tPages: "Sidor", tOk: "Svarar", tOkV: "{a} av {b}", tTime: "Snittid", tCsp: "Har CSP", tGrade: "Snittbetyg", tLast: "Senaste ändring", tNew: "Nyaste sidan",
    commitsH: "Senaste ändringarna", commitsErr: "Kunde inte hämta ändringarna från GitHub ({e}). GitHub tillåter 60 anrop i timmen utan inloggning, så försök igen senare.", pr: "PR {n}",
    gradesH: "Sidbetyg", gradesLead: "Hur många sidor som fick varje betyg. Betyget bygger på det sidan själv bestämmer över.", fixH: "Vanligaste förbättringarna", fixNone: "Inga förbättringar att föreslå.", fixN: "{n} sidor: {f}", fix1: "1 sida: {f}",
    hostH: "Värdens säkerhetsrubriker", hostLead: "HTTP-rubrikerna sätts av GitHub Pages och är samma för alla sidor. De går inte att ändra själv, därför räknas de inte in i sidbetygen. Kontrollen är densamma som MCP-verktyget security_headers använder.",
    hostGrade: "Betyg {g} ({s}/100) för {u}", hostLeaks: "Rubriker som avslöjar programvara: {l}", hostNote: "Tips: rubriker som GitHub Pages saknar kan delvis ersättas med meta-taggar (CSP och referrer-policy), och det är just det sidbetygen mäter.", hostLocal: "Panelen körs inte över https, så HTTPS och HSTS ger inga poäng här.",
    pagesH: "Alla sidor", qL: "Sök sida", qP: "Sök sida", tagL: "Tagg", allTags: "Alla taggar", sortL: "Sortering", onlyBad: "Bara sidor med anmärkningar",
    sGrade: "Lägst betyg först", sTime: "Långsammast först", sName: "Namn A–Ö", sNew: "Nyast först", sSize: "Störst först",
    thPage: "Sida", thStatus: "Svar", thTime: "Tid", thSize: "Storlek", thGrade: "Betyg", thExtra: "README", chkReadme: "Kontrollera README", shown: "Visar {a} av {b} sidor.", none: "Inga sidor matchar.",
    hub: "Startsidan", readme: "README", thumb: "Bild", yes: "finns", no: "saknas", details: "Detaljer", fail: "svarar inte",
    c: { csp: "Content-Security-Policy i <meta>", cspWeak: "CSP utan 'unsafe-inline' och 'unsafe-eval' för skript", handlers: "Inga inline-händelser (onclick= …)", inline: "Inga inline-skript", sri: "Externa skript har SRI (integrity)", mixed: "Inget okrypterat http-innehåll", ref: "Referrer-policy i <meta>", blank: "Länkar med target=_blank har rel=noopener", basics: "Språk, titel, beskrivning och viewport" },
    f: { csp: "lägg till en Content-Security-Policy i <meta>", cspWeak: "ta bort 'unsafe-inline' eller 'unsafe-eval' ur CSP:ns script-src", handlers: "flytta onclick= och liknande till script.js", inline: "flytta inline-skript till en egen fil", sri: "lägg till integrity= på externa skript", mixed: "byt http:// mot https://", ref: "lägg till en referrer-policy i <meta>, till exempel strict-origin-when-cross-origin", blank: "lägg till rel=\"noopener\" på länkar som öppnar nya flikar", basics: "fyll i lang, <title>, beskrivning och viewport" },
    n: { handlers: "{n} st", inline: "{n} st", sri: "{n} utan SRI", mixed: "{n} st", blank: "{n} st", basics: "saknar {x}" },
    howH: "Så fungerar det", how1: "Listan över sidor kommer från sites/manifest.json. Varje sida hämtas från samma webbplats som panelen, sex åt gången, och granskas i webbläsaren. De senaste ändringarna kommer från GitHubs öppna API och sparas i tio minuter.",
    how2: "Sidbetyget (0–100) ger poäng för CSP i en meta-tagg, inga inline-händelser eller inline-skript, SRI på externa skript, inget okrypterat innehåll, referrer-policy, säkra länkar som öppnar nya flikar samt språk, titel, beskrivning och viewport. Betygsgränserna är desamma som i MCP-verktyget: A+ från 95, A från 80, B från 65, C från 50, D från 35, annars F.",
    ago: { s: "nyss", m: "{n} min sedan", hr: "{n} tim sedan", d: "{n} dagar sedan", d1: "i går" } },
  en: { title: "Site health panel", h: "Site health panel", back: "← All sites", h1: "How is the site doing?",
    lead: "The panel fetches every page on the site, measures the response time and reviews the code. Each page gets a security grade with concrete suggestions. It also shows the latest changes to the code.",
    run: "Run the check again", loadingS: "Loading …", prog: "Checking {n} of {m} pages …", progDone: "Done: {m} pages checked in {s} s.",
    tPages: "Pages", tOk: "Responding", tOkV: "{a} of {b}", tTime: "Average time", tCsp: "Have CSP", tGrade: "Average grade", tLast: "Latest change", tNew: "Newest page",
    commitsH: "Latest changes", commitsErr: "Could not fetch the changes from GitHub ({e}). GitHub allows 60 requests an hour without signing in, so try again later.", pr: "PR {n}",
    gradesH: "Page grades", gradesLead: "How many pages got each grade. The grade is based on what the page itself controls.", fixH: "Most common improvements", fixNone: "No improvements to suggest.", fixN: "{n} pages: {f}", fix1: "1 page: {f}",
    hostH: "Host security headers", hostLead: "The HTTP headers are set by GitHub Pages and are the same for every page. They cannot be changed, so they are not part of the page grades. The check is the same one the MCP tool security_headers uses.",
    hostGrade: "Grade {g} ({s}/100) for {u}", hostLeaks: "Headers that reveal software: {l}", hostNote: "Tip: some headers GitHub Pages lacks can partly be replaced with meta tags (CSP and referrer policy), which is exactly what the page grades measure.", hostLocal: "The panel is not running over https, so HTTPS and HSTS give no points here.",
    pagesH: "All pages", qL: "Search page", qP: "Search page", tagL: "Tag", allTags: "All tags", sortL: "Sort", onlyBad: "Only pages with remarks",
    sGrade: "Lowest grade first", sTime: "Slowest first", sName: "Name A–Z", sNew: "Newest first", sSize: "Largest first",
    thPage: "Page", thStatus: "Response", thTime: "Time", thSize: "Size", thGrade: "Grade", thExtra: "README", chkReadme: "Check README", shown: "Showing {a} of {b} pages.", none: "No pages match.",
    hub: "Home page", readme: "README", thumb: "Image", yes: "present", no: "missing", details: "Details", fail: "not responding",
    c: { csp: "Content-Security-Policy in <meta>", cspWeak: "CSP without 'unsafe-inline' and 'unsafe-eval' for scripts", handlers: "No inline event handlers (onclick= …)", inline: "No inline scripts", sri: "External scripts have SRI (integrity)", mixed: "No unencrypted http content", ref: "Referrer policy in <meta>", blank: "Links with target=_blank have rel=noopener", basics: "Language, title, description and viewport" },
    f: { csp: "add a Content-Security-Policy in <meta>", cspWeak: "remove 'unsafe-inline' or 'unsafe-eval' from the CSP's script-src", handlers: "move onclick= and similar into script.js", inline: "move inline scripts into their own file", sri: "add integrity= to external scripts", mixed: "change http:// to https://", ref: "add a referrer policy in <meta>, for example strict-origin-when-cross-origin", blank: "add rel=\"noopener\" to links that open new tabs", basics: "fill in lang, <title>, description and viewport" },
    n: { handlers: "{n}", inline: "{n}", sri: "{n} without SRI", mixed: "{n}", blank: "{n}", basics: "missing {x}" },
    howH: "How it works", how1: "The list of pages comes from sites/manifest.json. Each page is fetched from the same website as the panel, six at a time, and reviewed in the browser. The latest changes come from GitHub's open API and are kept for ten minutes.",
    how2: "The page grade (0–100) gives points for a CSP in a meta tag, no inline event handlers or inline scripts, SRI on external scripts, no unencrypted content, a referrer policy, safe links that open new tabs, and language, title, description and viewport. The grade limits are the same as in the MCP tool: A+ from 95, A from 80, B from 65, C from 50, D from 35, otherwise F.",
    ago: { s: "just now", m: "{n} min ago", hr: "{n} h ago", d: "{n} days ago", d1: "yesterday" } }
};

/* ---------- same rules as the MCP tool security_headers (toolsets/network.js gradeHeaders) ---------- */
function gradeHeaders(h, https, meta = {}) {
  const get = k => h[k.toLowerCase()] || (k.toLowerCase() === "content-security-policy" && meta.csp ? meta.csp : "") || (k.toLowerCase() === "referrer-policy" && meta.referrer ? meta.referrer : "") || undefined;
  const checks = [], add = (ok, pts, name, note) => checks.push({ ok, pts: ok ? pts : 0, max: pts, name, note });
  const hsts = get("strict-transport-security"), maxAge = hsts && +((hsts.match(/max-age=(\d+)/i) || [])[1] || 0);
  add(https && !!hsts && maxAge >= 15552000, 20, "Strict-Transport-Security", hsts ? `${hsts}${maxAge < 15552000 ? " (max-age below 180 days)" : ""}` : https ? "missing" : "not https");
  const csp = get("content-security-policy");
  add(!!csp, 20, "Content-Security-Policy" + (!h["content-security-policy"] && meta.csp ? " (in <meta>)" : ""), csp ? "present" : "missing");
  add(/nosniff/i.test(get("x-content-type-options") || ""), 10, "X-Content-Type-Options", get("x-content-type-options") || "missing");
  const fa = h["content-security-policy"] && /frame-ancestors/.test(h["content-security-policy"]);
  add(!!get("x-frame-options") || fa, 15, "Clickjacking protection", get("x-frame-options") ? `X-Frame-Options: ${get("x-frame-options")}` : fa ? "CSP frame-ancestors" : "missing");
  add(!!get("referrer-policy"), 10, "Referrer-Policy", get("referrer-policy") || "missing");
  add(!!get("permissions-policy"), 10, "Permissions-Policy", get("permissions-policy") ? "present" : "missing");
  add(!!get("cross-origin-opener-policy"), 5, "Cross-Origin-Opener-Policy", get("cross-origin-opener-policy") || "missing");
  add(https, 10, "HTTPS", https ? "yes" : "no");
  const score = checks.reduce((a, c) => a + c.pts, 0);
  const leaks = ["server", "x-powered-by", "x-aspnet-version", "x-aspnetmvc-version"].filter(k => get(k) && /\d/.test(get(k))).map(k => `${k}: ${get(k)}`);
  return { score, grade: gradeOf(score), checks, leaks };
}
const gradeOf = s => s >= 95 ? "A+" : s >= 80 ? "A" : s >= 65 ? "B" : s >= 50 ? "C" : s >= 35 ? "D" : "F";
const GRADES = ["A+", "A", "B", "C", "D", "F"];

/* ---------- page review: what the page itself controls ---------- */
const PTS = { csp: 25, cspWeak: 10, handlers: 15, inline: 10, sri: 10, mixed: 10, ref: 5, blank: 5, basics: 10 };
function reviewHtml(html, base) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const meta = n => { const m = doc.querySelector(`meta[http-equiv="${n}" i], meta[name="${n}" i]`); return m ? (m.getAttribute("content") || "").trim() : ""; };
  const csp = meta("Content-Security-Policy"), ref = meta("referrer");
  const scriptSrc = (/(?:^|;)\s*script-src([^;]*)/i.exec(csp) || /(?:^|;)\s*default-src([^;]*)/i.exec(csp) || [])[1] || "";
  let handlers = 0; doc.querySelectorAll("*").forEach(el => { for (const a of el.attributes) if (/^on[a-z]+$/i.test(a.name)) handlers++; });
  const inline = [...doc.querySelectorAll("script:not([src])")].filter(s => !/json|importmap|template/i.test(s.type || "") && s.textContent.trim()).length;
  const origin = new URL(base).origin;
  const ext = [...doc.querySelectorAll("script[src]")].filter(s => { try { return new URL(s.getAttribute("src"), base).origin !== origin; } catch (e) { return false; } });
  const noSri = ext.filter(s => !s.hasAttribute("integrity")).length;
  const mixed = [...doc.querySelectorAll("[src],link[href],iframe[src],form[action]")].filter(el => /^http:\/\//i.test(el.getAttribute("src") || el.getAttribute("href") || el.getAttribute("action") || "")).length;
  const blank = [...doc.querySelectorAll("a[target=_blank]")].filter(a => !/noopener|noreferrer/i.test(a.getAttribute("rel") || "")).length;
  const miss = [];
  if (!doc.documentElement.getAttribute("lang")) miss.push("lang");
  if (!(doc.title || "").trim()) miss.push("title");
  if (!meta("description")) miss.push("description");
  if (!meta("viewport")) miss.push("viewport");
  const c = {
    csp: { ok: !!csp }, cspWeak: { ok: !!csp && !/'unsafe-inline'|'unsafe-eval'/.test(scriptSrc), na: !csp }, handlers: { ok: !handlers, n: handlers }, inline: { ok: !inline, n: inline },
    sri: { ok: !noSri, n: noSri }, mixed: { ok: !mixed, n: mixed }, ref: { ok: !!ref }, blank: { ok: !blank, n: blank }, basics: { ok: !miss.length, x: miss.join(", ") }
  };
  let score = 0; Object.keys(PTS).forEach(k => { if (c[k].ok) score += PTS[k]; });
  return { checks: c, score, grade: gradeOf(score), csp: !!csp };
}

/* ---------- fetching ---------- */
async function timed(url, method = "GET") {
  const t0 = performance.now();
  try {
    const r = await fetch(url, { method, cache: "no-cache", redirect: "follow" });
    const body = method === "GET" ? await r.text() : "";
    return { ok: r.ok, status: r.status, ms: Math.round(performance.now() - t0), body, headers: r.headers, url: r.url };
  } catch (e) { return { ok: false, status: 0, ms: Math.round(performance.now() - t0), err: e.message }; }
}
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } })); }
function repoOf() {
  const h = location.hostname, m = /^\/([^/]+)\/sites\/[^/]+\//.exec(location.pathname); // a project site is served under /<repo>/
  if (h.endsWith(".github.io")) return { owner: h.split(".")[0], repo: m ? m[1] : h };
  return { owner: "networkluki", repo: "sites" };
}

/* ---------- state ---------- */
let SITES = [], RES = new Map(), running = 0, host = null;
const loc = () => KIT.lang === "sv" ? "sv-SE" : "en-GB";
const nf = (n, d = 0) => new Intl.NumberFormat(loc(), { maximumFractionDigits: d }).format(n);
const kb = b => nf(b / 1024, b < 10240 ? 1 : 0) + " kB";
function ago(iso) {
  const s = (Date.now() - new Date(iso)) / 1000, a = t("ago");
  if (s < 90) return a.s; if (s < 3600) return a.m.replace("{n}", Math.round(s / 60)); if (s < 86400) return a.hr.replace("{n}", Math.round(s / 3600));
  const d = Math.round(s / 86400); return d === 1 ? a.d1 : a.d.replace("{n}", d);
}

async function run() {
  const my = ++running; RES = new Map(); host = null;
  $("#run").disabled = true;
  const readme = $("#chkReadme").checked; // a missing README answers 404, so it is only asked for on request
  try { const m = await (await fetch("../manifest.json", { cache: "no-cache" })).json(); SITES = Array.isArray(m && m.sites) ? m.sites : []; } catch (e) { SITES = []; }
  const list = [{ slug: "", title: t("hub"), url: "../../", tags: [], created: "" }, ...SITES.filter(s => s && s.slug).map(s => ({ ...s, url: `../${s.slug}/` }))];
  const t0 = performance.now(); let done = 0;
  renderPages(); fillTags();
  await pool(list, 6, async s => {
    const r = await timed(s.url);
    const rec = { ...s, status: r.status, ok: r.ok, ms: r.ms, size: r.body ? new Blob([r.body]).size : 0, err: r.err };
    if (r.ok && r.body) {
      rec.review = reviewHtml(r.body, new URL(s.url, location.href).href);
      if (!host && s.slug === "") { const h = {}; r.headers.forEach((v, k) => { h[k.toLowerCase()] = v; }); host = { h, url: r.url || new URL(s.url, location.href).href }; }
    }
    if (s.slug && readme) rec.readme = (await timed(`../${s.slug}/README.md`, "HEAD")).ok;
    if (my !== running) return;
    RES.set(s.slug, rec);
    done++; $("#prog").textContent = t("prog", { n: done, m: list.length }); $("#pfill").style.width = (done / list.length * 100) + "%";
    if (done % 12 === 0) renderAll();
  });
  if (my !== running) return;
  $("#prog").textContent = t("progDone", { m: list.length, s: nf((performance.now() - t0) / 1000, 1) });
  $("#run").disabled = false;
  renderAll();
}

/* ---------- rendering ---------- */
function renderAll() { renderTiles(); renderDist(); renderHost(); renderPages(); }
function renderTiles() {
  const r = [...RES.values()], ok = r.filter(x => x.ok), rev = r.filter(x => x.review);
  const avgMs = ok.length ? ok.reduce((a, x) => a + x.ms, 0) / ok.length : 0;
  const avgScore = rev.length ? rev.reduce((a, x) => a + x.review.score, 0) / rev.length : 0;
  const csp = rev.filter(x => x.review.csp).length;
  const newest = SITES.map((s, i) => ({ ...s, i })).filter(s => s.created).sort((a, b) => b.created.localeCompare(a.created) || b.i - a.i)[0];
  const tiles = [
    [t("tPages"), nf(SITES.length + 1)],
    [t("tOk"), t("tOkV", { a: nf(ok.length), b: nf(r.length) }), ok.length < r.length ? "bad" : "ok"],
    [t("tTime"), ok.length ? nf(avgMs) + " ms" : "–"],
    [t("tCsp"), rev.length ? t("tOkV", { a: nf(csp), b: nf(rev.length) }) : "–"],
    [t("tGrade"), rev.length ? `${gradeOf(avgScore)} (${nf(avgScore)})` : "–"],
    [t("tLast"), commitsCache && commitsCache[0] ? ago(commitsCache[0].date) : "–"],
    [t("tNew"), newest ? `<a href="../${E(newest.slug)}/">${E(newest.title)}</a>` : "–", "", true]
  ];
  $("#tiles").innerHTML = tiles.map(([k, v, cls, raw]) => `<div class="tile"><span class="muted small">${E(k)}</span><b class="${cls || ""}">${raw ? v : E(v)}</b></div>`).join("");
}
function renderDist() {
  const rev = [...RES.values()].filter(x => x.review);
  if (!rev.length) { $("#dist").innerHTML = `<p class="muted small">${E(t("loadingS"))}</p>`; $("#fixes").innerHTML = ""; return; }
  const cnt = Object.fromEntries(GRADES.map(g => [g, 0])); rev.forEach(x => cnt[x.review.grade]++);
  const max = Math.max(...Object.values(cnt), 1);
  $("#dist").innerHTML = GRADES.map(g => `<div class="drow"><span class="gb g-${g.replace("+", "p")}">${g}</span><span class="dbar"><span style="width:${cnt[g] / max * 100}%"></span></span><b>${nf(cnt[g])}</b></div>`).join("");
  const fails = Object.keys(PTS).map(k => [k, rev.filter(x => !x.review.checks[k].ok && !x.review.checks[k].na).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  $("#fixes").innerHTML = fails.length ? fails.map(([k, n]) => `<li>${E(n === 1 ? t("fix1", { f: t("f")[k] }) : t("fixN", { n: nf(n), f: t("f")[k] }))}</li>`).join("") : `<li>${E(t("fixNone"))}</li>`;
}
function renderHost() {
  if (!host) { $("#host").innerHTML = `<p class="muted small">${E(t("loadingS"))}</p>`; return; }
  const https = location.protocol === "https:", g = gradeHeaders(host.h, https);
  $("#host").innerHTML = `<p><span class="gb g-${g.grade.replace("+", "p")}">${g.grade}</span> ${E(t("hostGrade", { g: g.grade, s: g.score, u: host.url }))}</p>
    <ul class="checks">${g.checks.map(c => `<li class="${c.ok ? "ok" : "no"}"><span aria-hidden="true">${c.ok ? "✓" : "✗"}</span> <b>${E(c.name)}</b> <span class="muted">${E(c.note || "")} · ${c.pts}/${c.max}</span></li>`).join("")}</ul>
    ${g.leaks.length ? `<p class="small">${E(t("hostLeaks", { l: g.leaks.join(", ") }))}</p>` : ""}
    <p class="muted small">${E(t("hostNote"))}${https ? "" : " " + E(t("hostLocal"))}</p>`;
}
function fillTags() {
  const sel = $("#tag"), v = sel.value, tags = {};
  SITES.forEach(s => (s.tags || []).forEach(x => { tags[x] = (tags[x] || 0) + 1; }));
  sel.innerHTML = `<option value="">${E(t("allTags"))}</option>` + Object.keys(tags).sort((a, b) => a.localeCompare(b, "sv")).map(x => `<option value="${E(x)}">${E(x)} (${tags[x]})</option>`).join("");
  sel.value = v;
  const so = $("#sort"), sv = so.value || "grade";
  so.innerHTML = [["grade", "sGrade"], ["time", "sTime"], ["size", "sSize"], ["name", "sName"], ["new", "sNew"]].map(([k, l]) => `<option value="${k}">${E(t(l))}</option>`).join("");
  so.value = sv;
}
const remarks = x => x.review ? Object.keys(PTS).filter(k => !x.review.checks[k].ok && !x.review.checks[k].na).length : 0;
function renderPages() {
  const q = $("#q").value.trim().toLowerCase(), tag = $("#tag").value, only = $("#onlyBad").checked, sort = $("#sort").value || "grade";
  const coll = new Intl.Collator(loc());
  let list = [...RES.values()].filter(x => (!q || (x.title + " " + x.slug).toLowerCase().includes(q)) && (!tag || (x.tags || []).includes(tag)) && (!only || !x.ok || remarks(x)));
  const cmp = { grade: (a, b) => (a.review ? a.review.score : -1) - (b.review ? b.review.score : -1) || coll.compare(a.title, b.title), time: (a, b) => b.ms - a.ms, size: (a, b) => b.size - a.size, name: (a, b) => coll.compare(a.title, b.title), new: (a, b) => (b.created || "").localeCompare(a.created || "") }[sort];
  list.sort(cmp);
  $("#rows").innerHTML = list.length ? list.map(x => {
    const g = x.review && x.review.grade, rm = remarks(x);
    const detail = x.review ? `<details><summary>${E(t("details"))}${rm ? ` (${rm})` : ""}</summary><ul class="checks">${Object.keys(PTS).map(k => { const c = x.review.checks[k], extra = !c.ok && t("n")[k] ? " – " + t("n")[k].replace("{n}", c.n).replace("{x}", c.x || "") : ""; return `<li class="${c.ok ? "ok" : c.na ? "na" : "no"}"><span aria-hidden="true">${c.ok ? "✓" : c.na ? "–" : "✗"}</span> ${E(t("c")[k] + extra)} <span class="muted">${c.ok ? PTS[k] : 0}/${PTS[k]}</span></li>`; }).join("")}</ul></details>` : "";
    return `<tr><td><a href="${E(x.url)}">${E(x.title)}</a>${x.slug ? `<span class="muted small slug">${E(x.slug)}</span>` : ""}${detail}</td>
      <td><span class="st ${x.ok ? "ok" : "bad"}">${x.status || "–"}</span>${x.ok ? "" : ` <span class="small bad">${E(t("fail"))}</span>`}</td>
      <td class="num">${nf(x.ms)} ms</td><td class="num x">${x.size ? kb(x.size) : "–"}</td>
      <td>${g ? `<span class="gb g-${g.replace("+", "p")}" title="${x.review.score}/100">${g}</span> <span class="muted small">${x.review.score}</span>` : "–"}</td>
      <td class="x small">${x.slug ? (x.readme == null ? "–" : `<span class="${x.readme ? "ok" : "bad"}">${E(t("readme"))} ${x.readme ? "✓" : "✗"}</span>`) : ""}</td></tr>`;
  }).join("") : `<tr><td colspan="6" class="muted small">${E(RES.size ? t("none") : t("loadingS"))}</td></tr>`;
  $("#shown").textContent = RES.size ? t("shown", { a: nf(list.length), b: nf(RES.size) }) : "";
}
["#q", "#tag", "#sort", "#onlyBad"].forEach(s => $(s).addEventListener(s === "#q" ? "input" : "change", renderPages));
$("#run").addEventListener("click", run);
$("#chkReadme").addEventListener("change", run);

/* ---------- commits ---------- */
let commitsCache = null;
async function loadCommits() {
  const { owner, repo } = repoOf(), key = "site-health:commits";
  const c = KIT.store.get(key, null);
  if (c && Date.now() - c.at < 600e3 && c.repo === owner + "/" + repo) { commitsCache = c.list; renderCommits(); return; }
  try {
    const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?per_page=12`, { headers: { Accept: "application/vnd.github+json" }, referrerPolicy: "no-referrer" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const d = await r.json();
    /* only what is shown: message, date, short id and link (never author names or e-mail addresses) */
    commitsCache = d.map(x => ({ sha: x.sha.slice(0, 7), date: x.commit && x.commit.committer && x.commit.committer.date, msg: ((x.commit && x.commit.message) || "").split("\n")[0].slice(0, 160), url: x.html_url }));
    KIT.store.set(key, { at: Date.now(), repo: owner + "/" + repo, list: commitsCache });
    renderCommits();
  } catch (e) {
    if (c && c.list) { commitsCache = c.list; renderCommits(); return; }
    $("#commits").innerHTML = `<li class="small bad">${E(t("commitsErr", { e: e.message }))}</li>`;
  }
}
function renderCommits() {
  if (!commitsCache) return;
  const { owner, repo } = repoOf();
  $("#commits").innerHTML = commitsCache.map(c => {
    const m = /^(.*?)\s*\(#(\d+)\)\s*$/.exec(c.msg), msg = m ? m[1] : c.msg;
    const pr = m ? ` <a class="tag" href="https://github.com/${E(owner)}/${E(repo)}/pull/${m[2]}" rel="noopener" target="_blank">${E(t("pr", { n: "#" + m[2] }))}</a>` : "";
    return `<li><span class="cm"><a href="${E(c.url)}" rel="noopener" target="_blank">${E(msg)}</a>${pr}</span><span class="muted small"><code>${E(c.sha)}</code> · <time datetime="${E(c.date)}" title="${E(new Date(c.date).toLocaleString(loc()))}">${E(ago(c.date))}</time></span></li>`;
  }).join("");
  renderTiles();
}

KIT.i18n(D, () => { fillTags(); renderAll(); renderCommits(); if (window.A11Y && A11Y.render) A11Y.render(); });
if (window.A11Y && A11Y.init) A11Y.init();
loadCommits();
run();
