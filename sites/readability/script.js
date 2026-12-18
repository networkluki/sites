/* Läsbarhetskollen: LIX (Björnsson), OVIX and, for English, Flesch Reading Ease; marks long sentences, long words and
   words with plainer alternatives. Everything runs locally. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Läsbarhetskollen", h: "Läsbarhetskollen", back: "← Alla sidor", h1: "Läsbarhetskollen",
    lead: "Hur svår är din text? Klistra in den och få LIX-värde, långa meningar och långa ord markerade och förslag på enklare ord. Fungerar för svenska och engelska.",
    exL: "Exempel:", exGov: "Myndighetstext", exPlain: "Samma sak på klarspråk", exKids: "Barnbok", langL: "Textens språk", langAuto: "Automatiskt", langSv: "Svenska", langEn: "Engelska",
    txtH: "Din text", privacy: "Texten analyseras bara i din webbläsare och skickas ingenstans.", resH: "Resultat",
    markH: "Texten markerad", lgLong: "lång mening (över 25 ord)", lgVlong: "mycket lång mening (över 35 ord)", lgWord: "långt ord (över 6 bokstäver)", lgPlain: "ord som har ett enklare alternativ",
    tipsH: "Tips för din text", longH: "Längsta meningarna", aboutH: "Om måtten", lixH: "LIX, läsbarhetsindex",
    lix1: "LIX togs fram av pedagogen Carl-Hugo Björnsson på 1960-talet. Det räknas som genomsnittligt antal ord per mening plus andelen långa ord (fler än sex bokstäver) i procent. Måttet säger bara något om meningslängd och ordlängd, inte om texten är logisk eller om läsaren känner till ämnet.",
    lixLevel: "Nivå", lixEx: "Typiskt för", ovixH: "OVIX, ordvariationsindex",
    ovix1: "OVIX mäter hur många olika ord texten innehåller i förhållande till hur lång den är. Högt värde betyder ett varierat och ofta krävande ordförråd. Måttet blir stabilt först i texter med några hundra ord.",
    fleschH: "Flesch, för engelska", flesch1: "Flesch Reading Ease räknar med meningslängd och antal stavelser per ord. 60–70 motsvarar vanlig engelsk text, över 80 är lätt och under 30 mycket svårt. Stavelserna räknas ungefärligt.",
    limits: "Inget av måtten ersätter att någon i målgruppen läser texten. Korta meningar och vanliga ord hjälper, men en text kan ha lågt LIX och ändå vara svår att förstå.",
    lvl: [["under 30", "Mycket lätt", "barnböcker och lättlästa texter"], ["30–40", "Lätt", "skönlitteratur och populärtidningar"], ["40–50", "Medelsvår", "vanlig tidningstext"], ["50–60", "Svår", "typiskt för myndighetstexter"], ["över 60", "Mycket svår", "byråkratsvenska och forskningstexter"]],
    empty: "Skriv eller klistra in en text för att se resultatet.", lixNow: "LIX",
    st: { words: "Ord", sents: "Meningar", wps: "Ord per mening", long: "Långa ord", ovix: "OVIX", flesch: "Flesch", time: "Lästid", uniq: "Olika ord" },
    min: "{n} min", sec: "under 1 min", short: "för kort text", fl: [[90, "mycket lätt"], [80, "lätt"], [70, "ganska lätt"], [60, "normal"], [50, "ganska svår"], [30, "svår"], [-999, "mycket svår"]],
    detected: "Upptäckt språk: {l}", sv: "svenska", en: "engelska",
    tipShort: "Korta meningarna. Snittet är {n} ord per mening. Sikta på 15–20 och dela meningar som innehåller flera tankar.",
    tipLongS: "{n} meningar har fler än 25 ord. De är markerade i texten och listade bland de längsta meningarna.", tipLongS1: "En mening har fler än 25 ord. Den är markerad i texten.",
    tipWords: "{p} % av orden är långa. Byt långa sammansättningar mot kortare ord där det går, eller dela upp dem: ”ansökningsförfarandet” blir ”hur du ansöker”.",
    tipNoun: "Texten har många substantiv som kan vara verb i förklädnad ({n} st, till exempel ”{w}”). Skriv med verb: ”utbetalning sker” blir ”vi betalar ut”.",
    tipPlain: "<code>{w}</code> kan ofta bytas mot <code>{s}</code>{c}.", times: " ({n} gånger)",
    tipGood: "✅ Texten är lättläst. Meningarna är korta och de flesta ord är vanliga.",
    tipAlways: "Skriv aktivt och tilltala läsaren med ”du”: ”vi skickar beslutet till dig” i stället för ”beslutet tillställs sökanden”.",
    words: "{n} ord" },
  en: { title: "Readability checker", h: "Readability checker", back: "← All sites", h1: "Readability checker",
    lead: "How hard is your text? Paste it in to get a LIX score, long sentences and long words marked and suggestions for simpler words. Works for Swedish and English.",
    exL: "Examples:", exGov: "Official text", exPlain: "The same in plain language", exKids: "Children's book", langL: "Text language", langAuto: "Automatic", langSv: "Swedish", langEn: "English",
    txtH: "Your text", privacy: "The text is only analysed in your browser and is not sent anywhere.", resH: "Result",
    markH: "The text marked up", lgLong: "long sentence (over 25 words)", lgVlong: "very long sentence (over 35 words)", lgWord: "long word (over 6 letters)", lgPlain: "word with a simpler alternative",
    tipsH: "Tips for your text", longH: "Longest sentences", aboutH: "About the measures", lixH: "LIX, readability index",
    lix1: "LIX was developed by the Swedish educator Carl-Hugo Björnsson in the 1960s. It is the average number of words per sentence plus the share of long words (more than six letters) in per cent. It only says something about sentence and word length, not whether the text is logical or the reader knows the subject.",
    lixLevel: "Level", lixEx: "Typical of", ovixH: "OVIX, word variation index",
    ovix1: "OVIX measures how many different words the text has relative to its length. A high value means a varied and often demanding vocabulary. It only becomes stable in texts of a few hundred words.",
    fleschH: "Flesch, for English", flesch1: "Flesch Reading Ease uses sentence length and syllables per word. 60–70 is ordinary English text, above 80 is easy and below 30 very hard. Syllables are counted approximately.",
    limits: "None of these replaces having someone from the audience read the text. Short sentences and common words help, but a text can have a low LIX and still be hard to understand.",
    lvl: [["below 30", "Very easy", "children's books and easy-to-read texts"], ["30–40", "Easy", "fiction and popular magazines"], ["40–50", "Medium", "ordinary newspaper text"], ["50–60", "Hard", "typical of official texts"], ["above 60", "Very hard", "bureaucratic and academic text"]],
    empty: "Write or paste a text to see the result.", lixNow: "LIX",
    st: { words: "Words", sents: "Sentences", wps: "Words per sentence", long: "Long words", ovix: "OVIX", flesch: "Flesch", time: "Reading time", uniq: "Different words" },
    min: "{n} min", sec: "under 1 min", short: "text too short", fl: [[90, "very easy"], [80, "easy"], [70, "fairly easy"], [60, "standard"], [50, "fairly difficult"], [30, "difficult"], [-999, "very difficult"]],
    detected: "Detected language: {l}", sv: "Swedish", en: "English",
    tipShort: "Shorten the sentences. The average is {n} words per sentence. Aim for 15–20 and split sentences that hold several ideas.",
    tipLongS: "{n} sentences have more than 25 words. They are marked in the text and listed among the longest sentences.", tipLongS1: "One sentence has more than 25 words. It is marked in the text.",
    tipWords: "{p}% of the words are long. Replace long words with shorter ones where you can.",
    tipNoun: "The text has many nouns that may be verbs in disguise ({n}, for example “{w}”). Use verbs: “payment will be made” becomes “we will pay”.",
    tipPlain: "<code>{w}</code> can often be replaced with <code>{s}</code>{c}.", times: " ({n} times)",
    tipGood: "✅ The text is easy to read. The sentences are short and most words are common.",
    tipAlways: "Write actively and address the reader as “you”: “we will send you the decision” instead of “the decision will be forwarded to the applicant”.",
    words: "{n} words" }
};
const EX = {
  sv: {
    gov: "Med anledning av att Ni inkommit med en ansökan om ekonomiskt bistånd vill förvaltningen informera om att handläggningen av ärendet kommer att påbörjas först efter det att samtliga erforderliga handlingar har inkommit till förvaltningen. I enlighet med gällande riktlinjer erhåller sökanden ett skriftligt beslut, vilket tillställs vederbörande per post, i syfte att möjliggöra en eventuell överklagan inom föreskriven tid. Beträffande utbetalning av beviljat bistånd sker denna normalt sett i samband med den ordinarie utbetalningsdagen, under förutsättning att inga ytterligare kompletteringar erfordras.",
    plain: "Tack för din ansökan om ekonomiskt bistånd. Vi börjar arbeta med den när vi har fått alla papper som behövs. Du får vårt beslut med posten. Om du inte håller med om beslutet kan du överklaga det. I beslutet står det hur du gör och hur lång tid du har på dig.\n\nOm du får bistånd betalar vi ut pengarna på den vanliga utbetalningsdagen. Det gäller om vi inte behöver fler uppgifter från dig.",
    kids: "Lisa har en katt. Katten heter Moln. Moln är vit och mjuk.\n\nVarje morgon hoppar Moln upp i Lisas säng. Då vaknar Lisa och skrattar.\n– God morgon, Moln! säger hon.\nMoln spinner högt. Sedan äter de frukost tillsammans."
  },
  en: {
    gov: "In accordance with the provisions set out in the aforementioned regulations, applicants are hereby advised that the processing of applications will not commence prior to the receipt of all documentation deemed necessary by the administration. Subsequently, a written determination will be forwarded to the applicant by post in order to facilitate the submission of an appeal within the prescribed time limit, should such an appeal be considered appropriate. Remuneration of approved assistance will normally be made in conjunction with the ordinary payment date, provided that no further supplementary information is required.",
    plain: "Thank you for your application. We will start working on it when we have all the papers we need. We will send you our decision by post. If you do not agree with it, you can appeal. The decision tells you how to do that and how long you have.\n\nIf you get support, we will pay it on the usual payment day. This applies if we do not need more information from you.",
    kids: "Lisa has a cat. The cat is called Cloud. Cloud is white and soft.\n\nEvery morning Cloud jumps onto Lisa's bed. Then Lisa wakes up and laughs.\n\"Good morning, Cloud!\" she says.\nCloud purrs loudly. Then they eat breakfast together."
  }
};
/* plainer alternatives: [pattern, suggestion] */
const PLAIN = {
  sv: [["erhåll(?:a|er|it|s|es|its)?", "få"], ["tillhandahåll(?:a|er|it|s|es)?", "ge, ordna"], ["i enlighet med", "enligt"], ["beträffande", "om"], ["inneha(?:r|ft|s)?", "ha"],
    ["påbörja(?:r|s|t|de|des)?", "börja"], ["avseende", "om, gäller"], ["emellertid", "men"], ["samtliga", "alla"], ["inkomm(?:a|er|it|mit)", "komma in, skicka in"], ["föreligg(?:a|er)", "finnas"],
    ["vederbörande", "den det gäller, du"], ["erforderlig(?:a|t)?", "som behövs"], ["erfordra(?:s|r|des)?", "behövas"], ["därest", "om"], ["i syfte att", "för att"], ["med anledning av", "eftersom"],
    ["tillställ(?:a|s|es|des|ts)?", "skicka"], ["delge(?:r|s)?", "berätta, informera"], ["torde", "bör, troligen"], ["icke", "inte"], ["huruvida", "om"], ["såsom", "som"],
    ["möjliggöra", "göra det möjligt"], ["normalt sett", "oftast"], ["under förutsättning att", "om"], ["i samband med", "när, vid"], ["ytterligare", "fler, mer"], ["sökanden", "du"],
    ["vidta(?:ga|git|gits|s)?", "göra"], ["verkställ(?:a|er|s|des|ts)?", "genomföra, göra"], ["förrätta(?:r|s)?", "göra"], ["föreskriv(?:en|na|et)", "som gäller"], ["därutöver", "dessutom"], ["åtnjuta", "ha, få"], ["anmoda(?:s|r)?", "be"]],
  en: [["utili[sz](?:e|es|ed|ing|ation)", "use"], ["commence(?:s|d)?", "start"], ["in order to", "to"], ["prior to", "before"], ["subsequently", "later"], ["approximately", "about"],
    ["endeavou?r(?:s|ed)?", "try"], ["facilitate(?:s|d)?", "help"], ["regarding", "about"], ["in the event that", "if"], ["notwithstanding", "despite"], ["henceforth", "from now on"],
    ["aforementioned", "this, these"], ["purchase(?:s|d)?", "buy"], ["in accordance with", "under, following"], ["hereby", "(leave out)"], ["deem(?:ed|s)?", "think, consider"],
    ["sufficient", "enough"], ["terminate(?:s|d)?", "end"], ["prescribed", "set"], ["determination", "decision"], ["documentation", "documents, papers"], ["remuneration", "pay"],
    ["whilst", "while"], ["in respect of", "about, for"], ["in conjunction with", "with, at"], ["provided that", "if"], ["supplementary", "extra"], ["ascertain", "find out"], ["forthwith", "now, at once"]]
};
const ABBR = /(?:^|\s)(?:t\.ex|bl\.a|m\.m|dvs|osv|s\.k|ca|o\.s\.v|d\.v\.s|m\.fl|p\.g\.a|f\.d|t\.o\.m|fr\.o\.m|jfr|resp|kap|nr|tel|e\.g|i\.e|etc|mr|mrs|ms|dr|prof|st|vs|no|approx|cf|al)\.$/i;
const FUNC = {
  sv: new Set("och att det som en är på för med inte av till den har de jag vi ett om kan men så var ska från eller när du hon han sig man också efter vid".split(" ")),
  en: new Set("the and of to a in is that it for on with as are this be was you not have they at by from but or we can will an his her if".split(" "))
};

