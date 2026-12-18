const $ = s => document.querySelector(s), E = KIT.esc;
const D = {
  sv:{title:"Retroarkaden",h:"Retroarkaden",back:"← Alla sidor",topH:"Topplista",
    g:{worm:"Neonmasken",rocks:"Stenbältet"},best:"Rekord {n}",score:"Poäng",lives:"Liv",level:"Nivå",
    start:"Tryck Mellanslag eller tryck här för att starta",over:"Spelet slut",paused:"Paus",newRec:"Nytt rekord!",
    kWorm:"Piltangenter/WASD styr · P = paus · Ät gröna prickar, guld ger bonus. Portaler skickar dig till andra sidan.",
    kRocks:"← → svänger · ↑ gasar · Mellanslag skjuter · P = paus · Skjut sönder stenarna, se upp för UFO:t.",
    intro:{worm:"Väx dig lång utan att krocka med dig själv eller väggarna.",rocks:"Rensa bältet från stenar. Stora stenar delar sig."},none:"Inga resultat ännu."},
  en:{title:"Retro arcade",h:"Retro arcade",back:"← All sites",topH:"High scores",
    g:{worm:"Neon Worm",rocks:"Rock Belt"},best:"Best {n}",score:"Score",lives:"Lives",level:"Level",
    start:"Press Space or tap here to start",over:"Game over",paused:"Paused",newRec:"New record!",
    kWorm:"Arrow keys/WASD steer · P = pause · Eat green dots, gold gives a bonus. Portals take you to the other side.",
    kRocks:"← → turn · ↑ thrust · Space shoots · P = pause · Blast the rocks, watch out for the UFO.",
    intro:{worm:"Grow long without hitting yourself or the walls.",rocks:"Clear the belt of rocks. Big rocks split."},none:"No scores yet."}
};
const t = (k, v) => KIT.t(k, v);
const cv = $("#cv"), g = cv.getContext("2d"), W = 640, H = 480;
let game = KIT.store.get("ra-game", "worm"), state = "menu", score = 0, keys = {}, G = null, last = 0;
const tops = () => KIT.store.get("ra-top-" + game, []);
function ctl(){
  $("#games").innerHTML = Object.entries(t("g")).map(([k, v]) => `<button type="button" data-g="${k}" aria-pressed="${k === game}">${k === "worm" ? "🐍" : "☄️"} ${E(v)}</button>`).join("");
  $("#hs").textContent = t("best", { n:(tops()[0] || { s:0 }).s });
  $("#keys").textContent = t(game === "worm" ? "kWorm" : "kRocks");
  $("#top").innerHTML = tops().length ? tops().map(x => `<li><b>${x.s}</b> <span class="muted small">${E(new Date(x.at).toLocaleDateString(KIT.lang))}</span></li>`).join("") : `<li class="muted">${E(t("none"))}</li>`;
  $("#pad").innerHTML = game === "worm" ? ["←", "↑", "↓", "→"].map((a, i) => `<button type="button" data-k="${["ArrowLeft", "ArrowUp", "ArrowDown", "ArrowRight"][i]}">${a}</button>`).join("") : `<button type="button" data-k="ArrowLeft">⟲</button><button type="button" data-k="ArrowUp">▲</button><button type="button" data-k=" ">●</button><button type="button" data-k="ArrowRight">⟳</button>`;
  overlay();
}
function overlay(){
  const o = $("#ov");
  if (state === "play") { o.innerHTML = ""; return; }
  const rec = state === "over" && G && G.rec;
  o.innerHTML = `<div><h2>${E(state === "over" ? t("over") : state === "pause" ? t("paused") : t("g")[game])}</h2>${state === "over" ? `<p>${E(t("score"))}: <b>${score}</b>${rec ? ` · <span class="ok">${E(t("newRec"))}</span>` : ""}</p>` : state === "menu" ? `<p>${E(t("intro")[game])}</p>` : ""}<p class="muted">${E(t("start"))}</p></div>`;
}
function begin(){ score = 0; G = game === "worm" ? worm() : rocks(); state = "play"; overlay(); }
function end(){
  state = "over"; const tp = tops(); G.rec = !tp.length || score > tp[0].s;
  if (score > 0) { tp.push({ s:score, at:Date.now() }); tp.sort((a, b) => b.s - a.s); KIT.store.set("ra-top-" + game, tp.slice(0, 10)); }
  ctl();
}
function hud(extra){ g.fillStyle = "#e8edf7"; g.font = "bold 16px ui-monospace,monospace"; g.textAlign = "left"; g.fillText(`${t("score")} ${score}`, 12, 22); g.textAlign = "right"; g.fillText(extra, W - 12, 22); g.textAlign = "left"; }

