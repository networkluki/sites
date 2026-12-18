"use strict";
const $ = s => document.querySelector(s);
const T = {
 sv:{back:"← Alla sidor",title:"Svart hål mot solsystemet",tip:"Tips: klicka i rymden för att placera ett svart hål där. Scrolla/nyp för zoom.",target:"Mål",mass:"Massa (solmassor)",speed:"Hastighet in",drop:"🕳 Släpp svart hål",swap:"☀→🕳 Ersätt solen",pause:"⏸ Paus",play:"▶ Fortsätt",reset:"↺ Återställ",time:"Tidsfart",trails:"Banspår",objs:"Objekt",onlySun:"Bara solen",allObj:"Alla",scene:"Scen",solar:"Solsystemet",galaxy:"Hela galaxen",events:"Händelser",factsH:"Vad skulle hända på riktigt?",all:"Hela solsystemet",appear:"Ett svart hål på {m} solmassor dyker upp nära {t}.",placed:"Ett svart hål på {m} solmassor placeras i rymden.",swapped:"Solen byts mot ett svart hål med samma massa – banorna fortsätter, men allt blir mörkt och kallt.",torn:"{b} slits sönder av tidvattenkrafter (spaghettifiering).",eaten:"Sista resterna av {b} försvinner bakom händelsehorisonten.",ejected:"{b} slungas ut ur solsystemet!",captured:"{b} fångas i omloppsbana runt det svarta hålet.",bodies:"Kroppar",parts:"Partiklar",bh:"Svart hål",yr:"år",
  facts:["<b>Spaghettifiering:</b> skillnaden i dragning mellan nära och bortre sidan av en kropp sträcker ut den till en lång tråd innan den slukas.","<b>Ackretionsskiva:</b> gas som virvlar in hettas upp till miljontals grader och lyser i röntgen – svarta hål kan alltså vara bland de ljusaste objekten i universum.","<b>Ingen dammsugare:</b> ett svart hål med solens massa skulle ha en händelsehorisont på bara ~3 km. Ersätter man solen med det fortsätter planeterna i exakt samma banor – men utan solljus fryser jorden.","<b>Förbiflygning:</b> redan om ett stjärnstort svart hål passerade på några AU:s avstånd skulle banorna rubbas: planeter kan slungas ut, fångas eller kollidera.","<b>Tidsdilatation:</b> nära horisonten går tiden långsammare sett utifrån; ett fallande objekt verkar frysa och rödförskjutas bort.","<b>Simuleringen</b> är förenklad (skalade avstånd, massor och storlekar) för att visa förloppet tydligt."]},
 en:{back:"← All sites",title:"Black hole vs the Solar System",tip:"Tip: click in space to place a black hole there. Scroll/pinch to zoom.",target:"Target",mass:"Mass (solar masses)",speed:"Approach speed",drop:"🕳 Drop black hole",swap:"☀→🕳 Replace the Sun",pause:"⏸ Pause",play:"▶ Resume",reset:"↺ Reset",time:"Time speed",trails:"Trails",objs:"Objects",onlySun:"Only the Sun",allObj:"All",scene:"Scene",solar:"Solar system",galaxy:"Whole galaxy",events:"Events",factsH:"What would really happen?",all:"Whole solar system",appear:"A {m} solar-mass black hole appears near {t}.",placed:"A {m} solar-mass black hole is placed in space.",swapped:"The Sun is replaced by a black hole of equal mass – orbits continue, but everything goes dark and cold.",torn:"{b} is torn apart by tidal forces (spaghettification).",eaten:"The last remains of {b} vanish behind the event horizon.",ejected:"{b} is flung out of the solar system!",captured:"{b} is captured into orbit around the black hole.",bodies:"Bodies",parts:"Particles",bh:"Black hole",yr:"yr",
  facts:["<b>Spaghettification:</b> the difference in pull between the near and far side of a body stretches it into a long thread before it is swallowed.","<b>Accretion disk:</b> gas spiralling in heats to millions of degrees and shines in X-rays – black holes can power some of the brightest objects in the universe.","<b>Not a vacuum cleaner:</b> a black hole with the Sun's mass would have an event horizon only ~3 km across. Swap it for the Sun and the planets keep the very same orbits – but without sunlight Earth freezes.","<b>Fly-by:</b> even a stellar black hole passing a few AU away would wreck the orbits: planets could be ejected, captured or collide.","<b>Time dilation:</b> near the horizon time runs slower as seen from far away; an infalling object appears to freeze and redshift out of view.","<b>The simulation</b> is simplified (scaled distances, masses and sizes) to show the process clearly."]}};
