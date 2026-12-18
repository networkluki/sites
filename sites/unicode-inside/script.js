/* Unicode inifrån: graphemes, code points, UTF-8/UTF-16, categories and scripts (regex property escapes),
   invisible and bidi characters, tag-character hidden text, mixed-script words and lookalike domains (URL API punycode). */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Unicode inifrån", h: "Unicode inifrån", back: "← Alla sidor", h1: "Unicode inifrån",
    lead: "Ett tecken på skärmen kan vara flera tecken för datorn. Vissa tecken syns inte alls, andra ser exakt ut som bokstäver från ett annat alfabet. Skriv eller klistra in text och se vad den verkligen består av.",
    inpL: "Text att undersöka", exL: "Exempel:", exAa: "å på två sätt", exFamily: "Emoji-familj", exFlag: "Flagga och hudton", exZw: "Osynliga tecken", exHomo: "Falsk adress", exBidi: "Baklänges filnamn", exTags: "Gömd text",
    clean: "🧹 Ta bort osynliga tecken", nfc: "Normalisera (NFC)", copy: "📋 Kopiera", copied: "Kopierat.", removed: "Tog bort {n} tecken.", nothingRemoved: "Inga osynliga tecken att ta bort.", normalized: "Normaliserat: {a} → {b} kodpunkter.",
    sumH: "Hur långt är det?", chH: "Tecken för tecken", chLead: "Varje ruta är ett tecken så som du ser det (ett grafem). Under det står kodpunkterna det består av, med UTF-8-byte.",
    tile: { g: "Tecken du ser", gS: "grafem", cp: "Kodpunkter", u16: "UTF-16-enheter", u16S: ".length i JavaScript", u8: "UTF-8-byte", inv: "Osynliga tecken", scr: "Alfabet" },
    more: "Visar de första {n} av {m} tecknen.",
    gc: { Lu: "stor bokstav", Ll: "liten bokstav", Lt: "titelbokstav", Lm: "modifierande bokstav", Lo: "bokstav", Mn: "kombinerande tecken", Mc: "kombinerande tecken", Me: "omslutande tecken", Nd: "siffra", Nl: "talbokstav", No: "tal", Pc: "skiljetecken", Pd: "bindestreck", Ps: "öppnande parentes", Pe: "stängande parentes", Pi: "citattecken", Pf: "citattecken", Po: "skiljetecken", Sm: "matematisk symbol", Sc: "valutasymbol", Sk: "modifierande symbol", So: "symbol", Zs: "mellanslag", Zl: "radavgränsare", Zp: "styckeavgränsare", Cc: "styrtecken", Cf: "osynligt formattecken", Cs: "surrogat", Co: "privat område", Cn: "ej tilldelad" },
    sc: { Latin: "latin", Cyrillic: "kyrilliska", Greek: "grekiska", Armenian: "armeniska", Hebrew: "hebreiska", Arabic: "arabiska", Devanagari: "devanagari", Thai: "thai", Georgian: "georgiska", Hangul: "hangul", Hiragana: "hiragana", Katakana: "katakana", Han: "kinesiska tecken", Cherokee: "cherokee", Common: "gemensamt", Inherited: "ärvt", Unknown: "okänt" },
    a: { inv: "{n} osynliga tecken: {list}.", bidi: "Texten innehåller tecken som vänder läsriktningen. Den visas som du ser ovan, men i verkligheten står det: {x}", tags: "Gömd text i osynliga taggtecken: ”{x}”.", mix: "Ordet ”{w}” blandar {s}. Det ser ut som ”{k}”.", allConf: "Ordet ”{w}” är skrivet med {s} men ser ut som det latinska ”{k}”.", nfc: "Texten är inte normaliserad. I NFC blir den {a} kodpunkter i stället för {b}. Den kan se ut som en annan text men vara olika när datorn jämför.", spaces: "Texten har {n} ovanliga mellanslag: {list}.", emoji: "{n} av tecknen är emoji som består av flera kodpunkter.", inv1: "Ett osynligt tecken: {list}.", spaces1: "Texten har ett ovanligt mellanslag: {list}.", emoji1: "Ett av tecknen är en emoji som består av flera kodpunkter.", clean: "Inga dolda tecken eller blandade alfabet hittades." },
    urlH: "Kolla en adress", urlLead: "Webbläsaren gör om internationella domännamn till punycode (xn--). Här ser du både den versionen och om adressen blandar alfabet.", urlL: "Adress",
    u: { bad: "Ogiltig adress.", host: "Domän som den visas:", puny: "Det webbläsaren egentligen besöker:", ascii: "✅ Domänen består bara av vanliga tecken (a–z, siffror och bindestreck).", idn: "Domänen innehåller internationella tecken. Det är tillåtet och vanligt för till exempel å, ä och ö.", mix: "⚠️ Delen ”{l}” blandar {s} och ser ut som ”{k}”. Det är ett vanligt knep i nätfiske.", conf: "⚠️ Delen ”{l}” är skriven med {s} men ser ut som ”{k}”.", safe: "Ingen del blandar alfabet." },
    hideH: "Gömd text i taggtecken", hideLead: "Unicode har osynliga ”taggtecken” som motsvarar vanliga bokstäver. De syns inte, men program och AI-verktyg kan läsa dem. Prova att gömma ett meddelande och se att det hittas ovan.",
    hVis: "Synlig text", hSec: "Gömt meddelande (A–Z, siffror, skiljetecken)", hide: "Göm och lägg i rutan ovan", hDropped: "{n} tecken kunde inte gömmas (bara A–Z, siffror och skiljetecken går).",
    aboutH: "Bra att veta", a1H: "Tecken, kodpunkter och byte",
    a1: "Unicode ger varje tecken ett nummer, en kodpunkt, som skrivs U+00E5. När texten sparas blir kodpunkterna byte, oftast i UTF-8 där ett tecken tar 1–4 byte. JavaScript räknar i UTF-16, så .length ger ofta ett annat svar än antalet tecken du ser.",
    a2H: "Normalisering", a2: "”å” kan sparas som en kodpunkt eller som ”a” plus en kombinerande ring. De ser likadana ut men är olika för datorn. Därför bör text normaliseras (oftast till NFC) innan den jämförs, till exempel användarnamn och lösenord.",
    a3H: "Säkerhetsproblem", a3: "Kyrilliska ”а” och latinska ”a” ser likadana ut, så en domän kan se äkta ut men leda någon annanstans. Tecken som vänder textens riktning kan få ”faktura.exe” att se ut som en pdf (det kallas Trojan Source när det görs i källkod). Osynliga tecken kan gömma instruktioner till AI-verktyg.",
    a4: "Allt räknas i din webbläsare med dess inbyggda Unicode-stöd. Namn finns bara för de vanligaste specialtecknen.", and: " och " },
  en: { title: "Unicode inside", h: "Unicode inside", back: "← All sites", h1: "Unicode inside",
    lead: "One character on screen can be several characters to the computer. Some characters are invisible, others look exactly like letters from another alphabet. Type or paste text and see what it is really made of.",
    inpL: "Text to inspect", exL: "Examples:", exAa: "å two ways", exFamily: "Emoji family", exFlag: "Flag and skin tone", exZw: "Invisible characters", exHomo: "Fake address", exBidi: "Backwards file name", exTags: "Hidden text",
    clean: "🧹 Remove invisible characters", nfc: "Normalise (NFC)", copy: "📋 Copy", copied: "Copied.", removed: "Removed {n} characters.", nothingRemoved: "No invisible characters to remove.", normalized: "Normalised: {a} → {b} code points.",
    sumH: "How long is it?", chH: "Character by character", chLead: "Each box is one character as you see it (a grapheme). Below are the code points it is made of, with UTF-8 bytes.",
    tile: { g: "Characters you see", gS: "graphemes", cp: "Code points", u16: "UTF-16 units", u16S: ".length in JavaScript", u8: "UTF-8 bytes", inv: "Invisible characters", scr: "Scripts" },
    more: "Showing the first {n} of {m} characters.",
    gc: { Lu: "uppercase letter", Ll: "lowercase letter", Lt: "titlecase letter", Lm: "modifier letter", Lo: "letter", Mn: "combining mark", Mc: "combining mark", Me: "enclosing mark", Nd: "digit", Nl: "letter number", No: "number", Pc: "punctuation", Pd: "dash", Ps: "opening bracket", Pe: "closing bracket", Pi: "quotation mark", Pf: "quotation mark", Po: "punctuation", Sm: "math symbol", Sc: "currency symbol", Sk: "modifier symbol", So: "symbol", Zs: "space", Zl: "line separator", Zp: "paragraph separator", Cc: "control character", Cf: "invisible format character", Cs: "surrogate", Co: "private use", Cn: "unassigned" },
    sc: { Latin: "Latin", Cyrillic: "Cyrillic", Greek: "Greek", Armenian: "Armenian", Hebrew: "Hebrew", Arabic: "Arabic", Devanagari: "Devanagari", Thai: "Thai", Georgian: "Georgian", Hangul: "Hangul", Hiragana: "Hiragana", Katakana: "Katakana", Han: "Han", Cherokee: "Cherokee", Common: "common", Inherited: "inherited", Unknown: "unknown" },
    a: { inv: "{n} invisible characters: {list}.", bidi: "The text contains characters that reverse the reading direction. It is shown as you see above, but it really says: {x}", tags: "Hidden text in invisible tag characters: “{x}”.", mix: "The word “{w}” mixes {s}. It looks like “{k}”.", allConf: "The word “{w}” is written in {s} but looks like the Latin “{k}”.", nfc: "The text is not normalised. In NFC it is {a} code points instead of {b}. It can look like another text but differ when a computer compares them.", spaces: "The text has {n} unusual spaces: {list}.", emoji: "{n} of the characters are emoji made of several code points.", inv1: "One invisible character: {list}.", spaces1: "The text has one unusual space: {list}.", emoji1: "One of the characters is an emoji made of several code points.", clean: "No hidden characters or mixed scripts were found." },
    urlH: "Check an address", urlLead: "The browser converts international domain names to punycode (xn--). Here you see that version and whether the address mixes scripts.", urlL: "Address",
    u: { bad: "Invalid address.", host: "Domain as shown:", puny: "What the browser actually visits:", ascii: "✅ The domain only has ordinary characters (a–z, digits and hyphens).", idn: "The domain contains international characters. That is allowed and common, for example for å, ä and ö.", mix: "⚠️ The part “{l}” mixes {s} and looks like “{k}”. This is a common phishing trick.", conf: "⚠️ The part “{l}” is written in {s} but looks like “{k}”.", safe: "No part mixes scripts." },
    hideH: "Hidden text in tag characters", hideLead: "Unicode has invisible “tag characters” that match ordinary letters. They do not show, but programs and AI tools can read them. Try hiding a message and see it found above.",
    hVis: "Visible text", hSec: "Hidden message (A–Z, digits, punctuation)", hide: "Hide and put it in the box above", hDropped: "{n} characters could not be hidden (only A–Z, digits and punctuation work).",
    aboutH: "Good to know", a1H: "Characters, code points and bytes",
    a1: "Unicode gives every character a number, a code point, written U+00E5. When text is saved the code points become bytes, usually in UTF-8 where a character takes 1–4 bytes. JavaScript counts in UTF-16, so .length often gives a different answer from the number of characters you see.",
    a2H: "Normalisation", a2: "“å” can be stored as one code point or as “a” plus a combining ring. They look the same but differ to the computer. That is why text should be normalised (usually to NFC) before it is compared, for example user names and passwords.",
    a3H: "Security problems", a3: "Cyrillic “а” and Latin “a” look the same, so a domain can look genuine but lead elsewhere. Characters that reverse the text direction can make “invoice.exe” look like a pdf (called Trojan Source when done in source code). Invisible characters can hide instructions for AI tools.",
    a4: "Everything is computed in your browser with its built-in Unicode support. Names are only included for the most common special characters.", and: " and " }
};
const EX = {
  aa: "\u00e5 = a\u030a ?",
  family: "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}",
  flag: "\u{1F1F8}\u{1F1EA} \u{1F44D}\u{1F3FD} \u2764\uFE0F",
  zw: "Hej\u200B d\u00e4r\u2060! Super\u00ADl\u00e5ngt\u00A0ord\uFEFF",
  homo: "https://minbank.se eller https://minb\u0430nk.se?",
  bidi: "faktura_\u202Efdp.exe"
};
const tagEncode = s => [...s].map(c => { const n = c.charCodeAt(0); return n >= 0x20 && n <= 0x7e ? String.fromCodePoint(0xE0000 + n) : ""; }).join("");
const exTags = () => (KIT.lang === "en" ? "Have a nice weekend! \u{1F31E}" : "Trevlig helg! \u{1F31E}") + tagEncode(KIT.lang === "en" ? "this text is hidden" : "den har texten ar gomd");

