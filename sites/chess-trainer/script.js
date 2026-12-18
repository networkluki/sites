const $ = s => document.querySelector(s), E = KIT.esc;
/* ---------- engine: board is 64 array, index 0 = a8 ... 63 = h1; pieces 'P','n' etc (upper = white) ---------- */
const GLYPH = { k:"♚", q:"♛", r:"♜", b:"♝", n:"♞", p:"♟" };
const VAL = { p:100, n:320, b:330, r:500, q:900, k:0 };
// piece-square tables (white's view, index 0 = a8)
const PST = {
  p:[0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  n:[-50,-40,-30,-30,-30,-30,-40,-50,-40,-20,0,0,0,0,-20,-40,-30,0,10,15,15,10,0,-30,-30,5,15,20,20,15,5,-30,-30,0,15,20,20,15,0,-30,-30,5,10,15,15,10,5,-30,-40,-20,0,5,5,0,-20,-40,-50,-40,-30,-30,-30,-30,-40,-50],
  b:[-20,-10,-10,-10,-10,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,10,10,5,0,-10,-10,5,5,10,10,5,5,-10,-10,0,10,10,10,10,0,-10,-10,10,10,10,10,10,10,-10,-10,5,0,0,0,0,5,-10,-20,-10,-10,-10,-10,-10,-10,-20],
  r:[0,0,0,0,0,0,0,0,5,10,10,10,10,10,10,5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,0,0,0,5,5,0,0,0],
  q:[-20,-10,-10,-5,-5,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,5,5,5,0,-10,-5,0,5,5,5,5,0,-5,0,0,5,5,5,5,0,-5,-10,5,5,5,5,5,0,-10,-10,0,5,0,0,0,0,-10,-20,-10,-10,-5,-5,-10,-10,-20],
  k:[-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-20,-30,-30,-40,-40,-30,-30,-20,-10,-20,-20,-20,-20,-20,-20,-10,20,20,0,0,0,0,20,20,20,30,10,0,0,10,30,20]
};
const isW = p => p && p === p.toUpperCase(), low = p => p && p.toLowerCase();
const FILES = "abcdefgh", sqName = i => FILES[i % 8] + (8 - Math.floor(i / 8)), sqIdx = s => FILES.indexOf(s[0]) + (8 - +s[1]) * 8;
function parseFEN(f){ const [b, turn, cas, ep] = f.split(" "), B = []; for (const ch of b.replace(/\//g, "")) { if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) B.push(null); else B.push(ch); } return { b:B, w:turn === "w", cas:cas === "-" ? "" : cas, ep:ep === "-" ? -1 : sqIdx(ep), half:0 }; }
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const DIRS = { n:[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]], b:[[-1,-1],[-1,1],[1,-1],[1,1]], r:[[-1,0],[1,0],[0,-1],[0,1]], k:[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]] };
DIRS.q = DIRS.b.concat(DIRS.r);
function attacked(S, sq, byW){
  const r = Math.floor(sq / 8), c = sq % 8, at = (rr, cc) => rr >= 0 && rr < 8 && cc >= 0 && cc < 8 ? S.b[rr * 8 + cc] : undefined;
  const pr = byW ? r + 1 : r - 1; for (const dc of [-1, 1]) { const p = at(pr, c + dc); if (p && p === (byW ? "P" : "p")) return true; }
  for (const [dr, dc] of DIRS.n) { const p = at(r + dr, c + dc); if (p && isW(p) === byW && low(p) === "n") return true; }
  for (const [dr, dc] of DIRS.k) { const p = at(r + dr, c + dc); if (p && isW(p) === byW && low(p) === "k") return true; }
  for (const [dr, dc] of DIRS.q) { let rr = r + dr, cc = c + dc; while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { const p = S.b[rr * 8 + cc]; if (p) { if (isW(p) === byW && (low(p) === "q" || (low(p) === "r" && (dr === 0 || dc === 0)) || (low(p) === "b" && dr !== 0 && dc !== 0))) return true; break; } rr += dr; cc += dc; } }
  return false;
}
function pseudo(S){
  const M = [], w = S.w;
  for (let i = 0; i < 64; i++) { const p = S.b[i]; if (!p || isW(p) !== w) continue; const t = low(p), r = Math.floor(i / 8), c = i % 8;
    if (t === "p") { const d = w ? -1 : 1, start = w ? 6 : 1, last = w ? 0 : 7, f = i + d * 8, push = (to, cap) => { if (Math.floor(to / 8) === last) "qrbn".split("").forEach(pr => M.push({ f:i, t:to, cap, pr })); else M.push({ f:i, t:to, cap }); };
      if (f >= 0 && f < 64 && !S.b[f]) { push(f); if (r === start && !S.b[f + d * 8]) M.push({ f:i, t:f + d * 8, dbl:true }); }
      for (const dc of [-1, 1]) { const cc = c + dc, to = f + dc; if (cc < 0 || cc > 7 || to < 0 || to > 63) continue; if (S.b[to] && isW(S.b[to]) !== w) push(to, S.b[to]); else if (to === S.ep) M.push({ f:i, t:to, ep:true, cap:w ? "p" : "P" }); } continue; }
    const slide = "bqr".includes(t);
    for (const [dr, dc] of DIRS[t]) { let rr = r + dr, cc = c + dc; while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { const to = rr * 8 + cc, q = S.b[to]; if (q && isW(q) === w) break; M.push({ f:i, t:to, cap:q || undefined }); if (q || !slide) break; rr += dr; cc += dc; } }
    if (t === "k") { const home = w ? 60 : 4; if (i === home && !attacked(S, i, !w)) {
      if (S.cas.includes(w ? "K" : "k") && !S.b[i + 1] && !S.b[i + 2] && !attacked(S, i + 1, !w) && !attacked(S, i + 2, !w)) M.push({ f:i, t:i + 2, cs:"k" });
      if (S.cas.includes(w ? "Q" : "q") && !S.b[i - 1] && !S.b[i - 2] && !S.b[i - 3] && !attacked(S, i - 1, !w) && !attacked(S, i - 2, !w)) M.push({ f:i, t:i - 2, cs:"q" }); } } }
  return M;
}
function make(S, m){
  const b = S.b.slice(), p = b[m.f], w = S.w; b[m.t] = m.pr ? (w ? m.pr.toUpperCase() : m.pr) : p; b[m.f] = null;
  if (m.ep) b[m.t + (w ? 8 : -8)] = null;
  if (m.cs === "k") { b[m.t - 1] = b[m.t + 1]; b[m.t + 1] = null; } if (m.cs === "q") { b[m.t + 1] = b[m.t - 2]; b[m.t - 2] = null; }
  let cas = S.cas; const strip = s => cas = cas.replace(s, "");
  if (low(p) === "k") w ? (strip("K"), strip("Q")) : (strip("k"), strip("q"));
  [[63, "K"], [56, "Q"], [7, "k"], [0, "q"]].forEach(([sq, f]) => { if (m.f === sq || m.t === sq) strip(f); });
  return { b, w:!w, cas, ep:m.dbl ? (m.f + m.t) / 2 : -1 };
}
const kingSq = (S, w) => S.b.indexOf(w ? "K" : "k");
const legal = S => pseudo(S).filter(m => { const n = make(S, m); return !attacked(n, kingSq(n, S.w), n.w); });
const inCheck = S => attacked(S, kingSq(S, S.w), !S.w);
function evaluate(S){ let s = 0; for (let i = 0; i < 64; i++) { const p = S.b[i]; if (!p) continue; const t = low(p), v = VAL[t] + PST[t][isW(p) ? i : (7 - Math.floor(i / 8)) * 8 + i % 8]; s += isW(p) ? v : -v; } return S.w ? s : -s; }
let nodes = 0;
function search(S, d, a, b){
  nodes++; const ms = legal(S); if (!ms.length) return inCheck(S) ? -100000 - d : 0; if (d === 0) return quiesce(S, a, b, 4);
  ms.sort((x, y) => (y.cap ? VAL[low(y.cap)] * 10 - VAL[low(S.b[y.f])] : 0) - (x.cap ? VAL[low(x.cap)] * 10 - VAL[low(S.b[x.f])] : 0));
  for (const m of ms) { const v = -search(make(S, m), d - 1, -b, -a); if (v >= b) return b; if (v > a) a = v; } return a;
}
function quiesce(S, a, b, d){ const st = evaluate(S); if (d === 0) return st; if (st >= b) return b; if (st > a) a = st; for (const m of pseudo(S).filter(m => m.cap)) { const n = make(S, m); if (attacked(n, kingSq(n, S.w), n.w)) continue; const v = -quiesce(n, -b, -a, d - 1); if (v >= b) return b; if (v > a) a = v; } return a; }
function best(S, depth, noise){
  const ms = legal(S); let bm = null, bv = -Infinity;
  for (const m of ms.sort(() => Math.random() - .5)) { const v = -search(make(S, m), depth - 1, -Infinity, -bv) + (Math.random() - .5) * noise; if (v > bv) { bv = v; bm = m; } }
  return { m:bm, v:bv };
}
function san(S, m){
  if (m.cs) return m.cs === "k" ? "O-O" : "O-O-O";
  const p = low(S.b[m.f]), ms = legal(S), n = make(S, m), chk = inCheck(n), mate = chk && !legal(n).length;
  let s = p === "p" ? (m.cap ? FILES[m.f % 8] : "") : p.toUpperCase();
  if (p !== "p") { const amb = ms.filter(x => x.t === m.t && x.f !== m.f && low(S.b[x.f]) === p); if (amb.length) s += amb.some(x => x.f % 8 === m.f % 8) ? sqName(m.f)[1] : FILES[m.f % 8]; }
  return s + (m.cap ? "x" : "") + sqName(m.t) + (m.pr ? "=" + m.pr.toUpperCase() : "") + (mate ? "#" : chk ? "+" : "");
}
/* ---------- UI ---------- */
const PUZ = [
  ["6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", "d1d8", 1], ["r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4", "h5f7", 1],
  ["6k1/5ppp/8/8/8/8/1Q3PPP/6K1 w - - 0 1", "b2b8", 1], ["k7/8/1K6/8/8/8/8/7R w - - 0 1", "h1h8", 1],
  ["r5k1/5ppp/8/8/8/8/1R3PPP/1R4K1 w - - 0 1", "b2b8", 2], ["r5k1/5ppp/8/8/8/8/4QPPP/1R2R1K1 w - - 0 1", "e2e8", 2]
];
const D = {
  sv:{title:"Schackträning",h:"Schackträning",back:"← Alla sidor",level:"Nivå",color:"Du spelar",newG:"↺ Nytt parti",undo:"↶ Ångra",flip:"⇅ Vänd brädet",boardA:"Schackbräde",explH:"Förklaring",movesH:"Drag",
    modes:{play:"♟️ Spela mot datorn",puzzle:"🧩 Taktikövningar"},levels:["Nybörjare","Lätt","Medel"],colors:{w:"Vit",b:"Svart"},
    yourTurn:"Ditt drag ({c})",thinking:"Datorn tänker …",check:"Schack!",mate:"Schackmatt – {w} vinner! 🏆",stale:"Patt – oavgjort.",draw:"Oavgjort.",white:"Vit",black:"Svart",
    ex:{cap:"{p} slår {q} på {s}.",check:"Draget ger schack – kungen är hotad.",castle:"Rockad: kungen i säkerhet och tornet aktiveras.",promo:"Bonden blir {q}!",center:"Draget tar kontroll över centrum.",dev:"Utveckling: pjäsen kommer ut i spel.",quiet:"Ett lugnt positionsdrag.",eval:"Ställningen: {e}",even:"jämn",adv:"{s} står bättre (+{v})",hang:"⚠️ Varning: {p} på {s} kan slås utan att vara skyddad."},
    pcs:{p:"bonden",n:"springaren",b:"löparen",r:"tornet",q:"damen",k:"kungen"},
    puzH:"Hitta det bästa draget",puzMate:"Matt i {n}",puzOk:"✔ Rätt! Snyggt hittat.",puzBad:"✘ Inte det bästa draget – försök igen.",puzNext:"Nästa övning",puzDone:"Alla övningar lösta! 🎉"},
  en:{title:"Chess trainer",h:"Chess trainer",back:"← All sites",level:"Level",color:"You play",newG:"↺ New game",undo:"↶ Undo",flip:"⇅ Flip board",boardA:"Chess board",explH:"Explanation",movesH:"Moves",
    modes:{play:"♟️ Play the computer",puzzle:"🧩 Tactics puzzles"},levels:["Beginner","Easy","Medium"],colors:{w:"White",b:"Black"},
    yourTurn:"Your move ({c})",thinking:"The computer is thinking …",check:"Check!",mate:"Checkmate – {w} wins! 🏆",stale:"Stalemate – draw.",draw:"Draw.",white:"White",black:"Black",
    ex:{cap:"The {p} captures the {q} on {s}.",check:"The move gives check – the king is attacked.",castle:"Castling: the king is safe and the rook comes into play.",promo:"The pawn becomes a {q}!",center:"The move takes control of the centre.",dev:"Development: the piece comes into play.",quiet:"A quiet positional move.",eval:"Position: {e}",even:"equal",adv:"{s} is better (+{v})",hang:"⚠️ Warning: the {p} on {s} can be taken and isn't defended."},
    pcs:{p:"pawn",n:"knight",b:"bishop",r:"rook",q:"queen",k:"king"},
    puzH:"Find the best move",puzMate:"Mate in {n}",puzOk:"✔ Correct! Nicely found.",puzBad:"✘ Not the best move – try again.",puzNext:"Next puzzle",puzDone:"All puzzles solved! 🎉"}
};
const t = (k, v) => KIT.t(k, v);
let mode = "play", S = parseFEN(START), hist = [], sanList = [], sel = null, flip = false, me = "w", lastMv = null, busy = false, pi = 0, puzDone = KIT.store.get("ct-puz", []);
function explain(prev, m, by){
  const X = t("ex"), P = t("pcs"), p = low(prev.b[m.f]), out = [], n = make(prev, m);
  if (m.cs) out.push(X.castle); if (m.cap) out.push(X.cap.replace("{p}", P[p]).replace("{q}", P[low(m.cap)]).replace("{s}", sqName(m.t))); if (m.pr) out.push(X.promo.replace("{q}", P[m.pr]));
  const chk = inCheck(n); if (chk) out.push(X.check);
  if (!m.cap && !m.cs && !m.pr && !chk) { if ([27, 28, 35, 36].includes(m.t) || (p === "p" && [26, 29, 34, 37].includes(m.t))) out.push(X.center); else if ("nb".includes(p) && [56, 57, 58, 61, 62, 63, 0, 1, 2, 5, 6, 7].includes(m.f)) out.push(X.dev); else out.push(X.quiet); }
  // hanging piece check for the side that just moved
  for (let i = 0; i < 64; i++) { const q = n.b[i]; if (!q || isW(q) === n.w || low(q) === "k" || low(q) === "p") continue; if (attacked(n, i, n.w) && !attacked({ ...n, w:!n.w }, i, !n.w)) { out.push(X.hang.replace("{p}", P[low(q)]).replace("{s}", sqName(i))); break; } }
  const ev = evaluate(n) * (n.w ? 1 : -1), e = Math.abs(ev) < 60 ? X.even : X.adv.replace("{s}", ev > 0 ? t("white") : t("black")).replace("{v}", (Math.abs(ev) / 100).toFixed(1));
  return `<b>${E(by)}: ${E(san(prev, m))}</b><br>${out.map(E).join("<br>")}<br><span class="muted">${E(X.eval.replace("{e}", e))}</span>`;
}
function render(){
  const ms = legal(S), targets = sel != null ? ms.filter(m => m.f === sel).map(m => m.t) : [], chk = inCheck(S) ? kingSq(S, S.w) : -1;
  let h = ""; for (let k = 0; k < 64; k++) { const i = flip ? 63 - k : k, r = Math.floor(i / 8), c = i % 8, p = S.b[i];
    h += `<button type="button" class="sq ${(r + c) % 2 ? "d" : "l"} ${i === sel ? "sel" : ""} ${lastMv && (i === lastMv.f || i === lastMv.t) ? "last" : ""} ${i === chk ? "chk" : ""}" data-i="${i}" aria-label="${sqName(i)}${p ? " " + p : ""}">${p ? `<span class="p ${isW(p) ? "w" : "b"}">${GLYPH[low(p)]}</span>` : ""}${targets.includes(i) ? (p ? '<span class="ring"></span>' : '<span class="dot"></span>') : ""}${(flip ? r === 0 : r === 7) ? `<span class="co f">${FILES[c]}</span>` : ""}${(flip ? c === 7 : c === 0) ? `<span class="co r">${8 - r}</span>` : ""}</button>`; }
  $("#board").innerHTML = h;
  let st; if (!ms.length) st = inCheck(S) ? t("mate", { w:S.w ? t("black") : t("white") }) : t("stale"); else if (busy) st = t("thinking"); else st = (inCheck(S) ? t("check") + " " : "") + t("yourTurn", { c:S.w ? t("white") : t("black") });
  $("#status").textContent = st;
  $("#moves").innerHTML = sanList.reduce((a, s, i) => i % 2 ? a : a + `<li>${E(s)} ${E(sanList[i + 1] || "")}</li>`, "");
}
function doMove(m, by){ const prev = S; hist.push({ S, sanL:sanList.length, last:lastMv }); sanList.push(san(S, m)); S = make(S, m); lastMv = m; sel = null; $("#expl").innerHTML = explain(prev, m, by); render(); }
function aiMove(){ if (mode !== "play" || !legal(S).length || (S.w ? "w" : "b") === me) return; busy = true; render();
  setTimeout(() => { const lv = +$("#level").value, r = best(S, [1, 2, 3][lv], [250, 80, 10][lv]); busy = false; if (r.m) doMove(r.m, KIT.lang === "sv" ? "Datorn" : "Computer"); }, 120); }
$("#board").addEventListener("click", e => {
  const b = e.target.closest(".sq"); if (!b || busy) return; const i = +b.dataset.i, p = S.b[i];
  if (mode === "play" && (S.w ? "w" : "b") !== me) return;
  if (sel != null) { const cand = legal(S).filter(m => m.f === sel && m.t === i); if (cand.length) { const m = cand.find(x => !x.pr || x.pr === "q") || cand[0];
      if (mode === "puzzle") return puzzleTry(m); doMove(m, KIT.lang === "sv" ? "Du" : "You"); aiMove(); return; } }
  sel = p && isW(p) === S.w ? i : null; render();
});
const forces = (S, m, n) => { const a = make(S, m), rep = legal(a); if (!rep.length) return inCheck(a); if (n <= 1) return false; return rep.every(r => legal(make(a, r)).some(m2 => forces(make(a, r), m2, n - 1))); };
function puzzleTry(m){ const [fen, sol, n] = PUZ[pi];
  if (forces(S, m, n)) { doMove(m, KIT.lang === "sv" ? "Du" : "You"); if (!puzDone.includes(pi)) { puzDone.push(pi); KIT.store.set("ct-puz", puzDone); } $("#expl").innerHTML += `<p class="ok"><b>${E(t("puzOk"))}</b></p>`; puzUI(); }
  else { sel = null; render(); $("#expl").innerHTML = `<p class="bad"><b>${E(t("puzBad"))}</b></p>`; } }
function loadPuz(i){ pi = i; S = parseFEN(PUZ[i][0]); hist = []; sanList = []; lastMv = null; sel = null; flip = false; $("#expl").innerHTML = `<b>${E(t("puzH"))}</b> – ${E(t("puzMate", { n:PUZ[i][2] }))}`; render(); puzUI(); }
function puzUI(){ $("#puz").innerHTML = mode !== "puzzle" ? "" : `<div class="puz">${PUZ.map((p, i) => `<button type="button" data-p="${i}" class="${puzDone.includes(i) ? "done" : ""}" ${i === pi ? 'aria-pressed="true"' : ""}>🧩 ${i + 1}. ${E(t("puzMate", { n:p[2] }))}</button>`).join("")}</div>${puzDone.length === PUZ.length ? `<p class="ok">${E(t("puzDone"))}</p>` : ""}`; }
$("#puz").addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (b) loadPuz(+b.dataset.p); });
function newGame(){ S = parseFEN(START); hist = []; sanList = []; lastMv = null; sel = null; me = $("#color").value; flip = me === "b"; $("#expl").innerHTML = ""; render(); aiMove(); }
$("#newG").onclick = () => mode === "play" ? newGame() : loadPuz(pi);
$("#undo").onclick = () => { if (busy) return; const n = mode === "play" ? 2 : 1; for (let k = 0; k < n && hist.length; k++) { const h = hist.pop(); S = h.S; sanList.length = h.sanL; lastMv = h.last; } sel = null; render(); };
$("#flip").onclick = () => { flip = !flip; render(); };
$("#modes").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; mode = b.dataset.m; ui(); mode === "play" ? newGame() : loadPuz(puzDone.length < PUZ.length ? PUZ.findIndex((_, i) => !puzDone.includes(i)) : 0); });
$("#color").onchange = newGame;
function ui(){
  $("#modes").innerHTML = Object.entries(t("modes")).map(([k, v]) => `<button type="button" data-m="${k}" aria-pressed="${k === mode}">${E(v)}</button>`).join("");
  const lv = $("#level").value || "1", cl = $("#color").value || "w";
  $("#level").innerHTML = t("levels").map((l, i) => `<option value="${i}">${E(l)}</option>`).join(""); $("#level").value = lv;
  $("#color").innerHTML = Object.entries(t("colors")).map(([k, v]) => `<option value="${k}">${E(v)}</option>`).join(""); $("#color").value = cl;
  $("#lvlL").hidden = $("#colL").hidden = mode !== "play"; puzUI(); render();
}
KIT.i18n(D, ui);
render();
