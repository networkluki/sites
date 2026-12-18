/* Kvantdatorn: exact state-vector simulator for up to 4 qubits, circuit editor, probabilities with phase, Bloch spheres. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const COLS = 12;
const D = {
  sv: { title: "Kvantdatorn", h: "Kvantdatorn", back: "← Alla sidor", h1: "Kvantdatorn",
    lead: "En vanlig bit är 0 eller 1. En qubit kan vara i en blandning av båda, en superposition, och flera qubits kan vara sammanflätade. Bygg en kvantkrets genom att välja en grind och klicka i kretsen. Sidan räknar ut kvanttillståndet exakt.",
    presetL: "Exempel", nqL: "Qubits", clear: "Töm kretsen", circH: "Kretsen", toolsA: "Välj grind", uptoL: "Visa tillståndet efter steg", all: "alla",
    hintG: "Klicka i kretsen för att placera {g}. Klicka på en grind igen för att ta bort den.", hintC: "Klicka först på kontrollqubiten (●) och sedan på målet i samma kolumn.", hintC2: "Klicka nu på målqubiten i samma kolumn.", erase: "Sudda",
    probH: "Sannolikheter", probLead: "Chansen att få varje resultat om du mäter. Färgen visar fasen, vinkeln på den komplexa amplituden.", measure: "Mät 1 000 gånger", shots: "Mätningar: {r}",
    blochH: "Bloch-sfärer", blochLead: "Varje qubit som en pil på en sfär: norr = 0, söder = 1, ekvatorn = superposition. En kortare pil betyder att qubiten är sammanflätad med de andra.",
    len: "längd {l}", ent: "sammanflätad", amp: "amplitud {a}, fas {p}°",
    howH: "Grindarna", how1: "Sidan simulerar hela tillståndsvektorn med 2ⁿ komplexa amplituder. Fyra qubits ger 16 amplituder. En riktig kvantdator med 50 qubits skulle behöva över en miljard miljarder amplituder, och därför går den inte att simulera på en vanlig dator.",
    g: { H: "Hadamard: gör 0 och 1 till en jämn superposition", X: "NOT: byter 0 och 1", Y: "Y: byter 0 och 1 och vrider fasen", Z: "Z: vänder fasen på 1", S: "S: kvarts varv fasvridning (90°)", T: "T: åttondels varv fasvridning (45°)", CX: "CNOT: byter målet om kontrollen är 1, skapar sammanflätning", CZ: "CZ: vänder fasen om båda är 1" },
    p: { empty: "Tom krets", sup: "Superposition", bell: "Bell-par (sammanflätning)", ghz: "GHZ-tillstånd", grover: "Grovers sökning efter |11⟩", interf: "Interferens: H två gånger", phase: "Fas blir till bit: H Z H" },
    pn: { empty: "", sup: "Hadamard ger 50 % chans för 0 och 50 % för 1. Mät flera gånger och se resultatet hoppa.", bell: "Efter CNOT är qubitarna sammanflätade: du får alltid 00 eller 11, aldrig 01 eller 10. Bloch-pilarna krymper till noll, för ingen av qubitarna har ett eget tillstånd.", ghz: "Tre qubits som antingen alla är 0 eller alla är 1.", grover: "Grovers algoritm hittar det markerade svaret |11⟩ med 100 % säkerhet efter ett enda steg, där en vanlig sökning i snitt behöver flera försök.", interf: "Två Hadamard tar ut varandra: vägarna till 1 har motsatt fas och släcker ut varandra (destruktiv interferens).", phase: "Z ändrar bara fasen, som inte syns i sannolikheterna. Men en ny Hadamard gör fasen till en riktig bit: H Z H = X." } },
  en: { title: "Quantum computer", h: "Quantum computer", back: "← All sites", h1: "Quantum computer",
    lead: "A normal bit is 0 or 1. A qubit can be in a mix of both, a superposition, and several qubits can be entangled. Build a quantum circuit by picking a gate and clicking in the circuit. The page works out the quantum state exactly.",
    presetL: "Example", nqL: "Qubits", clear: "Clear circuit", circH: "The circuit", toolsA: "Pick a gate", uptoL: "Show the state after step", all: "all",
    hintG: "Click in the circuit to place {g}. Click a gate again to remove it.", hintC: "First click the control qubit (●), then the target in the same column.", hintC2: "Now click the target qubit in the same column.", erase: "Erase",
    probH: "Probabilities", probLead: "The chance of each result if you measure. The colour shows the phase, the angle of the complex amplitude.", measure: "Measure 1,000 times", shots: "Measurements: {r}",
    blochH: "Bloch spheres", blochLead: "Each qubit as an arrow on a sphere: north = 0, south = 1, equator = superposition. A shorter arrow means the qubit is entangled with the others.",
    len: "length {l}", ent: "entangled", amp: "amplitude {a}, phase {p}°",
    howH: "The gates", how1: "The page simulates the whole state vector with 2ⁿ complex amplitudes. Four qubits give 16 amplitudes. A real quantum computer with 50 qubits would need more than a billion billion amplitudes, which is why it cannot be simulated on a normal computer.",
    g: { H: "Hadamard: turns 0 and 1 into an even superposition", X: "NOT: swaps 0 and 1", Y: "Y: swaps 0 and 1 and turns the phase", Z: "Z: flips the phase of 1", S: "S: quarter-turn phase (90°)", T: "T: eighth-turn phase (45°)", CX: "CNOT: flips the target if the control is 1, creates entanglement", CZ: "CZ: flips the phase if both are 1" },
    p: { empty: "Empty circuit", sup: "Superposition", bell: "Bell pair (entanglement)", ghz: "GHZ state", grover: "Grover's search for |11⟩", interf: "Interference: H twice", phase: "Phase becomes a bit: H Z H" },
    pn: { empty: "", sup: "Hadamard gives a 50% chance of 0 and 50% of 1. Measure several times and watch the result jump.", bell: "After CNOT the qubits are entangled: you always get 00 or 11, never 01 or 10. The Bloch arrows shrink to zero, because neither qubit has a state of its own.", ghz: "Three qubits that are either all 0 or all 1.", grover: "Grover's algorithm finds the marked answer |11⟩ with 100% certainty after a single step, where a normal search needs several tries on average.", interf: "Two Hadamards cancel out: the paths to 1 have opposite phase and wipe each other out (destructive interference).", phase: "Z only changes the phase, which does not show in the probabilities. But another Hadamard turns the phase into a real bit: H Z H = X." } }
};
const TOOLS = ["H", "X", "Y", "Z", "S", "T", "CX", "CZ", "erase"];
const PRESETS = {
  empty: { n: 2, g: [] },
  sup: { n: 1, g: [[0, 0, "H"]] },
  bell: { n: 2, g: [[0, 0, "H"], [1, 1, "CX", 0]] },
  ghz: { n: 3, g: [[0, 0, "H"], [1, 1, "CX", 0], [2, 2, "CX", 1]] },
  grover: { n: 2, g: [[0, 0, "H"], [0, 1, "H"], [1, 1, "CZ", 0], [2, 0, "H"], [2, 1, "H"], [3, 0, "X"], [3, 1, "X"], [4, 1, "CZ", 0], [5, 0, "X"], [5, 1, "X"], [6, 0, "H"], [6, 1, "H"]] },
  interf: { n: 1, g: [[0, 0, "H"], [1, 0, "H"]] },
  phase: { n: 1, g: [[0, 0, "H"], [1, 0, "Z"], [2, 0, "H"]] }
};

/* ---------- complex helpers & gates ---------- */
const S2 = Math.SQRT1_2;
const M = { H: [[S2, 0], [S2, 0], [S2, 0], [-S2, 0]], X: [[0, 0], [1, 0], [1, 0], [0, 0]], Y: [[0, 0], [0, -1], [0, 1], [0, 0]], Z: [[1, 0], [0, 0], [0, 0], [-1, 0]], S: [[1, 0], [0, 0], [0, 0], [0, 1]], T: [[1, 0], [0, 0], [0, 0], [S2, S2]] };
let n = 3, circ = [], tool = "H", pending = null, upto = COLS, preset = "empty", hist = null;
const empty = () => Array.from({ length: COLS }, () => Array(n).fill(null));
circ = empty();