/* ---------- Unicode helpers ---------- */
const GCS = ["Lu", "Ll", "Lt", "Lm", "Lo", "Mn", "Mc", "Me", "Nd", "Nl", "No", "Pc", "Pd", "Ps", "Pe", "Pi", "Pf", "Po", "Sm", "Sc", "Sk", "So", "Zs", "Zl", "Zp", "Cc", "Cf", "Cs", "Co", "Cn"].map(g => [g, new RegExp(`^\\p{gc=${g}}$`, "u")]);
const SCRIPTS = ["Latin", "Cyrillic", "Greek", "Armenian", "Hebrew", "Arabic", "Devanagari", "Thai", "Georgian", "Hangul", "Hiragana", "Katakana", "Han", "Cherokee", "Common", "Inherited"].map(s => [s, new RegExp(`^\\p{Script=${s}}$`, "u")]);
const gcOf = c => (GCS.find(([, re]) => re.test(c)) || ["Cn"])[0];
const scOf = c => (SCRIPTS.find(([, re]) => re.test(c)) || ["Unknown"])[0];
const PICT = /\p{Extended_Pictographic}/u;
const hex = n => "U+" + n.toString(16).toUpperCase().padStart(4, "0");
const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
const graphemes = s => seg ? [...seg.segment(s)].map(x => x.segment) : [...s];
const enc = new TextEncoder();
const NAMES = {
  0x09: ["Tabb", "Tab"], 0x0A: ["Radbrytning (LF)", "Line feed"], 0x0D: ["Vagnretur (CR)", "Carriage return"], 0x20: ["Mellanslag", "Space"],
  0xA0: ["Hårt mellanslag", "No-break space"], 0xAD: ["Mjukt bindestreck", "Soft hyphen"], 0x34F: ["Grafemsammanfogare", "Combining grapheme joiner"], 0x61C: ["Arabisk riktningsmarkör", "Arabic letter mark"],
  0x300: ["Kombinerande grav accent", "Combining grave accent"], 0x301: ["Kombinerande akut accent", "Combining acute accent"], 0x308: ["Kombinerande trema", "Combining diaeresis"], 0x30A: ["Kombinerande ring", "Combining ring above"],
  0x115F: ["Hangul-utfyllnad (osynlig)", "Hangul choseong filler"], 0x1160: ["Hangul-utfyllnad (osynlig)", "Hangul jungseong filler"], 0x180E: ["Mongolisk vokalavgränsare", "Mongolian vowel separator"],
  0x2002: ["En-mellanslag", "En space"], 0x2003: ["Em-mellanslag", "Em space"], 0x2009: ["Smalt mellanslag", "Thin space"], 0x200A: ["Hårfint mellanslag", "Hair space"],
  0x200B: ["Nollbreddsmellanslag", "Zero width space"], 0x200C: ["Nollbredds icke-sammanfogare", "Zero width non-joiner"], 0x200D: ["Nollbreddssammanfogare (ZWJ)", "Zero width joiner (ZWJ)"],
  0x200E: ["Vänster-till-höger-markör", "Left-to-right mark"], 0x200F: ["Höger-till-vänster-markör", "Right-to-left mark"],
  0x202A: ["Vänster-till-höger-inbäddning", "Left-to-right embedding"], 0x202B: ["Höger-till-vänster-inbäddning", "Right-to-left embedding"], 0x202C: ["Avsluta riktningsformat", "Pop directional formatting"],
  0x202D: ["Tvinga vänster-till-höger", "Left-to-right override"], 0x202E: ["Tvinga höger-till-vänster (RLO)", "Right-to-left override (RLO)"], 0x202F: ["Smalt hårt mellanslag", "Narrow no-break space"],
  0x2028: ["Radavgränsare", "Line separator"], 0x2029: ["Styckeavgränsare", "Paragraph separator"], 0x205F: ["Matematiskt mellanslag", "Medium mathematical space"],
  0x2060: ["Ordsammanfogare", "Word joiner"], 0x2061: ["Osynlig funktion", "Function application"], 0x2062: ["Osynlig multiplikation", "Invisible times"], 0x2063: ["Osynlig avgränsare", "Invisible separator"], 0x2064: ["Osynligt plus", "Invisible plus"],
  0x2066: ["Isolera vänster-till-höger", "Left-to-right isolate"], 0x2067: ["Isolera höger-till-vänster", "Right-to-left isolate"], 0x2068: ["Isolera första starka", "First strong isolate"], 0x2069: ["Avsluta isolering", "Pop directional isolate"],
  0x20E3: ["Kombinerande tangentram", "Combining enclosing keycap"], 0x3000: ["Ideografiskt mellanslag", "Ideographic space"], 0x3164: ["Hangul-utfyllnad (osynlig)", "Hangul filler"], 0xFFA0: ["Halvbredd hangul-utfyllnad", "Halfwidth Hangul filler"],
  0xFE0E: ["Variant: visa som text", "Variation selector-15 (text)"], 0xFE0F: ["Variant: visa som emoji", "Variation selector-16 (emoji)"], 0xFEFF: ["Byteordningsmärke (BOM)", "Byte order mark (BOM)"],
  0xFFFC: ["Objektersättning", "Object replacement character"], 0xFFFD: ["Ersättningstecken (trasig text)", "Replacement character"], 0x2800: ["Tomt punktskriftstecken", "Braille blank"],
  0x1F3FB: ["Hudton 1–2", "Skin tone 1–2"], 0x1F3FC: ["Hudton 3", "Skin tone 3"], 0x1F3FD: ["Hudton 4", "Skin tone 4"], 0x1F3FE: ["Hudton 5", "Skin tone 5"], 0x1F3FF: ["Hudton 6", "Skin tone 6"],
  0xE0001: ["Språktagg", "Language tag"], 0xE007F: ["Avsluta tagg", "Cancel tag"]
};
const INVIS_EXTRA = new Set([0x115F, 0x1160, 0x3164, 0xFFA0, 0x2800, 0x180E]);
const BIDI = new Set([0x061C, 0x200E, 0x200F, 0x202A, 0x202B, 0x202C, 0x202D, 0x202E, 0x2066, 0x2067, 0x2068, 0x2069]);
const name = cp => {
  const L = KIT.lang === "en" ? 1 : 0;
  if (NAMES[cp]) return NAMES[cp][L];
  if (cp >= 0x1F1E6 && cp <= 0x1F1FF) return (L ? "Regional indicator " : "Regional bokstav ") + String.fromCharCode(65 + cp - 0x1F1E6);
  if (cp >= 0xE0020 && cp <= 0xE007E) return (L ? "Tag " : "Taggtecken ") + "“" + String.fromCharCode(cp - 0xE0000) + "”";
  return "";
};
const isTag = cp => cp >= 0xE0020 && cp <= 0xE007E;
function invisible(cp, ch) { const g = gcOf(ch); return g === "Cf" || INVIS_EXTRA.has(cp) || (g === "Cc" && cp !== 0x0A && cp !== 0x09 && cp !== 0x0D); }
// lookalikes from other scripts that pass for Latin
const CONF = { "а": "a", "е": "e", "ё": "ë", "і": "i", "ї": "ï", "ј": "j", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "ѕ": "s", "ԁ": "d", "ԛ": "q", "ԝ": "w", "һ": "h", "ӏ": "l",   "А": "A", "В": "B", "Е": "E", "К": "K", "М": "M", "Н": "H", "О": "O", "Р": "P", "С": "C", "Т": "T", "Х": "X", "І": "I", "Ј": "J", "Ѕ": "S", "Ү": "Y",
  "ο": "o", "ν": "v", "α": "a", "ρ": "p", "ι": "i", "κ": "k", "υ": "u", "Α": "A", "Β": "B", "Ε": "E", "Ζ": "Z", "Η": "H", "Ι": "I", "Κ": "K", "Μ": "M", "Ν": "N", "Ο": "O", "Ρ": "P", "Τ": "T", "Υ": "Y", "Χ": "X",
  "օ": "o", "ս": "u", "ı": "i", "ℓ": "l", "ⅼ": "l", "ɑ": "a", "ɡ": "g", "ᴠ": "v" };
