/* Regex inifrån: a small regex parser (JS syntax subset), a plain-language explanation, a Thompson NFA drawn as SVG,
   a traced backtracking matcher for step-by-step viewing and step counting (ReDoS), and the browser's own RegExp
   in a worker with a timeout for the real matches. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Regex inifrån", h: "Regex inifrån", back: "← Alla sidor", h1: "Regex inifrån",
    lead: "Reguljära uttryck hittar mönster i text, men de är svåra att läsa. Skriv ett uttryck så förklarar sidan det bit för bit, ritar det som en automat och låter dig följa hur datorn letar, ett steg i taget.",
    patL: "Reguljärt uttryck", flagsL: "Flaggor", txtL: "Text att söka i", exL: "Exempel:", exMail: "E-postadress", exPnr: "Personnummer", exDate: "Datum", exAlt: "Antingen eller", exRedos: "⚠️ Farligt mönster",
    mH: "Träffar", xH: "Vad uttrycket betyder", nH: "Som en automat", sH: "Steg för steg", rH: "När regex låser en server",
    nLead: "Uttrycket byggt som en automat (Thompsons konstruktion). Cirklarna är tillstånd och pilarna övergångar. Streckade pilar (ε) kan tas utan att läsa något tecken. Den dubbla cirkeln betyder att mönstret har matchat.",
    sLead: "Så letar en backtracking-motor, som den i de flesta programspråk: den provar en väg, och om det inte går backar den och provar nästa.",
    sPrevA: "Föregående steg", sNextA: "Nästa steg", sPosA: "Steg", sPlay: "▶ Spela", sStop: "⏸ Stoppa", sPat: "Mönstret", sText: "Texten",
    r1: "Vissa uttryck tar exponentiellt lång tid när de inte hittar någon träff, eftersom motorn provar alla sätt att dela upp texten. Det kallas ReDoS (Regular expression Denial of Service). Den som kan skicka in text kan få en server att räkna i minuter eller år.",
    r2: "Skydda dig genom att undvika nästlade upprepningar som (a+)+ och (a|a)*, använda en regexmotor utan backtracking (till exempel RE2) för text från användare, och begränsa hur lång text som får matchas.",
    hits: "{n} träffar på {ms} ms.", hit1: "1 träff på {ms} ms.", none: "Inga träffar.", timeout: "⚠️ Webbläsarens regexmotor fick inget svar på {s} sekunder och stoppades. Mönstret fastnar i exponentiell backtracking (ReDoS).", grp: "grupp {n}", empty: "(tom)",
    perr: "Felaktigt uttryck: {e}", e: { unclosed: "en parentes stängs inte", unmatched: "en ) saknar sin (", nothingToRepeat: "det finns inget att upprepa före {c}", badClass: "en [ stängs inte", badEsc: "ett \\ står sist", badGroup: "okänd grupptyp", badRange: "ett intervall går baklänges" },
    x: { lit: "texten {t}", ch: "tecknet {t}", any: "vilket tecken som helst", anyS: "vilket tecken som helst, även radbrytning", anyNl: " (utom radbrytning)", start: "början av texten", startM: "början av en rad", end: "slutet av texten", endM: "slutet av en rad", wb: "en ordgräns", nwb: "inte en ordgräns",
      cls: "ett tecken bland {t}", ncls: "ett tecken som inte är bland {t}", d: "en siffra 0–9", D: "ett tecken som inte är en siffra", w: "en bokstav a–z, siffra eller understreck", W: "ett tecken som inte är bokstav, siffra eller understreck", s: "ett blanksteg (mellanslag, tabb, radbrytning)", S: "ett tecken som inte är blanksteg",
      star: "noll eller fler gånger", plus: "en eller flera gånger", opt: "valfritt (noll eller en gång)", exact: "exakt {n} gånger", min: "minst {n} gånger", range: "mellan {a} och {b} gånger", lazy: ", så få som möjligt", greedy: "",
      alts: "ett av alternativen:", grp: "grupp {n}, som sparas:", ngrp: "grupp {n} (”{name}”), som sparas:", nc: "grupp som inte sparas:", alt: "antingen", or: "eller", la: "följs av:", nla: "följs inte av:", lb: "föregås av:", nlb: "föregås inte av:", br: "samma text som grupp {n}", prop: "ett tecken med Unicode-egenskapen {p}", emptyAlt: "ingenting",
      seq: "i ordning:", flags: "Flaggor: {f}", fl: { g: "alla träffar", i: "skiftlägesokänslig", m: "^ och $ gäller varje rad", s: ". matchar även radbrytning", u: "Unicode", y: "fast position", d: "positioner för grupper", v: "Unicode-mängder" }, simNo: "Steg-för-steg-motorn klarar inte bakåtblickar, så den visningen hoppas över." },
    st: { try: "Provar {a} vid position {i}", ok: "✓ {a} passar", fail: "✗ {a} passar inte, backar", start: "Börjar leta vid position {i}", match: "🎉 Träff från position {a} till {b}", nomatch: "Ingen träff någonstans i texten.", count: "Steg {k} av {n}", more: " (bara de första {n} visas)", long: "Bara de första {n} tecknen används i steg-för-steg." },
    nfaBig: "Automaten blir för stor för att ritas ({n} tillstånd). Prova ett kortare uttryck.", nfaA: "Automat med {n} tillstånd och {m} övergångar",
    redosA: "Stapeldiagram över antal steg", rNote: "Mönstret ^(a+)+$ mot texten ”aaa…a!”: med {n} a krävs {s} steg, medan ^a+$ klarar samma text på {t} steg. Varje extra a ungefär dubblar arbetet." },
  en: { title: "Regex inside", h: "Regex inside", back: "← All sites", h1: "Regex inside",
    lead: "Regular expressions find patterns in text, but they are hard to read. Type an expression and the page explains it piece by piece, draws it as an automaton and lets you follow how the computer searches, one step at a time.",
    patL: "Regular expression", flagsL: "Flags", txtL: "Text to search", exL: "Examples:", exMail: "Email address", exPnr: "Personal number", exDate: "Date", exAlt: "Either or", exRedos: "⚠️ Dangerous pattern",
    mH: "Matches", xH: "What the expression means", nH: "As an automaton", sH: "Step by step", rH: "When a regex locks up a server",
    nLead: "The expression built as an automaton (Thompson's construction). Circles are states and arrows transitions. Dashed arrows (ε) can be taken without reading a character. The double circle means the pattern has matched.",
    sLead: "This is how a backtracking engine, like the one in most programming languages, searches: it tries one path, and if that fails it backs up and tries the next.",
    sPrevA: "Previous step", sNextA: "Next step", sPosA: "Step", sPlay: "▶ Play", sStop: "⏸ Stop", sPat: "The pattern", sText: "The text",
    r1: "Some expressions take exponentially long when there is no match, because the engine tries every way of splitting the text. This is called ReDoS (Regular expression Denial of Service). Anyone who can send text can make a server compute for minutes or years.",
    r2: "Protect yourself by avoiding nested repetition such as (a+)+ and (a|a)*, using a regex engine without backtracking (for example RE2) for user input, and limiting how long a text may be matched.",
    hits: "{n} matches in {ms} ms.", hit1: "1 match in {ms} ms.", none: "No matches.", timeout: "⚠️ The browser's regex engine gave no answer within {s} seconds and was stopped. The pattern is stuck in exponential backtracking (ReDoS).", grp: "group {n}", empty: "(empty)",
    perr: "Invalid expression: {e}", e: { unclosed: "a parenthesis is not closed", unmatched: "a ) has no matching (", nothingToRepeat: "there is nothing to repeat before {c}", badClass: "a [ is not closed", badEsc: "a \\ is at the end", badGroup: "unknown group type", badRange: "a range goes backwards" },
    x: { lit: "the text {t}", ch: "the character {t}", any: "any character", anyS: "any character, including line breaks", anyNl: " (except line breaks)", start: "the start of the text", startM: "the start of a line", end: "the end of the text", endM: "the end of a line", wb: "a word boundary", nwb: "not a word boundary",
      cls: "one character from {t}", ncls: "one character not in {t}", d: "a digit 0–9", D: "a character that is not a digit", w: "a letter a–z, digit or underscore", W: "a character that is not a letter, digit or underscore", s: "whitespace (space, tab, line break)", S: "a character that is not whitespace",
      star: "zero or more times", plus: "one or more times", opt: "optional (zero or one time)", exact: "exactly {n} times", min: "at least {n} times", range: "between {a} and {b} times", lazy: ", as few as possible", greedy: "",
      alts: "one of the alternatives:", grp: "group {n}, captured:", ngrp: "group {n} (“{name}”), captured:", nc: "non-capturing group:", alt: "either", or: "or", la: "followed by:", nla: "not followed by:", lb: "preceded by:", nlb: "not preceded by:", br: "the same text as group {n}", prop: "a character with the Unicode property {p}", emptyAlt: "nothing",
      seq: "in order:", flags: "Flags: {f}", fl: { g: "all matches", i: "case-insensitive", m: "^ and $ apply to each line", s: ". also matches line breaks", u: "Unicode", y: "sticky", d: "group indices", v: "Unicode sets" }, simNo: "The step-by-step engine does not support lookbehind, so that view is skipped." },
    st: { try: "Trying {a} at position {i}", ok: "✓ {a} fits", fail: "✗ {a} does not fit, backing up", start: "Starting the search at position {i}", match: "🎉 Match from position {a} to {b}", nomatch: "No match anywhere in the text.", count: "Step {k} of {n}", more: " (only the first {n} are shown)", long: "Only the first {n} characters are used in step-by-step." },
    nfaBig: "The automaton is too large to draw ({n} states). Try a shorter expression.", nfaA: "Automaton with {n} states and {m} transitions",
    redosA: "Bar chart of the number of steps", rNote: "The pattern ^(a+)+$ against the text “aaa…a!”: with {n} a's it takes {s} steps, while ^a+$ handles the same text in {t} steps. Each extra a roughly doubles the work." }
};
const EX = {
  mail: ["[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+", "g", { sv: "Skriv till kim.lind@exempel.se eller info@foo.co.uk, men inte till @fel eller kim@.", en: "Write to kim.lind@example.com or info@foo.co.uk, but not to @wrong or kim@." }],
  pnr: ["\\b(\\d{2})?(\\d{2})(\\d{2})(\\d{2})[-+]?(\\d{4})\\b", "g", { sv: "Testnumren 121212-1212 och 20121212-1212 passar, men inte 12345.", en: "The test numbers 121212-1212 and 20121212-1212 fit, but not 12345." }],
  date: ["(\\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])", "g", { sv: "Möte 2026-12-18, deadline 2027-01-31, men 2026-13-40 är inget datum.", en: "Meeting 2026-12-18, deadline 2027-01-31, but 2026-13-40 is not a date." }],
  alt: ["gr(a|e)y|f(ä|a)rg", "gi", { sv: "Grey, gray, grå, färg och FARG.", en: "Grey, gray, grå, färg and FARG." }],
  redos: ["^(a+)+$", "", { sv: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaa!", en: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaa!" }]
};

/* ---------- parser ---------- */
class RxErr extends Error { constructor(k, c) { super(k); this.k = k; this.c = c; } }
function parse(src, flags) {
  let i = 0, groups = 0; const names = {};
  const cp = () => { const c = src.codePointAt(i); return String.fromCodePoint(c); };
  function alt() { const s = i, alts = [seq()]; while (src[i] === "|") { i++; alts.push(seq()); } return alts.length === 1 ? alts[0] : { type: "alt", alts, s, e: i }; }
  function seq() { const s = i, items = []; while (i < src.length && src[i] !== "|" && src[i] !== ")") items.push(quant(atom())); return { type: "seq", items, s, e: i }; }
  function quant(a) {
    const c = src[i]; let min, max, m;
    if (c === "*") { min = 0; max = Infinity; i++; } else if (c === "+") { min = 1; max = Infinity; i++; } else if (c === "?") { min = 0; max = 1; i++; }
    else if (c === "{" && (m = /^\{(\d+)(,(\d*))?\}/.exec(src.slice(i)))) { min = +m[1]; max = m[2] ? (m[3] === "" ? Infinity : +m[3]) : min; i += m[0].length; }
    else return a;
    if (["start", "end", "wb", "look"].includes(a.type)) throw new RxErr("nothingToRepeat", c);
    let lazy = false; if (src[i] === "?") { lazy = true; i++; }
    if (src[i] === "*" || src[i] === "+") throw new RxErr("nothingToRepeat", src[i]);
    return { type: "quant", min, max, lazy, body: a, s: a.s, e: i };
  }
  function atom() {
    const s = i, c = src[i];
    if (c === "(") {
      i++; let cap = true, name = null, look = null;
      if (src[i] === "?") {
        if (src[i + 1] === ":") { cap = false; i += 2; }
        else if (src[i + 1] === "=" || src[i + 1] === "!") { look = { ahead: true, neg: src[i + 1] === "!" }; i += 2; }
        else if (src[i + 1] === "<" && (src[i + 2] === "=" || src[i + 2] === "!")) { look = { ahead: false, neg: src[i + 2] === "!" }; i += 3; }
        else { const m = /^\?<([A-Za-z_$][\w$]*)>/.exec(src.slice(i)); if (!m) throw new RxErr("badGroup"); name = m[1]; i += m[0].length; }
      }
      const idx = cap && !look ? ++groups : 0; if (name) names[name] = idx;
      const body = alt(); if (src[i] !== ")") throw new RxErr("unclosed"); i++;
      return look ? { type: "look", ...look, body, s, e: i } : { type: "group", cap: cap, idx, name, body, s, e: i };
    }
    if (c === ")") throw new RxErr("unmatched");
    if (c === "*" || c === "+" || c === "?") throw new RxErr("nothingToRepeat", c);
    if (c === ".") { i++; return { type: "any", s, e: i }; }
    if (c === "^") { i++; return { type: "start", s, e: i }; }
    if (c === "$") { i++; return { type: "end", s, e: i }; }
    if (c === "[") return cls();
    if (c === "\\") return esc(false);
    const ch = cp(); i += ch.length; return { type: "char", ch, s, e: i };
  }
  function escChar() { // after a backslash, inside or outside a class: returns {ch} or {set}
    const c = src[i++]; if (c === undefined) throw new RxErr("badEsc");
    if ("dDwWsS".includes(c)) return { set: c };
    const map = { n: "\n", t: "\t", r: "\r", f: "\f", v: "\v", 0: "\0" }; if (map[c] !== undefined && !(c === "0" && /\d/.test(src[i] || ""))) return { ch: map[c] };
    let m;
    if (c === "x" && (m = /^[0-9a-f]{2}/i.exec(src.slice(i)))) { i += 2; return { ch: String.fromCharCode(parseInt(m[0], 16)) }; }
    if (c === "u" && (m = /^\{([0-9a-f]+)\}/i.exec(src.slice(i)))) { i += m[0].length; return { ch: String.fromCodePoint(parseInt(m[1], 16)) }; }
    if (c === "u" && (m = /^[0-9a-f]{4}/i.exec(src.slice(i)))) { i += 4; return { ch: String.fromCharCode(parseInt(m[0], 16)) }; }
    if ((c === "p" || c === "P") && (m = /^\{([^}]+)\}/.exec(src.slice(i)))) { i += m[0].length; return { prop: m[1], neg: c === "P" }; }
    if (c === "c" && /[a-z]/i.test(src[i] || "")) { const x = src[i++]; return { ch: String.fromCharCode(x.toUpperCase().charCodeAt(0) - 64) }; }
    return { ch: c };
  }
  function esc() {
    const s = i; i++; const c = src[i];
    if (c === "b" || c === "B") { i++; return { type: "wb", neg: c === "B", s, e: i }; }
    if (/[1-9]/.test(c || "")) { const m = /^\d+/.exec(src.slice(i)); i += m[0].length; return { type: "br", n: +m[0], s, e: i }; }
    if (c === "k" && src[i + 1] === "<") { const m = /^k<([^>]+)>/.exec(src.slice(i)); if (m) { i += m[0].length; return { type: "br", name: m[1], s, e: i }; } }
    const x = escChar();
    if (x.set) return { type: "cls", neg: false, items: [{ set: x.set }], s, e: i, pre: true };
    if (x.prop) return { type: "cls", neg: false, items: [x], s, e: i, pre: true };
    return { type: "char", ch: x.ch, s, e: i };
  }
  function cls() {
    const s = i; i++; let neg = false; if (src[i] === "^") { neg = true; i++; }
    const items = []; let first = true;
    while (i < src.length && (src[i] !== "]" || (first && false))) {
      first = false; let a;
      if (src[i] === "\\") { i++; a = escChar(); } else { const ch = cp(); i += ch.length; a = { ch }; }
      if (a.ch !== undefined && src[i] === "-" && src[i + 1] !== "]" && i + 1 < src.length) {
        i++; let b; if (src[i] === "\\") { i++; b = escChar(); } else { const ch = cp(); i += ch.length; b = { ch }; }
        if (b.ch !== undefined) { if (b.ch.codePointAt(0) < a.ch.codePointAt(0)) throw new RxErr("badRange"); items.push({ lo: a.ch, hi: b.ch }); continue; }
        items.push(a, { ch: "-" }, b); continue;
      }
      items.push(a);
    }
    if (src[i] !== "]") throw new RxErr("badClass"); i++;
    return { type: "cls", neg, items, s, e: i };
  }
  const ast = alt(); if (i < src.length) throw new RxErr(src[i] === ")" ? "unmatched" : "unclosed");
  return { ast, groups, names };
}

