/* Så ser andra färgerna: simulates colour vision deficiencies (Machado, Oliveira & Fernandes 2009, linear RGB)
   on a generated example image, an uploaded image or the camera, and checks a colour palette with CIEDE2000 and WCAG contrast. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Så ser andra färgerna", h: "Så ser andra färgerna", back: "← Alla sidor", h1: "Så ser andra färgerna",
    lead: "Ungefär var tolfte man och var tvåhundrade kvinna ser färger annorlunda än de flesta. Här ser du en bild, kameran eller din egen färgpalett som de ser den.",
    srcA: "Bildkälla", srcDemo: "Exempelbild", srcFile: "Välj egen bild", srcCam: "📷 Kameran", viewA: "Visning", vGrid: "Alla sida vid sida", vSplit: "Jämför med reglage",
    typeL: "Typ", sevL: "Styrka", privacy: "Bilden och kameran behandlas bara i din webbläsare. Inget laddas upp.", viewH: "Bilden", splitL: "Gräns", splitA: "Jämförelse: normalt färgseende till vänster, simulering till höger",
    normal: "Normalt färgseende",
    n: { normal: "Normalt färgseende", protan: "Protanopi", deutan: "Deuteranopi", tritan: "Tritanopi", achro: "Akromatopsi" },
    nA: { protan: "Protanomali", deutan: "Deuteranomali", tritan: "Tritanomali" },
    d: { normal: "Tre fungerande sorters tappar", protan: "Röda tappar saknas · cirka 1 % av män", deutan: "Gröna tappar saknas · cirka 1 % av män", tritan: "Blå tappar saknas · mycket ovanligt", achro: "Inget färgseende · cirka 1 av 30 000" },
    dA: { protan: "Röda tappar fungerar sämre · cirka 1 % av män", deutan: "Gröna tappar fungerar sämre · cirka 5 % av män, vanligast", tritan: "Blå tappar fungerar sämre · mycket ovanligt" },
    imgDemo: "Exempelbild med trafikljus, linjediagram, prickbild med en siffra, statuskarta och bär", imgFile: "Din bild", imgCam: "Kamerabilden",
    chart: "Försäljning", lgA: "I år", lgB: "I fjol", ok: "OK", fail: "Fel",
    camErr: "Kameran gick inte att starta: {e}", fileErr: "Bilden gick inte att läsa.",
    palH: "Kolla din färgpalett", palLead: "Lägg in färgerna du använder i ett diagram eller en design. Sidan visar dem för varje typ av färgseende och varnar när två färger blir svåra att skilja åt eller har för låg kontrast mot bakgrunden.",
    palAdd: "＋ Lägg till färg", bgL: "Bakgrund", presets: "Färdiga paletter:", pRisky: "Rött och grönt", pSafe: "Färgblindsvänlig", pTraffic: "Trafikljus",
    colorA: "Färg {i}", hexA: "Färg {i} som hex", rm: "✕", rmA: "Ta bort färg {i}", bgCol: "Bakgrund",
    same: "<b>{n}:</b> färg {a} och {b} går nästan inte att skilja åt (ΔE {d}).", close: "<b>{n}:</b> färg {a} och {b} är svåra att skilja åt (ΔE {d}).",
    gray: "<b>I gråskala</b> (akromatopsi, eller utskrift i svartvitt): färg {a} och {b} blir nästan lika (ΔE {d}).",
    low: "<b>Kontrast:</b> färg {a} har {c}:1 mot bakgrunden ({n}). Diagramlinjer och ikoner behöver minst 3:1.",
    allOk: "✅ Alla färger går att skilja åt för varje typ av färgseende, och kontrasten mot bakgrunden räcker.",
    rule: "ΔE är färgskillnaden enligt CIEDE2000. Under 6 är färgerna nästan lika, under 12 svåra att skilja åt i ett diagram. Gränserna är tumregler.",
    howH: "Om färgseende", whyH: "Varför ser vi olika?",
    why1: "Ögat har tre sorters tappar som är känsliga för långt (rött), mellanlångt (grönt) och kort (blått) ljus. Om en sort saknas eller är förskjuten blir vissa färger svårare att skilja åt.",
    t1: "<b>Deutan</b> (gröna tappar): vanligast, ungefär 6 % av män. Rött, grönt, brunt och orange blir lika.",
    t2: "<b>Protan</b> (röda tappar): ungefär 2 % av män. Som deutan, men rött ser också mörkare ut.",
    t3: "<b>Tritan</b> (blå tappar): mycket ovanligt. Blått och grönt, och gult och rosa, blir lika.",
    t4: "<b>Akromatopsi</b>: inget färgseende alls, bara ljushet. Mycket ovanligt.",
    why2: "Siffrorna gäller personer med nordeuropeiskt ursprung och är ungefärliga. Röd-grön nedsättning ärvs via X-kromosomen och är därför mycket vanligare hos män.",
    tipsH: "Så gör du design som alla kan läsa",
    tip1: "Visa aldrig skillnad bara med färg. Lägg till text, ikoner, mönster eller olika former.",
    tip2: "Undvik att rött och grönt ska betyda motsatser. Blått och orange fungerar för de flesta.",
    tip3: "Variera ljusheten, inte bara färgtonen. Då syns skillnaden även i gråskala.",
    tip4: "Kontrasten bör vara minst 4,5:1 för text och 3:1 för diagramlinjer, ikoner och fältkanter.",
    methodH: "Hur simuleringen räknas",
    method: "Färgerna görs om till linjär RGB och multipliceras med matriserna från Machado, Oliveira och Fernandes (2009). Svagare former (anomalier) räknas ungefärligt som en blandning mellan normalt seende och helt bortfall. Akromatopsi visas som ljushet (luminans). Varje person är olika, så se resultatet som en fingervisning.",
    plate: "Prickbilden i exemplet är gjord för den här sidan. Den är ingen synundersökning. Misstänker du att du ser färger annorlunda kan en optiker testa dig." },
  en: { title: "How others see colours", h: "How others see colours", back: "← All sites", h1: "How others see colours",
    lead: "About one in twelve men and one in two hundred women see colours differently from most people. Here you can see an image, your camera or your own colour palette the way they see it.",
    srcA: "Image source", srcDemo: "Sample image", srcFile: "Choose your own image", srcCam: "📷 Camera", viewA: "View", vGrid: "All side by side", vSplit: "Compare with a slider",
    typeL: "Type", sevL: "Strength", privacy: "The image and the camera are only processed in your browser. Nothing is uploaded.", viewH: "The image", splitL: "Divider", splitA: "Comparison: normal colour vision on the left, simulation on the right",
    normal: "Normal colour vision",
    n: { normal: "Normal colour vision", protan: "Protanopia", deutan: "Deuteranopia", tritan: "Tritanopia", achro: "Achromatopsia" },
    nA: { protan: "Protanomaly", deutan: "Deuteranomaly", tritan: "Tritanomaly" },
    d: { normal: "Three working kinds of cones", protan: "Red cones missing · about 1% of men", deutan: "Green cones missing · about 1% of men", tritan: "Blue cones missing · very rare", achro: "No colour vision · about 1 in 30,000" },
    dA: { protan: "Red cones work less well · about 1% of men", deutan: "Green cones work less well · about 5% of men, the most common", tritan: "Blue cones work less well · very rare" },
    imgDemo: "Sample image with a traffic light, a line chart, a dot plate with a digit, a status map and berries", imgFile: "Your image", imgCam: "The camera image",
    chart: "Sales", lgA: "This year", lgB: "Last year", ok: "OK", fail: "Error",
    camErr: "The camera could not be started: {e}", fileErr: "The image could not be read.",
    palH: "Check your colour palette", palLead: "Add the colours you use in a chart or a design. The page shows them for each type of colour vision and warns when two colours become hard to tell apart or have too little contrast against the background.",
    palAdd: "＋ Add colour", bgL: "Background", presets: "Ready-made palettes:", pRisky: "Red and green", pSafe: "Colour-blind friendly", pTraffic: "Traffic light",
    colorA: "Colour {i}", hexA: "Colour {i} as hex", rm: "✕", rmA: "Remove colour {i}", bgCol: "Background",
    same: "<b>{n}:</b> colours {a} and {b} can hardly be told apart (ΔE {d}).", close: "<b>{n}:</b> colours {a} and {b} are hard to tell apart (ΔE {d}).",
    gray: "<b>In greyscale</b> (achromatopsia, or printing in black and white): colours {a} and {b} become almost the same (ΔE {d}).",
    low: "<b>Contrast:</b> colour {a} has {c}:1 against the background ({n}). Chart lines and icons need at least 3:1.",
    allOk: "✅ All colours can be told apart for every type of colour vision, and the contrast against the background is enough.",
    rule: "ΔE is the colour difference according to CIEDE2000. Below 6 the colours are almost the same, below 12 hard to tell apart in a chart. The limits are rules of thumb.",
    howH: "About colour vision", whyH: "Why do we see differently?",
    why1: "The eye has three kinds of cones, sensitive to long (red), medium (green) and short (blue) wavelengths. If one kind is missing or shifted, some colours become harder to tell apart.",
    t1: "<b>Deutan</b> (green cones): the most common, about 6% of men. Red, green, brown and orange look alike.",
    t2: "<b>Protan</b> (red cones): about 2% of men. Like deutan, but red also looks darker.",
    t3: "<b>Tritan</b> (blue cones): very rare. Blue and green, and yellow and pink, look alike.",
    t4: "<b>Achromatopsia</b>: no colour vision at all, only lightness. Very rare.",
    why2: "The figures apply to people of Northern European descent and are approximate. Red-green deficiency is inherited on the X chromosome and is therefore much more common in men.",
    tipsH: "How to make designs everyone can read",
    tip1: "Never show a difference with colour alone. Add text, icons, patterns or different shapes.",
    tip2: "Avoid red and green meaning opposites. Blue and orange work for most people.",
    tip3: "Vary the lightness, not just the hue. Then the difference shows even in greyscale.",
    tip4: "Contrast should be at least 4.5:1 for text and 3:1 for chart lines, icons and field borders.",
    methodH: "How the simulation is calculated",
    method: "Colours are converted to linear RGB and multiplied by the matrices from Machado, Oliveira and Fernandes (2009). Milder forms (anomalies) are approximated as a blend between normal vision and the complete loss. Achromatopsia is shown as lightness (luminance). Everyone is different, so treat the result as an indication.",
    plate: "The dot plate in the sample was made for this page. It is not an eye test. If you think you see colours differently, an optician can test you." }
};

/* ---------- colour maths ---------- */
const TYPES = ["normal", "protan", "deutan", "tritan", "achro"];
const MAT = { // Machado et al. 2009, severity 1.0, linear RGB
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900]
};
const TOLIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; TOLIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const TOSRGB = new Uint8ClampedArray(4096);
for (let i = 0; i < 4096; i++) { const l = i / 4095; TOSRGB[i] = Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055)); }
const enc = l => TOSRGB[l <= 0 ? 0 : l >= 1 ? 4095 : (l * 4095 + 0.5) | 0];
function matrix(type, sev) {
  if (type === "normal" || type === "achro") return null;
  return MAT[type].map((v, i) => sev * v + (1 - sev) * (i % 4 === 0 ? 1 : 0));
}
function simulate(src, type, sev) {
  const out = new ImageData(src.width, src.height), s = src.data, d = out.data, n = s.length;
  if (type === "normal") { d.set(s); return out; }
  if (type === "achro") {
    for (let i = 0; i < n; i += 4) { const y = enc(0.2126 * TOLIN[s[i]] + 0.7152 * TOLIN[s[i + 1]] + 0.0722 * TOLIN[s[i + 2]]); d[i] = d[i + 1] = d[i + 2] = y; d[i + 3] = s[i + 3]; }
    return out;
  }
  const m = matrix(type, sev);
  for (let i = 0; i < n; i += 4) {
    const r = TOLIN[s[i]], g = TOLIN[s[i + 1]], b = TOLIN[s[i + 2]];
    d[i] = enc(m[0] * r + m[1] * g + m[2] * b); d[i + 1] = enc(m[3] * r + m[4] * g + m[5] * b); d[i + 2] = enc(m[6] * r + m[7] * g + m[8] * b); d[i + 3] = s[i + 3];
  }
  return out;
}
const hexRgb = h => { h = h.replace("#", ""); if (h.length === 3) h = [...h].map(c => c + c).join(""); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const rgbHex = c => "#" + c.map(v => v.toString(16).padStart(2, "0")).join("");
function simRgb(rgb, type, sev) {
  const [r, g, b] = rgb.map(v => TOLIN[v]);
  if (type === "normal") return rgb.slice();
  if (type === "achro") { const y = enc(0.2126 * r + 0.7152 * g + 0.0722 * b); return [y, y, y]; }
  const m = matrix(type, sev);
  return [enc(m[0] * r + m[1] * g + m[2] * b), enc(m[3] * r + m[4] * g + m[5] * b), enc(m[6] * r + m[7] * g + m[8] * b)];
}
const lum = rgb => { const [r, g, b] = rgb.map(v => TOLIN[v]); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
function lab(rgb) {
  const [r, g, b] = rgb.map(v => TOLIN[v]);
  const X = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047, Y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b, Z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883;
  const f = v => v > 216 / 24389 ? Math.cbrt(v) : (24389 / 27 * v + 16) / 116;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
function de2000(c1, c2) {
  const [L1, a1, b1] = lab(c1), [L2, a2, b2] = lab(c2), rad = Math.PI / 180, deg = 180 / Math.PI;
  const Cb = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2, G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2, C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const hue = (b, a) => { if (!a && !b) return 0; const x = Math.atan2(b, a) * deg; return x < 0 ? x + 360 : x; };
  const h1 = hue(b1, a1p), h2 = hue(b2, a2p), prod = C1p * C2p;
  let dh = 0; if (prod) { dh = h2 - h1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
  const dL = L2 - L1, dC = C2p - C1p, dH = 2 * Math.sqrt(prod) * Math.sin(dh * rad / 2);
  const Lb = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hb = h1 + h2; if (prod) hb = Math.abs(h1 - h2) > 180 ? (h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2) : (h1 + h2) / 2;
  const T = 1 - 0.17 * Math.cos((hb - 30) * rad) + 0.24 * Math.cos(2 * hb * rad) + 0.32 * Math.cos((3 * hb + 6) * rad) - 0.2 * Math.cos((4 * hb - 63) * rad);
  const dTh = 30 * Math.exp(-(((hb - 275) / 25) ** 2)), Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + 0.015 * (Lb - 50) ** 2 / Math.sqrt(20 + (Lb - 50) ** 2), Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T, Rt = -Math.sin(2 * dTh * rad) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}

/* ---------- state ---------- */
const st = { src: "demo", view: "grid", type: "deutan", sev: 1, split: 0.5, base: null, stream: null, raf: 0, last: 0, fileImg: null };
const work = document.createElement("canvas"), wctx = work.getContext("2d", { willReadFrequently: true });
const nf = (v, d = 1) => v.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
const nameOf = ty => (st.sev < 1 && t("nA")[ty]) ? `${t("nA")[ty]} ${Math.round(st.sev * 100)} %` : t("n")[ty];
const descOf = ty => (st.sev < 1 && t("dA")[ty]) ? t("dA")[ty] : t("d")[ty];
const imgLabel = () => t(st.src === "demo" ? "imgDemo" : st.src === "cam" ? "imgCam" : "imgFile");

/* ---------- the sample image ---------- */
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
function drawDemo() {
  const W = 900, H = 560; work.width = W; work.height = H; const c = wctx, R = rng(7);
  c.fillStyle = "#f4f1ea"; c.fillRect(0, 0, W, H);
  // traffic light
  c.fillStyle = "#26282c"; c.beginPath(); c.roundRect(34, 30, 92, 246, 18); c.fill();
  [["#e53935", 80], ["#fdd835", 153], ["#43a047", 226]].forEach(([col, y]) => { c.fillStyle = col; c.beginPath(); c.arc(80, y, 30, 0, 7); c.fill(); });
  // line chart with only colour telling the lines apart (a common mistake)
  c.fillStyle = "#fff"; c.fillRect(156, 30, 380, 246); c.strokeStyle = "#c9c4b8"; c.lineWidth = 1;
  for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(190, 70 + i * 45); c.lineTo(520, 70 + i * 45); c.stroke(); }
  c.fillStyle = "#333"; c.font = "600 17px system-ui,sans-serif"; c.fillText(t("chart"), 172, 54);
  const line = (col, pts) => { c.strokeStyle = col; c.lineWidth = 4; c.lineJoin = "round"; c.beginPath(); pts.forEach((v, i) => c[i ? "lineTo" : "moveTo"](195 + i * 46, 250 - v)); c.stroke(); };
  line("#2ca02c", [40, 62, 58, 90, 104, 96, 130, 152]); line("#d62728", [52, 50, 80, 76, 118, 140, 128, 170]);
  c.font = "14px system-ui,sans-serif";
  [["#d62728", t("lgA")], ["#2ca02c", t("lgB")]].forEach(([col, s], i) => { c.fillStyle = col; c.fillRect(370 + i * 80, 44, 14, 14); c.fillStyle = "#333"; c.fillText(s, 389 + i * 80, 56); });
  // dot plate with a hidden digit: figure and ground have the same lightness but differ in red-green
  const cx = 715, cy = 153, PR = 128, mask = document.createElement("canvas"); mask.width = W; mask.height = H;
  const mc = mask.getContext("2d", { willReadFrequently: true }); mc.fillStyle = "#000"; mc.font = "800 190px system-ui,sans-serif"; mc.textAlign = "center"; mc.textBaseline = "middle"; mc.fillText("5", cx, cy + 8);
  const md = mc.getImageData(0, 0, W, H).data, FIG = ["#de8a66", "#e8875f", "#d98a62", "#e4916b"], GND = ["#9aa95a", "#a6b466", "#a0ad60", "#95a656"];
  c.fillStyle = "#ebe6da"; c.beginPath(); c.arc(cx, cy, PR + 6, 0, 7); c.fill();
  const dots = [], cell = 16, grid = new Map(), key = (x, y) => (x / cell | 0) + "," + (y / cell | 0);
  for (let k = 0; k < 9000 && dots.length < 900; k++) {
    const r = 2.6 + R() * 5.2, a = R() * 6.2832, dd = Math.sqrt(R()) * (PR - r), x = cx + Math.cos(a) * dd, y = cy + Math.sin(a) * dd;
    let hit = false;
    for (let gx = -1; gx <= 1 && !hit; gx++) for (let gy = -1; gy <= 1 && !hit; gy++) for (const o of grid.get(key(x + gx * cell, y + gy * cell)) || []) if (Math.hypot(o.x - x, o.y - y) < o.r + r + 1.2) { hit = true; break; }
    if (hit) continue;
    const o = { x, y, r }; dots.push(o); const kk = key(x, y); (grid.get(kk) || grid.set(kk, []).get(kk)).push(o);
    const pal = md[((y | 0) * W + (x | 0)) * 4 + 3] > 128 ? FIG : GND; c.fillStyle = pal[R() * 4 | 0]; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  }
  // status map
  c.font = "600 13px system-ui,sans-serif";
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) {
    const v = R(), col = v < 0.62 ? "#4caf50" : v < 0.8 ? "#ffb300" : "#e53935";
    c.fillStyle = col; c.fillRect(34 + i * 50, 310 + j * 52, 46, 48);
  }
  c.fillStyle = "#333"; c.font = "14px system-ui,sans-serif"; c.fillText(`■ ${t("ok")}   ■ ${t("fail")}`, 34, 540);
  c.fillStyle = "#4caf50"; c.fillRect(34, 529, 13, 13); c.fillStyle = "#e53935"; c.fillRect(34 + c.measureText(`■ ${t("ok")}   `).width, 529, 13, 13);
  // berries among leaves
  for (let k = 0; k < 70; k++) { const x = 450 + R() * 420, y = 316 + R() * 220; c.fillStyle = ["#3f8f3a", "#4f9d45", "#2f7a32", "#5aa84c"][R() * 4 | 0]; c.beginPath(); c.ellipse(x, y, 26 + R() * 14, 11 + R() * 6, R() * 3.14, 0, 7); c.fill(); }
  for (let k = 0; k < 26; k++) { const x = 470 + R() * 380, y = 330 + R() * 190, r = 9 + R() * 6; c.fillStyle = ["#d32f2f", "#c62828", "#e53935"][R() * 3 | 0]; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = "#ffffff55"; c.beginPath(); c.arc(x - r / 3, y - r / 3, r / 3.2, 0, 7); c.fill(); }
  st.base = wctx.getImageData(0, 0, W, H);
}
function fromImage(img) {
  const max = 900, sc = Math.min(1, max / Math.max(img.width, img.height));
  work.width = Math.max(1, Math.round(img.width * sc)); work.height = Math.max(1, Math.round(img.height * sc));
  wctx.drawImage(img, 0, 0, work.width, work.height); st.base = wctx.getImageData(0, 0, work.width, work.height);
}

/* ---------- rendering ---------- */
function buildGrid() {
  $("#grid").innerHTML = TYPES.map(ty => `<figure data-ty="${ty}"><canvas role="img"></canvas><figcaption><b></b><span></span></figcaption></figure>`).join("");
}
function captions() {
  $$("#grid figure").forEach(f => { const ty = f.dataset.ty; f.querySelector("b").textContent = nameOf(ty); f.querySelector("span").textContent = descOf(ty); f.querySelector("canvas").setAttribute("aria-label", `${imgLabel()}: ${nameOf(ty)}`); });
  $("#splitName").textContent = nameOf(st.type);
  $("#splitC").setAttribute("aria-label", `${imgLabel()}. ${t("splitA")}: ${nameOf(st.type)}`);
}
function render() {
  const b = st.base; if (!b) return;
  if (st.view === "grid") {
    $$("#grid figure").forEach(f => { const cv = f.querySelector("canvas"); if (cv.width !== b.width || cv.height !== b.height) { cv.width = b.width; cv.height = b.height; } cv.getContext("2d").putImageData(simulate(b, f.dataset.ty, st.sev), 0, 0); });
  } else {
    const cv = $("#splitC"), c = cv.getContext("2d"); if (cv.width !== b.width || cv.height !== b.height) { cv.width = b.width; cv.height = b.height; }
    c.putImageData(simulate(b, st.type, st.sev), 0, 0);
    const x = Math.round(st.split * b.width); c.putImageData(b, 0, 0, 0, 0, x, b.height);
    c.fillStyle = "#fff"; c.fillRect(x - 1, 0, 3, b.height); c.fillStyle = "#000a"; c.fillRect(x - 2, 0, 1, b.height);
  }
}

/* ---------- sources ---------- */
function stopCam() { if (st.stream) { st.stream.getTracks().forEach(tr => tr.stop()); st.stream = null; } cancelAnimationFrame(st.raf); }
function setSrc(src) {
  st.src = src; $("#srcDemo").setAttribute("aria-pressed", src === "demo"); $("#srcCam").setAttribute("aria-pressed", src === "cam"); $("#err").hidden = true;
  if (src !== "cam") stopCam();
}
async function startCam() {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 960 } }, audio: false });
    setSrc("cam"); st.stream = s; const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = s; await v.play();
    const loop = ts => {
      if (!st.stream) return; st.raf = requestAnimationFrame(loop);
      if (ts - st.last < 66 || !v.videoWidth) return; st.last = ts;
      const w = st.view === "grid" ? 480 : 720, h = Math.round(w * v.videoHeight / v.videoWidth);
      if (work.width !== w || work.height !== h) { work.width = w; work.height = h; }
      wctx.drawImage(v, 0, 0, w, h); st.base = wctx.getImageData(0, 0, w, h); render();
    };
    captions(); st.raf = requestAnimationFrame(loop);
  } catch (e) { const el = $("#err"); el.textContent = t("camErr", { e: e.message || e.name }); el.hidden = false; }
}
$("#srcDemo").addEventListener("click", () => { setSrc("demo"); drawDemo(); captions(); render(); });
$("#srcCam").addEventListener("click", () => { if (st.src === "cam") return; startCam(); });
$("#file").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const img = await createImageBitmap(f); setSrc("file"); st.fileImg = img; fromImage(img); captions(); render(); }
  catch (err) { const el = $("#err"); el.textContent = t("fileErr"); el.hidden = false; }
  e.target.value = "";
});
document.addEventListener("visibilitychange", () => { if (document.hidden && st.src === "cam") { stopCam(); setSrc("demo"); drawDemo(); captions(); render(); } });