const NAMES = { sv:{Sun:"Solen",Mercury:"Merkurius",Venus:"Venus",Earth:"Jorden",Moon:"Månen",Mars:"Mars",Jupiter:"Jupiter",Saturn:"Saturnus"}, en:{Sun:"the Sun",Mercury:"Mercury",Venus:"Venus",Earth:"Earth",Moon:"the Moon",Mars:"Mars",Jupiter:"Jupiter",Saturn:"Saturn"} };
let lang = "sv"; try { lang = (localStorage.getItem("kit-lang") || localStorage.getItem("bh-lang")) || "sv"; } catch (e) {}
const t = (k, o = {}) => T[lang][k].replace(/\{(\w)\}/g, (_, x) => o[x]);
const nm = id => NAMES[lang][id] || id, cap = s => s[0].toUpperCase() + s.slice(1);

const G = 1, MSUN = 1000;
const DEF = [["Sun",0,1000,18,"#ffcf4a"],["Mercury",55,0.3,3,"#b5a89a"],["Venus",85,2,5,"#e8c27a"],["Earth",130,30,6,"#4f8fff"],["Mars",190,1,4,"#d9623b"],["Jupiter",290,60,12,"#d9b38c"],["Saturn",390,30,10,"#e6d49a"]];
let bodies, parts, bh, paused = false, simT = 0, logN = 0;
const cv = $("#cv"), cx = cv.getContext("2d"); let W = 0, H = 0, DPR = 1, zoom = 1;
const stars = Array.from({ length: 260 }, () => [Math.random(), Math.random(), Math.random() * 1.3 + .2]);

const ALL = ["Sun", "Mercury", "Venus", "Earth", "Moon", "Mars", "Jupiter", "Saturn"];
const isOn = id => { const c = document.querySelector(`#objs input[value="${id}"]`); return !c || c.checked; };
function reset(){
  bodies = DEF.filter(d => isOn(d[0])).map(([id, r, m, rad, col], i) => { const a = i * 1.7, v = r ? Math.sqrt(G * MSUN / r) : 0; return { id, m, rad, col, x: Math.cos(a) * r, y: Math.sin(a) * r, vx: -Math.sin(a) * v, vy: Math.cos(a) * v, trail: [], alive: true }; });
  if (isOn("Moon")) { const e = bodies.find(b => b.id === "Earth") || { m: 0, x: 130, y: 0, vx: 0, vy: isOn("Sun") ? Math.sqrt(G * MSUN / 130) : 0 }, d = 11, v = e.m ? Math.sqrt(G * e.m / d) : 0;
    bodies.splice(Math.max(0, bodies.findIndex(b => b.id === "Earth") + 1) || bodies.length, 0, { id: "Moon", m: 0.4, rad: 2.5, col: "#cfd3dc", x: e.x + d, y: e.y, vx: e.vx, vy: e.vy + v, trail: [], alive: true }); }
  if (!isOn("Sun")) bodies.forEach(b => { if (b.id !== "Moon") { b.vx *= 0; b.vy *= 0; } });
  fillTargets();
  parts = []; bh = null; simT = 0; $("#log").innerHTML = ""; logN = 0; flags = {};
  zoom = Math.min(W, H) / 900 || 1;
}
let flags = {};
function timeLabel(){ return (simT / 60).toFixed(1) + " " + t("yr"); }
function center(){ const s = bodies.find(b => b.id === "Sun" && b.alive); return s ? [s.x, s.y] : bh ? [bh.x, bh.y] : [0, 0]; }
function fillTargets(){ const sel = $("#target"), v = sel.value || "Earth", ids = (bodies || []).map(b => b.id); sel.innerHTML = `<option value="all">${t("all")}</option>` + ALL.filter(id => ids.includes(id)).map(id => `<option value="${id}">${cap(nm(id))}</option>`).join(""); sel.value = ids.includes(v) ? v : ids.includes("Earth") ? "Earth" : "all"; }
function log(msg){ const li = document.createElement("li"); li.innerHTML = `${msg} <small>${timeLabel()}</small>`; $("#log").prepend(li); }

