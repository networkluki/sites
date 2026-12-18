const $ = s => document.querySelector(s), E = KIT.esc;
const RULES = { conway:["B3/S23","Conway"], high:["B36/S23","HighLife"], seeds:["B2/S","Seeds"], day:["B3678/S34678","Day & Night"], maze:["B3/S12345","Maze"], life34:["B34/S34","34 Life"], replic:["B1357/S1357","Replicator"], coral:["B3/S45678","Coral"] };
// patterns as rows of strings ('O' alive)
const PAT = {
  glider:["", ".O.", "..O", "OOO"], lwss:[".O..O", "O....", "O...O", "OOOO."], pulsar:["..OOO...OOO..", "", "O....O.O....O", "O....O.O....O", "O....O.O....O", "..OOO...OOO..", "", "..OOO...OOO..", "O....O.O....O", "O....O.O....O", "O....O.O....O", "", "..OOO...OOO.."],
  gun:["........................O...........", "......................O.O...........", "............OO......OO............OO", "...........O...O....OO............OO", "OO........O.....O...OO..............", "OO........O...O.OO....O.O...........", "..........O.....O.......O...........", "...........O...O....................", "............OO......................"],
  rpent:[".OO", "OO.", ".O."], acorn:[".O.....", "...O...", "OO..OOO"], diehard:["......O.", "OO......", ".O...OOO"], penta:["..O....O..", "OO.OOOO.OO", "..O....O.."], beacon:["OO..", "OO..", "..OO", "..OO"], infinite:["OOOOOOOO.OOOOO...OOO......OOOOOOO.OOOOO"]
};
const ANT = { RL:"RL", RLR:"RLR", LLRR:"LLRR", LRRRRRLLR:"LRRRRRLLR", RRLLLRLLLRRR:"RRLLLRLLLRRR" };
const D = {
  sv:{title:"Game of Life",h:"Game of Life",back:"← Alla sidor",rule:"Regel",antRule:"Myrans regel",pattern:"Mönster",play:"▶ Kör",pause:"⏸ Paus",step:"Steg",rand:"🎲 Slumpa",clear:"Töm",speed:"Fart",size:"Cellstorlek",wrap:"Kanter möts",popA:"Befolkning över tid",
    modes:{life:"🧬 Cellautomat",ant:"🐜 Langtons myra"},gen:"Generation {n}",pop:"Levande {n}",steps:"Steg {n}",ants:"Myror {n}",
    pats:{"":"Välj …",glider:"Glidare",lwss:"Rymdskepp",pulsar:"Pulsar (period 3)",gun:"Gospers glidarkanon",rpent:"R-pentomino",acorn:"Ekollon",diehard:"Diehard",penta:"Pentadekatlon",beacon:"Fyr",infinite:"Oändlig tillväxt (linje)"},
    lifeH:"Så funkar Game of Life",life:"<p>Ett rutnät där varje cell lever eller är död. Varje generation räknas alla celler om samtidigt utifrån sina 8 grannar:</p><ul><li><b>Födelse:</b> en död cell med exakt 3 levande grannar blir levande.</li><li><b>Överlevnad:</b> en levande cell med 2 eller 3 grannar lever vidare.</li><li>Annars dör den – av ensamhet eller trängsel.</li></ul><p>Regeln skrivs <code>B3/S23</code> (Born/Survive). Prova andra regler – HighLife har en replikator, Seeds exploderar, Day & Night är symmetrisk.</p><p>John Conway uppfann spelet 1970. Det är Turing-komplett: man kan bygga en dator av glidare!</p><p><b>Tips:</b> klicka och dra för att rita. Högerklick eller Skift raderar.</p>",
    antH:"Langtons myra",ant:"<p>En myra står på ett rutnät. På en vit ruta svänger den höger, på en svart vänster – sedan byter rutan färg och myran går ett steg.</p><p>Med regeln <code>RL</code> ser det kaotiskt ut i ungefär 10 000 steg – sedan börjar myran plötsligt bygga en ”motorväg” som fortsätter för evigt. Ingen har kunnat bevisa varför.</p><p>Längre regler (som <code>LLRR</code>) använder fler färger och bildar symmetriska mönster. Klicka på rutnätet för att sätta ut fler myror.</p>"},
  en:{title:"Game of Life",h:"Game of Life",back:"← All sites",rule:"Rule",antRule:"Ant rule",pattern:"Pattern",play:"▶ Run",pause:"⏸ Pause",step:"Step",rand:"🎲 Random",clear:"Clear",speed:"Speed",size:"Cell size",wrap:"Edges wrap",popA:"Population over time",
    modes:{life:"🧬 Cellular automaton",ant:"🐜 Langton's ant"},gen:"Generation {n}",pop:"Alive {n}",steps:"Steps {n}",ants:"Ants {n}",
    pats:{"":"Choose …",glider:"Glider",lwss:"Spaceship",pulsar:"Pulsar (period 3)",gun:"Gosper glider gun",rpent:"R-pentomino",acorn:"Acorn",diehard:"Diehard",penta:"Pentadecathlon",beacon:"Beacon",infinite:"Infinite growth (line)"},
    lifeH:"How the Game of Life works",life:"<p>A grid where each cell is alive or dead. Each generation every cell is updated at once from its 8 neighbours:</p><ul><li><b>Birth:</b> a dead cell with exactly 3 live neighbours comes alive.</li><li><b>Survival:</b> a live cell with 2 or 3 neighbours stays alive.</li><li>Otherwise it dies – of loneliness or overcrowding.</li></ul><p>The rule is written <code>B3/S23</code> (Born/Survive). Try other rules – HighLife has a replicator, Seeds explodes, Day & Night is symmetric.</p><p>John Conway invented the game in 1970. It is Turing complete: you can build a computer out of gliders!</p><p><b>Tip:</b> click and drag to draw. Right-click or Shift erases.</p>",
    antH:"Langton's ant",ant:"<p>An ant stands on a grid. On a white square it turns right, on a black one left – then the square flips colour and the ant steps forward.</p><p>With rule <code>RL</code> it looks chaotic for about 10,000 steps – then the ant suddenly starts building a “highway” that goes on forever. Nobody has been able to prove why.</p><p>Longer rules (like <code>LLRR</code>) use more colours and form symmetric patterns. Click the grid to add more ants.</p>"}
};
const t = (k, v) => KIT.t(k, v);
let mode = "life", cols = 0, rows = 0, A, Bf, gen = 0, playing = false, ruleK = "conway", born = new Set([3]), surv = new Set([2, 3]), ants = [], antRule = "RL", popH = [], CS = 8;
const cv = $("#cv"), g = cv.getContext("2d");
function parseRule(s){ const m = s.match(/B(\d*)\/S(\d*)/i); born = new Set([...(m[1] || "")].map(Number)); surv = new Set([...(m[2] || "")].map(Number)); }
function resize(keep){
  const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); cv.width = r.width * d; cv.height = r.height * d; g.setTransform(d, 0, 0, d, 0, 0);
  const nc = Math.floor(r.width / CS), nr = Math.floor(r.height / CS), old = A, oc = cols, or = rows; cols = nc; rows = nr; A = new Uint8Array(cols * rows); Bf = new Uint8Array(cols * rows);
  if (keep && old) for (let y = 0; y < Math.min(or, rows); y++) for (let x = 0; x < Math.min(oc, cols); x++) A[y * cols + x] = old[y * oc + x];
  draw();
}
function stepLife(){
  const W = cols, H = rows, wrap = $("#wrap").checked;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; let xx = x + dx, yy = y + dy; if (wrap) { xx = (xx + W) % W; yy = (yy + H) % H; } else if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; n += A[yy * W + xx] ? 1 : 0; }
    const i = y * W + x, a = A[i]; Bf[i] = a ? (surv.has(n) ? Math.min(255, a + 1) : 0) : (born.has(n) ? 1 : 0); }
  [A, Bf] = [Bf, A]; gen++;
}
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
function stepAnt(){
  const wrap = $("#wrap").checked, R = antRule, n = R.length;
  for (const a of ants) { if (a.dead) continue; const i = a.y * cols + a.x, c = A[i] % n; a.d = (a.d + (R[c] === "R" ? 1 : 3)) % 4; A[i] = (c + 1) % n; a.x += DIRS[a.d][0]; a.y += DIRS[a.d][1];
    if (wrap) { a.x = (a.x + cols) % cols; a.y = (a.y + rows) % rows; } else if (a.x < 0 || a.y < 0 || a.x >= cols || a.y >= rows) a.dead = true; }
  gen++;
}
const ANTCOL = ["#05080f", "#f2ecd8", "#5ab0ff", "#ff7a85", "#46e0a0", "#ffb35a", "#c78bff", "#7cf2ff", "#ffd84d", "#ff9ad5", "#9be38f", "#b06bff"];
function draw(){
  const r = cv.getBoundingClientRect(); g.fillStyle = "#05080f"; g.fillRect(0, 0, r.width, r.height); let pop = 0;
  if (mode === "life") { for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const a = A[y * cols + x]; if (!a) continue; pop++; g.fillStyle = a === 1 ? "#7cf2ff" : `hsl(${Math.max(200, 280 - a * 4)},80%,${Math.max(45, 70 - a)}%)`; g.fillRect(x * CS, y * CS, CS - (CS > 4 ? 1 : 0), CS - (CS > 4 ? 1 : 0)); } }
  else { for (let i = 0; i < A.length; i++) if (A[i]) { pop++; g.fillStyle = ANTCOL[A[i] % ANTCOL.length]; g.fillRect(i % cols * CS, Math.floor(i / cols) * CS, CS, CS); } ants.forEach(a => { if (a.dead) return; g.fillStyle = "#ff3b3b"; g.fillRect(a.x * CS, a.y * CS, CS, CS); }); }
  if (CS >= 10 && mode === "life") { g.strokeStyle = "#ffffff08"; for (let x = 0; x <= cols; x++) { g.beginPath(); g.moveTo(x * CS, 0); g.lineTo(x * CS, rows * CS); g.stroke(); } }
  $("#stats").innerHTML = mode === "life" ? `<span>${E(t("gen", { n:gen.toLocaleString(KIT.lang) }))}</span><span>${E(t("pop", { n:pop.toLocaleString(KIT.lang) }))}</span><span>${E(RULES[ruleK][0])}</span>` : `<span>${E(t("steps", { n:gen.toLocaleString(KIT.lang) }))}</span><span>${E(t("ants", { n:ants.filter(a => !a.dead).length }))}</span><span>${E(antRule)}</span>`;
  popH.push(pop); if (popH.length > 300) popH.shift(); popChart();
}
function popChart(){ const c = $("#pop"), rr = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(rr.width * d)) { c.width = rr.width * d; c.height = rr.height * d; } const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, rr.width, rr.height); const mx = Math.max(1, ...popH); x.strokeStyle = "#46e0a0"; x.lineWidth = 1.5; x.beginPath(); popH.forEach((v, i) => { const px = i / 299 * rr.width, py = rr.height - 4 - v / mx * (rr.height - 8); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); }
let acc = 0, last = 0;
function loop(ts){ const dt = (ts - last) / 1000 || 0; last = ts;
  if (playing) { const sp = +$("#speed").value; if (mode === "life") { acc += dt * sp; let n = 0; while (acc >= 1 && n < 4) { stepLife(); acc -= 1; n++; } if (n) draw(); } else { const per = Math.ceil(Math.pow(sp, 2.2)); for (let i = 0; i < per; i++) stepAnt(); draw(); } }
  requestAnimationFrame(loop); }