/* ---------- controls ---------- */
$$("#viewSeg button").forEach(b => b.addEventListener("click", () => {
  st.view = b.dataset.v; $$("#viewSeg button").forEach(x => x.setAttribute("aria-pressed", x === b));
  $("#grid").hidden = st.view !== "grid"; $("#split").hidden = st.view !== "split"; $("#typeWrap").hidden = st.view !== "split"; render();
}));
$("#type").addEventListener("change", e => { st.type = e.target.value; captions(); render(); });
$("#sev").addEventListener("input", e => { st.sev = +e.target.value / 100; $("#sevOut").textContent = e.target.value + " %"; captions(); render(); palette(); });
$("#splitPos").addEventListener("input", e => { st.split = +e.target.value / 100; render(); });
const drag = e => { const r = $("#splitC").getBoundingClientRect(); st.split = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); $("#splitPos").value = Math.round(st.split * 100); render(); };
$("#splitC").addEventListener("pointerdown", e => { $("#splitC").setPointerCapture(e.pointerId); drag(e); });
$("#splitC").addEventListener("pointermove", e => { if (e.buttons) drag(e); });

/* ---------- palette checker ---------- */
const PRESETS = { risky: ["#d62728", "#2ca02c", "#ff7f0e", "#1f77b4"], safe: ["#e66100", "#5d3a9b", "#00796b", "#1b1b1b"], traffic: ["#e53935", "#fdd835", "#43a047"] };
let pal = KIT.store.get("cv:pal", PRESETS.risky).filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8);
if (!pal.length) pal = PRESETS.risky.slice();
$("#bg").value = KIT.store.get("cv:bg", "#ffffff");
function palEditor() {
  $("#pal").innerHTML = pal.map((c, i) => `<div class="pc"><input type="color" value="${c}" data-i="${i}" aria-label="${E(t("colorA", { i: i + 1 }))}"><input type="text" value="${c}" data-i="${i}" maxlength="7" spellcheck="false" aria-label="${E(t("hexA", { i: i + 1 }))}"><button type="button" data-rm="${i}" aria-label="${E(t("rmA", { i: i + 1 }))}"${pal.length < 3 ? " disabled" : ""}>${t("rm")}</button></div>`).join("");
  $("#palAdd").disabled = pal.length >= 8;
}
function palette() {
  const sev = st.sev, bg = hexRgb($("#bg").value), C = pal.map(hexRgb), bad = new Set(), warn = [];
  const fmt = v => nf(v, 1);
  const rows = TYPES.map(ty => {
    const S = C.map(c => simRgb(c, ty, sev)), sbg = simRgb(bg, ty, sev), nm = nameOf(ty);
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const d = de2000(S[i], S[j]); if (d >= 12) continue;
      if (ty === "achro") { if (d < 6) { warn.push(t("gray", { a: i + 1, b: j + 1, d: fmt(d) })); bad.add(ty + i); bad.add(ty + j); } continue; }
      warn.push(t(d < 6 ? "same" : "close", { n: E(nm), a: i + 1, b: j + 1, d: fmt(d) })); bad.add(ty + i); bad.add(ty + j);
    }
    if (ty !== "achro") S.forEach((s, i) => { const cr = contrast(s, sbg); if (cr < 3) { warn.push(t("low", { a: i + 1, c: fmt(cr), n: E(nm) })); bad.add(ty + i); } });
    return `<tr><th scope="row">${E(nm)}</th><td><span class="sw" style="background:${rgbHex(sbg)}" title="${E(t("bgCol"))}"></span></td>${S.map((s, i) => `<td><span class="sw${bad.has(ty + i) ? " bad" : ""}" style="background:${rgbHex(s)};color:${lum(s) > 0.18 ? "#111" : "#fff"}" title="${rgbHex(s)}">${i + 1}</span></td>`).join("")}</tr>`;
  });
  $("#ptab").innerHTML = `<thead><tr><th scope="col"></th><th scope="col">${E(t("bgCol"))}</th>${pal.map((_, i) => `<th scope="col">${E(t("colorA", { i: i + 1 }))}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody>`;
  $("#warns").innerHTML = (warn.length ? warn.map(w => `<li>${w}</li>`).join("") : `<li class="ok">${E(t("allOk"))}</li>`) + `<li class="note small">${E(t("rule"))}</li>`;
  KIT.store.set("cv:pal", pal); KIT.store.set("cv:bg", $("#bg").value);
}
$("#pal").addEventListener("input", e => {
  const i = +e.target.dataset.i; if (Number.isNaN(i)) return; let v = e.target.value.trim(); if (!v.startsWith("#")) v = "#" + v;
  if (!/^#[0-9a-f]{6}$/i.test(v)) return; pal[i] = v.toLowerCase();
  const other = e.target.type === "color" ? e.target.nextElementSibling : e.target.previousElementSibling; if (other) other.value = pal[i]; palette();
});
$("#pal").addEventListener("click", e => { const b = e.target.closest("[data-rm]"); if (!b) return; pal.splice(+b.dataset.rm, 1); palEditor(); palette(); });
$("#palAdd").addEventListener("click", () => { const R = rng(pal.length * 97 + Date.now() % 1000); pal.push(rgbHex([R() * 255 | 0, R() * 255 | 0, R() * 255 | 0])); palEditor(); palette(); });
$("#bg").addEventListener("input", palette);
$$("[data-p]").forEach(b => b.addEventListener("click", () => { pal = PRESETS[b.dataset.p].slice(); $("#bg").value = "#ffffff"; palEditor(); palette(); }));

/* ---------- start ---------- */
buildGrid();
KIT.i18n(D, () => {
  $("#type").innerHTML = TYPES.filter(x => x !== "normal").map(x => `<option value="${x}"${x === st.type ? " selected" : ""}>${E(t("n")[x])}</option>`).join("");
  if (st.src === "demo") drawDemo();
  captions(); render(); palEditor(); palette();
});