/* ---------- matching helpers ---------- */
const isWord = c => !!c && /\w/.test(c);
function setTest(set, c) { return { d: /\d/, D: /\D/, w: /\w/, W: /\W/, s: /\s/, S: /\S/ }[set].test(c); }
function itemTest(it, c, ci) {
  if (it.set) return setTest(it.set, c);
  if (it.prop) { try { const r = new RegExp(`\\p{${it.prop}}`, "u").test(c); return it.neg ? !r : r; } catch (e) { return false; } }
  const eq = (x, y) => ci ? x.toLowerCase() === y.toLowerCase() : x === y;
  if (it.lo !== undefined) { const v = c.codePointAt(0); if (v >= it.lo.codePointAt(0) && v <= it.hi.codePointAt(0)) return true; if (ci) { const l = c.toLowerCase().codePointAt(0), u = c.toUpperCase().codePointAt(0); return (l >= it.lo.codePointAt(0) && l <= it.hi.codePointAt(0)) || (u >= it.lo.codePointAt(0) && u <= it.hi.codePointAt(0)); } return false; }
  return eq(it.ch, c);
}
/* traced backtracking matcher; throws "cap" when the step budget is used up */
function runEngine(p, text, flags, { trace = null, cap = 2e6, maxTrace = 4000 } = {}) {
  const ci = flags.includes("i"), ml = flags.includes("m"), dot = flags.includes("s"), n = text.length; let steps = 0, caps = [];
  const log = (node, i, ok) => { if (trace && trace.length < maxTrace) trace.push({ s: node.s, e: node.e, i, ok }); };
  const tick = () => { if (++steps > cap) throw "cap"; };
  function m(node, i, k) {
    tick();
    switch (node.type) {
      case "char": { const ok = i < n && (ci ? text[i].toLowerCase() === node.ch.toLowerCase() : text.startsWith(node.ch, i)); log(node, i, ok); return ok && k(i + node.ch.length); }
      case "any": { const ok = i < n && (dot || !/[\n\r\u2028\u2029]/.test(text[i])); log(node, i, ok); return ok && k(i + 1); }
      case "cls": { const ok = i < n && node.items.some(it => itemTest(it, text[i], ci)) !== node.neg; log(node, i, ok); return ok && k(i + 1); }
      case "start": { const ok = i === 0 || (ml && text[i - 1] === "\n"); log(node, i, ok); return ok && k(i); }
      case "end": { const ok = i === n || (ml && text[i] === "\n"); log(node, i, ok); return ok && k(i); }
      case "wb": { const ok = (isWord(text[i - 1]) !== isWord(text[i])) !== node.neg; log(node, i, ok); return ok && k(i); }
      case "br": { const g = caps[node.n ?? p.names[node.name]]; const s = g ? text.slice(g[0], g[1]) : ""; const ok = text.startsWith(s, i); log(node, i, ok); return ok && k(i + s.length); }
      case "seq": { const go = (j, x) => j === node.items.length ? k(x) : m(node.items[j], x, y => go(j + 1, y)); return go(0, i); }
      case "alt": for (const a of node.alts) if (m(a, i, k)) return true; return false;
      case "group": { if (!node.cap) return m(node.body, i, k); const old = caps[node.idx]; if (m(node.body, i, j => { const prev = caps[node.idx]; caps[node.idx] = [i, j]; if (k(j)) return true; caps[node.idx] = prev; return false; })) return true; caps[node.idx] = old; return false; }
      case "look": { if (!node.ahead) throw "lookbehind"; const saved = caps.slice(); const ok = m(node.body, i, () => true); if (node.neg) { caps = saved; return !ok && k(i); } return ok && k(i); }
      case "quant": {
        const rec = (count, x) => {
          tick();
          const more = () => count < node.max && m(node.body, x, y => y === x ? false : rec(count + 1, y));
          if (node.lazy) { if (count >= node.min && k(x)) return true; return more(); }
          if (more()) return true; return count >= node.min && k(x);
        };
        return rec(0, i);
      }
    }
    return false;
  }
  for (let st = 0; st <= n; st++) {
    if (trace && trace.length < maxTrace) trace.push({ start: st });
    caps = []; let end = -1;
    if (m(p.ast, st, j => { end = j; return true; })) { if (trace) trace.push({ match: [st, end] }); return { steps, match: [st, end] }; }
    if (flags.includes("y")) break;
  }
  if (trace) trace.push({ none: true });
  return { steps, match: null };
}