function simulate(cols) {
  const N = 1 << n, re = new Float64Array(N), im = new Float64Array(N); re[0] = 1;
  const bit = q => n - 1 - q;
  for (let c = 0; c < cols; c++) for (let q = 0; q < n; q++) {
    const g = circ[c][q]; if (!g || g.g === "•") continue;
    if (g.g === "CX" || g.g === "CZ") {
      const cb = 1 << bit(g.ctrl), tb = 1 << bit(q);
      for (let i = 0; i < N; i++) {
        if (!(i & cb)) continue;
        if (g.g === "CX") { if (!(i & tb)) { const j = i | tb; [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
        else if (i & tb) { re[i] = -re[i]; im[i] = -im[i]; }
      }
      continue;
    }
    const m = M[g.g], b = 1 << bit(q);
    for (let i = 0; i < N; i++) {
      if (i & b) continue;
      const j = i | b, ar = re[i], ai = im[i], br = re[j], bi = im[j];
      re[i] = m[0][0] * ar - m[0][1] * ai + m[1][0] * br - m[1][1] * bi;
      im[i] = m[0][0] * ai + m[0][1] * ar + m[1][0] * bi + m[1][1] * br;
      re[j] = m[2][0] * ar - m[2][1] * ai + m[3][0] * br - m[3][1] * bi;
      im[j] = m[2][0] * ai + m[2][1] * ar + m[3][0] * bi + m[3][1] * br;
    }
  }
  return { re, im };
}
function bloch(st, q) {
  const N = 1 << n, b = 1 << (n - 1 - q);
  let r00 = 0, r11 = 0, xr = 0, xi = 0;
  for (let i = 0; i < N; i++) {
    const p = st.re[i] * st.re[i] + st.im[i] * st.im[i];
    if (i & b) { r11 += p; continue; }
    r00 += p;
    const j = i | b; // rho01 += a_i * conj(a_j)
    xr += st.re[i] * st.re[j] + st.im[i] * st.im[j];
    xi += st.im[i] * st.re[j] - st.re[i] * st.im[j];
  }
  return { x: 2 * xr, y: -2 * xi, z: r00 - r11 };
}

/* ---------- rendering ---------- */
const label = i => "|" + i.toString(2).padStart(n, "0") + "⟩";
const phaseColor = (re, im) => `hsl(${((Math.atan2(im, re) * 180 / Math.PI) + 360) % 360} 75% 58%)`;
function renderTools() {
  $("#tools").innerHTML = TOOLS.map(g => `<button type="button" class="tool g-${g}" data-tool="${g}" aria-pressed="${g === tool}" title="${E(g === "erase" ? t("erase") : t("g")[g])}">${g === "erase" ? "⌫ " + E(t("erase")) : g === "CX" ? "CNOT" : g}</button>`).join("");
  $("#hint").textContent = tool === "CX" || tool === "CZ" ? (pending ? t("hintC2") : t("hintC")) : tool === "erase" ? "" : t("hintG", { g: tool });
}
function renderCirc() {
  let h = "";
  for (let q = 0; q < n; q++) {
    h += `<div class="wire"><span class="ql">q${q} <small>|0⟩</small></span>`;
    for (let c = 0; c < COLS; c++) {
      const g = circ[c][q], dim = c >= upto ? " dim" : "", pend = pending && pending.c === c && pending.q === q ? " pend" : "";
      let inner = "";
      if (g) {
        if (g.g === "•") inner = `<span class="dot"></span>`;
        else if (g.g === "CX") inner = `<span class="oplus">⊕</span>`;
        else if (g.g === "CZ") inner = `<span class="dot"></span>`;
        else inner = `<span class="gate g-${g.g}">${g.g}</span>`;
      }
      let link = "";
      for (let k = 0; k < n; k++) { const gk = circ[c][k]; if (gk && (gk.g === "CX" || gk.g === "CZ")) { const lo = Math.min(k, gk.ctrl), hi = Math.max(k, gk.ctrl); if (q >= lo && q <= hi) link = ` link${q === lo ? " lo" : ""}${q === hi ? " hi" : ""}`; } }
      h += `<button type="button" class="cell${dim}${pend}${link}" data-c="${c}" data-q="${q}" aria-label="q${q}, ${c + 1}${g ? ": " + (g.g === "•" ? "control" : g.g) : ""}">${inner}</button>`;
    }
    h += "</div>";
  }
  $("#circ").innerHTML = h;
  $("#circ").style.setProperty("--cols", COLS);
}
function renderState() {
  const st = simulate(upto), N = 1 << n;
  $("#uptoV").textContent = upto >= COLS ? t("all") : String(upto);
  let h = "";
  for (let i = 0; i < N; i++) {
    const p = st.re[i] ** 2 + st.im[i] ** 2, amp = Math.sqrt(p), ph = Math.round(((Math.atan2(st.im[i], st.re[i]) * 180 / Math.PI) + 360) % 360) % 360;
    const shot = hist ? hist[i] || 0 : null;
    h += `<div class="pr${p < 1e-9 ? " zero" : ""}"><span class="kl">${label(i)}</span><span class="pb" title="${E(t("amp", { a: amp.toFixed(3), p: ph }))}"><span style="width:${(p * 100).toFixed(2)}%;background:${p < 1e-9 ? "transparent" : phaseColor(st.re[i], st.im[i])}"></span></span><b>${(p * 100).toFixed(1)} %</b>${hist ? `<span class="sh">${shot}</span>` : ""}</div>`;
  }
  $("#probs").innerHTML = h;
  $("#blochs").innerHTML = Array.from({ length: n }, (_, q) => { const v = bloch(st, q), L = Math.hypot(v.x, v.y, v.z); return `<figure class="bl"><canvas width="180" height="180" data-q="${q}" role="img" aria-label="q${q}: x ${v.x.toFixed(2)}, y ${v.y.toFixed(2)}, z ${v.z.toFixed(2)}"></canvas><figcaption>q${q} · ${E(t("len", { l: L.toFixed(2) }))}${L < 0.98 ? ` · <span class="ent">${E(t("ent"))}</span>` : ""}</figcaption></figure>`; }).join("");
  document.querySelectorAll("#blochs canvas").forEach(cv => drawBloch(cv, bloch(st, +cv.dataset.q)));
}
function drawBloch(cv, v) {
  const g = cv.getContext("2d"), W = cv.width, R = W * 0.36, cx = W / 2, cy = W / 2;
  const light = document.documentElement.dataset.theme === "light";
  const ink = light ? "#5a6781" : "#8c99b3", fg = light ? "#15203a" : "#e8edf7";
  g.clearRect(0, 0, W, W);
  // projection: x toward viewer-left, y to the right, z up (tilted view)
  const P = (x, y, z) => [cx + R * (y * 0.94 - x * 0.34), cy - R * (z * 0.92 - x * 0.2 - y * 0.0)];
  g.lineWidth = 1; g.strokeStyle = ink; g.globalAlpha = 0.55;
  g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
  g.beginPath(); for (let a = 0; a <= 64; a++) { const th = a / 64 * Math.PI * 2, [px, py] = P(Math.cos(th), Math.sin(th), 0); a ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
  g.setLineDash([3, 3]); [[0, 0, 1], [1, 0, 0], [0, 1, 0]].forEach(([x, y, z]) => { const a = P(-x, -y, -z), b = P(x, y, z); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }); g.setLineDash([]);
  g.globalAlpha = 1; g.fillStyle = ink; g.font = "12px system-ui"; g.textAlign = "center";
  const t0 = P(0, 0, 1.22), t1 = P(0, 0, -1.3), tx = P(1.3, 0, 0), ty = P(0, 1.25, 0);
  g.fillText("|0⟩", t0[0], t0[1]); g.fillText("|1⟩", t1[0], t1[1] + 6); g.fillText("x", tx[0], tx[1]); g.fillText("y", ty[0] + 4, ty[1] + 4);
  const e = P(v.x, v.y, v.z);
  g.strokeStyle = "#ffb35a"; g.fillStyle = "#ffb35a"; g.lineWidth = 3;
  g.beginPath(); g.moveTo(cx, cy); g.lineTo(e[0], e[1]); g.stroke();
  g.beginPath(); g.arc(e[0], e[1], 5, 0, 7); g.fill();
  g.fillStyle = fg;
}
function renderAll() { renderTools(); renderCirc(); renderState(); $("#upto").max = COLS; }

/* ---------- interaction ---------- */
$("#tools").addEventListener("click", e => { const b = e.target.closest("[data-tool]"); if (!b) return; tool = b.dataset.tool; pending = null; renderTools(); renderCirc(); });
function removeAt(c, q) {
  const g = circ[c][q]; if (!g) return;
  if (g.g === "•") { const tq = circ[c].findIndex(x => x && (x.g === "CX" || x.g === "CZ") && x.ctrl === q); if (tq >= 0) circ[c][tq] = null; }
  if (g.g === "CX" || g.g === "CZ") circ[c][g.ctrl] = null;
  circ[c][q] = null;
}
$("#circ").addEventListener("click", e => {
  const b = e.target.closest(".cell"); if (!b) return;
  const c = +b.dataset.c, q = +b.dataset.q, cur = circ[c][q];
  hist = null; $("#shots").textContent = "";
  if (tool === "erase") { removeAt(c, q); }
  else if (tool === "CX" || tool === "CZ") {
    if (!pending) { if (cur) removeAt(c, q); pending = { c, q }; }
    else if (pending.c !== c || pending.q === q) { pending = { c, q }; }
    else {
      const cq = pending.q;
      if (circ[c].some(x => x && (x.g === "CX" || x.g === "CZ"))) circ[c].forEach((x, k) => { if (x && (x.g === "CX" || x.g === "CZ")) removeAt(c, k); });
      removeAt(c, cq); removeAt(c, q);
      circ[c][cq] = { g: "•" }; circ[c][q] = { g: tool, ctrl: cq }; pending = null;
    }
  } else {
    if (cur && cur.g === tool) removeAt(c, q); else { removeAt(c, q); circ[c][q] = { g: tool }; }
  }
  preset = "empty"; $("#preset").value = "empty"; $("#presetNote").hidden = true;
  renderTools(); renderCirc(); renderState();
});
$("#upto").addEventListener("input", e => { upto = +e.target.value; hist = null; $("#shots").textContent = ""; renderCirc(); renderState(); });
$("#nq").addEventListener("change", e => { n = +e.target.value; circ = empty(); pending = null; hist = null; preset = "empty"; $("#preset").value = "empty"; $("#presetNote").hidden = true; renderAll(); });
$("#clear").addEventListener("click", () => { circ = empty(); pending = null; hist = null; $("#shots").textContent = ""; renderAll(); });
$("#measure").addEventListener("click", () => {
  const st = simulate(upto), N = 1 << n, P = Array.from({ length: N }, (_, i) => st.re[i] ** 2 + st.im[i] ** 2);
  hist = Array(N).fill(0);
  const rnd = new Uint32Array(1000); crypto.getRandomValues(rnd);
  for (let k = 0; k < 1000; k++) { let r = rnd[k] / 2 ** 32, i = 0; while (i < N - 1 && r >= P[i]) { r -= P[i]; i++; } hist[i]++; }
  $("#shots").textContent = t("shots", { r: hist.map((h, i) => h ? `${label(i)} ${h}` : "").filter(Boolean).join(", ") });
  renderState();
});
function loadPreset(k) {
  const p = PRESETS[k]; preset = k; n = p.n; $("#nq").value = String(n); circ = empty(); pending = null; hist = null; upto = COLS; $("#upto").value = COLS; $("#shots").textContent = "";
  p.g.forEach(([c, q, g, ctrl]) => { if (g === "CX" || g === "CZ") { circ[c][ctrl] = { g: "•" }; circ[c][q] = { g, ctrl }; } else circ[c][q] = { g }; });
  $("#presetNote").textContent = t("pn")[k]; $("#presetNote").hidden = !t("pn")[k];
  renderAll();
}
$("#preset").addEventListener("change", e => loadPreset(e.target.value));
new MutationObserver(() => renderState()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

KIT.i18n(D, () => {
  const p = t("p"); $("#preset").innerHTML = Object.keys(PRESETS).map(k => `<option value="${k}">${E(p[k])}</option>`).join(""); $("#preset").value = preset;
  $("#presetNote").textContent = t("pn")[preset]; $("#presetNote").hidden = !t("pn")[preset];
  const g = t("g"); $("#glist").innerHTML = Object.keys(g).map(k => `<li><b>${k === "CX" ? "CNOT" : k}</b> ${E(g[k].replace(/^[^:]+: /, ""))}</li>`).join("");
  renderAll();
});
loadPreset("bell");
