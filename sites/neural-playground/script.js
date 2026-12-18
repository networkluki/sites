const $ = s => document.querySelector(s), E = KIT.esc;
const FEATS = { x:p => p[0], y:p => p[1], "x²":p => p[0] * p[0], "y²":p => p[1] * p[1], "x·y":p => p[0] * p[1], "sin x":p => Math.sin(3 * p[0]), "sin y":p => Math.sin(3 * p[1]) };
const ARCH = { "1×4":[4], "1×8":[8], "2×4":[4, 4], "2×6":[6, 6], "3×6":[6, 6, 6] };
const D = {
  sv:{title:"Neurala lekplatsen",h:"Neurala lekplatsen",back:"← Alla sidor",run:"▶ Träna",pause:"⏸ Paus",step:"Ett steg",reset:"↺ Nya vikter",dataH:"Data",noise:"Brus",addHint:"Klicka i bilden för att lägga till punkter – vänsterklick blå, Skift/högerklick orange.",featH:"Indata",netH:"Nätverk",layers:"Dolda lager",act:"Aktiveringsfunktion",lr:"Inlärningstakt",lossA:"Förlust över tid",howH:"Vad händer?",
    sets:{circle:"Cirkel",xor:"XOR",spiral:"Spiral",blobs:"Klumpar",moons:"Månar",empty:"Tomt"},stat:"Epok {e} · förlust {l} · träff {a} %",
    how:"<p>Ett neuralt nätverk är lager av ”neuroner” som var och en räknar en viktad summa av sina indata och skickar den genom en <b>aktiveringsfunktion</b>. Nätverket gissar vilken färg varje punkt har; felet (<b>förlusten</b>) räknas ut och vikterna justeras en liten bit åt rätt håll med <b>bakåtpropagering</b> och gradientnedstigning.</p><p>Bakgrundens färg visar vad nätverket tror för varje punkt i planet. Blå linjer i nätverket är positiva vikter, orange negativa – tjockare betyder starkare.</p><p>Prova: Spiralen är svår med bara x och y – lägg till sin x och sin y, eller fler lager. XOR går lätt med x·y. Med för hög inlärningstakt hoppar förlusten runt.</p>"},
  en:{title:"Neural playground",h:"Neural playground",back:"← All sites",run:"▶ Train",pause:"⏸ Pause",step:"One step",reset:"↺ New weights",dataH:"Data",noise:"Noise",addHint:"Click the image to add points – left click blue, Shift/right click orange.",featH:"Inputs",netH:"Network",layers:"Hidden layers",act:"Activation function",lr:"Learning rate",lossA:"Loss over time",howH:"What is happening?",
    sets:{circle:"Circle",xor:"XOR",spiral:"Spiral",blobs:"Blobs",moons:"Moons",empty:"Empty"},stat:"Epoch {e} · loss {l} · accuracy {a}%",
    how:"<p>A neural network is layers of “neurons”, each computing a weighted sum of its inputs and passing it through an <b>activation function</b>. The network guesses the colour of each point; the error (the <b>loss</b>) is computed and the weights are nudged a little in the right direction with <b>backpropagation</b> and gradient descent.</p><p>The background colour shows what the network believes for every point in the plane. Blue lines in the network are positive weights, orange negative – thicker means stronger.</p><p>Try: the spiral is hard with only x and y – add sin x and sin y, or more layers. XOR is easy with x·y. With too high a learning rate the loss jumps around.</p>"}
};
const t = (k, v) => KIT.t(k, v);
let setK = "circle", pts = [], feats = ["x", "y"], arch = "2×4", net = null, epoch = 0, running = false, lossH = [];
const R = () => Math.random() * 2 - 1, gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
function makeData(){
  const n = +$("#noise").value, N = 200; pts = [];
  for (let i = 0; i < N; i++) { let x, y, c;
    if (setK === "circle") { const r = i % 2 ? Math.random() * .45 : .65 + Math.random() * .3, a = Math.random() * 7; x = r * Math.cos(a); y = r * Math.sin(a); c = i % 2 ? 1 : 0; }
    else if (setK === "xor") { x = R() * .95; y = R() * .95; c = x * y > 0 ? 1 : 0; }
    else if (setK === "spiral") { const k = i % 2, s = i / N * 2, r = s * .45 + .05, a = s * 3.2 + k * Math.PI; x = r * Math.cos(a); y = r * Math.sin(a); c = k; }
    else if (setK === "blobs") { c = i % 2; x = (c ? .45 : -.45) + gauss() * .2; y = (c ? .35 : -.35) + gauss() * .2; }
    else if (setK === "moons") { c = i % 2; const a = Math.random() * Math.PI; x = c ? Math.cos(a) * .6 - .25 : Math.cos(a + Math.PI) * .6 + .25; y = c ? Math.sin(a) * .6 - .1 : Math.sin(a + Math.PI) * .6 + .2; }
    else break;
    pts.push([x + gauss() * n * .4, y + gauss() * n * .4, c]); }
  epoch = 0; lossH = [];
}
const ACT = { tanh:[Math.tanh, y => 1 - y * y], relu:[x => Math.max(0, x), y => y > 0 ? 1 : 0], sigmoid:[x => 1 / (1 + Math.exp(-x)), y => y * (1 - y)] };
function build(){ const sizes = [feats.length, ...ARCH[arch], 1]; net = { sizes, W:[], B:[] }; for (let l = 1; l < sizes.length; l++) { net.W.push(Array.from({ length:sizes[l] }, () => Array.from({ length:sizes[l - 1] }, () => gauss() * Math.sqrt(1 / sizes[l - 1])))); net.B.push(Array(sizes[l]).fill(0)); } epoch = 0; lossH = []; }
const input = p => feats.map(f => FEATS[f](p));
function forward(x){ const act = ACT[$("#act").value][0], as = [x]; net.W.forEach((Wl, l) => { const last = l === net.W.length - 1, a = Wl.map((w, j) => { let s = net.B[l][j]; for (let i = 0; i < w.length; i++) s += w[i] * as[l][i]; return last ? 1 / (1 + Math.exp(-s)) : act(s); }); as.push(a); }); return as; }
function trainEpoch(){
  const lr = +$("#lr").value, dact = ACT[$("#act").value][1], L = net.W.length; let loss = 0, correct = 0;
  const order = pts.map((_, i) => i).sort(() => Math.random() - .5);
  for (const k of order) { const p = pts[k], as = forward(input(p)), out = as[L][0], y = p[2];
    loss += -(y * Math.log(out + 1e-9) + (1 - y) * Math.log(1 - out + 1e-9)); correct += (out > .5) === (y === 1);
    let delta = [out - y];
    for (let l = L - 1; l >= 0; l--) { const prev = as[l], nd = l ? Array(prev.length).fill(0) : null;
      for (let j = 0; j < delta.length; j++) { for (let i = 0; i < prev.length; i++) { if (nd) nd[i] += net.W[l][j][i] * delta[j]; net.W[l][j][i] -= lr * delta[j] * prev[i]; } net.B[l][j] -= lr * delta[j]; }
      if (nd) delta = nd.map((d, i) => d * dact(prev[i])); } }
  epoch++; const L2 = loss / Math.max(1, pts.length); lossH.push(L2); if (lossH.length > 300) lossH.shift();
  return { loss:L2, acc:pts.length ? correct / pts.length : 0 };
}
const cv = $("#cv"), g = cv.getContext("2d"), S = 360, RES = 60, heat = g.createImageData(RES, RES), hc = document.createElement("canvas"); hc.width = hc.height = RES;
let lastStat = { loss:0, acc:0 };
function draw(){
  if (net) { for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) { const o = forward(input([i / RES * 2 - 1, 1 - j / RES * 2]))[net.W.length][0], k = (j * RES + i) * 4; heat.data[k] = 40 + o * 200; heat.data[k + 1] = 80 + (1 - Math.abs(o - .5) * 2) * 30 + (o > .5 ? 60 : 60); heat.data[k + 2] = 230 - o * 190; heat.data[k + 3] = 150; } hc.getContext("2d").putImageData(heat, 0, 0); }
  g.fillStyle = "#05080f"; g.fillRect(0, 0, S, S); g.imageSmoothingEnabled = true; g.drawImage(hc, 0, 0, S, S);
  pts.forEach(([x, y, c]) => { g.fillStyle = c ? "#ffb35a" : "#5ab0ff"; g.strokeStyle = "#fff"; g.lineWidth = 1; g.beginPath(); g.arc((x + 1) / 2 * S, (1 - y) / 2 * S, 4, 0, 7); g.fill(); g.stroke(); });
  const lc = $("#loss"), lg = lc.getContext("2d"); lg.clearRect(0, 0, 360, 80); const mx = Math.max(.7, ...lossH); lg.strokeStyle = "#ffb35a"; lg.lineWidth = 2; lg.beginPath(); lossH.forEach((v, i) => { const x = i / 299 * 360, y = 76 - v / mx * 70; i ? lg.lineTo(x, y) : lg.moveTo(x, y); }); lg.stroke();
  $("#stat").textContent = t("stat", { e:epoch, l:lastStat.loss.toFixed(3), a:Math.round(lastStat.acc * 100) });
  drawNet();
}
function drawNet(){
  const s = net.sizes, cols = s.length, pos = s.map((n, l) => Array.from({ length:n }, (_, i) => [20 + l * (280 / (cols - 1)), 110 + (i - (n - 1) / 2) * Math.min(26, 200 / n)]));
  let h = ""; net.W.forEach((Wl, l) => Wl.forEach((w, j) => w.forEach((v, i) => { const [x1, y1] = pos[l][i], [x2, y2] = pos[l + 1][j]; h += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${v > 0 ? "#5ab0ff" : "#ffb35a"}" stroke-width="${Math.min(4, Math.abs(v) * 1.4 + .2).toFixed(2)}" opacity=".75"/>`; })));
  pos.forEach((col, l) => col.forEach(([x, y], i) => { h += `<circle cx="${x}" cy="${y}" r="8" fill="#162136" stroke="#8c99b3"/>`; if (l === 0) h += `<text x="${x - 12}" y="${y + 4}" fill="#8c99b3" font-size="9" text-anchor="end">${E(feats[i])}</text>`; }));
  $("#net").innerHTML = h;
}
function loop(){ if (running) { for (let k = 0; k < 3; k++) lastStat = trainEpoch(); draw(); } requestAnimationFrame(loop); }
cv.addEventListener("contextmenu", e => e.preventDefault());
cv.addEventListener("pointerdown", e => { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2; pts.push([x, y, e.button === 2 || e.shiftKey ? 1 : 0]); draw(); });
$("#run").onclick = () => { running = !running; $("#run").textContent = t(running ? "pause" : "run"); };
$("#step").onclick = () => { lastStat = trainEpoch(); draw(); };
$("#reset").onclick = () => { build(); draw(); };
$("#noise").oninput = () => { makeData(); draw(); };
["layers", "act"].forEach(id => $("#" + id).onchange = () => { arch = $("#layers").value; build(); draw(); });
$("#feats").addEventListener("change", () => { feats = [...document.querySelectorAll("#feats input:checked")].map(i => i.value); if (!feats.length) { feats = ["x"]; } build(); draw(); });
function ui(){
  $("#sets").innerHTML = Object.entries(t("sets")).map(([k, v]) => `<button type="button" data-k="${k}" aria-pressed="${k === setK}">${E(v)}</button>`).join("");
  $("#feats").innerHTML = Object.keys(FEATS).map(f => `<label><input type="checkbox" value="${E(f)}" ${feats.includes(f) ? "checked" : ""}>${E(f)}</label>`).join("");
  $("#layers").innerHTML = Object.keys(ARCH).map(k => `<option ${k === arch ? "selected" : ""}>${k}</option>`).join("");
  $("#run").textContent = t(running ? "pause" : "run"); draw();
}
$("#sets").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; setK = b.dataset.k; makeData(); build(); ui(); });
makeData(); build();
KIT.i18n(D, ui);
requestAnimationFrame(loop);