/* ---------- explanation ---------- */
const q = s => `”${s}”`.replace(/^”(.*)”$/, KIT.lang === "en" ? "“$1”" : "”$1”");
const show = c => c === "\n" ? "\\n" : c === "\t" ? "\\t" : c === " " ? "␠" : c;
function clsText(node) { return node.items.map(it => it.set ? "\\" + it.set : it.prop ? `\\p{${it.prop}}` : it.lo !== undefined ? `${show(it.lo)}–${show(it.hi)}` : show(it.ch)).join(" "); }
function explain(node, src, flags) {
  const X = t("x"), code = n => `<code>${E(src.slice(n.s, n.e))}</code>`;
  const li = (n, text, kids) => `<li>${n ? code(n) : ""}${text}${kids ? `<ul>${kids}</ul>` : ""}</li>`;
  function ex(n) {
    switch (n.type) {
      case "seq": {
        if (!n.items.length) return li(null, E(X.emptyAlt));
        // merge runs of plain characters into one literal
        const out = []; let run = [];
        const flush = () => { if (!run.length) return; if (run.length === 1) out.push(ex(run[0])); else out.push(li({ s: run[0].s, e: run[run.length - 1].e }, E(X.lit.replace("{t}", q(run.map(r => r.ch).join("")))))); run = []; };
        for (const it of n.items) { if (it.type === "char") run.push(it); else { flush(); out.push(ex(it)); } } flush();
        return out.join("");
      }
      case "char": return li(n, E(X.ch.replace("{t}", q(show(n.ch)))));
      case "any": return li(n, E(flags.includes("s") ? X.anyS : X.any + X.anyNl));
      case "start": return li(n, E(flags.includes("m") ? X.startM : X.start));
      case "end": return li(n, E(flags.includes("m") ? X.endM : X.end));
      case "wb": return li(n, E(n.neg ? X.nwb : X.wb));
      case "br": return li(n, E(X.br.replace("{n}", n.n ?? n.name)));
      case "cls": if (n.pre && n.items.length === 1) { const it = n.items[0]; return li(n, E(it.set ? X[it.set] : X.prop.replace("{p}", it.prop))); }
        return li(n, E((n.neg ? X.ncls : X.cls).replace("{t}", clsText(n))), n.items.filter(it => it.set).map(it => `<li>${E("\\" + it.set)}: ${E(X[it.set])}</li>`).join("") || null);
      case "alt": return li(n, E(X.alts), n.alts.map((a, k) => `<li><b>${E(k ? X.or : X.alt)}</b><ul>${ex(a)}</ul></li>`).join(""));
      case "group": return li(n, E(n.cap ? (n.name ? X.ngrp.replace("{n}", n.idx).replace("{name}", n.name) : X.grp.replace("{n}", n.idx)) : X.nc), ex(n.body));
      case "look": return li(n, E(n.ahead ? (n.neg ? X.nla : X.la) : (n.neg ? X.nlb : X.lb)), ex(n.body));
      case "quant": {
        const r = n.max === Infinity ? (n.min === 0 ? X.star : n.min === 1 ? X.plus : X.min.replace("{n}", n.min)) : n.min === 0 && n.max === 1 ? X.opt : n.min === n.max ? X.exact.replace("{n}", n.min) : X.range.replace("{a}", n.min).replace("{b}", n.max);
        return li(n, E(r + (n.lazy ? X.lazy : "")), ex(n.body));
      }
    }
    return "";
  }
  const fl = [...new Set(flags.split(""))].filter(f => X.fl[f]).map(f => `${f} = ${X.fl[f]}`).join(", ");
  return `<ul>${ex(node)}${fl ? `<li class="muted small">${E(X.flags.replace("{f}", fl))}</li>` : ""}</ul>`;
}

