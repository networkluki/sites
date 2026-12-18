/* Rita en siffra: a 784-64-10 network (pretrained on MNIST, int8 weights in model.json) recognises digits drawn on a canvas.
   The drawing is preprocessed like MNIST (fit in 20x20, centred by centre of mass in 28x28). A second network can be
   trained in train.js on 5,000 bundled MNIST digits. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Rita en siffra", h: "Rita en siffra", back: "← Alla sidor", h1: "Rita en siffra",
    lead: "Rita en siffra från 0 till 9 så gissar ett litet neuralt nät vilken det är. Nätet har lärt sig från 60 000 handskrivna siffror. Du kan också träna ett eget nät här i webbläsaren och se vad det lär sig.",
    drawH: "Rita här", padA: "Rityta för en siffra", clear: "🧽 Sudda", sample: "🎲 Visa en riktig siffra", tip: "Rita stort och mitt i rutan med musen eller fingret. Sidan gör om bilden till 28 × 28 bildpunkter, som siffrorna nätet har tränat på.",
    gH: "Nätet gissar", conf: "{p} % säker", sampleIs: "En riktig MNIST-siffra: {d}", in28A: "Teckningen nedskalad till 28 × 28 bildpunkter", in28L: "Det nätet ser (28 × 28)", hidA: "Aktivering i de dolda neuronerna", hidL: "De dolda neuronerna", modelL: "Nät",
    mPre: "Förtränat (60 000 siffror, 97 % rätt)", mOwn: "Ditt eget ({a} % rätt)",
    trH: "Träna ett eget nät", trLead: "Här tränas ett nät från början på 5 000 siffror, och testas på 1 000 andra som det aldrig har sett. Varje varv genom alla siffror kallas en epok.",
    hidUnits: "Dolda neuroner", epochsL: "Epoker", train: "▶ Träna", training: "Tränar …", loadingDigits: "Hämtar 6 000 siffror …",
    epInfo: "Epok {e} av {n}: {a} % rätt på testsiffrorna", trDone: "Klart på {s} s. Ditt nät känner igen {a} % av testsiffrorna. Det används nu när du ritar.", start: "Före träning: {a} % rätt (ren gissning)",
    curveA: "Diagram över träffsäkerheten per epok", curveL: "Träffsäkerhet på testsiffrorna efter varje epok", wtsA: "Bilder av vikterna för varje dold neuron", wtsL: "Vad varje dold neuron letar efter: rött ökar, blått minskar", ep: "epok",
    aboutH: "Så fungerar det",
    a1: "Nätet har tre lager. In kommer 784 tal, ett per bildpunkt. Varje dold neuron räknar en viktad summa av alla bildpunkter och släpper bara igenom positiva värden. Utlagret har tio neuroner, en per siffra, och omvandlas till sannolikheter som summerar till 100 procent.",
    a2: "Vikterna hittas genom träning: nätet gissar, ser hur fel det blev och justerar vikterna en liten bit i den riktning som minskar felet (gradientnedstigning med Adam). Efter några epoker känner det igen de flesta siffror.",
    a3: "Det förtränade nätet har tränats på alla 60 000 siffrorna i MNIST och träffar rätt på 97 procent av de 10 000 testsiffrorna. Egna teckningar är svårare, eftersom de inte ser ut exakt som MNIST-siffrorna.",
    a4: "Siffrorna kommer från MNIST (Yann LeCun, Corinna Cortes och Christopher Burges) och används under licensen CC BY-SA 3.0. Allt räknas i din webbläsare." },
  en: { title: "Draw a digit", h: "Draw a digit", back: "← All sites", h1: "Draw a digit",
    lead: "Draw a digit from 0 to 9 and a small neural network guesses which it is. The network learnt from 60,000 handwritten digits. You can also train your own network here in the browser and see what it learns.",
    drawH: "Draw here", padA: "Drawing area for a digit", clear: "🧽 Clear", sample: "🎲 Show a real digit", tip: "Draw large and in the middle with the mouse or your finger. The page turns the picture into 28 × 28 pixels, like the digits the network was trained on.",
    gH: "The network guesses", conf: "{p}% sure", sampleIs: "A real MNIST digit: {d}", in28A: "The drawing scaled down to 28 × 28 pixels", in28L: "What the network sees (28 × 28)", hidA: "Activation of the hidden neurons", hidL: "The hidden neurons", modelL: "Network",
    mPre: "Pretrained (60,000 digits, 97% correct)", mOwn: "Your own ({a}% correct)",
    trH: "Train your own network", trLead: "Here a network is trained from scratch on 5,000 digits and tested on 1,000 others it has never seen. Each pass through all the digits is called an epoch.",
    hidUnits: "Hidden neurons", epochsL: "Epochs", train: "▶ Train", training: "Training …", loadingDigits: "Fetching 6,000 digits …",
    epInfo: "Epoch {e} of {n}: {a}% correct on the test digits", trDone: "Done in {s} s. Your network recognises {a}% of the test digits. It is now used when you draw.", start: "Before training: {a}% correct (pure guessing)",
    curveA: "Chart of accuracy per epoch", curveL: "Accuracy on the test digits after each epoch", wtsA: "Pictures of the weights of each hidden neuron", wtsL: "What each hidden neuron looks for: red increases, blue decreases", ep: "epoch",
    aboutH: "How it works",
    a1: "The network has three layers. In come 784 numbers, one per pixel. Each hidden neuron computes a weighted sum of all pixels and only lets positive values through. The output layer has ten neurons, one per digit, turned into probabilities that add up to 100 per cent.",
    a2: "The weights are found by training: the network guesses, sees how wrong it was and adjusts the weights a little in the direction that reduces the error (gradient descent with Adam). After a few epochs it recognises most digits.",
    a3: "The pretrained network was trained on all 60,000 MNIST digits and gets 97 per cent of the 10,000 test digits right. Your own drawings are harder, because they do not look exactly like the MNIST digits.",
    a4: "The digits come from MNIST (Yann LeCun, Corinna Cortes and Christopher Burges) and are used under the CC BY-SA 3.0 licence. Everything is computed in your browser." }
};
const nets = { pre: null, own: null }; let which = "pre", digits = null, ownAcc = 0;
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function loadPre() {
  const m = await (await fetch("model.json")).json(), [, H] = m.layers, deq = (s, sc) => Float32Array.from(new Int8Array(b64(s).buffer), v => v * sc);
  nets.pre = { H, W1: deq(m.W1, m.s1), b1: deq(m.b1, m.sb1), W2: deq(m.W2, m.s2), b2: deq(m.b2, m.sb2) };
}
function predict(net, x) {
  const { H, W1, b1, W2, b2 } = net, h = new Float32Array(H), z = new Float32Array(10);
  for (let j = 0; j < H; j++) { let s = b1[j]; for (let i = 0; i < 784; i++) if (x[i]) s += x[i] * W1[i * H + j]; h[j] = Math.max(0, s); }
  let mx = -Infinity; for (let k = 0; k < 10; k++) { let s = b2[k]; for (let j = 0; j < H; j++) s += h[j] * W2[j * 10 + k]; z[k] = s; mx = Math.max(mx, s); }
  let sum = 0; for (let k = 0; k < 10; k++) { z[k] = Math.exp(z[k] - mx); sum += z[k]; } for (let k = 0; k < 10; k++) z[k] /= sum;
  return { p: z, h };
}
/* ---------- drawing ---------- */
const pad = $("#pad"), pc = pad.getContext("2d", { willReadFrequently: true });
function clearPad() { pc.fillStyle = "#000"; pc.fillRect(0, 0, 280, 280); show(null); }
let drawing = false, last = null;
const pos = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 280, (e.clientY - r.top) / r.height * 280]; };
pad.addEventListener("pointerdown", e => { pad.setPointerCapture(e.pointerId); drawing = true; last = pos(e); stroke(last, last); });
pad.addEventListener("pointermove", e => { if (!drawing) return; const p = pos(e); stroke(last, p); last = p; });
["pointerup", "pointercancel"].forEach(ev => pad.addEventListener(ev, () => { drawing = false; }));
let raf = 0;
function stroke(a, b) { pc.strokeStyle = "#fff"; pc.lineWidth = 20; pc.lineCap = pc.lineJoin = "round"; pc.beginPath(); pc.moveTo(a[0], a[1]); pc.lineTo(b[0], b[1]); pc.stroke(); if (!raf) raf = requestAnimationFrame(() => { raf = 0; run(); }); }
/* MNIST-style preprocessing: crop, fit the longest side in 20 px, centre by centre of mass in a 28x28 field */
function to28() {
  const d = pc.getImageData(0, 0, 280, 280).data; let x0 = 280, y0 = 280, x1 = -1, y1 = -1;
  for (let y = 0; y < 280; y++) for (let x = 0; x < 280; x++) if (d[(y * 280 + x) * 4] > 30) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, s = 20 / Math.max(w, h), tw = Math.max(1, Math.round(w * s)), th = Math.max(1, Math.round(h * s));
  const c = document.createElement("canvas"); c.width = tw; c.height = th; const cx = c.getContext("2d", { willReadFrequently: true }); cx.imageSmoothingQuality = "high"; cx.drawImage(pad, x0, y0, w, h, 0, 0, tw, th);
  const sd = cx.getImageData(0, 0, tw, th).data; let mx = 0, my = 0, m = 0; const small = new Float32Array(tw * th);
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const v = sd[(y * tw + x) * 4] / 255; small[y * tw + x] = v; mx += x * v; my += y * v; m += v; }
  const ox = Math.round(14 - mx / m), oy = Math.round(14 - my / m), out = new Float32Array(784);
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const X = x + ox, Y = y + oy; if (X >= 0 && X < 28 && Y >= 0 && Y < 28) out[Y * 28 + X] = small[y * tw + x]; }
  return out;
}
function run() { const x = to28(); const net = nets[which] || nets.pre; if (!x || !net) { show(null); return; } show(x, predict(net, x)); }
function show(x, r) {
  const ic = $("#in28").getContext("2d"), img = ic.createImageData(28, 28);
  for (let i = 0; i < 784; i++) { const v = x ? Math.round(x[i] * 255) : 0; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; } ic.putImageData(img, 0, 0);
  const best = r ? r.p.indexOf(Math.max(...r.p)) : -1;
  $("#big").textContent = r ? best : "?"; $("#conf").textContent = r ? t("conf", { p: Math.round(r.p[best] * 100) }) : "";
  $("#probs").innerHTML = Array.from({ length: 10 }, (_, k) => { const p = r ? r.p[k] : 0; return `<div class="p${k === best ? " top" : ""}" role="listitem"><b>${k}</b><div class="track"><div class="fill" style="width:${(p * 100).toFixed(1)}%"></div></div><span>${(p * 100).toFixed(1).replace(".", KIT.lang === "sv" ? "," : ".")} %</span></div>`; }).join("");
  const net = nets[which] || nets.pre, H = net ? net.H : 64, side = Math.ceil(Math.sqrt(H)), hc = $("#hid"); hc.width = hc.height = side; const hx = hc.getContext("2d"), hi = hx.createImageData(side, side);
  const mx = r ? Math.max(1e-6, ...r.h) : 1; for (let j = 0; j < side * side; j++) { const v = r && j < H ? Math.round(r.h[j] / mx * 255) : 0; hi.data[j * 4] = v; hi.data[j * 4 + 1] = Math.round(v * 0.8); hi.data[j * 4 + 2] = 40; hi.data[j * 4 + 3] = 255; } hx.putImageData(hi, 0, 0);
}
/* ---------- digits and training ---------- */
async function loadDigits() {
  if (digits) return digits; $("#trInfo").textContent = t("loadingDigits");
  const meta = await (await fetch("digits.json")).json(), img = new Image(); img.src = "digits.png"; await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const cx = c.getContext("2d", { willReadFrequently: true }); cx.drawImage(img, 0, 0);
  const d = cx.getImageData(0, 0, c.width, c.height).data, n = meta.train + meta.test, X = new Float32Array(n * 784), y = new Uint8Array(n);
  for (let k = 0; k < n; k++) { const r = Math.floor(k / meta.cols), q = k % meta.cols; for (let yy = 0; yy < 28; yy++) for (let xx = 0; xx < 28; xx++) X[k * 784 + yy * 28 + xx] = d[((r * 28 + yy) * c.width + q * 28 + xx) * 4] / 255; y[k] = +meta.labels[k]; }
  digits = { X, y, nTrain: meta.train, nTest: meta.test }; $("#trInfo").textContent = ""; return digits;
}
$("#sample").addEventListener("click", async () => {
  const dg = await loadDigits(), k = dg.nTrain + Math.floor(Math.random() * dg.nTest), img = pc.createImageData(28, 28);
  for (let i = 0; i < 784; i++) { const v = Math.round(dg.X[k * 784 + i] * 255); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  const c = document.createElement("canvas"); c.width = c.height = 28; c.getContext("2d").putImageData(img, 0, 0);
  pc.fillStyle = "#000"; pc.fillRect(0, 0, 280, 280); pc.imageSmoothingEnabled = true; pc.drawImage(c, 0, 0, 280, 280); run();
  $("#trInfo").textContent = t("sampleIs", { d: dg.y[k] });
});
const curve = []; let trainT0 = 0;
function drawCurve(total) {
  const cv = $("#curve"), c = cv.getContext("2d"), W = cv.width, H = cv.height, P = { l: 44, r: 12, t: 12, b: 30 }, dark = document.documentElement.dataset.theme !== "light";
  c.clearRect(0, 0, W, H); c.font = "12px system-ui"; c.fillStyle = dark ? "#8c99b3" : "#5a6781"; c.strokeStyle = dark ? "#1f2b40" : "#d6deea";
  const X = e => P.l + e / Math.max(1, total) * (W - P.l - P.r), Y = a => H - P.b - a * (H - P.t - P.b);
  for (let a = 0; a <= 1.001; a += 0.25) { c.beginPath(); c.moveTo(P.l, Y(a)); c.lineTo(W - P.r, Y(a)); c.stroke(); c.textAlign = "right"; c.fillText(Math.round(a * 100) + " %", P.l - 6, Y(a) + 4); }
  c.textAlign = "center"; for (let e = 0; e <= total; e++) c.fillText(String(e), X(e), H - P.b + 16);
  c.fillText(t("ep"), (P.l + W - P.r) / 2, H - 2);
  if (!curve.length) return; c.strokeStyle = dark ? "#46e0a0" : "#0f7048"; c.lineWidth = 2.5; c.beginPath(); curve.forEach(([e, a], i) => c[i ? "lineTo" : "moveTo"](X(e), Y(a))); c.stroke();
  c.fillStyle = c.strokeStyle; curve.forEach(([e, a]) => { c.beginPath(); c.arc(X(e), Y(a), 3.5, 0, 7); c.fill(); });
}
function drawWeights(W1, H) {
  const side = Math.ceil(Math.sqrt(H)), cv = $("#wts"); cv.width = cv.height = side * 29 - 1; const c = cv.getContext("2d"), img = c.createImageData(cv.width, cv.height);
  img.data.fill(0); for (let i = 3; i < img.data.length; i += 4) img.data[i] = 0;
  for (let j = 0; j < H; j++) {
    let mx = 1e-6; for (let i = 0; i < 784; i++) mx = Math.max(mx, Math.abs(W1[i * H + j]));
    const ox = (j % side) * 29, oy = Math.floor(j / side) * 29;
    for (let i = 0; i < 784; i++) { const v = W1[i * H + j] / mx, x = ox + i % 28, y = oy + Math.floor(i / 28), o = (y * cv.width + x) * 4;
      img.data[o] = v > 0 ? 255 : Math.round(255 * (1 + v)); img.data[o + 1] = Math.round(255 * (1 - Math.abs(v))); img.data[o + 2] = v < 0 ? 255 : Math.round(255 * (1 - v)); img.data[o + 3] = 255; }
  }
  c.putImageData(img, 0, 0);
}
let worker = null;
$("#train").addEventListener("click", async () => {
  if (worker) return; const dg = await loadDigits(), H = +$("#units").value, epochs = +$("#epochs").value;
  curve.length = 0; drawCurve(epochs); $("#train").disabled = true; $("#trInfo").textContent = t("training"); trainT0 = performance.now();
  worker = new Worker("train.js");
  worker.onmessage = e => {
    const m = e.data;
    if (m.type === "progress") $("#trInfo").textContent = `${t("training")} ${t("ep")} ${m.epoch}: ${Math.round(m.done * 100)} %`;
    if (m.type === "epoch") { curve.push([m.epoch, m.acc]); drawCurve(epochs); drawWeights(m.W1, H); $("#trInfo").textContent = m.epoch ? t("epInfo", { e: m.epoch, n: epochs, a: (m.acc * 100).toFixed(1).replace(".", KIT.lang === "sv" ? "," : ".") }) : t("start", { a: Math.round(m.acc * 100) }); }
    if (m.type === "done") {
      nets.own = { H: m.H, W1: m.W1, b1: m.b1, W2: m.W2, b2: m.b2 }; ownAcc = curve[curve.length - 1][1]; which = "own"; models(); run();
      $("#trInfo").textContent = t("trDone", { s: ((performance.now() - trainT0) / 1000).toFixed(0), a: (ownAcc * 100).toFixed(1).replace(".", KIT.lang === "sv" ? "," : ".") });
      worker.terminate(); worker = null; $("#train").disabled = false;
    }
  };
  worker.postMessage({ X: dg.X, y: dg.y, nTrain: dg.nTrain, nTest: dg.nTest, H, epochs });
});
function models() { $("#model").innerHTML = `<option value="pre"${which === "pre" ? " selected" : ""}>${E(t("mPre"))}</option>` + (nets.own ? `<option value="own"${which === "own" ? " selected" : ""}>${E(t("mOwn", { a: (ownAcc * 100).toFixed(1).replace(".", KIT.lang === "sv" ? "," : ".") }))}</option>` : ""); }
$("#model").addEventListener("change", e => { which = e.target.value; run(); if (which === "pre" && nets.pre) drawWeights(nets.pre.W1, nets.pre.H); else if (nets.own) drawWeights(nets.own.W1, nets.own.H); });
$("#clear").addEventListener("click", () => { clearPad(); $("#trInfo").textContent = ""; });
KIT.i18n(D, () => { models(); drawCurve(+$("#epochs").value); if (nets.pre) run(); });
clearPad();
loadPre().then(() => { drawWeights(nets.pre.W1, nets.pre.H); run(); });
