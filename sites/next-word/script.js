/* Next-word lab: a word-level trigram model with back-off, trained in the browser.
   Shows the distribution for the next word and how temperature, top-k and top-p reshape it before sampling. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Hur väljer en AI nästa ord?", h: "Nästa ord", back: "← Alla sidor", h1: "Hur väljer en AI nästa ord?",
    lead: "En språkmodell skriver ett ord (en token) i taget. För varje steg räknar den fram hur sannolikt varje möjligt nästa ord är, och sedan lottas ett av dem. Här tränas en liten modell direkt i din webbläsare genom att räkna vilka ord som brukar följa på varandra.",
    corpusL: "Träna på", cHem: "Hemsöborna – August Strindberg (1887)", cTop: "Sagor – Zacharias Topelius (1847)", cAlice: "Alice i Underlandet – Lewis Carroll (engelska)", cOwn: "Egen text …",
    ownP: "Klistra in en text att träna på (minst några stycken) …", train: "Träna modellen", promptL: "Början på texten", promptP: "Skriv några ord …", start: "Börja här",
    step: "Nästa ord ▶", gen: "Skriv 25 ord", undo: "↶ Ångra", temp: "Temperatur", distH: "Sannolikheter för nästa ord",
    lgRaw: "sannolikhet i träningstexten", lgAdj: "efter temperatur, top-k och top-p", lgPick: "valt ord",
    howH: "Så fungerar knapparna", realH: "Skillnaden mot en riktig AI",
    stats: "{w} ord tränade · {v} olika ord · {n} ordtrillingar · {ms} ms", loading: "Laddar och tränar …", tooShort: "Texten är för kort – klistra in mer.",
    ctx3: "Modellen tittar på de två senaste orden: ”{c}”", ctx2: "”{c2}” har inte setts tillräckligt ofta – modellen tittar bara på det senaste ordet: ”{c}”", ctx1: "Inga tidigare ord att gå på – modellen väljer bland vanliga ord.",
    cut: "bortfiltrerat", greedy: "Temperatur 0 = välj alltid det mest sannolika ordet (blir ofta upprepande).",
    how: [["Temperatur", "Delar ”säkerheten” i fördelningen. Under 1 blir de vanligaste orden ännu vanligare (förutsägbart, tråkigt). Över 1 jämnas det ut (kreativt men ofta nonsens). 0 väljer alltid toppen."], ["top-k", "Behåll bara de k mest sannolika orden och lotta bland dem."], ["top-p", "Behåll de mest sannolika orden tills deras sammanlagda sannolikhet når p (till exempel 90 %). Antalet ord anpassas efter hur säker modellen är."]],
    real: "<p>Den här modellen räknar bara ordtrillingar: den ser <b>två</b> ord bakåt. En riktig språkmodell (till exempel Claude) är ett neuralt nätverk som kan väga in tusentals tokens bakåt. Den har lärt sig mönster i en enorm mängd text och kan därför hålla en röd tråd, svara på frågor och följa instruktioner.</p><p>Men <b>sista steget är detsamma</b>: en sannolikhetsfördelning över nästa token, som formas med temperatur och top-p och sedan lottas. Riktiga modeller räknar också i <i>tokens</i> (orddelar som ”sann·olik·het”), inte i hela ord.</p>",
    src: "Texterna är fria att använda (public domain)." },
  en: { title: "How does an AI pick the next word?", h: "Next word", back: "← All sites", h1: "How does an AI pick the next word?",
    lead: "A language model writes one word (token) at a time. At each step it works out how likely every possible next word is, and then one of them is drawn at random. Here a small model is trained right in your browser by counting which words tend to follow each other.",
    corpusL: "Train on", cHem: "Hemsöborna – August Strindberg (Swedish, 1887)", cTop: "Fairy tales – Zacharias Topelius (Swedish, 1847)", cAlice: "Alice in Wonderland – Lewis Carroll", cOwn: "Your own text …",
    ownP: "Paste a text to train on (at least a few paragraphs) …", train: "Train the model", promptL: "Start of the text", promptP: "Type a few words …", start: "Start here",
    step: "Next word ▶", gen: "Write 25 words", undo: "↶ Undo", temp: "Temperature", distH: "Probabilities for the next word",
    lgRaw: "probability in the training text", lgAdj: "after temperature, top-k and top-p", lgPick: "chosen word",
    howH: "What the controls do", realH: "How a real AI differs",
    stats: "{w} words trained · {v} different words · {n} word triples · {ms} ms", loading: "Loading and training …", tooShort: "The text is too short – paste more.",
    ctx3: "The model looks at the last two words: “{c}”", ctx2: "“{c2}” has not been seen often enough – the model only looks at the last word: “{c}”", ctx1: "No previous words to go on – the model picks among common words.",
    cut: "filtered out", greedy: "Temperature 0 = always pick the most likely word (often gets repetitive).",
    how: [["Temperature", "Divides the model's \"confidence\". Below 1 the most common words become even more common (predictable, dull). Above 1 it evens out (creative but often nonsense). 0 always picks the top word."], ["top-k", "Keep only the k most likely words and draw among them."], ["top-p", "Keep the most likely words until their total probability reaches p (for example 90 %). The number of words adapts to how sure the model is."]],
    real: "<p>This model only counts word triples: it sees <b>two</b> words back. A real language model (such as Claude) is a neural network that can weigh thousands of tokens back. It has learned patterns from a huge amount of text, so it can keep a thread, answer questions and follow instructions.</p><p>But <b>the last step is the same</b>: a probability distribution over the next token, shaped with temperature and top-p, then drawn at random. Real models also work in <i>tokens</i> (word pieces like \"prob·abil·ity\"), not whole words.</p>",
    src: "The texts are free to use (public domain)." }
};

/* ---------- model ---------- */
const TOK = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*|[.,!?;:]/gu;
const tokenize = s => (s.match(TOK) || []).map(w => w.toLowerCase());
let M = null;
function train(text) {
  const t0 = performance.now(), toks = tokenize(text);
  const caps = new Map(); // how often each word is written with a capital letter (names stay capitalised)
  for (const m of text.matchAll(TOK)) { const w = m[0], lw = w.toLowerCase(), c = caps.get(lw) || [0, 0]; c[0]++; if (w[0] !== lw[0]) c[1]++; caps.set(lw, c); }
  const uni = new Map(), bi = new Map(), tri = new Map();
  const inc = (m, k, w) => { let x = m.get(k); if (!x) m.set(k, x = new Map()); x.set(w, (x.get(w) || 0) + 1); };
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i];
    uni.set(w, (uni.get(w) || 0) + 1);
    if (i >= 1) inc(bi, toks[i - 1], w);
    if (i >= 2) inc(tri, toks[i - 2] + " " + toks[i - 1], w);
  }
  const proper = new Set([...caps].filter(([w, [n, up]]) => n >= 2 && up / n > 0.8 && /\p{L}/u.test(w)).map(([w]) => w));
  return { uni, bi, tri, proper, n: toks.length, ms: Math.round(performance.now() - t0) };
}
const total = m => { let s = 0; for (const v of m.values()) s += v; return s; };
function nextDist(history) {
  const a = history[history.length - 2], b = history[history.length - 1];
  let m = null, level = 1;
  if (a && b && M.tri.has(a + " " + b) && total(M.tri.get(a + " " + b)) >= 2) { m = M.tri.get(a + " " + b); level = 3; }
  else if (b && M.bi.has(b)) { m = M.bi.get(b); level = 2; }
  else { m = M.uni; level = 1; }
  const tot = total(m);
  let list = [...m].map(([w, c]) => ({ w, p: c / tot })).sort((x, y) => y.p - x.p);
  if (level === 1) list = list.slice(0, 200);
  return { list, level, ctx: level === 3 ? `${a} ${b}` : b || "" };
}
function shape(list, T, k, p) {
  let adj;
  if (T <= 0.001) adj = list.map((x, i) => ({ ...x, q: i === 0 ? 1 : 0 }));
  else { const w = list.map(x => Math.pow(x.p, 1 / T)), s = w.reduce((a, b) => a + b, 0); adj = list.map((x, i) => ({ ...x, q: w[i] / s })); }
  adj.sort((x, y) => y.q - x.q);
  let cum = 0;
  adj.forEach((x, i) => { x.keep = i < k && (cum < p || i === 0); cum += x.q; });
  const s = adj.filter(x => x.keep).reduce((a, x) => a + x.q, 0);
  adj.forEach(x => { x.q2 = x.keep ? x.q / s : 0; });
  return adj;
}
function sample(adj) { let r = Math.random(), acc = 0; for (const x of adj) { if (!x.keep) continue; acc += x.q2; if (r <= acc) return x; } return adj.find(x => x.keep); }