/* ---------- Thompson NFA ---------- */
function buildNfa(ast, src) {
  let n = 0; const edges = [], st = () => n++, LIMIT = 90;
  const lab = node => src.slice(node.s, node.e);
  const merge = (from, into) => { for (const e of edges) { if (e.a === from) e.a = into; if (e.b === from) e.b = into; } };
  function b(node) {
    if (n > LIMIT) throw "big";
    switch (node.type) {
      case "char": case "any": case "cls": case "br": { const s = st(), e = st(); edges.push({ a: s, b: e, l: lab(node) }); return { s, e }; }
      case "start": case "end": case "wb": case "look": { const s = st(), e = st(); edges.push({ a: s, b: e, l: lab(node), z: true }); return { s, e }; }
      case "seq": { if (!node.items.length) { const s = st(); return { s, e: s }; } let f = b(node.items[0]); for (const it of node.items.slice(1)) { const g = b(it); merge(g.s, f.e); f = { s: f.s, e: g.e === g.s ? f.e : g.e }; } return f; }
      case "alt": { const s = st(), fs = node.alts.map(b), e = st(); fs.forEach(f => { edges.push({ a: s, b: f.s, eps: true }); edges.push({ a: f.e, b: e, eps: true }); }); return { s, e }; }
      case "group": return b(node.body);
      case "quant": {
        const { min, max } = node;
        if (min > 3 || (max !== Infinity && max > 4)) {
          if (["char", "any", "cls", "br"].includes(node.body.type)) { const s = st(), e = st(); edges.push({ a: s, b: e, l: lab(node) }); return { s, e }; } // one edge, e.g. \d{4}
          const f = b(node.body); edges.push({ a: f.e, b: f.s, eps: true, l: `{${min},${max === Infinity ? "" : max}}` }); return f;
        }
        let f = null; const cat = g => { if (!f) { f = g; return; } merge(g.s, f.e); f = { s: f.s, e: g.e }; };
        for (let k = 0; k < min; k++) cat(b(node.body));
        if (max === Infinity) { const s = st(), g = b(node.body), e = st(); edges.push({ a: s, b: g.s, eps: true }, { a: g.e, b: g.s, eps: true }, { a: g.e, b: e, eps: true }, { a: s, b: e, eps: true }); cat({ s, e }); }
        else for (let k = min; k < max; k++) { const s = st(), g = b(node.body), e = st(); edges.push({ a: s, b: g.s, eps: true }, { a: g.e, b: e, eps: true }, { a: s, b: e, eps: true }); cat({ s, e }); }
        return f || (() => { const s = st(); return { s, e: s }; })();
      }
    }
    const s = st(); return { s, e: s };
  }
  const f = b(ast);
  const used = new Set([f.s, f.e]); edges.forEach(e => { used.add(e.a); used.add(e.b); });
  return { start: f.s, accept: f.e, edges, states: [...used] };
}
function drawNfa(nfa) {
  const { states, edges, start, accept } = nfa;
  if (states.length > 70) return `<p class="msg">${E(t("nfaBig", { n: states.length }))}</p>`;
  // layer = longest distance from start along forward edges (BFS order defines forward)
  const order = new Map(); const queue = [start]; order.set(start, 0); const out = new Map(); edges.forEach(e => { (out.get(e.a) || out.set(e.a, []).get(e.a)).push(e); });
  while (queue.length) { const s = queue.shift(); for (const e of out.get(s) || []) if (!order.has(e.b)) { order.set(e.b, order.size); queue.push(e.b); } }
  states.forEach(s => { if (!order.has(s)) order.set(s, order.size); });
  const layer = new Map(states.map(s => [s, 0]));
  for (let it = 0; it < states.length; it++) { let ch = false; for (const e of edges) if (order.get(e.b) > order.get(e.a) && layer.get(e.b) < layer.get(e.a) + 1) { layer.set(e.b, layer.get(e.a) + 1); ch = true; } if (!ch) break; }
  const byLayer = new Map(); [...states].sort((a, b) => order.get(a) - order.get(b)).forEach(s => { const l = layer.get(s); (byLayer.get(l) || byLayer.set(l, []).get(l)).push(s); });
  const DX = 92, DY = 74, R = 15, pos = new Map(), maxRows = Math.max(...[...byLayer.values()].map(a => a.length));
  for (const [l, arr] of byLayer) arr.forEach((s, k) => pos.set(s, [44 + l * DX, 40 + (k + (maxRows - arr.length) / 2) * DY]));
  const W = 44 + Math.max(...layer.values()) * DX + 60, H = 40 + maxRows * DY + 10, dark = document.documentElement.dataset.theme !== "light";
  const fg = dark ? "#e8edf7" : "#15203a", mu = dark ? "#8c99b3" : "#5a6781", ac = dark ? "#5ab0ff" : "#1764c0";
  let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${E(t("nfaA", { n: states.length, m: edges.length }))}"><defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${mu}"/></marker><marker id="ah2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${ac}"/></marker></defs>`;
  const seen = new Map();
  for (const e of edges) {
    const [x1, y1] = pos.get(e.a), [x2, y2] = pos.get(e.b), key = e.a + ">" + e.b, dup = seen.get(key) || 0; seen.set(key, dup + 1);
    const col = e.eps ? mu : ac, dash = e.eps ? ' stroke-dasharray="5 4"' : "", mk = e.eps ? "ah" : "ah2";
    let path, lx, ly;
    if (e.a === e.b) { path = `M${x1 - 8} ${y1 - R} C ${x1 - 30} ${y1 - 60}, ${x1 + 30} ${y1 - 60}, ${x1 + 8} ${y1 - R}`; lx = x1; ly = y1 - 52; }
    else {
      const back = x2 <= x1 || Math.abs(layer.get(e.b) - layer.get(e.a)) > 1 || dup, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      const sx = x1 + ux * R, sy = y1 + uy * R, ex = x2 - ux * R, ey = y2 - uy * R;
      if (back) { const bend = (x2 <= x1 ? 1 : -1) * (40 + 16 * dup) * (y1 > H / 2 ? -1 : 1), mx = (sx + ex) / 2 - uy * bend, my = (sy + ey) / 2 + ux * bend; path = `M${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`; lx = (sx + 2 * mx + ex) / 4; ly = (sy + 2 * my + ey) / 4; }
      else { path = `M${sx} ${sy} L ${ex} ${ey}`; lx = (sx + ex) / 2; ly = (sy + ey) / 2 - 6; }
    }
    svg += `<path d="${path}" fill="none" stroke="${col}" stroke-width="1.6"${dash} marker-end="url(#${mk})"/>`;
    const label = e.l != null ? e.l : e.eps ? "ε" : "";
    if (label) svg += `<text x="${lx}" y="${ly}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="${e.eps && !e.l ? 12 : 13}" fill="${e.eps && !e.l ? mu : fg}" paint-order="stroke" stroke="${dark ? "#0b1220" : "#e9eef6"}" stroke-width="4">${E(label.length > 14 ? label.slice(0, 13) + "…" : label)}</text>`;
  }
  for (const s of states) {
    const [x, y] = pos.get(s);
    svg += `<circle cx="${x}" cy="${y}" r="${R}" fill="${dark ? "#162136" : "#ffffff"}" stroke="${s === start ? ac : fg}" stroke-width="${s === start ? 2.5 : 1.4}"/>`;
    if (s === accept) svg += `<circle cx="${x}" cy="${y}" r="${R - 4}" fill="none" stroke="${fg}" stroke-width="1.4"/>`;
  }
  const [sx, sy] = pos.get(start); svg += `<path d="M${sx - 40} ${sy} L ${sx - R - 2} ${sy}" stroke="${ac}" stroke-width="2" marker-end="url(#ah2)"/>`;
  return svg + "</svg>";
}