/* ---------- analysis ---------- */
const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu;
function sentences(text) {
  const out = []; let start = 0;
  const re = /([.!?:…]+)(["”’)\]]*)(\s+|$)|\n\s*\n|\n(?=\s*[–—-]\s)/g; let m;
  while ((m = re.exec(text))) {
    const end = m.index + (m[1] ? m[1].length + m[2].length : 0);
    const chunk = text.slice(start, end);
    if (m[1] && m[1] === "." && ABBR.test(" " + text.slice(Math.max(start, m.index - 12), m.index + 1))) continue; // abbreviation, not a sentence end
    if (/[\p{L}\p{N}]/u.test(chunk)) out.push({ s: start, e: end });
    start = m.index + m[0].length;
    if (m[0].length === 0) re.lastIndex++;
  }
  if (/[\p{L}\p{N}]/u.test(text.slice(start))) out.push({ s: start, e: text.length });
  return out;
}
function syllables(w) {
  w = w.toLowerCase().replace(/[^a-z]/g, ""); if (!w) return 0; if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const m = w.match(/[aeiouy]{1,2}/g); return Math.max(1, m ? m.length : 1);
}
function detect(words) {
  let sv = 0, en = 0; for (const w of words) { const l = w.toLowerCase(); if (FUNC.sv.has(l)) sv++; if (FUNC.en.has(l)) en++; }
  if (/[åäö]/i.test(words.join(""))) sv += 2;
  return en > sv ? "en" : "sv";
}
function analyse(text, forced) {
  const sents = sentences(text), words = [];
  for (const m of text.matchAll(WORD)) words.push({ w: m[0], s: m.index, e: m.index + m[0].length, letters: (m[0].match(/\p{L}/gu) || []).length });
  const lang = forced === "auto" ? detect(words.map(x => x.w)) : forced;
  const O = words.length, M = Math.max(1, sents.length), L = words.filter(x => x.letters > 6).length;
  const uniq = new Set(words.map(x => x.w.toLowerCase())).size;
  const lix = O ? O / M + L * 100 / O : 0;
  const ovix = O > 1 && uniq < O ? Math.log(O) / Math.log(2 - Math.log(uniq) / Math.log(O)) : null;
  const syl = words.reduce((a, x) => a + syllables(x.w), 0);
  const flesch = O ? 206.835 - 1.015 * (O / M) - 84.6 * (syl / O) : null;
  // per sentence word counts
  let wi = 0; for (const s of sents) { s.n = 0; while (wi < words.length && words[wi].s < s.e) { if (words[wi].s >= s.s) s.n++; wi++; } }
  // plain-language hits
  const hits = [];
  for (const [p, sug] of PLAIN[lang]) { const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${p})(?![\\p{L}\\p{N}])`, "giu"); for (const m of text.matchAll(re)) hits.push({ s: m.index, e: m.index + m[0].length, w: m[0], sug, key: p }); }
  const nounRe = lang === "sv" ? /(?:ning|ningen|ningar|ningarna|andet|endet|else|elsen)$/i : /(?:tion|tions|ment|ments|ance|ence)$/i;
  const nouns = words.filter(x => x.letters >= 8 && nounRe.test(x.w));
  return { lang, sents, words, O, M: sents.length, L, uniq, lix, ovix, flesch, hits, nouns };
}

/* ---------- rendering ---------- */
const nf = (v, d = 0) => v.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
const BANDS = ["#2f9e6e", "#7cbf4a", "#e0b43a", "#e2823c", "#d1495b"];
const lvlIdx = lix => lix < 30 ? 0 : lix < 40 ? 1 : lix < 50 ? 2 : lix < 60 ? 3 : 4;
function render() {
  const text = $("#txt").value, a = analyse(text, $("#tlang").value);
  KIT.store.set("rd:text", text);
  $("#scaleBody").innerHTML = t("lvl").map((r, i) => `<tr${a.O && lvlIdx(a.lix) === i ? ' class="cur"' : ""}><td>${E(r[0])}</td><td>${E(r[1])}</td><td>${E(r[2])}</td></tr>`).join("");
  if (!a.O) { $("#score").innerHTML = `<p class="muted">${E(t("empty"))}</p>`; $("#gauge").innerHTML = ""; $("#stats").innerHTML = ""; $("#marked").textContent = ""; $("#tips").innerHTML = ""; $("#longest").innerHTML = ""; return; }
  const li = lvlIdx(a.lix), lv = t("lvl")[li];
  $("#score").innerHTML = `<span class="big" aria-label="LIX ${nf(a.lix)}">${nf(a.lix)}</span><span class="lvl">${E(lv[1])}</span><span class="ex">${E(lv[2])} · ${E(t("detected", { l: t(a.lang) }))}</span>`;
  const pos = Math.min(70, Math.max(10, a.lix)); // scale 10–70
  $("#gauge").innerHTML = BANDS.map((c, i) => `<i style="background:${c};flex:${i === 0 ? 2 : 1}"></i>`).join("") + `<span class="mk" style="left:${(pos - 10) / 60 * 100}%"></span>`;
  const S = t("st"), mins = a.O / 200;
  const stats = [[S.words, nf(a.O)], [S.sents, nf(a.M)], [S.wps, nf(a.O / Math.max(1, a.M), 1)], [S.long, nf(a.L / a.O * 100) + " %", t("words", { n: nf(a.L) })], [S.uniq, nf(a.uniq)],
    [S.ovix, a.ovix == null || a.O < 30 ? "–" : nf(a.ovix, 1), a.O < 100 ? t("short") : ""], [S.time, mins < 1 ? t("sec") : t("min", { n: nf(Math.round(mins)) })]];
  if (a.lang === "en" && a.flesch != null) { const f = a.flesch, lab = t("fl").find(x => f >= x[0])[1]; stats.splice(6, 0, [S.flesch, nf(f), lab]); }
  $("#stats").innerHTML = stats.map(([k, v, sub]) => `<div><dt>${E(k)}</dt><dd>${E(v)}${sub ? `<small>${E(sub)}</small>` : ""}</dd></div>`).join("");
  marked(text, a); tips(a); longest(text, a);
}
function marked(text, a) {
  // per character annotations, then emit runs
  const n = text.length, sc = new Uint8Array(n), lw = new Uint8Array(n), pl = new Int16Array(n).fill(-1);
  for (const s of a.sents) { const v = s.n > 35 ? 2 : s.n > 25 ? 1 : 0; if (v) sc.fill(v, s.s, s.e); }
  for (const w of a.words) if (w.letters > 6) lw.fill(1, w.s, w.e);
  a.hits.forEach((h, i) => { for (let k = h.s; k < h.e; k++) pl[k] = i; });
  let html = "", i = 0;
  while (i < n) {
    let j = i + 1; while (j < n && sc[j] === sc[i] && lw[j] === lw[i] && pl[j] === pl[i]) j++;
    let chunk = E(text.slice(i, j));
    if (lw[i]) chunk = `<span class="lw">${chunk}</span>`;
    if (pl[i] >= 0) chunk = `<mark title="${E(a.hits[pl[i]].sug)}">${chunk}</mark>`;
    if (sc[i]) chunk = `<span class="s ${sc[i] === 2 ? "vlong" : "long"}">${chunk}</span>`;
    html += chunk; i = j;
  }
  $("#marked").innerHTML = html;
}
function tips(a) {
  const out = [], wps = a.O / Math.max(1, a.M), longS = a.sents.filter(s => s.n > 25).length, lp = a.L / a.O * 100;
  if (wps > 20) out.push(E(t("tipShort", { n: nf(wps, 1) })));
  if (longS) out.push(E(t(longS === 1 ? "tipLongS1" : "tipLongS", { n: longS })));
  if (lp > 30) out.push(E(t("tipWords", { p: nf(lp) })));
  if (a.nouns.length / a.O > 0.03 && a.nouns.length >= 3) out.push(E(t("tipNoun", { n: a.nouns.length, w: a.nouns.slice().sort((x, y) => y.letters - x.letters)[0].w })));
  const seen = new Map(); for (const h of a.hits) { const k = h.key; const e = seen.get(k) || { w: h.w.toLowerCase(), sug: h.sug, c: 0 }; e.c++; seen.set(k, e); }
  for (const e of seen.values()) out.push(t("tipPlain", { w: E(e.w), s: E(e.sug), c: e.c > 1 ? E(t("times", { n: e.c })) : "" }));
  const good = !out.length && a.lix < 40;
  out.push(E(t("tipAlways")));
  $("#tips").innerHTML = (good ? `<li class="good">${E(t("tipGood"))}</li>` : "") + out.map(x => `<li>${x}</li>`).join("");
}
function longest(text, a) {
  const top = a.sents.slice().sort((x, y) => y.n - x.n).slice(0, 5).filter(s => s.n > 0);
  $("#longest").innerHTML = top.map(s => `<li><b>${E(t("words", { n: s.n }))}</b>${E(text.slice(s.s, s.e).trim())}</li>`).join("");
}

/* ---------- wiring ---------- */
let timer = 0;
$("#txt").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(render, 200); });
$("#tlang").addEventListener("change", render);
$$("[data-ex]").forEach(b => b.addEventListener("click", () => { $("#txt").value = EX[KIT.lang === "en" ? "en" : "sv"][b.dataset.ex]; render(); }));
KIT.i18n(D, () => { if (!$("#txt").value) $("#txt").value = KIT.store.get("rd:text", "") || EX[KIT.lang === "en" ? "en" : "sv"].gov; render(); });