const skeleton = s => [...s.normalize("NFKC")].map(c => CONF[c] || c).join("");
function scriptsOf(word) { const s = new Set(); for (const c of word) { const x = scOf(c); if (x !== "Common" && x !== "Inherited") s.add(x); } return [...s]; }
const scList = arr => arr.map(x => t("sc")[x] || x).join(t("and"));

/* ---------- analysis and rendering ---------- */
const LIMIT = 300;
const nf = v => v.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB");
function analyse() {
  const s = $("#inp").value, gs = graphemes(s), cps = [...s].map(c => c.codePointAt(0));
  const inv = [], spaces = [], scripts = new Set(); let multi = 0;
  cps.forEach((cp, i) => { const ch = String.fromCodePoint(cp); if (invisible(cp, ch)) inv.push(cp); else if (gcOf(ch) === "Zs" && cp !== 0x20) spaces.push(cp); const sc = scOf(ch); if (sc !== "Common" && sc !== "Inherited" && /\p{L}/u.test(ch)) scripts.add(sc); });
  gs.forEach(g => { if ([...g].length > 1 && PICT.test(g)) multi++; });
  // tiles
  const T = t("tile"), tiles = [[T.g, nf(gs.length), T.gS], [T.cp, nf(cps.length)], [T.u16, nf(s.length), T.u16S], [T.u8, nf(enc.encode(s).length)], [T.inv, nf(inv.filter(cp => cp !== 0x200D && cp !== 0xFE0F).length)], [T.scr, scripts.size ? scList([...scripts]) : "–"]];
  $("#tiles").innerHTML = tiles.map(([k, v, sub]) => `<div><dt>${E(k)}</dt><dd>${E(v)}${sub ? `<small>${E(sub)}</small>` : ""}</dd></div>`).join("");
  // alerts
  const A = t("a"), al = [];
  const tagRuns = []; { let run = "", flag = false; for (let i = 0; i < cps.length; i++) { const cp = cps[i]; if (isTag(cp)) { if (!run && i > 0 && cps[i - 1] === 0x1F3F4) flag = true; run += String.fromCharCode(cp - 0xE0000); } else { if (run && !(flag && cp === 0xE007F)) tagRuns.push(run); run = ""; flag = false; } } if (run && !flag) tagRuns.push(run); }
  tagRuns.forEach(r => al.push(["bad", E(A.tags.replace("{x}", r))]));
  const invShown = inv.filter(cp => !isTag(cp) && cp !== 0xE007F && cp !== 0x200D && cp !== 0xFE0F);
  if (invShown.length) { const cnt = new Map(); invShown.forEach(cp => cnt.set(cp, (cnt.get(cp) || 0) + 1)); al.push(["bad", E((invShown.length === 1 ? A.inv1 : A.inv).replace("{n}", invShown.length).replace("{list}", [...cnt].map(([cp, n]) => `${name(cp) || hex(cp)} (${hex(cp)})${n > 1 ? " ×" + n : ""}`).join(", ")))]); }
  if (cps.some(cp => BIDI.has(cp))) { const logical = [...s].map(c => { const cp = c.codePointAt(0); return BIDI.has(cp) ? `⟨${hex(cp)}⟩` : c; }).join(""); al.push(["bad", E(A.bidi.replace("{x}", "")) + `<code>${E(logical)}</code>`]); }
  for (const m of s.normalize("NFC").matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    const w = m[0], sc = scriptsOf(w);
    if (sc.length > 1) al.push(["bad", E(A.mix.replace("{w}", w).replace("{s}", scList(sc)).replace("{k}", skeleton(w)))]);
    else if (sc.length === 1 && sc[0] !== "Latin" && /^[a-z0-9]+$/i.test(skeleton(w)) && w.length > 1) al.push(["info", E(A.allConf.replace("{w}", w).replace("{s}", scList(sc)).replace("{k}", skeleton(w)))]);
  }
  const nfcLen = [...s.normalize("NFC")].length; if (nfcLen !== cps.length) al.push(["info", E(A.nfc.replace("{a}", nf(nfcLen)).replace("{b}", nf(cps.length)))]);
  if (spaces.length) al.push(["info", E((spaces.length === 1 ? A.spaces1 : A.spaces).replace("{n}", spaces.length).replace("{list}", [...new Set(spaces)].map(cp => `${name(cp) || hex(cp)} (${hex(cp)})`).join(", ")))]);
  if (multi) al.push(["info", E((multi === 1 ? A.emoji1 : A.emoji).replace("{n}", multi))]);
  if (!al.length && s) al.push(["info", E(A.clean)]);
  $("#alerts").innerHTML = al.map(([c, h]) => `<li class="${c}">${h}</li>`).join("");
  // glyph boxes
  const G = t("gc");
  $("#glyphs").innerHTML = gs.slice(0, LIMIT).map(g => {
    const parts = [...g], invisibleAll = parts.every(c => invisible(c.codePointAt(0), c) || gcOf(c) === "Zs" || c === "\n");
    const sc = scriptsOf(g), mixed = sc.length === 1 && sc[0] !== "Latin" && CONF[g];
    const show = invisibleAll ? `<div class="big ph">${E(parts.map(c => c === " " ? "␠" : "⟨" + hex(c.codePointAt(0)) + "⟩").join(" "))}</div>` : `<div class="big">${E(g)}</div>`;
    const li = parts.map(c => { const cp = c.codePointAt(0), gc = gcOf(c), scx = scOf(c), nm = name(cp), b = [...enc.encode(c)].map(x => x.toString(16).toUpperCase().padStart(2, "0")).join(" ");
      const bad = invisible(cp, c) && cp !== 0x200D && cp !== 0xFE0F;
      return `<li><b>${hex(cp)}</b> ${b}<span${bad ? ' class="warn"' : ""}>${E(nm || G[gc])}${scx !== "Common" && scx !== "Inherited" && scx !== "Latin" ? " · " + E(t("sc")[scx] || scx) : ""}</span></li>`; }).join("");
    return `<div class="g${invisibleAll ? " inv" : ""}${mixed ? " mix" : ""}">${show}<ul>${li}</ul></div>`;
  }).join("") + (gs.length > LIMIT ? `<p class="muted small more">${E(t("more", { n: LIMIT, m: nf(gs.length) }))}</p>` : "");
  KIT.store.set("ui:text", s);
}
function checkUrl() {
  const raw = $("#url").value.trim(), out = $("#urlOut"), U = t("u"); if (!raw) { out.innerHTML = ""; return; }
  let u; try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : "https://" + raw); } catch (e) { out.innerHTML = `<p class="bad">${E(U.bad)}</p>`; return; }
  const m = /^[a-z][a-z0-9+.-]*:\/\/([^/?#:@]*@)?([^/?#:]+)/i.exec(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : "https://" + raw);
  const shown = (m ? m[2] : u.hostname).normalize("NFC"), puny = u.hostname, rows = [];
  rows.push(`<div>${E(U.host)} <code>${shown.split("").map(c => /[\x00-\x7f]/.test(c) ? E(c) : `<mark>${E(c)}</mark>`).join("")}</code></div>`);
  rows.push(`<div>${E(U.puny)} <code>${E(puny)}</code></div>`);
  if (!/xn--/i.test(puny) && /^[\x00-\x7f]*$/.test(shown)) rows.push(`<div class="ok">${E(U.ascii)}</div>`);
  else {
    rows.push(`<div>${E(U.idn)}</div>`); let warned = false;
    for (const l of shown.split(".")) { const sc = scriptsOf(l), k = skeleton(l);
      if (sc.length > 1) { rows.push(`<div class="bad">${E(U.mix.replace("{l}", l).replace("{s}", scList(sc)).replace("{k}", k))}</div>`); warned = true; }
      else if (sc.length === 1 && sc[0] !== "Latin" && /^[a-z0-9-]+$/i.test(k)) { rows.push(`<div class="bad">${E(U.conf.replace("{l}", l).replace("{s}", scList(sc)).replace("{k}", k))}</div>`); warned = true; } }
    if (!warned) rows.push(`<div class="ok">${E(U.safe)}</div>`);
  }
  out.innerHTML = rows.join("");
}

/* ---------- tools ---------- */
const msg = s => { $("#toolMsg").textContent = s; };
$("#clean").addEventListener("click", () => {
  const s = $("#inp").value, cps = [...s]; let n = 0;
  const keep = cps.filter((c, i) => {
    const cp = c.codePointAt(0); if (!invisible(cp, c) && !BIDI.has(cp)) return true;
    if ((cp === 0x200D || cp === 0xFE0F) && PICT.test(cps[i - 1] || "") ) return true; // part of an emoji sequence
    if ((isTag(cp) || cp === 0xE007F) && (() => { let j = i; while (j > 0 && (isTag(cps[j - 1].codePointAt(0)))) j--; return cps[j - 1] && cps[j - 1].codePointAt(0) === 0x1F3F4; })()) return true; // subdivision flag
    n++; return false;
  });
  $("#inp").value = keep.join(""); analyse(); msg(n ? t("removed", { n }) : t("nothingRemoved"));
});
$("#nfc").addEventListener("click", () => { const a = [...$("#inp").value].length; $("#inp").value = $("#inp").value.normalize("NFC"); analyse(); msg(t("normalized", { a, b: [...$("#inp").value].length })); });
$("#copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#inp").value); msg(t("copied")); } catch (e) { $("#inp").select(); } });
$("#hide").addEventListener("click", () => {
  const sec = $("#hSec").value, ok = [...sec].filter(c => { const n = c.charCodeAt(0); return c.length === 1 && n >= 0x20 && n <= 0x7e; });
  $("#inp").value = $("#hVis").value + tagEncode(ok.join("")); analyse(); msg(sec.length - ok.length ? t("hDropped", { n: sec.length - ok.length }) : "");
  $("#inp").focus();
});
$$("[data-ex]").forEach(b => b.addEventListener("click", () => { $("#inp").value = b.dataset.ex === "tags" ? exTags() : EX[b.dataset.ex]; analyse(); msg(""); if (b.dataset.ex === "homo") { $("#url").value = "https://minb\u0430nk.se/logga-in"; checkUrl(); } }));
let tm = 0; $("#inp").addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(analyse, 120); });
$("#url").addEventListener("input", checkUrl);
KIT.i18n(D, () => {
  if (!$("#inp").value) $("#inp").value = KIT.store.get("ui:text", "") || EX.aa;
  if (!$("#hVis").value) { $("#hVis").value = KIT.lang === "en" ? "Have a nice weekend!" : "Trevlig helg!"; $("#hSec").value = KIT.lang === "en" ? "meet at the old oak at 7" : "ses vid eken klockan 7"; }
  if (!$("#url").value) $("#url").value = "https://exempel.se";
  analyse(); checkUrl();
});
