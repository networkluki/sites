/* Tokenizern: shows how different LLM tokenizers split text (transformers.js tokenizers in a Web Worker, see ../_kit/ai.js). */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Tokenizern", h: "Tokenizern", back: "← Alla sidor", h1: "Tokenizern: så ser en AI text",
    lead: "En språkmodell läser inte bokstäver eller ord utan tokens, bitar av text som finns i modellens ordlista. Vanliga engelska ord är ofta en token, medan ovanliga och svenska ord delas upp i flera. Antalet tokens styr både hur mycket text som får plats och vad det kostar.",
    tkL: "Tokenizer", rawL: "Visa råa tokens", txtL: "Text", tokNote: "Varje ruta är en token, och numret är dess id i ordlistan. ⟨C3⟩ betyder en enstaka byte: å, ä och ö är två byte i UTF-8 och delas ibland mellan tokens.",
    svenH: "Svenska kontra engelska", svenLead: "Samma mening på båda språken med den valda tokenizern.", cmpH: "Jämför tokenizers", cmpLead: "Räkna texten ovan med alla fem. Laddar ner 2–10 MB per tokenizer första gången.", cmpB: "Jämför alla",
    st: { tok: "tokens", ch: "tecken", cpt: "tecken per token", w: "ord" }, dl: "Laddar ner {f}: {p} av {t} MB", loading: "Laddar tokenizern …", err: "Kunde inte ladda tokenizern: {e}",
    th: ["Svenska", "tokens", "Engelska", "tokens"], cth: ["Tokenizer", "Tokens", "Tecken per token"], more: "{p} fler på svenska",
    k: { "gpt-4o": "GPT-4o (o200k)", "gpt-4": "GPT-4 / GPT-3.5 (cl100k)", llama3: "Llama 3", bert: "BERT flerspråkig", claude: "Claude 2 (äldre, 2023)" },
    howH: "Bra att veta", how1: "GPT-4o, GPT-4 och Llama 3 använder byte-par-kodning (BPE). De vanligaste bokstavskombinationerna i träningstexten slås ihop till tokens, och därför får engelska flest hela ord. BERT använder WordPiece, där ## betyder att token fortsätter ett ord.",
    how2: "Claude-tokenizern här är en äldre version som Anthropic publicerade 2023. Dagens Claude-modeller använder en annan tokenizer som inte är offentlig, så siffrorna gäller inte dem.",
    how3: "Tokenizers laddas ner från Hugging Face (projektet transformers.js) och körs i en separat tråd i din webbläsare. Texten du skriver skickas inte någonstans.",
    sample: "Hej! Jag heter Kalle och jag bor i Göteborg. Igår åt jag kanelbullar med mina vänner, och vi pratade om artificiell intelligens." },
  en: { title: "Tokenizer", h: "Tokenizer", back: "← All sites", h1: "The tokenizer: how an AI sees text",
    lead: "A language model does not read letters or words but tokens, pieces of text from the model's vocabulary. Common English words are often one token, while rare and Swedish words are split into several. The number of tokens decides both how much text fits and what it costs.",
    tkL: "Tokenizer", rawL: "Show raw tokens", txtL: "Text", tokNote: "Every box is a token, and the number is its id in the vocabulary. ⟨C3⟩ means a single byte: å, ä and ö are two bytes in UTF-8 and are sometimes split between tokens.",
    svenH: "Swedish versus English", svenLead: "The same sentence in both languages with the chosen tokenizer.", cmpH: "Compare tokenizers", cmpLead: "Count the text above with all five. Downloads 2–10 MB per tokenizer the first time.", cmpB: "Compare all",
    st: { tok: "tokens", ch: "characters", cpt: "characters per token", w: "words" }, dl: "Downloading {f}: {p} of {t} MB", loading: "Loading the tokenizer …", err: "Could not load the tokenizer: {e}",
    th: ["Swedish", "tokens", "English", "tokens"], cth: ["Tokenizer", "Tokens", "Characters per token"], more: "{p} more in Swedish",
    k: { "gpt-4o": "GPT-4o (o200k)", "gpt-4": "GPT-4 / GPT-3.5 (cl100k)", llama3: "Llama 3", bert: "BERT multilingual", claude: "Claude 2 (older, 2023)" },
    howH: "Good to know", how1: "GPT-4o, GPT-4 and Llama 3 use byte pair encoding (BPE). The most common letter combinations in the training text are merged into tokens, which is why English gets the most whole words. BERT uses WordPiece, where ## means the token continues a word.",
    how2: "The Claude tokenizer here is an older version Anthropic published in 2023. Today's Claude models use a different tokenizer that is not public, so the numbers do not apply to them.",
    how3: "Tokenizers are downloaded from Hugging Face (the transformers.js project) and run in a separate thread in your browser. The text you type is not sent anywhere.",
    sample: "Hello! My name is Kalle and I live in Gothenburg. Yesterday I ate cinnamon buns with my friends, and we talked about artificial intelligence." }
};
const TK = { "gpt-4o": "Xenova/gpt-4o", "gpt-4": "Xenova/gpt-4", llama3: "Xenova/llama3-tokenizer-new", bert: "Xenova/bert-base-multilingual-cased", claude: "Xenova/claude-tokenizer" };
const PAIRS = [["Jag har en hund som heter Bosse.", "I have a dog called Bosse."], ["Var ligger närmaste järnvägsstation?", "Where is the nearest railway station?"], ["Sjuksköterskan förklarade behandlingen noggrant.", "The nurse explained the treatment carefully."], ["Fågelholksbyggarföreningens årsmöte ställdes in.", "The birdhouse builders' association's annual meeting was cancelled."]];
let ai = null, cur = "gpt-4o", run = 0;
const getAi = async () => { if (!ai) { ai = await import("../_kit/ai.js"); ai.progressTracker(p => { if (!p) return; $("#prog").hidden = p.ratio >= 1; $("#pfill").style.width = (p.ratio * 100).toFixed(1) + "%"; $("#ptext").textContent = t("dl", { f: p.file || "", p: nf(p.loaded / 1e6, 1), t: nf(p.total / 1e6, 1) }); }); } return ai; };
const nf = (n, d = 0) => new Intl.NumberFormat(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: d, minimumFractionDigits: d }).format(n);
/* byte-level BPE tokens use a printable alias for every byte (GPT-2 bytes_to_unicode); map back to show partial UTF-8 bytes */
const BYTE = (() => { const bs = []; for (let i = 33; i <= 126; i++) bs.push(i); for (let i = 161; i <= 172; i++) bs.push(i); for (let i = 174; i <= 255; i++) bs.push(i); const cs = bs.slice(); let n = 0; for (let b = 0; b < 256; b++) if (!bs.includes(b)) { bs.push(b); cs.push(256 + n++); } const m = new Map(); bs.forEach((b, i) => m.set(String.fromCharCode(cs[i]), b)); return m; })();
function rawBytes(tok) { const out = []; for (const ch of tok) { if (!BYTE.has(ch)) return null; out.push(BYTE.get(ch)); } return out; }
function label(text, raw, showRaw) {
  if (showRaw) return raw;
  if (!text.includes("\uFFFD")) return text;
  const b = rawBytes(raw); if (!b) return raw;
  try { return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(b)); } catch (e) { return b.map(x => "⟨" + x.toString(16).toUpperCase().padStart(2, "0") + "⟩").join(""); }
}
async function tokenize(key, text) { const a = await getAi(); return a.run("tokenizer", TK[key], text); }
async function update() {
  const my = ++run, text = $("#txt").value;
  try {
    if (!text.trim()) { $("#toks").innerHTML = ""; $("#stats").innerHTML = ""; return; }
    $("#stats").innerHTML = `<p class="muted">${E(t("loading"))}</p>`;
    const r = await tokenize(cur, text); if (my !== run) return;
    const showRaw = $("#raw").checked, S = t("st"), chars = [...text].length, words = (text.match(/[\p{L}\p{N}]+/gu) || []).length;
    $("#stats").innerHTML = [[nf(r.ids.length), S.tok], [nf(chars), S.ch], [nf(chars / Math.max(1, r.ids.length), 2), S.cpt], [nf(words), S.w]].map(([v, k]) => `<div class="st"><b>${v}</b><span class="muted small">${E(k)}</span></div>`).join("");
    $("#toks").innerHTML = r.ids.map((id, i) => { const l = label(r.text[i], String(r.raw[i]), showRaw); const vis = l.replace(/ /g, "·").replace(/\n/g, "↵"); return `<span class="tk c${i % 6}" title="id ${id}"><span class="tt">${E(vis || "∅")}</span><small>${id}</small></span>`; }).join("");
    pairs();
  } catch (e) { if (my === run) $("#stats").innerHTML = `<p class="bad small">${E(t("err", { e: e.message }))}</p>`; }
}
async function pairs() {
  const my = run, rows = [];
  for (const [sv, en] of PAIRS) { const [a, b] = await Promise.all([tokenize(cur, sv), tokenize(cur, en)]); rows.push([sv, a.ids.length, en, b.ids.length]); }
  if (my !== run) return;
  const th = t("th"), sum = rows.reduce((s, r) => [s[0] + r[1], s[1] + r[3]], [0, 0]);
  $("#pairs").innerHTML = `<thead><tr>${th.map(x => `<th scope="col">${E(x)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr><td>${E(r[0])}</td><td class="num">${r[1]}</td><td>${E(r[2])}</td><td class="num">${r[3]}</td></tr>`).join("")}</tbody><tfoot><tr><td colspan="4">${E(t("more", { p: nf((sum[0] / sum[1] - 1) * 100) + " %" }))}</td></tr></tfoot>`;
}
$("#cmp").addEventListener("click", async () => {
  const text = $("#txt").value; if (!text.trim()) return;
  $("#cmp").disabled = true; const chars = [...text].length, th = t("cth"), rows = [];
  try {
    for (const k of Object.keys(TK)) { const r = await tokenize(k, text); rows.push([t("k")[k], r.ids.length, chars / r.ids.length]);
      $("#cmpt").innerHTML = `<thead><tr>${th.map(x => `<th scope="col">${E(x)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr><td>${E(r[0])}</td><td class="num"><span class="cb" style="--w:${Math.min(100, r[1] / Math.max(...rows.map(x => x[1])) * 100)}%"></span>${r[1]}</td><td class="num">${nf(r[2], 2)}</td></tr>`).join("")}</tbody>`; }
  } catch (e) { $("#cmpt").innerHTML = `<tr><td class="bad small">${E(t("err", { e: e.message }))}</td></tr>`; }
  $("#cmp").disabled = false;
});
$("#tk").addEventListener("change", e => { cur = e.target.value; update(); });
$("#raw").addEventListener("change", update);
let deb = 0; $("#txt").addEventListener("input", () => { clearTimeout(deb); deb = setTimeout(update, 250); });
KIT.i18n(D, () => {
  const k = t("k"); $("#tk").innerHTML = Object.keys(TK).map(x => `<option value="${x}">${E(k[x])}</option>`).join(""); $("#tk").value = cur;
  const isSample = !$("#txt").value || $("#txt").value === D.sv.sample || $("#txt").value === D.en.sample;
  if (isSample) $("#txt").value = t("sample");
  update();
});
