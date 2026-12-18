/* Komprimeringslabbet: Huffman coding (tree, codes, bits), LZ77 step by step, entropy and real gzip via CompressionStream. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { stepA: "Steg", title: "Komprimeringslabbet", h: "Komprimeringslabbet", back: "← Alla sidor", h1: "Komprimeringslabbet",
    lead: "Zip, gzip och PNG använder två gamla knep tillsammans. LZ77 ersätter upprepningar med en hänvisning bakåt, och Huffman ger vanliga tecken korta koder. Skriv en text och se båda arbeta.",
    exL: "Exempel", txtL: "Text", sumH: "Hur mycket mindre blir den?", hufH: "Huffman: korta koder för vanliga tecken",
    hufLead: "Tecknen sorteras efter hur ofta de förekommer. De två ovanligaste slås ihop tills ett träd återstår. Vänster gren är 0 och höger gren är 1.", treeA: "Huffman-träd",
    bitsH: "Början av den kodade texten", lzH: "LZ77: hänvisa bakåt till upprepningar", lzLead: "Gå igenom texten. Finns samma bit text redan tidigare skrivs bara ”gå tillbaka X steg och kopiera Y tecken”.",
    prevA: "Föregående steg", nextA: "Nästa steg", lzInfo: "Steg {i} av {n}", lit: "tecken ”{c}”", match: "gå tillbaka {d}, kopiera {l} tecken: ”{s}”",
    howH: "Bra att veta", how1: "Entropin är den teoretiska gränsen för hur få bitar per tecken som behövs om varje tecken kodas för sig. LZ77 kan gå under gränsen eftersom det utnyttjar upprepningar av hela ord.",
    how2: "Helt slumpmässiga byte går inte att komprimera: det finns inga mönster att utnyttja. Slumptecknen i exemplet krymper bara för att de använder några få olika tecken i stället för alla 256. Redan komprimerade filer, som JPEG och MP4, blir därför inte mindre i en zip-fil.",
    how3: "Gzip-storleken mäts med webbläsarens inbyggda CompressionStream och innehåller cirka 18 byte rubrik. Huffman-siffran räknar inte med kodtabellen, som också måste sparas. LZ77 räknas som 9 bitar per tecken och 18 bitar per hänvisning.",
    b: { orig: "Original (UTF-8)", huff: "Huffman (utan kodtabell)", lz: "LZ77 (uppskattat)", gzip: "gzip (riktig)", ent: "Entropigräns" }, bytes: "{n} byte", pct: "{p} av originalet",
    entropy: "{c} tecken, {u} olika. Entropi: {h} bitar per tecken (mot 8 i vanlig text). Huffman använder i snitt {a} bitar per tecken.", empty: "Skriv någon text ovan.",
    th: ["Tecken", "Antal", "Kod", "Bitar"], space: "mellanslag", nl: "radbrytning",
    ex: { banana: "Banan", sv: "Svensk text", rep: "Mycket upprepning", dna: "DNA", rand: "Slumptecken" } },
  en: { stepA: "Step", title: "Compression lab", h: "Compression lab", back: "← All sites", h1: "Compression lab",
    lead: "Zip, gzip and PNG use two old tricks together. LZ77 replaces repetitions with a reference back, and Huffman gives common characters short codes. Type a text and watch both work.",
    exL: "Example", txtL: "Text", sumH: "How much smaller does it get?", hufH: "Huffman: short codes for common characters",
    hufLead: "The characters are sorted by how often they occur. The two rarest are merged until one tree remains. The left branch is 0 and the right branch is 1.", treeA: "Huffman tree",
    bitsH: "The start of the encoded text", lzH: "LZ77: point back to repetitions", lzLead: "Walk through the text. If the same piece of text already appeared earlier, only “go back X steps and copy Y characters” is written.",
    prevA: "Previous step", nextA: "Next step", lzInfo: "Step {i} of {n}", lit: "character “{c}”", match: "go back {d}, copy {l} characters: “{s}”",
    howH: "Good to know", how1: "The entropy is the theoretical limit for how few bits per character are needed if each character is coded on its own. LZ77 can go below the limit because it uses repetitions of whole words.",
    how2: "Fully random bytes cannot be compressed: there are no patterns to use. The random characters in the example only shrink because they use a few different characters instead of all 256. Files that are already compressed, like JPEG and MP4, therefore do not get smaller in a zip file.",
    how3: "The gzip size is measured with the browser's built-in CompressionStream and includes about 18 bytes of header. The Huffman figure does not count the code table, which also has to be stored. LZ77 is counted as 9 bits per character and 18 bits per reference.",
    b: { orig: "Original (UTF-8)", huff: "Huffman (without code table)", lz: "LZ77 (estimated)", gzip: "gzip (real)", ent: "Entropy limit" }, bytes: "{n} bytes", pct: "{p} of the original",
    entropy: "{c} characters, {u} different. Entropy: {h} bits per character (compared with 8 in plain text). Huffman uses {a} bits per character on average.", empty: "Type some text above.",
    th: ["Character", "Count", "Code", "Bits"], space: "space", nl: "line break",
    ex: { banana: "Banana", sv: "Swedish text", rep: "Lots of repetition", dna: "DNA", rand: "Random characters" } }
};
function randText() { const a = "abcdefghijklmnopqrstuvwxyzåäö0123456789 ,.!?"; const r = new Uint32Array(400); crypto.getRandomValues(r); return [...r].map(x => a[x % a.length]).join(""); }
const EXAMPLES = {
  banana: () => KIT.lang === "sv" ? "en banan, två bananer, tre bananer i en bananlåda" : "a banana, two bananas, three bananas in a banana box",
  sv: () => "Det var en gång en liten by vid havet. I byn bodde en fiskare som varje morgon rodde ut på havet. Varje kväll rodde han hem igen med båten full av fisk. Barnen i byn sprang ner till stranden för att se fisken, och fiskaren berättade om havet, om vinden och om fåglarna som följde båten.",
  rep: () => "hej hej hej hej hej hej hej hej hej hej hej hej hej hej hej hej hej hej hej hej. ".repeat(3),
  dna: () => "ATGGCGTACGATCGATCGTAGCTAGCTAGGATCCGATCGATTAGCATGCGTACGTAGCTAGCTAGCTAGCATCGATCGATCGTACGTAGCTAGCTAGCATGCATGCGATCGTAGC",
  rand: randText
};
let exKey = "banana", lzTokens = [], lzIdx = 0, gzipRun = 0;

/* ---------- Huffman ---------- */
function huffman(chars) {
  const freq = new Map(); chars.forEach(c => freq.set(c, (freq.get(c) || 0) + 1));
  let nodes = [...freq].map(([c, f], i) => ({ c, f, id: i }));
  if (nodes.length === 1) return { root: { f: nodes[0].f, l: nodes[0] }, freq, codes: new Map([[nodes[0].c, "0"]]) };
  let id = nodes.length;
  const q = nodes.slice().sort((a, b) => a.f - b.f || String(a.c).localeCompare(String(b.c)));
  while (q.length > 1) {
    const a = q.shift(), b = q.shift(), m = { f: a.f + b.f, l: a, r: b, id: id++ };
    let i = 0; while (i < q.length && q[i].f <= m.f) i++; q.splice(i, 0, m);
  }
  const codes = new Map();
  (function walk(n, code) { if (n.c != null) { codes.set(n.c, code || "0"); return; } walk(n.l, code + "0"); walk(n.r, code + "1"); })(q[0], "");
  return { root: q[0], freq, codes };
}
const show = c => c === " " ? "␣" : c === "\n" ? "↵" : c;
function drawTree(root) {
  const svg = $("#tree"); let leaves = 0, maxD = 0;
  (function lay(n, d) { n.d = d; maxD = Math.max(maxD, d); if (n.c != null || (!n.l && !n.r)) { n.x = leaves++; return; } lay(n.l, d + 1); if (n.r) lay(n.r, d + 1); n.x = n.r ? (n.l.x + n.r.x) / 2 : n.l.x; })(root, 0);
  const dx = 34, dy = 46, W = Math.max(1, leaves) * dx + 20, H = (maxD + 1) * dy + 30, X = n => 10 + dx / 2 + n.x * dx, Y = n => 20 + n.d * dy;
  let lines = "", nodes = "";
  (function draw(n) {
    for (const [k, ch] of [["0", n.l], ["1", n.r]]) if (ch) { lines += `<line x1="${X(n)}" y1="${Y(n)}" x2="${X(ch)}" y2="${Y(ch)}"/><text class="e" x="${(X(n) + X(ch)) / 2 + (k === "0" ? -7 : 7)}" y="${(Y(n) + Y(ch)) / 2}">${k}</text>`; draw(ch); }
    const leaf = n.c != null;
    nodes += leaf ? `<g class="lf"><rect x="${X(n) - 13}" y="${Y(n) - 13}" width="26" height="26" rx="6"/><text x="${X(n)}" y="${Y(n) + 4}">${E(show(n.c))}</text><text class="f" x="${X(n)}" y="${Y(n) + 25}">${n.f}</text></g>` : `<g class="in"><circle cx="${X(n)}" cy="${Y(n)}" r="11"/><text x="${X(n)}" y="${Y(n) + 4}">${n.f}</text></g>`;
  })(root);
  svg.setAttribute("viewBox", `0 0 ${W} ${H + 10}`); svg.setAttribute("width", W); svg.setAttribute("height", H + 10);
  svg.innerHTML = `<g class="ls">${lines}</g>${nodes}`;
}