/* ---------- real matching in a worker with a timeout ---------- */
let worker = null, wid = 0, wTimer = 0;
const TIMEOUT = 800;
function realMatch(src, flags, text) {
  if (!worker) { worker = new Worker("match.js"); worker.onmessage = onWorker; }
  const id = ++wid; clearTimeout(wTimer);
  wTimer = setTimeout(() => { if (id !== wid) return; worker.terminate(); worker = null; $("#mInfo").textContent = t("timeout", { s: (TIMEOUT / 1000).toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB") }); $("#hl").textContent = text; $("#mList").innerHTML = ""; }, TIMEOUT);
  worker.postMessage({ id, src, flags, text });
}
function onWorker(e) {
  const r = e.data; if (r.id !== wid) return; clearTimeout(wTimer);
  const text = $("#txt").value;
  if (!r.ok) { $("#mInfo").textContent = t("perr", { e: r.error }); return; }
  let html = "", last = 0; for (const m of r.matches) { if (m.i < last) continue; html += E(text.slice(last, m.i)) + `<mark>${E(m.s) || "&#8203;"}</mark>`; last = m.i + m.s.length; }
  $("#hl").innerHTML = html + E(text.slice(last));
  const ms = r.ms.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: r.ms < 1 ? 2 : 0 });
  $("#mInfo").textContent = !r.matches.length ? t("none") : r.matches.length === 1 ? t("hit1", { ms }) : t("hits", { n: r.matches.length, ms });
  $("#mList").innerHTML = r.matches.slice(0, 50).map(m => `<li><code>${E(m.s) || E(t("empty"))}</code>${m.g.map((g, k) => ` <span class="g">${E(t("grp", { n: k + 1 }))}: <code>${g == null ? "–" : E(g) || E(t("empty"))}</code></span>`).join("")}</li>`).join("");
}

/* ---------- step by step ---------- */
const SIMLEN = 120;
let trace = [], tk = 0, playT = 0, simPat = "", simTxt = "";
function stepView() {
  const ev = trace[tk]; $("#sPos").value = tk; $("#sCount").textContent = t("st").count.replace("{k}", tk + 1).replace("{n}", trace.length) + (trace.length >= 4000 ? t("st").more.replace("{n}", "4 000") : "");
  if (!ev) { $("#sPat").textContent = simPat; $("#sText").textContent = simTxt; $("#sDesc").textContent = ""; return; }
  let ps = -1, pe = -1, ti = -1, cls = "cur", startAt = 0;
  for (let k = tk; k >= 0; k--) if (trace[k].start !== undefined) { startAt = trace[k].start; break; }
  const S = t("st"); let desc = "";
  if (ev.start !== undefined) { ti = ev.start; desc = S.start.replace("{i}", ev.start); }
  else if (ev.match) { desc = S.match.replace("{a}", ev.match[0]).replace("{b}", ev.match[1]); }
  else if (ev.none) desc = S.nomatch;
  else { ps = ev.s; pe = ev.e; ti = ev.i; cls = ev.ok ? "cur" : "cur fail"; const a = q(simPat.slice(ev.s, ev.e)); desc = (ev.ok ? S.ok : S.fail).replace("{a}", a) + " · " + S.try.replace("{a}", a).replace("{i}", ev.i); }
  $("#sPat").innerHTML = ps < 0 ? E(simPat) : E(simPat.slice(0, ps)) + `<span class="${cls}">${E(simPat.slice(ps, pe))}</span>` + E(simPat.slice(pe));
  const chars = [...simTxt].map((c, k) => { let c2 = c === "\n" ? "↵\n" : c; let k2 = []; if (ev.match && k >= ev.match[0] && k < ev.match[1]) k2.push("done"); else if (k >= startAt && k < ti && !ev.none) k2.push("done"); if (k === ti) k2.push(cls); if (k === startAt && ev.start === undefined && !ev.match) k2.push("start"); return k2.length ? `<span class="${k2.join(" ")}">${E(c2)}</span>` : E(c2); });
  if (ti === simTxt.length) chars.push(`<span class="${cls}">&nbsp;</span>`);
  $("#sText").innerHTML = chars.join("");
  $("#sDesc").textContent = desc;
}
function simulate(p, src, flags, text) {
  simPat = src; simTxt = text.slice(0, SIMLEN); trace = [];
  try { runEngine(p, simTxt, flags, { trace, cap: 400000 }); }
  catch (e) { if (e === "lookbehind") { trace = []; $("#sDesc").textContent = t("x").simNo; } }
  $("#sPos").max = Math.max(0, trace.length - 1); tk = 0; stepView();
  if (text.length > SIMLEN) $("#sDesc").textContent = t("st").long.replace("{n}", SIMLEN);
}
$("#sPos").addEventListener("input", e => { tk = +e.target.value; stepView(); });
$("#sPrev").addEventListener("click", () => { if (tk > 0) { tk--; stepView(); } });
$("#sNext").addEventListener("click", () => { if (tk < trace.length - 1) { tk++; stepView(); } });
$("#sPlay").addEventListener("click", () => {
  if (playT) { clearInterval(playT); playT = 0; $("#sPlay").textContent = t("sPlay"); return; }
  $("#sPlay").textContent = t("sStop"); playT = setInterval(() => { if (tk >= trace.length - 1) { clearInterval(playT); playT = 0; $("#sPlay").textContent = t("sPlay"); return; } tk++; stepView(); }, 420);
});

/* ---------- ReDoS chart ---------- */
function redos() {
  const bad = parse("^(a+)+$", ""), good = parse("^a+$", ""), rows = [];
  for (let k = 4; k <= 20; k += 2) { const txt = "a".repeat(k) + "!"; let sb; try { sb = runEngine(bad, txt, "", { cap: 3e7 }).steps; } catch (e) { sb = 3e7; } rows.push([k, sb, runEngine(good, txt, "").steps]); }
  const cv = $("#redos"), c = cv.getContext("2d"), W = cv.width, H = cv.height, P = { l: 70, r: 14, t: 14, b: 40 }, dark = document.documentElement.dataset.theme !== "light";
  const fg = dark ? "#8c99b3" : "#5a6781", maxLog = Math.ceil(Math.log10(Math.max(...rows.map(r => r[1]))));
  c.clearRect(0, 0, W, H); c.font = "12px system-ui"; c.fillStyle = fg; c.strokeStyle = dark ? "#1f2b40" : "#d6deea";
  const Y = v => H - P.b - Math.log10(Math.max(1, v)) / maxLog * (H - P.t - P.b), bw = (W - P.l - P.r) / rows.length;
  for (let e = 0; e <= maxLog; e++) { const y = Y(10 ** e); c.beginPath(); c.moveTo(P.l, y); c.lineTo(W - P.r, y); c.stroke(); c.textAlign = "right"; c.fillText(e < 4 ? String(10 ** e) : `10^${e}`, P.l - 6, y + 4); }
  rows.forEach(([k, sb, sg], i) => {
    const x = P.l + i * bw; c.fillStyle = dark ? "#ff7a85" : "#c42c3d"; c.fillRect(x + bw * 0.1, Y(sb), bw * 0.38, H - P.b - Y(sb));
    c.fillStyle = dark ? "#46e0a0" : "#0f7048"; c.fillRect(x + bw * 0.52, Y(sg), bw * 0.38, H - P.b - Y(sg));
    c.fillStyle = fg; c.textAlign = "center"; c.fillText(`${k} a`, x + bw / 2, H - P.b + 16);
  });
  c.textAlign = "left"; c.fillStyle = dark ? "#ff7a85" : "#c42c3d"; c.fillText("■ ^(a+)+$", P.l + 6, P.t + 12); c.fillStyle = dark ? "#46e0a0" : "#0f7048"; c.fillText("■ ^a+$", P.l + 100, P.t + 12);
  const last = rows[rows.length - 1], nf = v => v.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB");
  $("#rNote").textContent = t("rNote", { n: last[0], s: nf(last[1]), t: nf(last[2]) });
  cv.setAttribute("aria-label", t("redosA") + ". " + $("#rNote").textContent);
}

/* ---------- wiring ---------- */
let tm = 0;
function update() {
  const src = $("#pat").value, flags = $("#flags").value.replace(/[^dgimsuyv]/g, ""), text = $("#txt").value;
  KIT.store.set("rx:state", { src, flags, text });
  let p; try { p = parse(src, flags); $("#perr").hidden = true; }
  catch (e) { const msg = e instanceof RxErr ? (t("e")[e.k] || e.k).replace("{c}", e.c || "") : String(e); $("#perr").textContent = t("perr", { e: msg }); $("#perr").hidden = false; $("#explain").innerHTML = ""; $("#nfa").innerHTML = ""; trace = []; stepView(); return; }
  $("#explain").innerHTML = explain(p.ast, src, flags);
  try { $("#nfa").innerHTML = drawNfa(buildNfa(p.ast, src)); } catch (e) { $("#nfa").innerHTML = `<p class="msg">${E(t("nfaBig", { n: "90+" }))}</p>`; }
  realMatch(src, flags, text); simulate(p, src, flags, text);
}
["#pat", "#flags", "#txt"].forEach(s => $(s).addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(update, 250); }));
$$("[data-ex]").forEach(b => b.addEventListener("click", () => { const x = EX[b.dataset.ex]; $("#pat").value = x[0]; $("#flags").value = x[1]; $("#txt").value = x[2][KIT.lang === "en" ? "en" : "sv"]; update(); }));
new MutationObserver(() => { redos(); update(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
let first = true;
KIT.i18n(D, () => {
  if (first) { const s = KIT.store.get("rx:state", null); const x = EX.date; $("#pat").value = s ? s.src : x[0]; $("#flags").value = s ? s.flags : x[1]; $("#txt").value = s ? s.text : x[2][KIT.lang === "en" ? "en" : "sv"]; first = false; }
  if (!playT) $("#sPlay").textContent = t("sPlay");
  redos(); update();
});