function rs(){ return bh ? 4 + Math.sqrt(bh.m / MSUN) * 2.2 : 0; }
function spawnBH(x, y, vx, vy){ bh = { m: +$("#mass").value * MSUN, x, y, vx, vy, eaten: 0 }; }
function drop(){
  const tg = $("#target").value, m = +$("#mass").value;
  let px = 0, py = 0, tvx = 0, tvy = 0;
  if (tg !== "all") { const b = bodies.find(b => b.id === tg && b.alive); if (b) { px = b.x; py = b.y; tvx = b.vx; tvy = b.vy; } }
  const a = Math.random() * Math.PI * 2, d = tg === "all" ? 620 : 260, s = +$("#spd").value;
  const sp = tg === "all" ? s * 1.6 + .3 : s * 1.2 + .4, lead = tg === "all" ? 0 : d / (sp + Math.hypot(tvx, tvy) * .5);
  const ax = px + tvx * lead, ay = py + tvy * lead, x = ax + Math.cos(a) * d, y = ay + Math.sin(a) * d;
  spawnBH(x, y, -Math.cos(a) * sp, -Math.sin(a) * sp);
  log(t("appear", { m: m.toFixed(1), t: tg === "all" ? t("all").toLowerCase() : nm(tg) }));
}
function swapSun(){
  const s = bodies.find(b => b.id === "Sun" && b.alive); if (!s) return;
  $("#mass").value = s.m / MSUN; syncO(); s.alive = false; spawnBH(s.x, s.y, s.vx, s.vy); bh.swapped = true; log(t("swapped"));
}
function shred(b){
  b.alive = false; const n = b.id === "Sun" ? 420 : Math.max(40, Math.min(160, b.rad * 14));
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = Math.random() * b.rad; parts.push({ x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r, vx: b.vx + (Math.random() - .5) * .3, vy: b.vy + (Math.random() - .5) * .3, col: b.col, m: b.m / n, src: b.id }); }
  log(t("torn", { b: cap(nm(b.id)) }));
}

function accel(x, y, self){
  let ax = 0, ay = 0;
  const add = (o, soft) => { const dx = o.x - x, dy = o.y - y, r2 = dx * dx + dy * dy + soft, r = Math.sqrt(r2), f = G * o.m / (r2 * r); ax += dx * f; ay += dy * f; };
  for (const o of bodies) if (o.alive && o !== self && o.m >= 1) add(o, 4);
  if (bh) add(bh, 1);
  return [ax, ay];
}
function step(dt){
  simT += dt;
  for (const b of bodies) if (b.alive) { const [ax, ay] = accel(b.x, b.y, b); b.vx += ax * dt; b.vy += ay * dt; }
  for (const b of bodies) if (b.alive) { b.x += b.vx * dt; b.y += b.vy * dt; }
  if (bh) {
    let ax = 0, ay = 0; for (const o of bodies) if (o.alive) { const dx = o.x - bh.x, dy = o.y - bh.y, r2 = dx * dx + dy * dy + 4, f = G * o.m / (r2 * Math.sqrt(r2)); ax += dx * f; ay += dy * f; }
    bh.vx += ax * dt; bh.vy += ay * dt; bh.x += bh.vx * dt; bh.y += bh.vy * dt;
    const R = rs();
    for (const b of bodies) if (b.alive) { const d = Math.hypot(b.x - bh.x, b.y - bh.y), rt = Math.max(R * 1.6, b.rad * Math.cbrt(bh.m / b.m) * 1.1); if (d < rt) shred(b); }
    for (const p of parts) { const [ax, ay] = accel(p.x, p.y, null); p.vx += ax * dt; p.vy += ay * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (Math.hypot(p.x - bh.x, p.y - bh.y) < R) { p.dead = true; bh.m += p.m; bh.eaten++; } }
    if (parts.some(p => p.dead)) { const before = new Set(parts.map(p => p.src)); parts = parts.filter(p => !p.dead); const after = new Set(parts.map(p => p.src)); before.forEach(s => { if (!after.has(s)) log(t("eaten", { b: nm(s) })); }); }
  }
  for (const b of bodies) if (b.alive && b.id !== "Sun") {
    const d = Math.hypot(b.x, b.y), v2 = b.vx * b.vx + b.vy * b.vy;
    if (!flags["e" + b.id] && d > 900 && v2 > 2 * G * MSUN / d) { flags["e" + b.id] = 1; log(t("ejected", { b: cap(nm(b.id)) })); }
    if (bh && !bh.swapped && !flags["c" + b.id]) { const dx = b.x - bh.x, dy = b.y - bh.y, rv = Math.hypot(b.vx - bh.vx, b.vy - bh.vy), rd = Math.hypot(dx, dy); if (rd < 120 && rv * rv < G * bh.m / rd * .9 && simT > 2) { flags["c" + b.id] = 1; log(t("captured", { b: cap(nm(b.id)) })); } }
  }
}