/* ---------- LZ77 ---------- */
const WIN = 4095, MIN = 3, MAX = 34;
function lz77(chars) {
  const out = []; let i = 0;
  while (i < chars.length) {
    let best = 0, dist = 0;
    for (let j = Math.max(0, i - WIN); j < i; j++) {
      let l = 0; while (l < MAX && i + l < chars.length && chars[j + l] === chars[i + l]) l++;
      if (l > best) { best = l; dist = i - j; }
    }
    if (best >= MIN) { out.push({ at: i, d: dist, l: best }); i += best; } else { out.push({ at: i, c: chars[i] }); i++; }
  }
  return out;
}
const LIT_BITS = 9, MATCH_BITS = 1 + 12 + 5;

/* ---------- render ---------- */
const nf = (n, d = 0) => new Intl.NumberFormat(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: d, minimumFractionDigits: d }).format(n);
async function update() {
  const text = $("#txt").value.slice(0, 6000), chars = [...text];
  if (!chars.length) { $("#bars").innerHTML = `<p class="muted">${E(t("empty"))}</p>`; $("#entropy").textContent = ""; $("#tree").innerHTML = ""; $("#codes").innerHTML = ""; $("#bits").textContent = ""; $("#tokens").innerHTML = ""; $("#lzText").textContent = ""; return; }
  const bytes = new TextEncoder().encode(text);
  const H = huffman(chars), N = chars.length;
  let ent = 0; H.freq.forEach(f => { const p = f / N; ent -= p * Math.log2(p); });
  const hufBits = chars.reduce((a, c) => a + H.codes.get(c).length, 0);
  lzTokens = lz77(chars); lzIdx = Math.min(lzIdx, lzTokens.length);
  const lzBits = lzTokens.reduce((a, tk) => a + (tk.c != null ? LIT_BITS : MATCH_BITS), 0);
  const sizes = { orig: bytes.length, ent: Math.ceil(ent * N / 8), huff: Math.ceil(hufBits / 8), lz: Math.ceil(lzBits / 8), gzip: null };
  renderBars(sizes);
  $("#entropy").textContent = t("entropy", { c: nf(N), u: nf(H.freq.size), h: nf(ent, 2), a: nf(hufBits / N, 2) });
  drawTree(H.root);
  const rows = [...H.freq].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  const th = t("th");
  $("#codes").innerHTML = `<thead><tr>${th.map(x => `<th scope="col">${E(x)}</th>`).join("")}</tr></thead><tbody>${rows.map(([c, f]) => `<tr><td><span class="ch">${E(show(c))}</span>${c === " " ? ` <small class="muted">${E(t("space"))}</small>` : c === "\n" ? ` <small class="muted">${E(t("nl"))}</small>` : ""}</td><td class="num">${f}</td><td><code>${H.codes.get(c)}</code></td><td class="num">${H.codes.get(c).length}</td></tr>`).join("")}</tbody>`;
  let bitsHtml = "", shown = 0;
  for (const c of chars) { if (shown > 40) break; bitsHtml += `<span title="${E(show(c))}"><i>${E(show(c))}</i>${H.codes.get(c)}</span>`; shown++; }
  $("#bits").innerHTML = bitsHtml + (chars.length > 41 ? " …" : "");
  $("#lzStep").max = lzTokens.length; $("#lzStep").value = lzIdx; renderLz();
  const my = ++gzipRun;
  try {
    const cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
    const gz = await new Response(cs).arrayBuffer();
    if (my === gzipRun) { sizes.gzip = gz.byteLength; renderBars(sizes); }
  } catch (e) {}
}
function renderBars(s) {
  const B = t("b"), max = Math.max(s.orig, s.gzip || 0, 1);
  $("#bars").innerHTML = ["orig", "huff", "lz", "gzip", "ent"].map(k => {
    const v = s[k]; if (v == null) return `<div class="br"><span>${E(B[k])}</span><span class="bb"><span class="ld"></span></span><b>…</b></div>`;
    return `<div class="br k-${k}"><span>${E(B[k])}</span><span class="bb"><span style="width:${Math.max(0.5, v / max * 100).toFixed(1)}%"></span></span><b>${E(t("bytes", { n: nf(v) }))}${k !== "orig" ? ` <small class="muted">${E(t("pct", { p: nf(v / s.orig * 100) + " %" }))}</small>` : ""}</b></div>`;
  }).join("");
}
function renderLz() {
  const text = [...$("#txt").value.slice(0, 6000)];
  $("#lzInfo").textContent = t("lzInfo", { i: lzIdx, n: lzTokens.length });
  const cur = lzIdx > 0 ? lzTokens[lzIdx - 1] : null;
  const doneTo = cur ? cur.at + (cur.l || 1) : 0;
  let h = "";
  for (let i = 0; i < text.length; i++) {
    let cls = i < doneTo ? "d" : "";
    if (cur && cur.l && i >= cur.at - cur.d && i < cur.at - cur.d + cur.l) cls += " src";
    if (cur && i >= cur.at && i < doneTo) cls += " cur";
    h += `<span class="${cls}">${E(text[i] === "\n" ? "↵\n" : text[i])}</span>`;
  }
  $("#lzText").innerHTML = h;
  const from = Math.max(0, lzIdx - 8), list = lzTokens.slice(from, lzIdx);
  $("#tokens").innerHTML = list.map((tk, k) => `<li value="${from + k + 1}" class="${from + k + 1 === lzIdx ? "now" : ""} ${tk.c != null ? "lit" : "mt"}">${tk.c != null ? E(t("lit", { c: show(tk.c) })) : E(t("match", { d: tk.d, l: tk.l, s: text.slice(tk.at, tk.at + tk.l).join("").replace(/\n/g, "↵") }))}</li>`).join("");
}
$("#lzStep").addEventListener("input", e => { lzIdx = +e.target.value; renderLz(); });
$("#lzPrev").addEventListener("click", () => { lzIdx = Math.max(0, lzIdx - 1); $("#lzStep").value = lzIdx; renderLz(); });
$("#lzNext").addEventListener("click", () => { lzIdx = Math.min(lzTokens.length, lzIdx + 1); $("#lzStep").value = lzIdx; renderLz(); });
let deb = 0;
$("#txt").addEventListener("input", () => { clearTimeout(deb); deb = setTimeout(() => { lzIdx = 0; update(); }, 150); });
$("#ex").addEventListener("change", e => { exKey = e.target.value; $("#txt").value = EXAMPLES[exKey](); lzIdx = Math.min(6, 9e9); update(); });

KIT.i18n(D, () => {
  const ex = t("ex"); $("#ex").innerHTML = Object.keys(EXAMPLES).map(k => `<option value="${k}">${E(ex[k])}</option>`).join(""); $("#ex").value = exKey;
  if (!$("#txt").value || exKey === "banana") $("#txt").value = EXAMPLES[exKey]();
  update();
});
