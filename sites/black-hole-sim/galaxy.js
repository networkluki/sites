/* Galaxy scene: ~1800 test stars in a spiral disk around a central supermassive black hole,
   held together by a dark-matter-like halo (flat rotation curve). Extends script.js by
   reassigning its global functions while the galaxy scene is active. */
"use strict";
(() => {
const GT = {
  sv:{tCenter:"Centrum (Sagittarius A*)",tSun:"Solen (vår stjärna)",tArm:"En spiralarm",gEnter:"Ett svart hål på {m} miljoner solmassor störtar in mot {t}.",gPlaced:"Ett svart hål på {m} miljoner solmassor placeras i galaxen.",gSun:"Solen och hela vårt solsystem slukas!",gSunTorn:"Solen kommer för nära och dras in i ackretionsskivan.",gCount:"{n} stjärnor har slukats.",gMerge:"De två svarta hålen smälter samman till ett på {m} miljoner solmassor – gravitationsvågor sprids genom universum.",gSunOut:"Solen slungas ut mot galaxens utkant!",stars:"Stjärnor",eaten:"Slukade",central:"Sgr A*",intr:"Inkräktare",myr:"milj. år",sunLbl:"Solen",
    facts:["<b>Sagittarius A*</b> i Vintergatans mitt väger ungefär 4 miljoner solmassor och ligger ~26 000 ljusår från oss.","<b>Mörk materia:</b> stjärnorna rör sig nästan lika fort långt ute som nära centrum (platt rotationskurva) – därför hålls galaxen ihop av en osynlig halo.","<b>Dynamisk friktion:</b> ett tungt inkräktande svart hål bromsas av stjärnorna det drar med sig och spiralerar sakta in mot centrum.","<b>Sammanslagning:</b> när två supermassiva svarta hål möts smälter de ihop och sänder ut kraftiga gravitationsvågor.","<b>Verkligheten:</b> rymden är så tom att även ett enormt svart hål genom galaxen bara skulle sluka en liten bråkdel av stjärnorna; de flesta får bara ändrade banor.","<b>Framtiden:</b> om ca 4–5 miljarder år kolliderar Vintergatan med Andromeda, och deras centrala svarta hål smälter till slut samman."]},
  en:{tCenter:"Centre (Sagittarius A*)",tSun:"The Sun (our star)",tArm:"A spiral arm",gEnter:"A {m} million solar-mass black hole plunges towards {t}.",gPlaced:"A {m} million solar-mass black hole is placed in the galaxy.",gSun:"The Sun and our whole solar system are swallowed!",gSunTorn:"The Sun gets too close and is pulled into the accretion disk.",gCount:"{n} stars swallowed.",gMerge:"The two black holes merge into one of {m} million solar masses – gravitational waves ripple across the universe.",gSunOut:"The Sun is flung towards the edge of the galaxy!",stars:"Stars",eaten:"Swallowed",central:"Sgr A*",intr:"Intruder",myr:"Myr",sunLbl:"The Sun",
    facts:["<b>Sagittarius A*</b> at the Milky Way's centre weighs about 4 million solar masses and lies ~26,000 light-years from us.","<b>Dark matter:</b> stars far out orbit almost as fast as those near the centre (flat rotation curve), so an invisible halo must hold the galaxy together.","<b>Dynamical friction:</b> a heavy intruding black hole is slowed by the stars it drags along and slowly spirals in to the centre.","<b>Merger:</b> when two supermassive black holes meet they merge and send out powerful gravitational waves.","<b>Reality:</b> space is so empty that even a huge black hole crossing the galaxy would swallow only a tiny fraction of the stars; most just get new orbits.","<b>The future:</b> in about 4–5 billion years the Milky Way collides with Andromeda, and their central black holes eventually merge."]}};
const g = k => GT[lang][k], gf = (k, o) => g(k).replace(/\{(\w)\}/g, (_, x) => o[x]);
const UNIT = 40, V0 = 1.4, CORE = 40, N = 1800;
let scene = "solar", gs = [], gc = null, eaten = 0, nextMilestone = 250;
const S = { reset, step, draw, drop, placeAt, center, timeLabel, applyLang, syncO };

function rBH(m){ return 3 + Math.sqrt(m) * .55; }
function gReset(){
  bodies = []; parts = []; bh = null; simT = 0; flags = {}; eaten = 0; nextMilestone = 250; $("#log").innerHTML = "";
  gc = { m: 4 * UNIT, x: 0, y: 0, vx: 0, vy: 0 };
  gs = [];
  for (let i = 0; i < N; i++) {
    let r, a, col;
    if (i < N * .22) { r = 8 + Math.abs(randn()) * 45; a = Math.random() * 6.283; col = ["#ffe3b0", "#ffd28a", "#fff1d6"][i % 3]; }
    else { r = 50 + Math.pow(Math.random(), .8) * 420; const arm = i % 2 ? 0 : Math.PI; a = arm + Math.log(r / 40) * 2.2 + randn() * (.25 + 18 / r); col = Math.random() < .08 ? "#ff8fb8" : Math.random() < .55 ? "#bcd4ff" : "#f4f6ff"; }
    gs.push(star(r, a, col));
  }
  const s = star(235, 2.1, "#ffd84a"); s.sun = true; gs.push(s);
  zoom = Math.min(W, H) / 1050 || 1; fillGTargets();
}
function randn(){ return Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * Math.cos(6.283 * Math.random()); }
function star(r, a, col){ const x = Math.cos(a) * r, y = Math.sin(a) * r, v = Math.sqrt(r * (V0 * V0 * r / (r * r + CORE * CORE) + G * gc.m / (r * r + 9))); return { x, y, vx: -Math.sin(a) * v, vy: Math.cos(a) * v, col, dead: false, hot: 0 }; }
function gAcc(o, x, y){ // halo centred on gc + point masses
  const hx = gc.x - x, hy = gc.y - y, h2 = hx * hx + hy * hy; let ax = V0 * V0 * hx / (h2 + CORE * CORE), ay = V0 * V0 * hy / (h2 + CORE * CORE);
  for (const b of [gc, bh]) if (b && b !== o) { const dx = b.x - x, dy = b.y - y, r2 = dx * dx + dy * dy + 9, f = G * b.m / (r2 * Math.sqrt(r2)); ax += dx * f; ay += dy * f; }
  return [ax, ay];
}
function gStep(dt){
  simT += dt;
  if (bh) { // intruder moves in halo + towards gc, with dynamical friction; gc feels it back
    const [ax, ay] = gAcc(bh, bh.x, bh.y), fr = 1 - .0009 * dt * Math.sqrt(bh.m / UNIT); bh.vx = (bh.vx + ax * dt) * fr; bh.vy = (bh.vy + ay * dt) * fr; bh.x += bh.vx * dt; bh.y += bh.vy * dt;
    const dx = bh.x - gc.x, dy = bh.y - gc.y, r2 = dx * dx + dy * dy + 9, f = G * bh.m / (r2 * Math.sqrt(r2)) * dt * .3; gc.vx += dx * f; gc.vy += dy * f;
  }
  gc.x += gc.vx * dt; gc.y += gc.vy * dt; gc.vx *= .999; gc.vy *= .999;
  const Rc = rBH(gc.m), Rb = bh ? rBH(bh.m) : 0;
  for (const s of gs) {
    if (s.dead) continue;
    const [ax, ay] = gAcc(null, s.x, s.y); s.vx += ax * dt; s.vy += ay * dt; s.x += s.vx * dt; s.y += s.vy * dt;
    for (const [b, R] of [[gc, Rc], [bh, Rb]]) { if (!b) continue; const d = Math.hypot(s.x - b.x, s.y - b.y); s.hot = Math.max(s.hot * .995, d < R * 4 ? 1 - d / (R * 4) : 0);
      if (d < R) { s.dead = true; b.m += .02; eaten++; if (s.sun) log(g("gSun")); break; }
      if (s.sun && d < R * 2.5 && !flags.sunTorn) { flags.sunTorn = 1; log(g("gSunTorn")); } }
    if (s.sun && !flags.sunOut && Math.hypot(s.x - gc.x, s.y - gc.y) > 700) { flags.sunOut = 1; log(g("gSunOut")); }
  }
  if (eaten >= nextMilestone) { log(gf("gCount", { n: nextMilestone })); nextMilestone += 250; }
  if (bh && Math.hypot(bh.x - gc.x, bh.y - gc.y) < Rc + Rb) { gc.m += bh.m; gc.vx = (gc.vx * gc.m + bh.vx * bh.m) / (gc.m + bh.m); bh = null; log(gf("gMerge", { m: (gc.m / UNIT).toFixed(1) })); }
}
function gDraw(){
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.fillStyle = "#000"; cx.fillRect(0, 0, W, H);
  for (const [sx, sy, s] of stars) { cx.fillStyle = `rgba(255,255,255,${s / 4})`; cx.fillRect(sx * W, sy * H, s * .7, s * .7); }
  const ox = W / 2 - gc.x * zoom, oy = H / 2 - gc.y * zoom, P = (x, y) => [ox + x * zoom, oy + y * zoom];
  const [gx, gy] = P(gc.x, gc.y), glow = cx.createRadialGradient(gx, gy, 0, gx, gy, 160 * zoom); glow.addColorStop(0, "#ffdca866"); glow.addColorStop(1, "#0000"); cx.fillStyle = glow; cx.fillRect(gx - 160 * zoom, gy - 160 * zoom, 320 * zoom, 320 * zoom);
  cx.globalCompositeOperation = "lighter"; const sz = Math.max(1, 1.3 * Math.min(1.6, zoom * 1.2));
  let sun = null;
  for (const s of gs) { if (s.dead) continue; if (s.sun) { sun = s; continue; } const [a, c] = P(s.x, s.y); if (a < -2 || c < -2 || a > W + 2 || c > H + 2) continue; cx.fillStyle = s.hot > .15 ? `rgb(255,${190 - s.hot * 130 | 0},${90 - s.hot * 80 | 0})` : s.col; cx.globalAlpha = .75; cx.fillRect(a, c, sz, sz); }
  cx.globalAlpha = 1; cx.globalCompositeOperation = "source-over";
  for (const b of [gc, bh]) { if (!b) continue; const [a, c] = P(b.x, b.y), R = Math.max(3, rBH(b.m) * zoom); const h = cx.createRadialGradient(a, c, R, a, c, R * 4); h.addColorStop(0, "#ffb347bb"); h.addColorStop(1, "#0000"); cx.fillStyle = h; cx.beginPath(); cx.arc(a, c, R * 4, 0, 7); cx.fill(); cx.strokeStyle = "#ffe2a8"; cx.lineWidth = 1.2; cx.beginPath(); cx.arc(a, c, R * 1.5, 0, 7); cx.stroke(); cx.fillStyle = "#000"; cx.beginPath(); cx.arc(a, c, R, 0, 7); cx.fill(); cx.fillStyle = "#c9cfe0"; cx.font = "11px system-ui"; cx.fillText(b === gc ? g("central") : g("intr"), a + R * 1.6 + 3, c - R); }
  if (sun) { const [a, c] = P(sun.x, sun.y); cx.fillStyle = "#ffd84a"; cx.beginPath(); cx.arc(a, c, 3, 0, 7); cx.fill(); cx.strokeStyle = "#ffd84a"; cx.beginPath(); cx.arc(a, c, 8, 0, 7); cx.stroke(); cx.fillStyle = "#ffe9a0"; cx.font = "12px system-ui"; cx.fillText(g("sunLbl"), a + 11, c - 6); }
  const alive = gs.filter(s => !s.dead).length;
  $("#hud").textContent = `${g("stars")}: ${alive}/${gs.length}   ${g("eaten")}: ${gs.length - alive}\n${g("central")}: ${(gc.m / UNIT).toFixed(2)}×10⁶ M☉` + (bh ? `   ${g("intr")}: ${(bh.m / UNIT).toFixed(2)}×10⁶ M☉` : "") + `\n${timeLabel()}`;
}
function gDrop(){
  const tg = $("#target").value, m = +$("#mass").value; let tx = gc.x, ty = gc.y;
  if (tg === "sun") { const s = gs.find(s => s.sun && !s.dead); if (s) { tx = s.x; ty = s.y; } }
  if (tg === "arm") { const live = gs.filter(s => !s.dead); const s = live[(N * .3 + Math.random() * live.length * .6) % live.length | 0]; tx = s.x; ty = s.y; }
  const a = Math.random() * 6.283, d = 650, sp = .6 + +$("#spd").value * 1.1;
  bh = { m: m * UNIT, x: tx + Math.cos(a) * d, y: ty + Math.sin(a) * d, vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp };
  log(gf("gEnter", { m: m.toFixed(1), t: (s => tg === "center" ? s : s[0].toLowerCase() + s.slice(1))($("#target").selectedOptions[0].textContent) }));
}
function fillGTargets(){ const v = $("#target").value; $("#target").innerHTML = ["center", "sun", "arm"].map(k => `<option value="${k}">${g({ center: "tCenter", sun: "tSun", arm: "tArm" }[k])}</option>`).join(""); if (["center", "sun", "arm"].includes(v)) $("#target").value = v; }
const on = () => scene === "galaxy";
reset = function(){ return on() ? gReset() : S.reset(); };
step = function(dt){ return on() ? gStep(dt) : S.step(dt); };
draw = function(){ return on() ? gDraw() : S.draw(); };
drop = function(){ return on() ? gDrop() : S.drop(); };
placeAt = function(x, y){ if (!on()) return S.placeAt(x, y); const m = +$("#mass").value; bh = { m: m * UNIT, x, y, vx: 0, vy: 0 }; log(gf("gPlaced", { m: m.toFixed(1) })); };
center = function(){ return on() ? [gc.x, gc.y] : S.center(); };
timeLabel = function(){ return on() ? (simT * 0.8).toFixed(0) + " " + g("myr") : S.timeLabel(); };
syncO = function(){ S.syncO(); if (on()) $("#massO").textContent = (+$("#mass").value).toFixed(1) + " ×10⁶ M☉"; };
["mass", "spd", "ts"].forEach(id => $("#" + id).oninput = () => syncO());
applyLang = function(){ S.applyLang(); if (on()) { fillGTargets(); $("#facts").innerHTML = GT[lang].facts.map(f => `<p>${f}</p>`).join(""); } syncO(); };
$("#lang").onclick = () => { lang = lang === "sv" ? "en" : "sv"; try { localStorage.setItem("bh-lang", lang); localStorage.setItem("kit-lang", lang); } catch (e) {} applyLang(); };
$("#scene").onchange = e => { scene = e.target.value; document.body.classList.toggle("gal", on()); if (on()) $("#mass").value = 4; reset(); applyLang(); };
})();