/* ---------- Neon Worm ---------- */
function worm(){
  const C = 20, cols = W / C, rows = H / C;
  const S = { body:[[8, 12], [7, 12], [6, 12]], dir:[1, 0], next:[1, 0], food:null, gold:null, goldT:0, acc:0, speed:8, portals:[[[1, 1], [cols - 2, rows - 2]]], walls:[] };
  const free = () => { for (;;) { const p = [Math.floor(Math.random() * cols), 2 + Math.floor(Math.random() * (rows - 2))]; if (!S.body.some(b => b[0] === p[0] && b[1] === p[1]) && !S.walls.some(w => w[0] === p[0] && w[1] === p[1]) && !S.portals.flat().some(w => w[0] === p[0] && w[1] === p[1])) return p; } };
  S.portals = [[[3, 4], [cols - 4, rows - 4]]];
  S.food = free();
  return {
    key(k){ const m = { ArrowUp:[0, -1], w:[0, -1], ArrowDown:[0, 1], s:[0, 1], ArrowLeft:[-1, 0], a:[-1, 0], ArrowRight:[1, 0], d:[1, 0] }[k]; if (m && (m[0] !== -S.dir[0] || m[1] !== -S.dir[1])) S.next = m; },
    tick(dt){
      S.acc += dt; const step = 1 / S.speed;
      while (S.acc >= step) {
        S.acc -= step; S.dir = S.next;
        let h = [S.body[0][0] + S.dir[0], S.body[0][1] + S.dir[1]];
        for (const [a, b] of S.portals) { if (h[0] === a[0] && h[1] === a[1]) h = [b[0] + S.dir[0], b[1] + S.dir[1]]; else if (h[0] === b[0] && h[1] === b[1]) h = [a[0] + S.dir[0], a[1] + S.dir[1]]; }
        if (h[0] < 0 || h[1] < 1 || h[0] >= cols || h[1] >= rows || S.body.some(b => b[0] === h[0] && b[1] === h[1]) || S.walls.some(w => w[0] === h[0] && w[1] === h[1])) { boom(S.body[0][0] * C + 10, S.body[0][1] * C + 10, "#46e0a0"); return end(); }
        S.body.unshift(h);
        if (h[0] === S.food[0] && h[1] === S.food[1]) { score += 10; S.food = free(); S.speed = Math.min(20, S.speed + .35); if (Math.random() < .25 && !S.gold) { S.gold = free(); S.goldT = 6; } if (score % 100 === 0) S.walls.push(free(), free()); sfx(660); }
        else if (S.gold && h[0] === S.gold[0] && h[1] === S.gold[1]) { score += 50; S.gold = null; sfx(990); S.body.push(S.body[S.body.length - 1]); }
        else S.body.pop();
      }
      if (S.gold && (S.goldT -= dt) <= 0) S.gold = null;
    },
    draw(){
      g.fillStyle = "#04060c"; g.fillRect(0, 0, W, H);
      g.strokeStyle = "#0e1628"; g.lineWidth = 1; for (let x = 0; x <= W; x += C) { g.beginPath(); g.moveTo(x, C); g.lineTo(x, H); g.stroke(); } for (let y = C; y <= H; y += C) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      const glow = (c, b) => { g.shadowColor = c; g.shadowBlur = b; g.fillStyle = c; };
      S.portals.flat().forEach(([x, y], i) => { glow("#c78bff", 16); g.beginPath(); g.arc(x * C + 10, y * C + 10, 8 + Math.sin(performance.now() / 200 + i) * 2, 0, 7); g.fill(); });
      glow("#ff5b6b", 10); S.walls.forEach(([x, y]) => g.fillRect(x * C + 2, y * C + 2, C - 4, C - 4));
      glow("#46e0a0", 14); g.beginPath(); g.arc(S.food[0] * C + 10, S.food[1] * C + 10, 6, 0, 7); g.fill();
      if (S.gold) { glow("#ffd84d", 20); g.beginPath(); g.arc(S.gold[0] * C + 10, S.gold[1] * C + 10, 7 + Math.sin(performance.now() / 100) * 1.5, 0, 7); g.fill(); }
      S.body.forEach(([x, y], i) => { const k = 1 - i / (S.body.length + 4); glow(`hsl(${190 - i * 3},90%,${45 + k * 20}%)`, i ? 6 : 18); g.fillRect(x * C + 2, y * C + 2, C - 4, C - 4); });
      g.shadowBlur = 0; hud(`${S.body.length}`);
    }
  };
}
/* ---------- Rock Belt ---------- */
function rocks(){
  const S = { ship:{ x:W / 2, y:H / 2, a:-Math.PI / 2, vx:0, vy:0, inv:2 }, shots:[], rocks:[], ufo:null, ufoT:12, lives:3, level:0, cool:0 };
  const mkRock = (x, y, r) => { const n = 10, pts = Array.from({ length:n }, (_, i) => r * (.75 + Math.random() * .35)); const sp = (1.2 + S.level * .15) * (50 / r) * 12; const a = Math.random() * 7; return { x, y, r, pts, vx:Math.cos(a) * sp, vy:Math.sin(a) * sp, rot:Math.random() * 7, vr:(Math.random() - .5) }; };
  const wave = () => { S.level++; for (let i = 0; i < 3 + S.level; i++) { let x, y; do { x = Math.random() * W; y = Math.random() * H; } while (Math.hypot(x - S.ship.x, y - S.ship.y) < 150); S.rocks.push(mkRock(x, y, 44)); } };
  wave();
  const wrap = o => { o.x = (o.x + W) % W; o.y = (o.y + H) % H; };
  return {
    key(k){ if (k === " " && S.cool <= 0 && S.shots.length < 6) { S.shots.push({ x:S.ship.x + Math.cos(S.ship.a) * 14, y:S.ship.y + Math.sin(S.ship.a) * 14, vx:Math.cos(S.ship.a) * 480 + S.ship.vx, vy:Math.sin(S.ship.a) * 480 + S.ship.vy, life:.9, ufo:false }); S.cool = .18; sfx(880, .03); } },
    tick(dt){
      const s = S.ship;
      if (keys.ArrowLeft || keys.a) s.a -= 4 * dt; if (keys.ArrowRight || keys.d) s.a += 4 * dt;
      s.thrust = keys.ArrowUp || keys.w; if (s.thrust) { s.vx += Math.cos(s.a) * 260 * dt; s.vy += Math.sin(s.a) * 260 * dt; }
      s.vx *= Math.pow(.55, dt); s.vy *= Math.pow(.55, dt); s.x += s.vx * dt; s.y += s.vy * dt; wrap(s); s.inv -= dt; S.cool -= dt;
      if (keys[" "]) this.key(" ");
      S.shots.forEach(b => { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; wrap(b); }); S.shots = S.shots.filter(b => b.life > 0);
      S.rocks.forEach(r => { r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.vr * dt; wrap(r); });
      if ((S.ufoT -= dt) <= 0 && !S.ufo) { const l = Math.random() < .5; S.ufo = { x:l ? 0 : W, y:60 + Math.random() * (H - 120), vx:(l ? 1 : -1) * (90 + S.level * 10), fire:1.2 }; }
      if (S.ufo) { const u = S.ufo; u.x += u.vx * dt; u.y += Math.sin(performance.now() / 400) * 40 * dt; if ((u.fire -= dt) <= 0) { const a = Math.atan2(s.y - u.y, s.x - u.x) + (Math.random() - .5) * .5; S.shots.push({ x:u.x, y:u.y, vx:Math.cos(a) * 260, vy:Math.sin(a) * 260, life:2, ufo:true }); u.fire = 1.4; } if (u.x < -30 || u.x > W + 30) { S.ufo = null; S.ufoT = 15; } }
      for (const b of S.shots) {
        if (b.ufo) continue;
        for (const r of S.rocks) if (!r.dead && Math.hypot(b.x - r.x, b.y - r.y) < r.r) { r.dead = true; b.life = 0; score += r.r > 30 ? 20 : r.r > 15 ? 50 : 100; boom(r.x, r.y, "#ffb35a"); sfx(180 + r.r, .12); if (r.r > 15) for (let k = 0; k < 2; k++) S.rocks.push(mkRock(r.x, r.y, r.r / 2)); break; }
        if (S.ufo && b.life > 0 && Math.hypot(b.x - S.ufo.x, b.y - S.ufo.y) < 18) { score += 300; boom(S.ufo.x, S.ufo.y, "#c78bff"); S.ufo = null; S.ufoT = 15; b.life = 0; sfx(300, .2); }
      }
      S.rocks = S.rocks.filter(r => !r.dead); S.shots = S.shots.filter(b => b.life > 0);
      if (s.inv <= 0) { const hitR = S.rocks.some(r => Math.hypot(s.x - r.x, s.y - r.y) < r.r * .85 + 8), hitS = S.shots.some(b => b.ufo && Math.hypot(b.x - s.x, b.y - s.y) < 10), hitU = S.ufo && Math.hypot(S.ufo.x - s.x, S.ufo.y - s.y) < 22;
        if (hitR || hitS || hitU) { boom(s.x, s.y, "#5ab0ff"); sfx(90, .4); if (--S.lives <= 0) return end(); Object.assign(s, { x:W / 2, y:H / 2, vx:0, vy:0, inv:2.5 }); S.shots = S.shots.filter(b => !b.ufo); } }
      if (!S.rocks.length) wave();
    },
    draw(){
      g.fillStyle = "#04060c"; g.fillRect(0, 0, W, H);
      g.fillStyle = "#ffffff22"; for (let i = 0; i < 60; i++) g.fillRect((i * 97) % W, (i * 57 + i * i) % H, 1.5, 1.5);
      g.lineWidth = 2; g.shadowBlur = 10;
      g.strokeStyle = g.shadowColor = "#ffb35a"; S.rocks.forEach(r => { g.beginPath(); r.pts.forEach((p, i) => { const a = r.rot + i / r.pts.length * Math.PI * 2; i ? g.lineTo(r.x + Math.cos(a) * p, r.y + Math.sin(a) * p) : g.moveTo(r.x + Math.cos(a) * p, r.y + Math.sin(a) * p); }); g.closePath(); g.stroke(); });
      S.shots.forEach(b => { g.fillStyle = g.shadowColor = b.ufo ? "#ff5b6b" : "#e8edf7"; g.beginPath(); g.arc(b.x, b.y, 2.2, 0, 7); g.fill(); });
      if (S.ufo) { const u = S.ufo; g.strokeStyle = g.shadowColor = "#c78bff"; g.beginPath(); g.ellipse(u.x, u.y, 18, 7, 0, 0, 7); g.stroke(); g.beginPath(); g.arc(u.x, u.y - 4, 7, Math.PI, 0); g.stroke(); }
      const s = S.ship; if (s.inv <= 0 || Math.floor(s.inv * 10) % 2) { g.save(); g.translate(s.x, s.y); g.rotate(s.a); g.strokeStyle = g.shadowColor = "#5ab0ff"; g.beginPath(); g.moveTo(14, 0); g.lineTo(-10, -9); g.lineTo(-6, 0); g.lineTo(-10, 9); g.closePath(); g.stroke(); if (s.thrust) { g.strokeStyle = g.shadowColor = "#ffb35a"; g.beginPath(); g.moveTo(-8, -4); g.lineTo(-14 - Math.random() * 8, 0); g.lineTo(-8, 4); g.stroke(); } g.restore(); }
      g.shadowBlur = 0; hud(`${t("level")} ${S.level} · ${"▲".repeat(S.lives)}`);
    }
  };
}
/* particles + sound shared */
let parts = [];
function boom(x, y, c){ for (let i = 0; i < 22; i++) { const a = Math.random() * 7, s = 40 + Math.random() * 160; parts.push({ x, y, vx:Math.cos(a) * s, vy:Math.sin(a) * s, life:.7, c }); } }
let ac = null;
function sfx(f, d = .06){ try { ac = ac || new AudioContext(); const o = ac.createOscillator(), gn = ac.createGain(); o.type = "square"; o.frequency.setValueAtTime(f, ac.currentTime); o.frequency.exponentialRampToValueAtTime(Math.max(40, f / 2), ac.currentTime + d); gn.gain.setValueAtTime(.04, ac.currentTime); gn.gain.exponentialRampToValueAtTime(.0005, ac.currentTime + d + .05); o.connect(gn).connect(ac.destination); o.start(); o.stop(ac.currentTime + d + .06); } catch (e) {} }
function frame(ts){
  const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
  if (state === "play") G.tick(dt);
  if (G) G.draw(); else { g.fillStyle = "#04060c"; g.fillRect(0, 0, W, H); }
  parts.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; g.globalAlpha = Math.max(0, p.life / .7); g.fillStyle = p.c; g.fillRect(p.x, p.y, 3, 3); }); g.globalAlpha = 1; parts = parts.filter(p => p.life > 0);
  requestAnimationFrame(frame);
}
const GAMEKEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "];
addEventListener("keydown", e => {
  if (e.target.matches("input,select,textarea")) return;
  if (GAMEKEYS.includes(e.key)) e.preventDefault();
  if ((e.key === " " || e.key === "Enter") && state !== "play") { if (state === "pause") { state = "play"; overlay(); } else begin(); return; }
  if ((e.key === "p" || e.key === "P") && (state === "play" || state === "pause")) { state = state === "play" ? "pause" : "play"; overlay(); return; }
  if (state === "play") { if (!keys[e.key] || game === "worm") G.key(e.key.length === 1 ? e.key.toLowerCase() : e.key); keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = true; }
});
addEventListener("keyup", e => { keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; });
$("#ov").addEventListener("click", () => { if (state === "pause") { state = "play"; overlay(); } else if (state !== "play") begin(); });
$("#pad").addEventListener("pointerdown", e => { const b = e.target.closest("button"); if (!b) return; e.preventDefault(); if (state !== "play") { begin(); return; } keys[b.dataset.k] = true; G.key(b.dataset.k); });
["pointerup", "pointercancel", "pointerleave"].forEach(ev => $("#pad").addEventListener(ev, e => { const b = e.target.closest("button"); if (b) keys[b.dataset.k] = false; }));
// swipe for worm
let sw0 = null; cv.addEventListener("pointerdown", e => { sw0 = [e.clientX, e.clientY]; }); cv.addEventListener("pointerup", e => { if (!sw0 || state !== "play" || game !== "worm") return; const dx = e.clientX - sw0[0], dy = e.clientY - sw0[1]; if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) G.key(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "ArrowRight" : "ArrowLeft") : (dy > 0 ? "ArrowDown" : "ArrowUp")); sw0 = null; });
$("#games").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; game = b.dataset.g; KIT.store.set("ra-game", game); state = "menu"; G = null; ctl(); });
addEventListener("blur", () => { keys = {}; if (state === "play") { state = "pause"; overlay(); } });
KIT.i18n(D, () => ctl());
requestAnimationFrame(frame);