function place(name){ const p = PAT[name]; if (!p) return; const h = p.length, w = Math.max(...p.map(r => r.length)), ox = Math.floor((cols - w) / 2), oy = Math.floor((rows - h) / 2); p.forEach((row, y) => [...row].forEach((c, x) => { if (c === "O" && oy + y >= 0 && ox + x >= 0 && oy + y < rows && ox + x < cols) A[(oy + y) * cols + ox + x] = 1; })); draw(); }
function reset(){ A.fill(0); gen = 0; popH = []; ants = mode === "ant" ? [{ x:cols >> 1, y:rows >> 1, d:0 }] : []; draw(); }
let painting = null;
const cell = e => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / CS), Math.floor((e.clientY - r.top) / CS)]; };
cv.addEventListener("contextmenu", e => e.preventDefault());
cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); const [x, y] = cell(e); if (x < 0 || y < 0 || x >= cols || y >= rows) return;
  if (mode === "ant") { ants.push({ x, y, d:0 }); draw(); return; }
  painting = e.button === 2 || e.shiftKey ? 0 : A[y * cols + x] ? 0 : 1; A[y * cols + x] = painting; draw(); });
cv.addEventListener("pointermove", e => { if (painting == null) return; const [x, y] = cell(e); if (x >= 0 && y >= 0 && x < cols && y < rows) { A[y * cols + x] = painting; draw(); } });
addEventListener("pointerup", () => painting = null);
$("#play").onclick = () => { playing = !playing; ui(); };
$("#step").onclick = () => { playing = false; mode === "life" ? stepLife() : stepAnt(); draw(); ui(); };
$("#rand").onclick = () => { if (mode === "life") { for (let i = 0; i < A.length; i++) A[i] = Math.random() < .28 ? 1 : 0; gen = 0; popH = []; } else { reset(); for (let i = 0; i < 4; i++) ants.push({ x:Math.floor(Math.random() * cols), y:Math.floor(Math.random() * rows), d:Math.floor(Math.random() * 4) }); } draw(); };
$("#clear").onclick = () => { playing = false; reset(); ui(); };
$("#rule").onchange = () => { ruleK = $("#rule").value; parseRule(RULES[ruleK][0]); draw(); };
$("#antRule").onchange = () => { antRule = $("#antRule").value; reset(); };
$("#pat").onchange = () => { const v = $("#pat").value; if (v) { reset(); place(v); } };
$("#cell").onchange = () => { CS = +$("#cell").value; resize(false); reset(); if (mode === "life") place("acorn"); };
$("#modes").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; mode = b.dataset.m; playing = false; reset(); if (mode === "life") place("gun"); ui(); });
addEventListener("resize", () => resize(true));
function ui(){
  $("#modes").innerHTML = Object.entries(t("modes")).map(([k, v]) => `<button type="button" data-m="${k}" aria-pressed="${k === mode}">${E(v)}</button>`).join("");
  $("#rule").innerHTML = Object.entries(RULES).map(([k, [r, n]]) => `<option value="${k}">${E(n)} (${r})</option>`).join(""); $("#rule").value = ruleK;
  $("#antRule").innerHTML = Object.keys(ANT).map(k => `<option>${k}</option>`).join(""); $("#antRule").value = antRule;
  $("#pat").innerHTML = Object.entries(t("pats")).map(([k, v]) => `<option value="${k}">${E(v)}</option>`).join("");
  $("#ruleL").hidden = $("#patL").hidden = mode !== "life"; $("#antL").hidden = mode !== "ant";
  $("#play").textContent = playing ? t("pause") : t("play");
  $("#aboutH").textContent = t(mode === "life" ? "lifeH" : "antH"); $("#about").innerHTML = t(mode === "life" ? "life" : "ant");
  draw();
}
resize(false); reset(); place("gun");
KIT.i18n(D, ui);
requestAnimationFrame(loop);