function resize(){ const r = cv.getBoundingClientRect(); DPR = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * DPR; cv.height = H * DPR; }
function draw(){
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.fillStyle = "#000"; cx.fillRect(0, 0, W, H);
  for (const [sx, sy, s] of stars) { cx.fillStyle = `rgba(255,255,255,${s / 2})`; cx.fillRect(sx * W, sy * H, s, s); }
  const [ccx, ccy] = center(), ox = W / 2 - ccx * zoom, oy = H / 2 - ccy * zoom;
  const P = (x, y) => [ox + x * zoom, oy + y * zoom];
  if ($("#trails").checked) for (const b of bodies) { if (b.trail.length < 2) continue; cx.strokeStyle = b.col + "55"; cx.lineWidth = 1; cx.beginPath(); b.trail.forEach(([x, y], i) => { const [a, c] = P(x, y); i ? cx.lineTo(a, c) : cx.moveTo(a, c); }); cx.stroke(); }
  cx.globalCompositeOperation = "lighter";
  for (const p of parts) { const [a, c] = P(p.x, p.y), d = bh ? Math.hypot(p.x - bh.x, p.y - bh.y) : 99, hot = Math.max(0, 1 - d / 80); cx.fillStyle = hot > .3 ? `rgba(255,${200 - hot * 120 | 0},${120 - hot * 100 | 0},.9)` : p.col; cx.fillRect(a - 1, c - 1, 2 + hot * 1.5, 2 + hot * 1.5); }
  cx.globalCompositeOperation = "source-over";
  for (const b of bodies) if (b.alive) {
    const [a, c] = P(b.x, b.y), r = Math.max(1.5, b.rad * zoom);
    if (b.id === "Sun") { const g = cx.createRadialGradient(a, c, r * .3, a, c, r * 3); g.addColorStop(0, "#fff5c0"); g.addColorStop(.3, "#ffcf4a"); g.addColorStop(1, "#ff8a0000"); cx.fillStyle = g; cx.beginPath(); cx.arc(a, c, r * 3, 0, 7); cx.fill(); }
    let sx = 1, ang = 0;
    if (bh) { const dx = bh.x - b.x, dy = bh.y - b.y, d = Math.hypot(dx, dy), rt = b.rad * Math.cbrt(bh.m / b.m) * 1.1; if (d < rt * 2.2) { sx = 1 + (1 - (d - rt) / (rt * 1.2)) * .9; ang = Math.atan2(dy, dx); } }
    cx.save(); cx.translate(a, c); cx.rotate(ang); cx.scale(Math.max(1, sx), 1 / Math.max(1, Math.sqrt(sx))); cx.fillStyle = b.col; cx.beginPath(); cx.arc(0, 0, r, 0, 7); cx.fill(); cx.restore();
    if (b.id === "Saturn") { cx.strokeStyle = "#e6d49a88"; cx.lineWidth = Math.max(1, 2 * zoom); cx.beginPath(); cx.ellipse(a, c, r * 1.9, r * .6, -.4, 0, 7); cx.stroke(); }
    if (b.id !== "Moon" || zoom > .8) { cx.fillStyle = "#c9cfe0"; cx.font = "11px system-ui"; cx.fillText(cap(nm(b.id)), a + r + 4, c - r - 2); }
  }
  if (bh) {
    const [a, c] = P(bh.x, bh.y), R = Math.max(3, rs() * zoom);
    const g = cx.createRadialGradient(a, c, R, a, c, R * (parts.length ? 5 : 3)); g.addColorStop(0, parts.length ? "#ffb347cc" : "#9bb0ff55"); g.addColorStop(.35, parts.length ? "#ff5a1a44" : "#4b5cff22"); g.addColorStop(1, "#0000"); cx.fillStyle = g; cx.beginPath(); cx.arc(a, c, R * 5, 0, 7); cx.fill();
    cx.strokeStyle = "#ffe2a8"; cx.lineWidth = 1.2; cx.beginPath(); cx.arc(a, c, R * 1.5, 0, 7); cx.stroke();
    cx.fillStyle = "#000"; cx.beginPath(); cx.arc(a, c, R, 0, 7); cx.fill();
  }
  const alive = bodies.filter(b => b.alive).length;
  $("#hud").textContent = `${t("bodies")}: ${alive}/${bodies.length}   ${t("parts")}: ${parts.length}` + (bh ? `\n${t("bh")}: ${(bh.m / MSUN).toFixed(2)} M☉` : "") + `\n${(simT / 60).toFixed(1)} ${t("yr")}`;
}
let last = performance.now(), tc = 0;
function loop(now){
  const fr = Math.min(50, now - last) / 16.67; last = now;
  if (!paused) { const n = 12, dt = .05 * +$("#ts").value * fr; for (let i = 0; i < n; i++) step(dt); if (++tc % 3 === 0) for (const b of bodies) if (b.alive) { b.trail.push([b.x, b.y]); if (b.trail.length > 160) b.trail.shift(); } }
  draw(); requestAnimationFrame(loop);
}
function toWorld(px, py){ const [cxw, cyw] = center(); return [(px - W / 2) / zoom + cxw, (py - H / 2) / zoom + cyw]; }
let pinch = null, downAt = null;
cv.addEventListener("pointerdown", e => { downAt = [e.clientX, e.clientY]; });
cv.addEventListener("pointerup", e => { if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8 || pinch) { downAt = null; return; } downAt = null; const r = cv.getBoundingClientRect(), [x, y] = toWorld(e.clientX - r.left, e.clientY - r.top); placeAt(x, y); });
function placeAt(x, y){ spawnBH(x, y, 0, 0); log(t("placed", { m: (+$("#mass").value).toFixed(1) })); }
cv.addEventListener("wheel", e => { e.preventDefault(); zoom = Math.max(.15, Math.min(6, zoom * (e.deltaY < 0 ? 1.12 : .89))); }, { passive: false });
cv.addEventListener("touchmove", e => { if (e.touches.length === 2) { e.preventDefault(); const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) zoom = Math.max(.15, Math.min(6, zoom * d / pinch)); pinch = d; } }, { passive: false });
cv.addEventListener("touchend", e => { if (e.touches.length < 2) setTimeout(() => pinch = null, 50); });

