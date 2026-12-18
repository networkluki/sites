/* Clauder engine: pure functions, no DOM. Ranking (BM25), calculator, unit conversion,
   query understanding (instant answers) and !shortcuts. Also loads in Node for tests. */
(function (root) {
  "use strict";

  /* ---------- text ---------- */
  const tokenize = s => (String(s || "").toLowerCase().normalize("NFC").match(/[\p{L}\p{N}]+/gu) || []).filter(w => w.length > 1);

  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j), cur = new Array(n + 1);
    for (let i = 1; i <= m; i++) {
      cur[0] = i;
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      [prev, cur] = [cur, prev];
    }
    return prev[n];
  }

  /* ---------- BM25 index over documents {title, desc, text, url} ---------- */
  const FIELDS = [["title", 4], ["desc", 2], ["text", 1]];
  function buildIndex(docs) {
    const df = new Map(), postings = new Map(); let total = 0;
    docs.forEach((d, di) => {
      const tf = new Map(); let len = 0;
      for (const [f, w] of FIELDS) for (const t of tokenize(d[f])) { tf.set(t, (tf.get(t) || 0) + w); len += w; }
      d._len = len || 1; total += d._len;
      for (const [t, c] of tf) { df.set(t, (df.get(t) || 0) + 1); if (!postings.has(t)) postings.set(t, []); postings.get(t).push([di, c]); }
    });
    return { docs, df, postings, N: docs.length, avg: total / Math.max(1, docs.length), terms: [...postings.keys()] };
  }

  /* Expand one query word into index terms: exact, prefix (Swedish compounds and endings), one typo. */
  function expand(idx, t, last) {
    const out = [];
    if (idx.postings.has(t)) out.push([t, 1]);
    for (const term of idx.terms) {
      if (term === t) continue;
      if (t.length >= 3 && term.startsWith(t)) out.push([term, (last ? 0.85 : 0.65) * Math.max(0.45, t.length / term.length)]);
      else if (t.length >= 4 && term.includes(t)) out.push([term, 0.4]); // Swedish compounds: brandväggsSPELet
      else if (t.length >= 5 && Math.abs(term.length - t.length) <= 1 && term[0] === t[0] && lev(term, t) <= 1) out.push([term, 0.5]);
    }
    return out.sort((a, b) => b[1] - a[1] || idx.df.get(b[0]) - idx.df.get(a[0])).slice(0, 24);
  }

  function search(idx, q, k1 = 1.3, b = 0.75) {
    const qt = [...new Set(tokenize(q))];
    if (!qt.length || !idx) return [];
    const scores = new Map(), hit = new Map(), used = new Set();
    qt.forEach((t, qi) => {
      for (const [term, wt] of expand(idx, t, qi === qt.length - 1)) {
        used.add(term);
        const n = idx.df.get(term), idf = Math.log(1 + (idx.N - n + 0.5) / (n + 0.5));
        for (const [di, tf] of idx.postings.get(term)) {
          const L = idx.docs[di]._len, s = idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * L / idx.avg)) * wt;
          scores.set(di, (scores.get(di) || 0) + s);
          if (!hit.has(di)) hit.set(di, new Set()); hit.get(di).add(qi);
        }
      }
    });
    const phrase = qt.length > 1 ? String(q).toLowerCase().replace(/\s+/g, " ").trim() : null;
    const res = [...scores].map(([di, s]) => {
      const d = idx.docs[di];
      let sc = s * (hit.get(di).size / qt.length) ** 2;
      if (phrase && (String(d.title) + " " + d.desc + " " + d.text).toLowerCase().includes(phrase)) sc *= 2; // exact phrase
      return { doc: d, score: sc, all: hit.get(di).size === qt.length };
    });
    res.sort((x, y) => y.score - x.score);
    res.terms = [...used];
    return res;
  }

  /* "Did you mean": replace words the index does not know with the closest known word. */
  function suggest(idx, q) {
    if (!idx) return null;
    let changed = false;
    const out = String(q).split(/(\s+)/).map(w => {
      const t = w.toLowerCase();
      if (!/[\p{L}]{4,}/u.test(t) || idx.postings.has(t)) return w;
      let best = null, bd = 3;
      for (const term of idx.terms) {
        if (Math.abs(term.length - t.length) > 2 || term[0] !== t[0]) continue;
        const d = lev(term, t);
        if (d < bd || (d === bd && best && idx.df.get(term) > idx.df.get(best))) { bd = d; best = term; }
      }
      if (best && bd <= (t.length > 6 ? 2 : 1)) { changed = true; return best; }
      return w;
    }).join("");
    return changed ? out : null;
  }

  /* Short text around the first match */
  function snippet(text, terms, len = 190) {
    text = String(text || "").replace(/\s+/g, " ").trim();
    const low = text.toLowerCase();
    let at = -1;
    for (const t of terms) { const i = low.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; }
    if (at < 0) return text.slice(0, len) + (text.length > len ? " …" : "");
    let s = Math.max(0, at - 60); while (s > 0 && text[s] !== " ") s--;
    const piece = text.slice(s, s + len);
    return (s > 0 ? "… " : "") + piece.trim() + (s + len < text.length ? " …" : "");
  }

  /* ---------- calculator (recursive descent, no eval) ---------- */
  const FN = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, log: Math.log10, ln: Math.log, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, exp: Math.exp, cbrt: Math.cbrt };
  function calc(src) {
    let s = String(src).toLowerCase().trim().replace(/[×x](?=\s*[\d(])/g, "*").replace(/÷/g, "/").replace(/π/g, "pi").replace(/√/g, "sqrt").replace(/\s+/g, "").replace(/=$/, "").replace(/(\d),(\d)/g, "$1.$2");
    if (!s || s.length > 120 || !/^[0-9.+\-*/^()%!a-z]+$/.test(s)) return null;
    if (!/\d|pi/.test(s) || !/[+\-*/^%!]|sqrt|sin|cos|tan|log|ln|abs|round|floor|ceil|exp|cbrt|pi/.test(s)) return null;
    if (/\d\s+\d/.test(String(src))) return null; // "070 123 45 67"
    if (/^\d+(-\d+){2,}$/.test(s) || /^-?\d+(\.\d+)?$/.test(s)) return null; // dates, phone numbers, plain numbers
    let i = 0;
    const peek = () => s[i];
    const fail = () => { throw new Error("x"); };
    function num() { const m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/); if (!m) fail(); i += m[0].length; return parseFloat(m[0]); }
    function primary() {
      if (peek() === "(") { i++; const v = expr(); if (peek() !== ")") fail(); i++; return v; }
      const m = s.slice(i).match(/^[a-z]+/);
      if (m) {
        const w = m[0]; i += w.length;
        if (w === "pi") return Math.PI;
        if (w === "e") return Math.E;
        if (!FN[w]) fail();
        if (peek() === "(") { i++; const v = expr(); if (peek() !== ")") fail(); i++; return FN[w](v); }
        return FN[w](power());
      }
      return num();
    }
    function postfix() {
      let v = primary();
      while (peek() === "!" || peek() === "%") {
        if (peek() === "!") { if (v < 0 || v > 170 || !Number.isInteger(v)) fail(); let r = 1; for (let k = 2; k <= v; k++) r *= k; v = r; }
        else v /= 100;
        i++;
      }
      return v;
    }
    function power() { const base = postfix(); if (peek() === "^") { i++; return Math.pow(base, unary()); } return base; }
    function unary() { if (peek() === "-") { i++; return -unary(); } if (peek() === "+") { i++; return unary(); } return power(); }
    function term() {
      let v = unary();
      for (;;) {
        const c = peek();
        if (c === "*") { i++; v *= unary(); }
        else if (c === "/") { i++; v /= unary(); }
        else if (c && (c === "(" || /[a-z]/.test(c)) && /[)\d!%]/.test(s[i - 1])) v *= unary(); // 2(3+4), 2pi
        else return v;
      }
    }
    function expr() { let v = term(); for (;;) { const c = peek(); if (c === "+") { i++; v += term(); } else if (c === "-") { i++; v -= term(); } else return v; } }
    try { const v = expr(); return i === s.length && Number.isFinite(v) ? v : null; } catch (e) { return null; }
  }
  const tidy = v => Math.abs(v) < 1e-12 ? 0 : parseFloat(v.toPrecision(12));

  /* ---------- units ---------- */
  const U = {};
  const unit = (kind, names, f, label) => names.split("|").forEach(n => { U[n] = { kind, f, label: label || names.split("|")[0] }; });
  unit("len", "m|meter|meters|metre|metres", 1, "m"); unit("len", "km|kilometer|kilometers|kilometre|kilometres", 1000, "km");
  unit("len", "cm|centimeter|centimeters", 0.01, "cm"); unit("len", "mm|millimeter|millimeters", 0.001, "mm");
  unit("len", "mi|mile|miles", 1609.344, "mi"); unit("len", "mil", 10000, "mil"); unit("len", "in|inch|inches|tum", 0.0254, "in");
  unit("len", "ft|foot|feet|fot", 0.3048, "ft"); unit("len", "yd|yard|yards", 0.9144, "yd"); unit("len", "nmi|sjömil", 1852, "nmi");
  unit("mass", "kg|kilo|kilogram|kilograms", 1, "kg"); unit("mass", "g|gram|grams", 0.001, "g"); unit("mass", "mg", 1e-6, "mg");
  unit("mass", "t|ton|tonne|tonnes", 1000, "t"); unit("mass", "lb|lbs|pound|pounds|pund", 0.45359237, "lb");
  unit("mass", "oz|ounce|ounces|uns", 0.028349523125, "oz"); unit("mass", "st|stone", 6.35029318, "st");
  unit("vol", "l|liter|litre|liters|litres", 1, "l"); unit("vol", "dl", 0.1, "dl"); unit("vol", "cl", 0.01, "cl"); unit("vol", "ml", 0.001, "ml");
  unit("vol", "gal|gallon|gallons", 3.785411784, "gal"); unit("vol", "cup|cups|kopp|koppar", 0.2365882365, "cup");
  unit("vol", "msk|tbsp", 0.015, "msk"); unit("vol", "tsk|tsp", 0.005, "tsk"); unit("vol", "krm", 0.001, "krm");
  unit("vol", "floz", 0.0295735295625, "fl oz"); unit("vol", "pint|pints", 0.473176473, "pint"); unit("vol", "m3|m³", 1000, "m³");
  unit("speed", "m/s|mps", 1, "m/s"); unit("speed", "km/h|kmh|kph|km/t", 1 / 3.6, "km/h"); unit("speed", "mph", 0.44704, "mph");
  unit("speed", "knop|knot|knots|kn", 1852 / 3600, "knop");
  unit("data", "b|byte|bytes", 1, "B"); unit("data", "kb", 1e3, "kB"); unit("data", "mb", 1e6, "MB"); unit("data", "gb", 1e9, "GB");
  unit("data", "tb", 1e12, "TB"); unit("data", "kib", 1024, "KiB"); unit("data", "mib", 1048576, "MiB"); unit("data", "gib", 1073741824, "GiB");
  unit("data", "bit|bits", 0.125, "bit");
  unit("time", "s|sek|sec|second|seconds|sekund|sekunder", 1, "s"); unit("time", "ms", 0.001, "ms");
  unit("time", "min|minute|minutes|minut|minuter", 60, "min"); unit("time", "h|hr|hour|hours|timme|timmar|tim", 3600, "h");
  unit("time", "d|day|days|dag|dagar|dygn", 86400, "dygn"); unit("time", "week|weeks|vecka|veckor", 604800, "veckor");
  unit("time", "year|years|år", 31557600, "år");
  unit("area", "m2|m²|kvm", 1, "m²"); unit("area", "km2|km²", 1e6, "km²"); unit("area", "ha|hektar|hectare|hectares", 1e4, "ha");
  unit("area", "acre|acres", 4046.8564224, "acre"); unit("area", "ft2|ft²", 0.09290304, "ft²"); unit("area", "cm2|cm²", 1e-4, "cm²");
  unit("energy", "j|joule", 1, "J"); unit("energy", "kj", 1000, "kJ"); unit("energy", "kcal", 4184, "kcal"); unit("energy", "wh", 3600, "Wh"); unit("energy", "kwh", 3.6e6, "kWh");
  ["c|°c|celsius", "f|°f|fahrenheit", "k|kelvin"].forEach((n, i) => unit("temp", n, i, ["°C", "°F", "K"][i]));

  const CUR = "USD EUR SEK NOK DKK GBP JPY CHF CAD AUD PLN CZK HUF ISK CNY INR BRL MXN TRY KRW NZD SGD HKD ZAR THB ILS PHP MYR IDR RON BGN".split(" ");
  const CUR_ALIAS = { kr: "SEK", kronor: "SEK", krona: "SEK", "$": "USD", dollar: "USD", dollars: "USD", dollar_us: "USD", "€": "EUR", euro: "EUR", euros: "EUR", "£": "GBP", yen: "JPY", "¥": "JPY", franc: "CHF" };
  const curOf = w => { const u = w.toUpperCase(); return CUR.includes(u) ? u : CUR_ALIAS[w] || null; };

  function toBase(v, u) { if (u.kind !== "temp") return v * u.f; return u.f === 0 ? v : u.f === 1 ? (v - 32) * 5 / 9 : v - 273.15; }
  function fromBase(v, u) { if (u.kind !== "temp") return v / u.f; return u.f === 0 ? v : u.f === 1 ? v * 9 / 5 + 32 : v + 273.15; }

  function parseConvert(q) {
    const m = String(q).toLowerCase().trim().match(/^(-?\d+(?:[.,]\d+)?(?:e-?\d+)?)\s*([^\s\d][^\s]*)\s+(?:i|till|to|in|into|=|->|→|som|as)\s+([^\s]+?)\??$/);
    if (!m) return null;
    const n = parseFloat(m[1].replace(",", ".")), a = m[2], b = m[3];
    const ca = curOf(a), cb = curOf(b);
    if ((ca || a === "pund" || a === "pound" || a === "pounds") && (cb || b === "pund" || b === "pound" || b === "pounds") && (ca || cb)) {
      const from = ca || "GBP", to = cb || "GBP";
      if (from !== to) return { type: "currency", n, from, to };
    }
    const ua = U[a], ub = U[b];
    if (!ua || !ub || ua.kind !== ub.kind) return null;
    return { type: "convert", n, from: ua.label, to: ub.label, kind: ua.kind, value: tidy(fromBase(toBase(n, ua), ub)) };
  }

  /* ---------- !shortcuts ---------- */
  const BANGS = {
    w: ["Wikipedia", (q, l) => `https://${l}.wikipedia.org/w/index.php?search=${q}`],
    gh: ["GitHub", q => `https://github.com/search?q=${q}`],
    so: ["Stack Overflow", q => `https://stackoverflow.com/search?q=${q}`],
    osm: ["OpenStreetMap", q => `https://www.openstreetmap.org/search?query=${q}`],
    yt: ["YouTube", q => `https://www.youtube.com/results?search_query=${q}`],
    ddg: ["DuckDuckGo", q => `https://duckduckgo.com/?q=${q}`],
    mdn: ["MDN", q => `https://developer.mozilla.org/search?q=${q}`],
    ol: ["Open Library", q => `https://openlibrary.org/search?q=${q}`],
    wt: ["Wiktionary", (q, l) => `https://${l}.wiktionary.org/w/index.php?search=${q}`],
    npm: ["npm", q => `https://www.npmjs.com/search?q=${q}`]
  };
  function parseBang(q, lang = "sv") {
    const m = String(q).trim().match(/^!(\w+)\s*(.*)$/) || String(q).trim().match(/^(.*?)\s*!(\w+)$/);
    if (!m) return null;
    const [key, rest] = m[0].trim().startsWith("!") ? [m[1], m[2]] : [m[2], m[1]];
    const b = BANGS[key.toLowerCase()];
    if (!b) return null;
    return { name: b[0], url: b[1](encodeURIComponent(rest.trim()), lang === "en" ? "en" : "sv"), query: rest.trim() };
  }

  /* ---------- query understanding ---------- */
  function nextDate(month, day, now) {
    let d = new Date(now.getFullYear(), month - 1, day);
    if (d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d = new Date(now.getFullYear() + 1, month - 1, day);
    return d;
  }
  function midsummerEve(year) { for (let d = 19; d <= 25; d++) { const x = new Date(year, 5, d); if (x.getDay() === 5) return x; } return null; }
  function target(name, now) {
    const n = name.toLowerCase().replace(/[?.!]/g, "").trim();
    if (/^(jul|julafton|christmas eve)$/.test(n)) return { label: n, date: nextDate(12, 24, now) };
    if (/^(juldagen|christmas|christmas day)$/.test(n)) return { label: n, date: nextDate(12, 25, now) };
    if (/^(nyår|nyårsdagen|new year|new years|new year's day)$/.test(n)) return { label: n, date: nextDate(1, 1, now) };
    if (/^(nyårsafton|new year's eve)$/.test(n)) return { label: n, date: nextDate(12, 31, now) };
    if (/^halloween$/.test(n)) return { label: n, date: nextDate(10, 31, now) };
    if (/^(midsommar|midsommarafton|midsummer)$/.test(n)) {
      let d = midsummerEve(now.getFullYear());
      if (d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d = midsummerEve(now.getFullYear() + 1);
      return { label: n, date: d };
    }
    const iso = n.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return { label: n, date: new Date(+iso[1], iso[2] - 1, +iso[3]) };
    return null;
  }

  function intent(q, now = new Date()) {
    const s = String(q).trim(), l = s.toLowerCase();
    let m;
    if (!s) return null;
    if ((m = l.match(/^(?:väder(?:et)?|vädret|weather)(?:\s+(?:i|in|för|for|på|at))?\s+(.+)$/)) || (m = l.match(/^(.+?)\s+(?:väder|weather)$/)))
      return { type: "weather", place: m[1].trim() };
    if ((m = l.match(/^(?:vad är klockan|vad är tiden|what time is it|tid|klockan|time)\s+(?:i|in)\s+(.+?)\??$/)) || (m = l.match(/^(?:tid|time)\s+([\p{L} .'-]{2,40})$/u)))
      if (m[1].trim().split(/\s+/).length <= 3) return { type: "time", place: m[1].trim() };
    if ((m = l.match(/^(?:define|definition of|definition|definiera|betydelse|vad betyder|what does)\s+(.+?)(?:\s+mean)?\??$/)))
      return { type: "define", word: m[1].replace(/^["“”']|["“”']$/g, "").trim() };
    if (/^(singla slant|krona eller klave|flip a coin|coin flip|heads or tails)$/.test(l)) return { type: "coin" };
    if ((m = l.match(/^(?:kasta|rulla|roll)\s+(?:en\s+|a\s+)?(?:tärning|die|dice)$/))) return { type: "dice", n: 1, sides: 6 };
    if ((m = l.match(/^(\d{0,2})d(\d{1,3})$/)) && +m[2] >= 2) return { type: "dice", n: Math.min(20, +m[1] || 1), sides: +m[2] };
    if ((m = l.match(/^(?:slumpa|slumptal|random(?: number)?)\s*(?:mellan|between|från|from)?\s*(-?\d+)\s*(?:-|–|och|and|to|till)\s*(-?\d+)$/)))
      return { type: "random", a: Math.min(+m[1], +m[2]), b: Math.max(+m[1], +m[2]) };
    if (/^(lösenord|generera lösenord|starkt lösenord|password|generate password|strong password|password generator)$/.test(l)) return { type: "password" };
    if (/^(uuid|guid|generate uuid)$/.test(l)) return { type: "uuid" };
    if ((m = l.match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/)) && (l.startsWith("#") || /[a-f]/.test(m[1]))) {
      let h = m[1]; if (h.length === 3) h = h.split("").map(c => c + c).join("");
      return { type: "color", hex: "#" + h };
    }
    if ((m = l.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/)) && [m[1], m[2], m[3]].every(x => +x <= 255))
      return { type: "color", hex: "#" + [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, "0")).join("") };
    if ((m = l.match(/^(?:dagar till|hur länge till|hur många dagar till|days until|days till|days to|how long until)\s+(.+?)\??$/))) {
      const t = target(m[1], now);
      if (t) return { type: "countdown", label: m[1].trim(), date: t.date, days: Math.round((new Date(t.date.getFullYear(), t.date.getMonth(), t.date.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5) };
    }
    const conv = parseConvert(s);
    if (conv) return conv;
    const v = calc(s);
    if (v !== null) return { type: "calc", expr: s.replace(/=$/, "").trim(), value: tidy(v) };
    return null;
  }

  function hexInfo(hex) {
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
    let h = 0; const L = (mx + mn) / 2, S = d === 0 ? 0 : d / (1 - Math.abs(2 * L - 1));
    if (d) h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h = Math.round(h * 60 + 360) % 360;
    const lum = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const Y = 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b);
    return { r, g, b, h, s: Math.round(S * 100), l: Math.round(L * 100), text: Y > 0.4 ? "#000" : "#fff" };
  }

  const api = { tokenize, lev, buildIndex, search, suggest, snippet, calc, tidy, parseConvert, parseBang, intent, hexInfo, BANGS, UNITS: U, CUR };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.CL = api;
})(typeof self !== "undefined" ? self : this);