/* ---------- text and UI ---------- */
let words = [], startLen = 0, lastPick = null;
const NOSPACE = /^[.,!?;:]$/;
function renderText() {
  let out = "", cap = true;
  words.forEach((w, i) => {
    const up = (cap || (M && M.proper.has(w))) && /\p{L}/u.test(w);
    let s = up ? w[0].toUpperCase() + w.slice(1) : w;
    if (/^i(['’].*)?$/.test(w) && $("#corpus").value === "en-alice") s = "I" + w.slice(1);
    cap = /^[.!?]$/.test(w) ? true : /\p{L}/u.test(w) ? false : cap;
    out += (i && !NOSPACE.test(w) ? " " : "") + (i >= startLen ? `<mark class="${i === words.length - 1 ? "new" : ""}">${E(s)}</mark>` : E(s));
  });
  $("#text").innerHTML = out || "…";
}
function renderDist() {
  if (!M) return;
  const { list, level, ctx } = nextDist(words);
  const T = +$("#temp").value, k = +$("#k").value, p = +$("#p").value;
  const adj = shape(list, T, k, p), show = adj.slice(0, 14), max = Math.max(...show.map(x => Math.max(x.p, x.q2)), 0.01);
  $("#ctx").textContent = level === 3 ? t("ctx3", { c: ctx }) : level === 2 ? t("ctx2", { c2: words.slice(-2).join(" "), c: ctx }) : t("ctx1");
  $("#dist").innerHTML = show.map(x => `<li class="${x.keep ? "" : "cut"}${lastPick && lastPick === x.w ? " pick" : ""}"><span class="w">${E(x.w)}</span><span class="bars"><i class="b0" style="width:${(x.p / max * 100).toFixed(1)}%"></i><i class="b1" style="width:${(x.q2 / max * 100).toFixed(1)}%"></i></span><span class="pct">${(x.p * 100).toFixed(1)} % → ${x.keep ? (x.q2 * 100).toFixed(1) + " %" : E(t("cut"))}</span></li>`).join("");
  return adj;
}
function stepOnce() {
  if (!M) return;
  const adj = renderDist(), pick = sample(adj);
  if (!pick) return;
  words.push(pick.w); lastPick = null; renderText();
  lastPick = pick.w;
  renderDist();
  // show which word was picked in the previous distribution: re-render that list with the pick highlighted
  const prev = shape(nextDist(words.slice(0, -1)).list, +$("#temp").value, +$("#k").value, +$("#p").value);
  const show = prev.slice(0, 14), max = Math.max(...show.map(x => Math.max(x.p, x.q2)), 0.01);
  $("#dist").innerHTML = show.map(x => `<li class="${x.keep ? "" : "cut"}${x.w === pick.w ? " pick" : ""}"><span class="w">${E(x.w)}</span><span class="bars"><i class="b0" style="width:${(x.p / max * 100).toFixed(1)}%"></i><i class="b1" style="width:${(x.q2 / max * 100).toFixed(1)}%"></i></span><span class="pct">${(x.p * 100).toFixed(1)} % → ${x.keep ? (x.q2 * 100).toFixed(1) + " %" : E(t("cut"))}</span></li>`).join("") + (show.some(x => x.w === pick.w) ? "" : `<li class="pick"><span class="w">${E(pick.w)}</span><span class="bars"></span><span class="pct">${(pick.q2 * 100).toFixed(2)} %</span></li>`);
}
const DEFAULT = { "sv-hemsoborna": "carlsson gick in i", "sv-topelius": "det var en gång en", "en-alice": "alice was beginning to", own: "" };
function setPrompt(text) { words = tokenize(text); startLen = words.length; lastPick = null; renderText(); renderDist(); }
async function load(name) {
  $("#stats").textContent = t("loading");
  let text;
  if (name === "own") { $("#ownBox").hidden = false; text = $("#ownText").value; if (!text.trim()) { $("#stats").textContent = ""; return; } }
  else { $("#ownBox").hidden = true; text = await fetch(`corpus/${name}.txt`).then(r => r.text()); }
  if (tokenize(text).length < 50) { $("#stats").textContent = t("tooShort"); return; }
  M = train(text);
  $("#stats").textContent = t("stats", { w: M.n.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB"), v: M.uni.size.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB"), n: [...M.tri.values()].reduce((a, m) => a + m.size, 0).toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB"), ms: M.ms }) + (name !== "own" ? " · " + t("src") : "");
  const p0 = name === "own" ? tokenize(text).slice(0, 3).join(" ") : DEFAULT[name];
  $("#prompt").value = p0; setPrompt(p0);
}
for (const [id, out, f] of [["temp", "tempV", v => (+v).toFixed(2)], ["k", "kV", v => v], ["p", "pV", v => (+v).toFixed(2)]]) $("#" + id).addEventListener("input", e => { $("#" + out).textContent = f(e.target.value); lastPick = null; renderDist(); });
$("#corpus").addEventListener("change", e => load(e.target.value));
$("#train").addEventListener("click", () => load("own"));
$("#setPrompt").addEventListener("click", () => setPrompt($("#prompt").value));
$("#prompt").addEventListener("keydown", e => { if (e.key === "Enter") setPrompt($("#prompt").value); });
$("#step").addEventListener("click", stepOnce);
$("#gen").addEventListener("click", async () => { for (let i = 0; i < 25; i++) { stepOnce(); await new Promise(r => setTimeout(r, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 60)); } });
$("#undo").addEventListener("click", () => { if (words.length > startLen) { words.pop(); lastPick = null; renderText(); renderDist(); } });
KIT.i18n(D, () => {
  $("#how").innerHTML = t("how").map(([a, b]) => `<dt>${E(a)}</dt><dd>${E(b)}</dd>`).join("");
  $("#real").innerHTML = t("real");
  if (!M) load($("#corpus").value); else { renderDist(); }
});
