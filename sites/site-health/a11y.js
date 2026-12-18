/* Sajtens hälsopanel, del 2: accessibility and load-time check. Each page is loaded in a hidden same-origin iframe and
   inspected after load: WCAG text contrast, images without alt, unnamed buttons/links, unlabelled form fields, headings,
   lang, zoom blocking, duplicate ids, positive tabindex, plus load time and size from the Navigation/Resource Timing API.
   Loaded before script.js; registers its texts in window.A11Y and exposes window.A11Y.init(). */
"use strict";
window.A11Y = {
  sv: { aH: "Tillgänglighet och laddtid", aLead: "Öppnar varje sida i en osynlig ram och kontrollerar det som ofta stänger ute personer med nedsatt syn eller som använder skärmläsare eller tangentbord. Laddtiden mäts samtidigt. Det tar några minuter.",
    aRun: "Kör tillgänglighetskollen", aStop: "Stoppa", aProg: "Kontrollerar {n} av {m} …", aDone: "Klart: {m} sidor på {s} s.",
    aT: { score: "Snittbetyg", contrast: "Kontrastfel", alt: "Bilder utan alt", name: "Knappar och länkar utan namn", label: "Fält utan etikett", load: "Snittladdtid" },
    aFixH: "Vanligaste problemen", aFix: { contrast: "{n} sidor har text med för låg kontrast mot bakgrunden", alt: "{n} sidor har bilder utan alt-text", name: "{n} sidor har knappar eller länkar utan namn för skärmläsare", label: "{n} sidor har formulärfält utan etikett", h1: "{n} sidor saknar en (enda) huvudrubrik h1", skip: "{n} sidor hoppar över rubriknivåer", lang: "{n} sidor saknar språk (lang)", zoom: "{n} sidor hindrar zoom", dup: "{n} sidor har dubbla id:n", tab: "{n} sidor använder tabindex större än 0" }, aNone: "Inga problem hittades.",
    aTh: ["Sida", "Betyg", "Kontrast", "Alt", "Namn", "Etikett", "Rubriker", "Laddtid", "Storlek"], aDet: "Exempel", aOk: "ok",
    aEx: { contrast: "”{t}” har kontrast {r}:1 (behöver {n}:1)", alt: "Bild: {s}", name: "{e} utan namn: {s}", label: "Fält utan etikett: {s}", h1: "Antal h1: {n}", skip: "Rubriken {a} följs av {b}", lang: "html saknar lang", zoom: "viewport: {v}", dup: "Dubbla id: {s}", tab: "tabindex {n} på {s}" },
    aHow: "Kontrasten följer WCAG 2.2 (4,5:1 för vanlig text, 3:1 för stor text) och kontrolleras för upp till 400 textstycken per sida, med bakgrunden räknad genom de lager som ligger under. Text på bilder och övertoningar hoppas över. Laddtiden mäts från att ramen börjar ladda tills sidan är klar, och kan bli kortare andra gången tack vare cachen." },
  en: { aH: "Accessibility and load time", aLead: "Opens every page in a hidden frame and checks what often shuts out people with low vision or who use a screen reader or keyboard. The load time is measured at the same time. It takes a few minutes.",
    aRun: "Run the accessibility check", aStop: "Stop", aProg: "Checking {n} of {m} …", aDone: "Done: {m} pages in {s} s.",
    aT: { score: "Average grade", contrast: "Contrast errors", alt: "Images without alt", name: "Buttons and links without a name", label: "Fields without a label", load: "Average load time" },
    aFixH: "Most common problems", aFix: { contrast: "{n} pages have text with too little contrast against the background", alt: "{n} pages have images without alt text", name: "{n} pages have buttons or links without a name for screen readers", label: "{n} pages have form fields without a label", h1: "{n} pages lack a (single) main heading h1", skip: "{n} pages skip heading levels", lang: "{n} pages lack a language (lang)", zoom: "{n} pages block zooming", dup: "{n} pages have duplicate ids", tab: "{n} pages use tabindex greater than 0" }, aNone: "No problems found.",
    aTh: ["Page", "Grade", "Contrast", "Alt", "Name", "Label", "Headings", "Load time", "Size"], aDet: "Examples", aOk: "ok",
    aEx: { contrast: "“{t}” has contrast {r}:1 (needs {n}:1)", alt: "Image: {s}", name: "{e} without a name: {s}", label: "Field without a label: {s}", h1: "Number of h1: {n}", skip: "Heading {a} is followed by {b}", lang: "html has no lang", zoom: "viewport: {v}", dup: "Duplicate id: {s}", tab: "tabindex {n} on {s}" },
    aHow: "Contrast follows WCAG 2.2 (4.5:1 for normal text, 3:1 for large text) and is checked for up to 400 pieces of text per page, with the background worked out through the layers underneath. Text on images and gradients is skipped. Load time is measured from when the frame starts loading until the page is done, and may be shorter the second time thanks to the cache." }
};
(function () {
  const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const parse = c => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const blend = (fg, bg) => { const a = fg[3]; return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1]; };
  const short = el => { const id = el.id ? "#" + el.id : "", cls = el.classList && el.classList.length ? "." + [...el.classList].slice(0, 2).join(".") : ""; return el.tagName.toLowerCase() + id + cls; };
  function background(el, win) {
    const layers = [], r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = win.getComputedStyle(n);
      if (n !== el && n !== n.ownerDocument.body && n !== n.ownerDocument.documentElement) {
        const b = n.getBoundingClientRect(); // a layer only counts if it is really under the text (absolutely placed labels sit outside their parent)
        if ((cx < b.left || cx > b.right || cy < b.top || cy > b.bottom) && !/hidden|auto|scroll|clip/.test(cs.overflowX + cs.overflowY)) continue; // scrolled content still sits on its scroll box
      }
      if (cs.backgroundImage && cs.backgroundImage !== "none") return null; // image or gradient: cannot tell
      const c = parse(cs.backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
    }
    let bg = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) bg = blend(layers[i], bg);
    return bg;
  }
  function accName(el, doc) {
    const a = el.getAttribute("aria-label"); if (a && a.trim()) return true;
    const lb = el.getAttribute("aria-labelledby"); if (lb && lb.split(/\s+/).some(id => { const r = doc.getElementById(id); return r && r.textContent.trim(); })) return true;
    if ((el.textContent || "").trim()) return true;
    if (el.getAttribute("title")) return true;
    if (el.querySelector("img[alt]:not([alt=''])")) return true;
    if (el.querySelector("svg title")) return true;
    if (el.tagName === "INPUT" && (el.value || "").trim()) return true;
    return false;
  }
  function inspect(doc, win) {
    const r = { contrast: [], alt: [], name: [], label: [], h1: 0, skip: [], lang: !!doc.documentElement.getAttribute("lang"), zoom: null, dup: [], tab: [] };
    const vis = el => { const cs = win.getComputedStyle(el); return cs.display !== "none" && cs.visibility !== "hidden" && el.getClientRects().length > 0; };
    // contrast
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.trim().length > 1 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    let seen = 0; const done = new Set();
    while (walker.nextNode() && seen < 400) {
      const el = walker.currentNode.parentElement; if (!el || done.has(el) || /^(SCRIPT|STYLE|NOSCRIPT|OPTION|TEXTAREA|CANVAS|SVG)$/i.test(el.tagName) || el.closest("svg,[aria-hidden=true]")) continue;
      done.add(el); if (!vis(el)) continue;
      if (el.closest("[data-a11y-demo]")) continue; // colour samples that show the visitor's own palette on purpose
      if (!/[\p{L}\p{N}]/u.test(walker.currentNode.nodeValue)) continue; // emoji and symbols carry their own colours
      const er = el.getBoundingClientRect(); if (er.width <= 2 || er.height <= 2) continue; // visually hidden screen-reader text
      const cs = win.getComputedStyle(el); if (parseFloat(cs.opacity) === 0) continue;
      const fg = parse(cs.color); if (!fg) continue;
      const bg = background(el, win); if (!bg) continue;
      seen++;
      const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700, large = size >= 24 || (bold && size >= 18.66), need = large ? 3 : 4.5;
      const cr = ratio(blend(fg, bg), bg);
      if (cr < need - 0.05) r.contrast.push({ t: walker.currentNode.nodeValue.trim().slice(0, 40), r: cr.toFixed(2), n: need });
    }
    doc.querySelectorAll("img").forEach(i => { if (!i.hasAttribute("alt") && vis(i)) r.alt.push(short(i) + " " + (i.getAttribute("src") || "").split("/").pop().slice(0, 30)); });
    doc.querySelectorAll("button, a[href], [role=button], [role=tab], [role=link]").forEach(el => { if (vis(el) && !accName(el, doc)) r.name.push({ e: el.tagName === "A" ? "a" : "button", s: short(el) }); });
    doc.querySelectorAll("input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]), select, textarea").forEach(el => {
      if (el.closest("[hidden]")) return; // hidden on purpose (a styled button opens it), so not in the accessibility tree
      if (!vis(el) && !(el.type === "file" || el.type === "checkbox" || el.type === "radio")) return;
      const ok = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.closest("label") || (el.id && doc.querySelector(`label[for="${win.CSS.escape(el.id)}"]`)) || el.getAttribute("title");
      if (!ok) r.label.push(short(el));
    });
    const hs = [...doc.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(vis); r.h1 = hs.filter(h => h.tagName === "H1").length;
    for (let i = 1; i < hs.length; i++) { const a = +hs[i - 1].tagName[1], b = +hs[i].tagName[1]; if (b > a + 1) r.skip.push({ a: "h" + a, b: "h" + b }); }
    const vp = doc.querySelector("meta[name=viewport]"), v = vp ? vp.getAttribute("content") || "" : "";
    if (/user-scalable\s*=\s*(no|0)/i.test(v) || (/maximum-scale\s*=\s*([\d.]+)/i.exec(v) || [])[1] < 2) r.zoom = v;
    const ids = {}; doc.querySelectorAll("[id]").forEach(el => { ids[el.id] = (ids[el.id] || 0) + 1; }); r.dup = Object.keys(ids).filter(k => ids[k] > 1).slice(0, 5);
    doc.querySelectorAll("[tabindex]").forEach(el => { const n = +el.getAttribute("tabindex"); if (n > 0) r.tab.push({ n, s: short(el) }); });
    // timing
    const nav = win.performance.getEntriesByType("navigation")[0], res = win.performance.getEntriesByType("resource");
    r.ms = nav ? Math.round(nav.loadEventEnd || nav.duration) : null;
    r.bytes = (nav ? nav.decodedBodySize || 0 : 0) + res.reduce((a, e) => a + (e.decodedBodySize || 0), 0);
    r.requests = 1 + res.length;
    let s = 100;
    s -= Math.min(30, r.contrast.length * 3); s -= Math.min(20, r.alt.length * 10); s -= Math.min(20, r.name.length * 5); s -= Math.min(15, r.label.length * 5);
    s -= r.h1 === 1 ? 0 : r.h1 === 0 ? 10 : 5; s -= Math.min(10, r.skip.length * 5); s -= r.lang ? 0 : 10; s -= r.zoom ? 10 : 0; s -= Math.min(10, r.dup.length * 5); s -= Math.min(10, r.tab.length * 5);
    r.score = Math.max(0, s);
    return r;
  }
  function check(url) {
    return new Promise(resolve => {
      const f = document.createElement("iframe");
      f.setAttribute("aria-hidden", "true"); f.tabIndex = -1; f.title = "";
      f.style.cssText = "position:fixed;left:-20000px;top:0;width:1280px;height:800px;border:0;visibility:hidden";
      let doneFlag = false;
      const finish = out => { if (doneFlag) return; doneFlag = true; clearTimeout(timer); try { f.remove(); } catch (e) {} resolve(out); };
      const timer = setTimeout(() => finish({ error: "timeout" }), 25000);
      f.addEventListener("load", () => setTimeout(() => { try { finish(inspect(f.contentDocument, f.contentWindow)); } catch (e) { finish({ error: e.message }); } }, 1200));
      f.src = url; document.body.appendChild(f);
    });
  }
  let running = false, stopFlag = false, results = new Map(), T = null;
  const $ = s => document.querySelector(s), E = KIT.esc;
  const tt = (k, v) => { let s = T[k]; if (v) s = String(s).replace(/\{(\w)\}/g, (_, x) => v[x] ?? ""); return s; };
  const gradeOf = s => s >= 95 ? "A+" : s >= 80 ? "A" : s >= 65 ? "B" : s >= 50 ? "C" : s >= 35 ? "D" : "F";
  const nf = (n, d = 0) => new Intl.NumberFormat(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: d }).format(n);
  function render() {
    T = window.A11Y[KIT.lang] || window.A11Y.sv;
    $("#aH").textContent = T.aH; $("#aLead").textContent = T.aLead; $("#aHow").textContent = T.aHow; $("#aFixH").textContent = T.aFixH;
    $("#aRun").textContent = running ? T.aStop : T.aRun;
    const rs = [...results.values()].filter(r => !r.res.error);
    if (!rs.length) { $("#aTiles").innerHTML = ""; $("#aFixes").innerHTML = ""; $("#aRows").innerHTML = ""; $("#aHead").innerHTML = ""; return; }
    const avg = rs.reduce((a, r) => a + r.res.score, 0) / rs.length, msL = rs.filter(r => r.res.ms), A = T.aT;
    $("#aTiles").innerHTML = [[A.score, `${gradeOf(avg)} (${nf(avg)})`], [A.contrast, nf(rs.reduce((a, r) => a + r.res.contrast.length, 0))], [A.alt, nf(rs.reduce((a, r) => a + r.res.alt.length, 0))], [A.name, nf(rs.reduce((a, r) => a + r.res.name.length, 0))], [A.label, nf(rs.reduce((a, r) => a + r.res.label.length, 0))], [A.load, msL.length ? nf(msL.reduce((a, r) => a + r.res.ms, 0) / msL.length) + " ms" : "–"]]
      .map(([k, v]) => `<div class="tile"><span class="muted small">${E(k)}</span><b>${E(v)}</b></div>`).join("");
    const cnt = k => rs.filter(r => k === "h1" ? r.res.h1 !== 1 : k === "lang" ? !r.res.lang : k === "zoom" ? !!r.res.zoom : r.res[k].length).length;
    const fixes = Object.keys(T.aFix).map(k => [k, cnt(k)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    $("#aFixes").innerHTML = fixes.length ? fixes.map(([k, n]) => `<li>${E(tt("aFix", null)[k].replace("{n}", nf(n)))}</li>`).join("") : `<li>${E(T.aNone)}</li>`;
    $("#aHead").innerHTML = `<tr>${T.aTh.map((h, i) => `<th scope="col"${i > 1 ? ' class="num"' : ""}>${E(h)}</th>`).join("")}</tr>`;
    const ex = T.aEx, list = [...results.values()].sort((a, b) => (a.res.score ?? -1) - (b.res.score ?? -1));
    $("#aRows").innerHTML = list.map(({ title, url, res: r }) => {
      if (r.error) return `<tr><td><a href="${E(url)}">${E(title)}</a></td><td colspan="8" class="bad small">${E(r.error)}</td></tr>`;
      const g = gradeOf(r.score), items = [];
      r.contrast.slice(0, 4).forEach(c => items.push(ex.contrast.replace("{t}", c.t).replace("{r}", c.r).replace("{n}", c.n)));
      r.alt.slice(0, 3).forEach(s => items.push(ex.alt.replace("{s}", s))); r.name.slice(0, 3).forEach(o => items.push(ex.name.replace("{e}", o.e).replace("{s}", o.s))); r.label.slice(0, 3).forEach(s => items.push(ex.label.replace("{s}", s)));
      if (r.h1 !== 1) items.push(ex.h1.replace("{n}", r.h1)); r.skip.slice(0, 2).forEach(o => items.push(ex.skip.replace("{a}", o.a).replace("{b}", o.b))); if (!r.lang) items.push(ex.lang); if (r.zoom) items.push(ex.zoom.replace("{v}", r.zoom));
      r.dup.slice(0, 3).forEach(s => items.push(ex.dup.replace("{s}", s))); r.tab.slice(0, 2).forEach(o => items.push(ex.tab.replace("{n}", o.n).replace("{s}", o.s)));
      const cell = n => n ? `<span class="bad">${n}</span>` : `<span class="ok">0</span>`;
      return `<tr><td><a href="${E(url)}">${E(title)}</a>${items.length ? `<details><summary>${E(T.aDet)} (${items.length})</summary><ul class="checks">${items.map(i => `<li>${E(i)}</li>`).join("")}</ul></details>` : ""}</td>
        <td><span class="gb g-${g.replace("+", "p")}">${g}</span> <span class="muted small">${r.score}</span></td><td class="num">${cell(r.contrast.length)}</td><td class="num">${cell(r.alt.length)}</td><td class="num">${cell(r.name.length)}</td><td class="num">${cell(r.label.length)}</td>
        <td class="num">${r.h1 === 1 && !r.skip.length ? `<span class="ok">${E(T.aOk)}</span>` : `<span class="bad">${r.h1 !== 1 ? "h1×" + r.h1 : ""}${r.skip.length ? " ↷" + r.skip.length : ""}</span>`}</td>
        <td class="num">${r.ms != null ? nf(r.ms) + " ms" : "–"}</td><td class="num">${nf(r.bytes / 1024)} kB</td></tr>`;
    }).join("");
  }
  async function run() {
    if (running) { stopFlag = true; return; }
    running = true; stopFlag = false; results = new Map(); render();
    let sites = []; try { const m = await (await fetch("../manifest.json", { cache: "no-cache" })).json(); if (Array.isArray(m && m.sites)) sites = m.sites; } catch (e) {}
    const list = [{ slug: "", title: KIT.lang === "sv" ? "Startsidan" : "Home page", url: "../../" }, ...sites.filter(s => s && s.slug).map(s => ({ slug: s.slug, title: s.title, url: `../${s.slug}/` }))];
    const t0 = performance.now(); let i = 0, n = 0;
    await Promise.all(Array.from({ length: 3 }, async () => {
      while (i < list.length && !stopFlag) { const s = list[i++]; const res = await check(s.url); results.set(s.slug, { ...s, res }); n++; $("#aProg").textContent = tt("aProg", { n, m: list.length }); if (n % 6 === 0) render(); }
    }));
    running = false; $("#aProg").textContent = tt("aDone", { m: n, s: nf((performance.now() - t0) / 1000, 1) }); render();
  }
  window.A11Y.init = () => { $("#aRun").addEventListener("click", run); render(); };
  window.A11Y.render = render;
  window.A11Y.inspect = inspect; // exposed for testing
})();