function syncO(){ $("#massO").textContent = (+$("#mass").value).toFixed(1) + " M☉"; $("#spdO").textContent = (+$("#spd").value).toFixed(1) + "×"; $("#tsO").textContent = (+$("#ts").value).toFixed(1) + "×"; }
["mass", "spd", "ts"].forEach(id => $("#" + id).oninput = syncO);
$("#drop").onclick = () => drop(); $("#swap").onclick = () => swapSun(); $("#reset").onclick = () => reset();
$("#objs").onchange = () => reset();
$("#objs").onclick = e => { const b = e.target.closest("button"); if (!b) return; document.querySelectorAll("#objs input").forEach(c => c.checked = b.dataset.o === "all" || c.value === b.dataset.o); reset(); };
$("#pause").onclick = () => { paused = !paused; $("#pause").textContent = t(paused ? "play" : "pause"); };
function applyLang(){
  document.documentElement.lang = lang; document.title = t("title");
  document.querySelectorAll("[data-t]").forEach(e => e.textContent = t(e.dataset.t)); $("#pause").textContent = t(paused ? "play" : "pause");
  $("#objList").innerHTML = ALL.map(id => `<label class="chk"><input type="checkbox" value="${id}"${isOnPrev(id) ? " checked" : ""}> ${cap(nm(id))}</label>`).join(""); fillTargets();
  $("#facts").innerHTML = T[lang].facts.map(f => `<p>${f}</p>`).join(""); $("#lang").textContent = lang === "sv" ? "EN" : "SV"; syncO();
}
$("#lang").onclick = () => { lang = lang === "sv" ? "en" : "sv"; try { localStorage.setItem("bh-lang", lang); localStorage.setItem("kit-lang", lang); } catch (e) {} applyLang(); };
function isOnPrev(id){ const c = document.querySelector(`#objs input[value="${id}"]`); return !c || c.checked; }
addEventListener("resize", resize);
resize(); applyLang(); reset(); requestAnimationFrame(loop);
