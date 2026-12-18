"use strict";
const $ = s => document.querySelector(s), t = (k, v) => KIT.t(k, v), E = KIT.esc;
/* real data: key: [sv, en, colour, mean distance to Sun (km), diameter (km), mass (Earths), period (days), surface gravity (m/s²), moons] */
const REAL = {
  sun:["Solen","The Sun","#ffd36e",0,1392700,333000,null,274,null],
  mercury:["Merkurius","Mercury","#b5a89a",57.9e6,4879,.055,88,3.7,0],
  venus:["Venus","Venus","#e8c77a",108.2e6,12104,.815,224.7,8.9,0],
  earth:["Jorden","Earth","#4f9dff",149.6e6,12742,1,365.25,9.8,1],
  moon:["Månen","The Moon","#cfd3dc",149.6e6,3474,.0123,27.3,1.62,0],
  mars:["Mars","Mars","#ff7a55",227.9e6,6779,.107,687,3.7,2],
  jupiter:["Jupiter","Jupiter","#e0b386",778.5e6,139820,317.8,4333,24.8,95],
  saturn:["Saturnus","Saturn","#f0d9a0",1432e6,116460,95.2,10759,10.4,146],
  uranus:["Uranus","Uranus","#9be7f0",2867e6,50724,14.5,30687,8.9,28],
  neptune:["Neptunus","Neptune","#5b7cff",4515e6,49244,17.1,60190,11.2,16],
  pluto:["Pluto","Pluto","#d8c3b0",5906e6,2377,.0022,90560,.62,5]
};
const MOON_KM = 384400, MOON_MIN = 363300, MOON_MAX = 405500, LIGHT = 299792.458;
const T = {
 sv:{title:"Gravitationslabbet",back:"← Alla sidor",h:"Gravitationslabbet",preset:"Scenario",type:"Du skapar",mode:"Klick i rymden",speed:"Tidsfart",clear:"Töm",reset:"Starta om",trails:"Banspår",labels:"Namn",vec:"Hastighetspilar",pause:"⏸ Paus",play:"▶ Kör",fit:"Visa allt",belt:"☄️ Asteroidbälte",cometB:"🌠 Komet",
  m_orbit:"🪐 I omloppsbana",m_launch:"🚀 Skjut iväg",m_still:"📍 Placera stilla",m_select:"👆 Välj",
  h_orbit:"Klicka för att lägga en kropp i cirkelbana runt det som drar starkast. Klicka på en kropp för att välja den.",h_launch:"Dra i rymden för att skjuta iväg – längre drag ger högre fart.",h_still:"Klicka för att placera en kropp utan fart – den faller mot det närmaste tunga objektet.",h_select:"Klicka på en kropp för att se fakta. Dra för att flytta vyn. Scrolla eller nyp för att zooma.",
  p_solar:"Vårt solsystem",p_inner:"Inre planeterna",p_earthmoon:"Jorden och månen",p_simple:"Sol + planeter (enkelt)",p_binary:"Dubbelstjärna",p_trojan:"Jupiters trojaner",p_bh:"Svart hål möter solsystemet",p_eight:"Åttan (tre kroppar)",p_chaos:"Kaos",p_empty:"Tomt",
  g_real:"Solsystemet",g_gen:"Allmänt",ty_planet:"Planet (liten)",ty_giant:"Gasjätte",ty_moon:"Måne",ty_asteroid:"Asteroid",ty_comet:"Komet",ty_star:"Stjärna (som solen)",ty_red:"Röd dvärg",ty_blue:"Blå jätte",ty_wd:"Vit dvärg",ty_ns:"Neutronstjärna",ty_bh:"Svart hål",
  bodies:"Kroppar",merged:"Kollisioner",time:"Tid",lost:"Försvunna",
  iMass:"Massa",iSpeed:"Fart",iDist:"Avstånd till {n}",iReal:"I verkligheten",iDiam:"Diameter",iRealDist:"Avstånd till solen",iPeriod:"Ett varv runt solen",iGrav:"Gravitation",iMoons:"Månar",iMassE:"{n} × jordens massa",follow:"🎯 Följ",del:"🗑 Ta bort",massL:"Ändra massa",units:"enheter",days:"dagar",years:"år",
  calcH:"Verkliga avstånd – kalkylator",calcNote:"Avstånd mellan planeter ändras hela tiden eftersom de går runt solen. ”Närmast” och ”längst bort” räknas med medelavstånd till solen (cirkelbanor). I simuleringen ovan är avstånden kraftigt förminskade så att allt får plats.",tableH:"Fakta om solsystemet",
  w_min:"När de är närmast",w_avg:"I genomsnitt",w_max:"När de är längst bort",
  c_km:"Avstånd",c_au:"Astronomiska enheter (AE)",c_light:"Ljuset tar",c_walk:"Gå (5 km/h)",c_car:"Bil (100 km/h)",c_plane:"Flygplan (900 km/h)",c_apollo:"Apollo-raket (39 000 km/h)",c_probe:"Parker Solar Probe (690 000 km/h)",c_earths:"Varv runt jorden",c_lined:"Jordklot på rad",c_same:"Välj två olika himlakroppar.",
  th:["Himlakropp","Avstånd till solen","Diameter","Massa (jorden = 1)","Varv runt solen","Gravitation","Månar","Ljuset från solen"],
  u_s:"s",u_min:"min",u_h:"h",u_d:"dagar",u_y:"år",mkm:"milj. km",bkm:"mdr km",
  help:"<b>Så funkar det</b><ul><li>Alla kroppar drar i varandra (Newtons gravitationslag).</li><li>Rätt fart vinkelrätt mot solen ger en cirkelbana – för lite och planeten faller in, för mycket och den flyger iväg.</li><li>Kroppar som krockar slås ihop. Svarta hål slukar allt.</li><li>Massor och avstånd i simuleringen är förminskade – se kalkylatorn för riktiga värden.</li></ul>"},
 en:{title:"Gravity Lab",back:"← All sites",h:"Gravity Lab",preset:"Scenario",type:"You create",mode:"Click in space",speed:"Time speed",clear:"Clear",reset:"Restart",trails:"Trails",labels:"Names",vec:"Velocity arrows",pause:"⏸ Pause",play:"▶ Run",fit:"Show all",belt:"☄️ Asteroid belt",cometB:"🌠 Comet",
  m_orbit:"🪐 In orbit",m_launch:"🚀 Launch",m_still:"📍 Place still",m_select:"👆 Select",
  h_orbit:"Click to put a body in a circular orbit around whatever pulls hardest. Click a body to select it.",h_launch:"Drag in space to launch – a longer drag gives more speed.",h_still:"Click to place a body with no speed – it falls towards the nearest heavy object.",h_select:"Click a body to see facts. Drag to move the view. Scroll or pinch to zoom.",
  p_solar:"Our solar system",p_inner:"Inner planets",p_earthmoon:"Earth and the Moon",p_simple:"Sun + planets (simple)",p_binary:"Binary star",p_trojan:"Jupiter's trojans",p_bh:"Black hole meets the solar system",p_eight:"Figure eight (three bodies)",p_chaos:"Chaos",p_empty:"Empty",
  g_real:"Solar system",g_gen:"General",ty_planet:"Planet (small)",ty_giant:"Gas giant",ty_moon:"Moon",ty_asteroid:"Asteroid",ty_comet:"Comet",ty_star:"Star (like the Sun)",ty_red:"Red dwarf",ty_blue:"Blue giant",ty_wd:"White dwarf",ty_ns:"Neutron star",ty_bh:"Black hole",
  bodies:"Bodies",merged:"Collisions",time:"Time",lost:"Lost",
  iMass:"Mass",iSpeed:"Speed",iDist:"Distance to {n}",iReal:"In reality",iDiam:"Diameter",iRealDist:"Distance to the Sun",iPeriod:"One orbit of the Sun",iGrav:"Gravity",iMoons:"Moons",iMassE:"{n} × Earth's mass",follow:"🎯 Follow",del:"🗑 Delete",massL:"Change mass",units:"units",days:"days",years:"years",
  calcH:"Real distances – calculator",calcNote:"Distances between planets change all the time because they orbit the Sun. “Closest” and “farthest” use mean distances to the Sun (circular orbits). In the simulation above distances are heavily scaled down so everything fits.",tableH:"Solar system facts",
  w_min:"When closest",w_avg:"On average",w_max:"When farthest",
  c_km:"Distance",c_au:"Astronomical units (AU)",c_light:"Light takes",c_walk:"Walking (5 km/h)",c_car:"Car (100 km/h)",c_plane:"Airliner (900 km/h)",c_apollo:"Apollo rocket (39,000 km/h)",c_probe:"Parker Solar Probe (690,000 km/h)",c_earths:"Trips around Earth",c_lined:"Earths in a row",c_same:"Pick two different bodies.",
  th:["Body","Distance to Sun","Diameter","Mass (Earth = 1)","Orbit of the Sun","Gravity","Moons","Sunlight takes"],
  u_s:"s",u_min:"min",u_h:"h",u_d:"days",u_y:"years",mkm:"million km",bkm:"billion km",
  help:"<b>How it works</b><ul><li>Every body pulls on every other (Newton's law of gravity).</li><li>The right speed at right angles to the sun gives a circular orbit – too little and the planet falls in, too much and it flies away.</li><li>Bodies that collide merge. Black holes swallow everything.</li><li>Masses and distances in the simulation are scaled down – see the calculator for real values.</li></ul>"}};
/* generic types: [mass, radius, colour, kind] kind: star|planet|bh|small */
const TYPES = { planet:[3,5,null,"planet"], giant:[12,10,"#e0b386","planet"], moon:[.15,2.5,"#cfd3dc","planet"], asteroid:[.002,1.4,"#9a8f84","small"], comet:[.002,2,"#bfefff","comet"],
  star:[900,16,"#ffd36e","star"], red:[300,9,"#ff6a4d","star"], blue:[3000,24,"#9fc4ff","star"], wd:[600,4,"#f4f7ff","star"], ns:[1300,3,"#c4b5ff","star"], bh:[5000,9,"#000","bh"] };
const REALT = { sun:[900,16,"star"], mercury:[.06,2.5], venus:[.8,4.2], earth:[4,3.6], moon:[.012,1.2], mars:[.1,3.2], jupiter:[9,11], saturn:[3,9.5], uranus:[.5,6.5], neptune:[.6,6.4], pluto:[.003,1.4] };
const COLS = ["#5ab0ff", "#46e0a0", "#ff7a85", "#b06bff", "#ffb35a", "#7cf2ff", "#ff9ad5"];
const SOFT = 4;
const ADV = Object.assign({ integ:"leapfrog", coll:"merge", G:1, field:false, lagr:false, ellipse:true, predict:true, frame:"free" }, KIT.store.get("gl-adv", {}));
const saveAdv = () => KIT.store.set("gl-adv", ADV);
let B = [], paused = false, merged = 0, lost = 0, simT = 0, launch = null, sel = null, follow = false, mode = KIT.store.get("gl-mode", "orbit");
const view = { s:1, z:1, cx:0, cy:0 };
const cv = $("#cv"), c = cv.getContext("2d"); let W = 0, H = 0;
const nm = k => REAL[k] ? REAL[k][KIT.lang === "en" ? 1 : 0] : null;
function size(){ const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); view.s = Math.min(W, H) / 700 * view.z; }
function add(o){ const b = Object.assign({ vx:0, vy:0, tr:[] }, o); if (!b.col) b.col = COLS[B.length % COLS.length]; B.push(b); return b; }
function body(x, y, vx, vy, type, col){ const [m, r, cl, kind] = TYPES[type]; return add({ x, y, vx, vy, m, r, type, kind, col:col || cl }); }
function realBody(k, x, y, vx, vy){ const [m, r, kind] = REALT[k]; return add({ x, y, vx, vy, m, r, kind:kind || "planet", type:k, real:k, col:REAL[k][2], ring:k === "saturn" }); }
const vcirc = (M, d) => Math.sqrt(M * d * d / Math.pow(d * d + SOFT, 1.5));
function orbitAround(c0, d, ang, k, type){ const v = vcirc(c0.m, d), x = c0.x + Math.cos(ang) * d, y = c0.y + Math.sin(ang) * d, vx = c0.vx - Math.sin(ang) * v, vy = c0.vy + Math.cos(ang) * v; return k ? realBody(k, x, y, vx, vy) : body(x, y, vx, vy, type); }
function belt(center, r0, r1, n){ center = center || B.find(b => b.kind === "star" || b.kind === "bh") || body(0, 0, 0, 0, "star"); for (let i = 0; i < n; i++) { const d = r0 + Math.random() * (r1 - r0), a = Math.random() * 6.283; const b = orbitAround(center, d, a, null, "asteroid"); b.col = ["#9a8f84", "#b3a597", "#7d736b"][i % 3]; } }
function comet(center){ center = center || B.find(b => b.kind === "star" || b.kind === "bh") || body(0, 0, 0, 0, "star"); const d = 380 / view.z * .9, a = Math.random() * 6.283, v = vcirc(center.m, d) * .35; const b = body(center.x + Math.cos(a) * d, center.y + Math.sin(a) * d, center.vx - Math.sin(a) * v, center.vy + Math.cos(a) * v, "comet"); return b; }
function preset(k){
  B = []; merged = 0; lost = 0; simT = 0; sel = null; follow = false; view.cx = view.cy = 0; view.z = 1;
  if (k === "solar") { const s = realBody("sun", 0, 0, 0, 0); [["mercury", 34], ["venus", 52], ["earth", 78], ["mars", 108], ["jupiter", 175], ["saturn", 235], ["uranus", 290], ["neptune", 335]].forEach(([p, d], i) => { const b = orbitAround(s, d, i * 2.1, p); if (p === "earth") orbitAround(b, 4.5, 0, "moon"); }); belt(s, 130, 148, 70); const pl = orbitAround(s, 360, 4, "pluto"); pl.vx *= .93; pl.vy *= .93; }
  if (k === "inner") { view.z = 2.6; const s = realBody("sun", 0, 0, 0, 0); [["mercury", 34], ["venus", 52], ["earth", 78], ["mars", 108]].forEach(([p, d], i) => { const b = orbitAround(s, d, i * 1.7, p); if (p === "earth") orbitAround(b, 4.5, 0, "moon"); }); belt(s, 130, 142, 40); }
  if (k === "earthmoon") { view.z = 6; const e = realBody("earth", 0, 0, 0, 0); e.m = 60; e.r = 10; const m = orbitAround(e, 45, 0, "moon"); m.r = 3; m.m = .7; e.vy = -m.vy * m.m / e.m; }
  if (k === "simple") { const s = body(0, 0, 0, 0, "star"); [[90, 4], [140, 6], [200, 5], [270, 8], [340, 4]].forEach(([r, m], i) => { const b = orbitAround(s, r, i, null, "planet"); b.m = m; b.r = 3 + m * .6; }); }
  if (k === "binary") { const v = Math.sqrt(900 / (4 * 70)); body(-70, 0, 0, -v, "star", "#ffd36e"); body(70, 0, 0, v, "red", "#ff9a5a").m = 900; [260, 320].forEach(r => body(r, 0, 0, Math.sqrt(1800 / r), "planet")); }
  if (k === "trojan") { const s = realBody("sun", 0, 0, 0, 0), d = 220, j = orbitAround(s, d, 0, "jupiter"); for (let i = 0; i < 50; i++) { const off = (Math.random() < .5 ? 1 : -1) * Math.PI / 3 + (Math.random() - .5) * .35, dd = d + (Math.random() - .5) * 18; const b = orbitAround(s, dd, off, null, "asteroid"); b.col = off > 0 ? "#46e0a0" : "#ff9ad5"; } }
  if (k === "bh") { preset("solar"); body(-900, -300, 2.2, .7, "bh"); return; }
  if (k === "eight") { const s = 120, vs = Math.sqrt(300 / s); [[-0.97000436, 0.24308753, 0.4662036850, 0.4323657300], [0.97000436, -0.24308753, 0.4662036850, 0.4323657300], [0, 0, -0.93240737, -0.86473146]].forEach(([x, y, vx, vy], i) => add({ x:x * s, y:y * s, vx:vx * vs, vy:vy * vs, m:300, r:8, type:"star", kind:"star", col:["#5ab0ff", "#ff7a85", "#ffd36e"][i] })); }
  if (k === "chaos") { for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28, r = 60 + Math.random() * 140; add({ x:Math.cos(a) * r, y:Math.sin(a) * r, vx:(Math.random() - .5) * 1.4, vy:(Math.random() - .5) * 1.4, m:250 + Math.random() * 300, r:8, type:"star", kind:"star", col:COLS[i] }); } for (let i = 0; i < 8; i++) body((Math.random() - .5) * 500, (Math.random() - .5) * 400, (Math.random() - .5), (Math.random() - .5), "planet"); }
  { let M = 0, px = 0, py = 0; B.forEach(b => { M += b.m; px += b.m * b.vx; py += b.m * b.vy; }); if (M && k !== "eight" && k !== "chaos") B.forEach(b => { b.vx -= px / M; b.vy -= py / M; }); }
  size(); info();
}
function accel(px, py, out){
  const n = B.length, G = ADV.G; out.ax.fill(0); out.ay.fill(0);
  for (let i = 0; i < n; i++) { const mi = B[i].m; for (let j = i + 1; j < n; j++) { const mj = B[j].m; if (mi < .01 && mj < .01) continue; const dx = px[j] - px[i], dy = py[j] - py[i], r2 = dx * dx + dy * dy + SOFT, inv = G / (r2 * Math.sqrt(r2)); out.ax[i] += dx * mj * inv; out.ay[i] += dy * mj * inv; out.ax[j] -= dx * mi * inv; out.ay[j] -= dy * mi * inv; } }
}
function integrate(dt){
  const n = B.length; if (!n) return;
  const X = new Float64Array(n), Y = new Float64Array(n), VX = new Float64Array(n), VY = new Float64Array(n), A = { ax:new Float64Array(n), ay:new Float64Array(n) };
  B.forEach((b, i) => { X[i] = b.x; Y[i] = b.y; VX[i] = b.vx; VY[i] = b.vy; });
  if (ADV.integ === "euler") { accel(X, Y, A); for (let i = 0; i < n; i++) { X[i] += VX[i] * dt; Y[i] += VY[i] * dt; VX[i] += A.ax[i] * dt; VY[i] += A.ay[i] * dt; } }
  else if (ADV.integ === "rk4") {
    const k = [], tx = new Float64Array(n), ty = new Float64Array(n);
    const ev = (cx, cy, cvx, cvy) => { const o = { ax:new Float64Array(n), ay:new Float64Array(n) }; accel(cx, cy, o); return { dx:cvx, dy:cvy, dvx:o.ax, dvy:o.ay }; };
    k[0] = ev(X, Y, VX, VY);
    for (const [h, src] of [[.5, 0], [.5, 1], [1, 2]]) { const q = k[src], vx2 = new Float64Array(n), vy2 = new Float64Array(n); for (let i = 0; i < n; i++) { tx[i] = X[i] + q.dx[i] * dt * h; ty[i] = Y[i] + q.dy[i] * dt * h; vx2[i] = VX[i] + q.dvx[i] * dt * h; vy2[i] = VY[i] + q.dvy[i] * dt * h; } k.push(ev(Float64Array.from(tx), Float64Array.from(ty), vx2, vy2)); }
    for (let i = 0; i < n; i++) { X[i] += dt / 6 * (k[0].dx[i] + 2 * k[1].dx[i] + 2 * k[2].dx[i] + k[3].dx[i]); Y[i] += dt / 6 * (k[0].dy[i] + 2 * k[1].dy[i] + 2 * k[2].dy[i] + k[3].dy[i]); VX[i] += dt / 6 * (k[0].dvx[i] + 2 * k[1].dvx[i] + 2 * k[2].dvx[i] + k[3].dvx[i]); VY[i] += dt / 6 * (k[0].dvy[i] + 2 * k[1].dvy[i] + 2 * k[2].dvy[i] + k[3].dvy[i]); }
  } else { // leapfrog / velocity Verlet (kick-drift-kick)
    accel(X, Y, A); for (let i = 0; i < n; i++) { VX[i] += A.ax[i] * dt / 2; VY[i] += A.ay[i] * dt / 2; X[i] += VX[i] * dt; Y[i] += VY[i] * dt; }
    accel(X, Y, A); for (let i = 0; i < n; i++) { VX[i] += A.ax[i] * dt / 2; VY[i] += A.ay[i] * dt / 2; }
  }
  B.forEach((b, i) => { b.x = X[i]; b.y = Y[i]; b.vx = VX[i]; b.vy = VY[i]; });
}
function step(dt){
  simT += dt; integrate(dt);
  if (ADV.coll === "none") { const before = B.length; B = B.filter(b => Math.abs(b.x) < 6000 && Math.abs(b.y) < 6000 || b === sel); lost += before - B.length; return; }
  if (ADV.coll === "bounce") { bounce(); const before = B.length; B = B.filter(b => Math.abs(b.x) < 6000 && Math.abs(b.y) < 6000 || b === sel); lost += before - B.length; return; }
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j], lim = a.kind === "bh" || b.kind === "bh" ? Math.max(a.r, b.r) * 1.3 : (a.r + b.r) * .7; const dx = a.x - b.x, dy = a.y - b.y; if (dx * dx + dy * dy < lim * lim) {
      const M = a.m + b.m, big = a.m >= b.m ? a : b, small = big === a ? b : a;
      a.vx = (a.vx * a.m + b.vx * b.m) / M; a.vy = (a.vy * a.m + b.vy * b.m) / M; a.x = (a.x * a.m + b.x * b.m) / M; a.y = (a.y * a.m + b.y * b.m) / M;
      a.r = big.kind === "bh" ? big.r + small.m / 2000 : big.kind === "star" ? big.r : Math.min(30, Math.cbrt(a.r ** 3 + b.r ** 3));
      for (const k of ["col", "type", "kind", "real", "ring"]) a[k] = big[k];
      if (small.kind !== "small" && big.kind !== "small") flash.push({ x:a.x, y:a.y, t:1 });
      a.m = M; if (sel === b) sel = a; B.splice(j, 1); j--; merged++; } }
  const before = B.length; B = B.filter(b => Math.abs(b.x) < 6000 && Math.abs(b.y) < 6000 || b === sel); lost += before - B.length;
}
function bounce(){
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (a.kind === "bh" || b.kind === "bh") continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), lim = a.r + b.r; if (d > 0 && d < lim) {
    const nx = dx / d, ny = dy / d, rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny, M = a.m + b.m; if (rv < 0) { const jimp = -(1 + .9) * rv / (1 / a.m + 1 / b.m); a.vx -= jimp * nx / a.m; a.vy -= jimp * ny / a.m; b.vx += jimp * nx / b.m; b.vy += jimp * ny / b.m; }
    const ov = lim - d; a.x -= nx * ov * b.m / M; a.y -= ny * ov * b.m / M; b.x += nx * ov * a.m / M; b.y += ny * ov * a.m / M; } }
}
let flash = [];
const toScreen = (x, y) => [W / 2 + (x - view.cx) * view.s, H / 2 + (y - view.cy) * view.s];
const toWorld = (px, py) => [(px - W / 2) / view.s + view.cx, (py - H / 2) / view.s + view.cy];
const stars = Array.from({ length:200 }, () => [Math.random(), Math.random(), Math.random()]);
let frameN = 0;
function draw(){
  if (!paused) { const sp = +$("#sp").value, sub = Math.ceil(8 * Math.max(1, sp)), dt = .24 * sp; for (let i = 0; i < sub; i++) step(dt / sub); if (++frameN % 2 === 0) B.forEach(b => { if (b.kind === "small") return; b.tr.push([b.x, b.y]); if (b.tr.length > 240) b.tr.shift(); }); } else frameN++;
  if (ADV.frame === "bary" && !follow) { let M = 0, x = 0, y = 0; B.forEach(b => { if (b.kind === "small") return; M += b.m; x += b.x * b.m; y += b.y * b.m; }); if (M) { view.cx = x / M; view.cy = y / M; } }
  if (follow && sel && B.includes(sel)) { view.cx += (sel.x - view.cx) * .2; view.cy += (sel.y - view.cy) * .2; }
  c.fillStyle = "#03060d"; c.fillRect(0, 0, W, H); stars.forEach(([a, b, s]) => { c.fillStyle = `rgba(255,255,255,${s * .5})`; c.fillRect(a * W, b * H, 1, 1); });
  if (ADV.field) drawField();
  if ($("#trails").checked) B.forEach(b => { if (b.tr.length < 2) return; c.strokeStyle = (b.col === "#000" ? "#b06bff" : b.col) + "55"; c.lineWidth = 1.2; c.beginPath(); b.tr.forEach((p, i) => { const [x, y] = toScreen(p[0], p[1]); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); });
  const lbl = $("#labels").checked;
  B.forEach(b => { const [x, y] = toScreen(b.x, b.y), r = Math.max(b.kind === "small" ? 1 : 2, b.r * view.s);
    if (x < -60 || y < -60 || x > W + 60 || y > H + 60) return;
    if (b.kind === "star") { const g = c.createRadialGradient(x, y, 0, x, y, r * 3); g.addColorStop(0, b.col); g.addColorStop(1, "#0000"); c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3, 0, 7); c.fill(); }
    if (b.kind === "bh") { const g = c.createRadialGradient(x, y, r, x, y, r * 2.4); g.addColorStop(0, "#ffb35a"); g.addColorStop(.4, "#ff6a4d55"); g.addColorStop(1, "#0000"); c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 2.4, 0, 7); c.fill(); }
    if (b.kind === "comet") { const sun = B.find(s => s.kind === "star") || { x:0, y:0 }, a = Math.atan2(b.y - sun.y, b.x - sun.x), L = Math.max(10, 900 / Math.max(30, Math.hypot(b.x - sun.x, b.y - sun.y))) * view.s * 4; const g = c.createLinearGradient(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L); g.addColorStop(0, "#bfefffcc"); g.addColorStop(1, "#bfeff000"); c.strokeStyle = g; c.lineWidth = r * 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke(); }
    if (b.ring) { c.strokeStyle = "#e8d5a8aa"; c.lineWidth = Math.max(1, r * .35); c.beginPath(); c.ellipse(x, y, r * 2.1, r * .7, -.35, 0, 7); c.stroke(); }
    c.fillStyle = b.col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    if (b === sel) { c.strokeStyle = "#fff"; c.lineWidth = 1.5; c.setLineDash([3, 3]); c.beginPath(); c.arc(x, y, r + 6, 0, 7); c.stroke(); c.setLineDash([]); }
    if (lbl && b.real && (b.real !== "moon" || view.s > 1.6)) { c.fillStyle = "#c9d4ea"; c.font = "12px system-ui"; c.fillText(nm(b.real), x + r + 4, y - r - 2); }
    if ($("#vec").checked && b.kind !== "small") { c.strokeStyle = "#ffffffaa"; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (b.vx - (sel && follow ? sel.vx : 0)) * 18 * view.s, y + (b.vy - (sel && follow ? sel.vy : 0)) * 18 * view.s); c.stroke(); } });
  overlays();
  flash = flash.filter(f => (f.t -= .03) > 0); flash.forEach(f => { const [x, y] = toScreen(f.x, f.y); c.strokeStyle = `rgba(255,200,120,${f.t})`; c.lineWidth = 2; c.beginPath(); c.arc(x, y, (1 - f.t) * 40 + 4, 0, 7); c.stroke(); });
  if (launch && launch.kind === "launch") { c.strokeStyle = "#46e0a0"; c.setLineDash([5, 4]); c.lineWidth = 2; c.beginPath(); c.moveTo(launch.x0, launch.y0); c.lineTo(launch.x1, launch.y1); c.stroke(); c.setLineDash([]); const r = Math.max(3, TYPES[$("#type").value] ? TYPES[$("#type").value][1] * view.s : 4); c.fillStyle = "#46e0a0"; c.beginPath(); c.arc(launch.x0, launch.y0, r, 0, 7); c.fill(); }
  if (frameN % 10 === 0) { stats(); if (sel) info(); }
  requestAnimationFrame(draw);
}
function stats(){ $("#stats").innerHTML = [[t("bodies"), B.length], [t("merged"), merged], [t("lost"), lost], [t("time"), Math.round(simT)]].map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join(""); }
const nf = (n, d = 0) => (+n).toLocaleString(KIT.lang, { maximumFractionDigits:d, minimumFractionDigits:0 });
function dominant(x, y, skip){ let best = null, bf = 0; for (const b of B) { if (b === skip) continue; const d2 = (b.x - x) ** 2 + (b.y - y) ** 2 + SOFT, f = b.m / d2; if (f > bf) { bf = f; best = b; } } return best; }
function info(){
  const el = $("#info");
  if (!sel || !B.includes(sel)) { sel = null; el.hidden = true; return; }
  const b = sel, dom = dominant(b.x, b.y, b), name = b.real ? nm(b.real) : t("ty_" + (TYPES[b.type] ? b.type : "planet"));
  const rows = [[t("iMass"), `${nf(b.m, b.m < 1 ? 3 : 1)} ${t("units")}`], [t("iSpeed"), nf(Math.hypot(b.vx - (dom ? dom.vx : 0), b.vy - (dom ? dom.vy : 0)), 2)]];
  if (dom) rows.push([t("iDist", { n:dom.real ? nm(dom.real) : t("ty_" + (TYPES[dom.type] ? dom.type : "star")) }), nf(Math.hypot(b.x - dom.x, b.y - dom.y))]);
  let real = "";
  if (b.real) { const R = REAL[b.real]; const rr = [[t("iDiam"), nf(R[4]) + " km"], [t("iMass").replace(/$/, ""), t("iMassE", { n:nf(R[5], R[5] < 1 ? 4 : 1) })]];
    if (b.real === "moon") rr.push([t("iDist", { n:nm("earth") }), nf(MOON_KM) + " km"]); else if (R[3]) rr.push([t("iRealDist"), nf(R[3] / 1e6, 1) + " " + t("mkm")]);
    if (R[6]) rr.push([t("iPeriod"), R[6] > 800 ? nf(R[6] / 365.25, 1) + " " + t("years") : nf(R[6], 1) + " " + t("days")]); rr.push([t("iGrav"), nf(R[7], 1) + " m/s²"]); if (R[8] != null) rr.push([t("iMoons"), R[8]]);
    real = `<b class="small">${E(t("iReal"))}</b><dl>${rr.map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join("")}</dl>`; }
  const lm = Math.log10(Math.max(1e-4, b.m));
  el.hidden = false;
  el.innerHTML = `<h3><i style="background:${b.col === "#000" ? "#555" : b.col}"></i>${E(name)}</h3><dl>${rows.map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join("")}</dl>${real}<label>${E(t("massL"))}<input type="range" id="mass" min="-4" max="3.9" step=".05" value="${lm}"></label><div class="row"><button type="button" id="fol" aria-pressed="${follow}">${E(t("follow"))}</button><button type="button" id="delB">${E(t("del"))}</button></div>`;
  $("#mass").oninput = e => { b.m = Math.pow(10, +e.target.value); };
  $("#fol").onclick = () => { follow = !follow; info(); };
  $("#delB").onclick = () => { B = B.filter(x => x !== b); sel = null; follow = false; info(); };
}
/* input */
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function hit(px, py){ let best = null, bd = 18 * 18; for (const b of B) { const [x, y] = toScreen(b.x, b.y), d = (x - px) ** 2 + (y - py) ** 2 - (b.r * view.s) ** 2; if (d < bd) { bd = d; best = b; } } return best; }
const pts = new Map(); let pinch = null;
cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); pts.set(e.pointerId, [x, y]);
  if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d:Math.hypot(a[0] - b[0], a[1] - b[1]), z:view.z }; launch = null; return; }
  launch = { x0:x, y0:y, x1:x, y1:y, cx:view.cx, cy:view.cy, moved:false, kind:mode === "launch" ? "launch" : "pan" }; });
cv.addEventListener("pointermove", e => { if (!pts.has(e.pointerId)) return; const [x, y] = pos(e); pts.set(e.pointerId, [x, y]);
  if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; zoomTo(pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d); return; }
  if (!launch) return; launch.x1 = x; launch.y1 = y; if (Math.hypot(x - launch.x0, y - launch.y0) > 6) launch.moved = true;
  if (launch.kind === "pan" && launch.moved) { follow = false; view.cx = launch.cx - (x - launch.x0) / view.s; view.cy = launch.cy - (y - launch.y0) / view.s; } });
function up(e){ pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!launch) return; const L = launch; launch = null;
  const h = !L.moved || L.kind === "pan" ? hit(L.x0, L.y0) : null;
  if (!L.moved && h) { sel = h; info(); return; }
  if (L.kind === "pan" && L.moved) return;
  const ty = $("#type").value, [wx, wy] = toWorld(L.x0, L.y0);
  if (mode === "select") { sel = null; info(); return; }
  const mk = (vx, vy) => REALT[ty] ? realBody(ty, wx, wy, vx, vy) : body(wx, wy, vx, vy, ty);
  if (mode === "launch") { const d = dominant(wx, wy); mk((d ? d.vx : 0) + (L.x0 - L.x1) / view.s * .02, (d ? d.vy : 0) + (L.y0 - L.y1) / view.s * .02); }
  else if (mode === "still") { const d = dominant(wx, wy); mk(d ? d.vx : 0, d ? d.vy : 0); }
  else { const d = dominant(wx, wy); if (!d) mk(0, 0); else { const dist = Math.hypot(wx - d.x, wy - d.y), v = vcirc(d.m, dist), a = Math.atan2(wy - d.y, wx - d.x); mk(d.vx - Math.sin(a) * v, d.vy + Math.cos(a) * v); } }
  sel = B[B.length - 1]; info(); }
cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
function zoomTo(z){ view.z = Math.max(.15, Math.min(40, z)); size(); }
cv.addEventListener("wheel", e => { e.preventDefault(); const [px, py] = pos(e), [wx, wy] = toWorld(px, py); zoomTo(view.z * (e.deltaY < 0 ? 1.15 : .87)); if (!follow) { view.cx = wx - (px - W / 2) / view.s; view.cy = wy - (py - H / 2) / view.s; } }, { passive:false });
$("#zin").onclick = () => zoomTo(view.z * 1.4); $("#zout").onclick = () => zoomTo(view.z / 1.4);
$("#zfit").onclick = () => { follow = false; const big = B.filter(b => b.kind !== "small"); if (!big.length) { view.cx = view.cy = 0; zoomTo(1); return; } let mx = 50; big.forEach(b => mx = Math.max(mx, Math.abs(b.x - big[0].x), Math.abs(b.y - big[0].y))); view.cx = big[0].x; view.cy = big[0].y; zoomTo(330 / mx); };
const syncPause = () => $("#pause").textContent = paused ? t("play") : t("pause");
$("#pause").onclick = () => { paused = !paused; syncPause(); };
$("#clear").onclick = () => { B = []; merged = 0; lost = 0; sel = null; info(); };
$("#reset").onclick = () => preset($("#preset").value);
$("#preset").onchange = e => preset(e.target.value);
$("#belt").onclick = () => { const s = B.find(b => b.kind === "star" || b.kind === "bh"); const far = s ? B.filter(b => b !== s && b.kind === "planet").reduce((m, b) => Math.max(m, Math.hypot(b.x - s.x, b.y - s.y)), 0) : 0; const r0 = s && far ? Math.min(far * .45, 140) : 120; belt(s, r0, r0 + 20, 60); };
$("#comet").onclick = () => { sel = comet(); info(); };
$("#sp").oninput = e => $("#spO").textContent = nf(+e.target.value, 1) + "×";
addEventListener("resize", size);
function modesUI(){ $("#modes").innerHTML = ["orbit", "launch", "still", "select"].map(m => `<button type="button" data-m="${m}" aria-pressed="${m === mode}">${E(t("m_" + m))}</button>`).join(""); $("#hint").textContent = t("h_" + mode); }
$("#modes").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; mode = b.dataset.m; KIT.store.set("gl-mode", mode); modesUI(); });

/* real-distance calculator */
const ORDER = ["sun", "mercury", "venus", "earth", "moon", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
function avgDist(a, b){ if (!a || !b) return a + b; let s = 0; const N = 360; for (let i = 0; i < N; i++) { const th = i / N * 2 * Math.PI; s += Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(th)); } return s / N; }
function realDist(A, Bk, w){
  if (A === Bk) return null;
  const pair = [A, Bk].sort().join();
  if (pair === "earth,moon") return w === "min" ? MOON_MIN : w === "max" ? MOON_MAX : MOON_KM;
  const d = k => REAL[k][3];
  let a = d(A), b = d(Bk), extra = 0;
  if (A === "moon" || Bk === "moon") extra = w === "min" ? -MOON_KM : w === "max" ? MOON_KM : 0;
  if (A === "sun" || Bk === "sun") return Math.max(0, (a || b) + (A === "moon" || Bk === "moon" ? extra : 0));
  return Math.max(0, (w === "min" ? Math.abs(a - b) : w === "max" ? a + b : avgDist(a, b)) + extra);
}
function dur(h){ const s = h * 3600; if (s < 120) return nf(s, 1) + " " + t("u_s"); if (s < 7200) return nf(s / 60, 1) + " " + t("u_min"); if (h < 72) return nf(h, 1) + " " + t("u_h"); if (h < 24 * 365 * 2) return nf(h / 24, 0) + " " + t("u_d"); return nf(h / 24 / 365.25, h / 24 / 365.25 < 100 ? 1 : 0) + " " + t("u_y"); }
function km(n){ return n >= 1e9 ? nf(n / 1e9, 2) + " " + t("bkm") : n >= 1e6 ? nf(n / 1e6, 1) + " " + t("mkm") : nf(n) + " km"; }
function calc(){
  const A = $("#fa").value, Bk = $("#fb").value, w = $("#fwhen").value, d = realDist(A, Bk, w);
  if (d == null) { $("#calc").innerHTML = `<div class="big"><span>${E(t("c_same"))}</span></div>`; return; }
  const items = [[t("c_au"), nf(d / 149597870.7, 4)], [t("c_light"), dur(d / LIGHT / 3600)], [t("c_walk"), dur(d / 5)], [t("c_car"), dur(d / 100)], [t("c_plane"), dur(d / 900)], [t("c_apollo"), dur(d / 39000)], [t("c_probe"), dur(d / 690000)], [t("c_earths"), nf(d / 40075)], [t("c_lined"), nf(d / 12742)]];
  $("#calc").innerHTML = `<div class="big"><span>${E(t("c_km"))}: ${E(nm(A))} ↔ ${E(nm(Bk))}</span><b>${E(nf(d))} km</b> <span>${E(km(d))}</span></div>` + items.map(([k, v]) => `<div><span>${E(k)}</span><b>${E(v)}</b></div>`).join("");
}
function facts(){
  const th = t("th");
  $("#ftable").innerHTML = `<tr>${th.map(h => `<th>${E(h)}</th>`).join("")}</tr>` + ORDER.map(k => { const R = REAL[k], dist = k === "moon" ? R[3] : R[3]; return `<tr><td><i style="background:${R[2]}"></i>${E(nm(k))}</td><td>${k === "sun" ? "–" : k === "moon" ? E(km(MOON_KM)) + " *" : E(km(dist))}</td><td>${nf(R[4])} km</td><td>${nf(R[5], R[5] < 1 ? 4 : 1)}</td><td>${k === "moon" ? "* " : ""}${R[6] ? (R[6] > 800 ? nf(R[6] / 365.25, 1) + " " + E(t("u_y")) : nf(R[6], 1) + " " + E(t("u_d"))) : "–"}</td><td>${nf(R[7], 1)} m/s²</td><td>${R[8] ?? "–"}</td><td>${k === "sun" ? "–" : E(dur(R[3] / LIGHT / 3600))}</td></tr>`; }).join("") + `<tr><td colspan="8" class="muted small" style="text-align:left">* ${E(KIT.lang === "en" ? "Moon: distance to and orbit around Earth" : "Månen: avstånd till och varv runt jorden")}</td></tr>`;
}
["#fa", "#fb", "#fwhen"].forEach(s => $(s).addEventListener("change", () => { KIT.store.set("gl-calc", [$("#fa").value, $("#fb").value, $("#fwhen").value]); calc(); }));
function calcUI(){ const [a, b, w] = KIT.store.get("gl-calc", ["earth", "moon", "avg"]); const opts = ORDER.map(k => `<option value="${k}">${E(nm(k))}</option>`).join(""); $("#fa").innerHTML = opts; $("#fb").innerHTML = opts; $("#fwhen").innerHTML = ["min", "avg", "max"].map(k => `<option value="${k}">${E(t("w_" + k))}</option>`).join(""); $("#fa").value = a; $("#fb").value = b; $("#fwhen").value = w; calc(); facts(); }

size(); preset("solar");
KIT.i18n(T, () => {
  const v = $("#preset").value || "solar", ty = $("#type").value || "earth";
  $("#preset").innerHTML = ["solar", "inner", "earthmoon", "bh", "trojan", "simple", "binary", "eight", "chaos", "empty"].map(k => `<option value="${k}">${t("p_" + k)}</option>`).join(""); $("#preset").value = v;
  $("#type").innerHTML = `<optgroup label="${E(t("g_real"))}">${ORDER.map(k => `<option value="${k}">${E(nm(k))}</option>`).join("")}</optgroup><optgroup label="${E(t("g_gen"))}">${Object.keys(TYPES).map(k => `<option value="${k}">${E(t("ty_" + k))}</option>`).join("")}</optgroup>`; $("#type").value = ty;
  syncPause(); stats(); modesUI(); info(); calcUI();
});
$("#spO").textContent = nf(1, 1) + "×";
requestAnimationFrame(draw);

/* ===== Advanced ===== */
const TA = {
  sv:{advH:"Avancerat",integ:"Integrationsmetod",i_euler:"Euler (enkel, driver iväg)",i_leapfrog:"Leapfrog / Verlet (energibevarande)",i_rk4:"Runge–Kutta 4 (noggrann)",coll:"Vid kollision",c_merge:"Slå ihop",c_bounce:"Studsa",c_none:"Passera igenom",gL:"Gravitationskonstant G",frame:"Referensram",f_free:"Fri kamera",f_bary:"Masscentrum",
    o_field:"Gravitationsfält (karta)",o_lagr:"Lagrangepunkter för vald kropp",o_ell:"Beräknad bana (ellips) för vald kropp",o_pred:"Förhandsvisa bana när du siktar",
    rev:"⏪ Vänd tiden",save:"💾 Spara",load:"📂 Ladda",share:"🔗 Kopiera länk",saved:"Sparat i webbläsaren.",loaded:"Laddat.",noSave:"Inget sparat ännu.",copied:"Länken är kopierad – den innehåller hela scenariot.",copyFail:"Kunde inte kopiera – länken finns i adressfältet.",
    enH:"Energi och rörelsemängd",enNote:"Total energi ska vara konstant i ett slutet system. Kurvan visar hur mycket den avviker – ett mått på hur exakt simuleringen är. Prova att byta integrationsmetod!",
    eK:"Rörelseenergi",eP:"Lägesenergi",eT:"Total energi",eDrift:"Energiavvikelse",pL:"Rörelsemängd",lL:"Rörelsemängdsmoment",
    orbH:"Banelement",oa:"Halva storaxeln a",oe:"Excentricitet e",oP:"Omloppstid (Keplers 3:e lag)",oPer:"Närmast (periapsis)",oApo:"Längst bort (apoapsis)",oVesc:"Flykthastighet här",oV:"Fart",oEsc:"Flyr – banan är öppen (hyperbel)",oShape:["Cirkel","Ellips","Avlång ellips","Parabel","Hyperbel"],selectHint:"Välj en kropp för att se dess banelement."},
  en:{advH:"Advanced",integ:"Integration method",i_euler:"Euler (simple, drifts)",i_leapfrog:"Leapfrog / Verlet (energy-conserving)",i_rk4:"Runge–Kutta 4 (accurate)",coll:"On collision",c_merge:"Merge",c_bounce:"Bounce",c_none:"Pass through",gL:"Gravitational constant G",frame:"Reference frame",f_free:"Free camera",f_bary:"Centre of mass",
    o_field:"Gravity field (map)",o_lagr:"Lagrange points for selected body",o_ell:"Computed orbit (ellipse) for selected body",o_pred:"Preview path while aiming",
    rev:"⏪ Reverse time",save:"💾 Save",load:"📂 Load",share:"🔗 Copy link",saved:"Saved in the browser.",loaded:"Loaded.",noSave:"Nothing saved yet.",copied:"Link copied – it contains the whole scenario.",copyFail:"Could not copy – the link is in the address bar.",
    enH:"Energy and momentum",enNote:"Total energy should stay constant in a closed system. The curve shows how much it drifts – a measure of how accurate the simulation is. Try switching integration method!",
    eK:"Kinetic energy",eP:"Potential energy",eT:"Total energy",eDrift:"Energy drift",pL:"Momentum",lL:"Angular momentum",
    orbH:"Orbital elements",oa:"Semi-major axis a",oe:"Eccentricity e",oP:"Period (Kepler's 3rd law)",oPer:"Closest (periapsis)",oApo:"Farthest (apoapsis)",oVesc:"Escape velocity here",oV:"Speed",oEsc:"Escaping – open orbit (hyperbola)",oShape:["Circle","Ellipse","Elongated ellipse","Parabola","Hyperbola"],selectHint:"Select a body to see its orbital elements."}
};
for (const l of ["sv", "en"]) Object.assign(T[l], TA[l]);

function orbit(b){
  const d = dominant(b.x, b.y, b); if (!d) return null;
  const mu = ADV.G * (d.m + b.m), rx = b.x - d.x, ry = b.y - d.y, vx = b.vx - d.vx, vy = b.vy - d.vy, r = Math.hypot(rx, ry), v2 = vx * vx + vy * vy, rv = rx * vx + ry * vy;
  const ex = ((v2 - mu / r) * rx - rv * vx) / mu, ey = ((v2 - mu / r) * ry - rv * vy) / mu, e = Math.hypot(ex, ey), en = v2 / 2 - mu / r, a = -mu / (2 * en);
  return { d, mu, r, v:Math.sqrt(v2), e, ex, ey, a, bound:en < 0, P:en < 0 ? 2 * Math.PI * Math.sqrt(a ** 3 / mu) : null, vesc:Math.sqrt(2 * mu / r) };
}
function energy(){
  let K = 0, P = 0, px = 0, py = 0, L = 0, Mx = 0, My = 0, M = 0;
  B.forEach(b => { M += b.m; Mx += b.m * b.x; My += b.m * b.y; });
  const cx = M ? Mx / M : 0, cy = M ? My / M : 0;
  for (let i = 0; i < B.length; i++) { const a = B[i]; K += .5 * a.m * (a.vx * a.vx + a.vy * a.vy); px += a.m * a.vx; py += a.m * a.vy; L += a.m * ((a.x - cx) * a.vy - (a.y - cy) * a.vx);
    for (let j = i + 1; j < B.length; j++) { const b = B[j]; if (a.m < .01 && b.m < .01) continue; P -= ADV.G * a.m * b.m / Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + SOFT); } }
  return { K, P, E:K + P, p:Math.hypot(px, py), L };
}
let eHist = [], eBase = null, eN = -1;
function sampleEnergy(){
  const en = energy();
  if (B.length !== eN || eBase == null) { eBase = en.E; eN = B.length; eHist = []; }
  eHist.push((en.E - eBase) / Math.abs(eBase || 1) * 100); if (eHist.length > 300) eHist.shift();
  const ec = $("#ecv"); if (!ec) return; const r = ec.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (ec.width !== Math.round(r.width * d)) { ec.width = r.width * d; ec.height = r.height * d; }
  const g = ec.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); const w = r.width, h = r.height; g.clearRect(0, 0, w, h);
  const mx = Math.max(.01, ...eHist.map(Math.abs)); g.strokeStyle = "#ffffff22"; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  g.strokeStyle = Math.abs(eHist[eHist.length - 1]) > 1 ? "#ff7a85" : "#46e0a0"; g.lineWidth = 2; g.beginPath(); eHist.forEach((v, i) => { const x = i / 299 * w, y = h / 2 - v / mx * (h / 2 - 6); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
  g.fillStyle = "#8c99b3"; g.font = "11px system-ui"; g.fillText(`±${nf(mx, mx < .1 ? 4 : 2)} %`, 4, 12);
  const sci = v => Math.abs(v) >= 1e5 || (Math.abs(v) < .01 && v) ? v.toExponential(2) : nf(v, 2);
  $("#enStats").innerHTML = [[t("eK"), sci(en.K)], [t("eP"), sci(en.P)], [t("eT"), sci(en.E)], [t("eDrift"), nf(eHist[eHist.length - 1] || 0, 4) + " %"], [t("pL"), sci(en.p)], [t("lL"), sci(en.L)]].map(([k, v]) => `<div>${E(k)}<b>${E(v)}</b></div>`).join("");
  orbUI();
}
function orbUI(){
  const el = $("#orb"); if (!el) return;
  if (!sel || !B.includes(sel)) { el.innerHTML = `<p class="muted small">${E(t("selectHint"))}</p>`; return; }
  const o = orbit(sel); if (!o) { el.innerHTML = ""; return; }
  const shape = !o.bound ? (Math.abs(o.e - 1) < .02 ? 3 : 4) : o.e < .05 ? 0 : o.e < .5 ? 1 : 2;
  const rows = [[t("oe"), nf(o.e, 3) + " · " + t("oShape")[shape]], [t("oV"), nf(o.v, 2)], [t("oVesc"), nf(o.vesc, 2)]];
  if (o.bound) rows.splice(0, 0, [t("oa"), nf(o.a, 1)]), rows.push([t("oPer"), nf(o.a * (1 - o.e), 1)], [t("oApo"), nf(o.a * (1 + o.e), 1)], [t("oP"), nf(o.P, 1)]); else rows.push([t("oEsc"), "→ ∞"]);
  el.innerHTML = `<dl>${rows.map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join("")}</dl>`;
}
/* gravity field: colour = log of acceleration, drawn on a coarse grid */
const fcv = document.createElement("canvas"), fg = fcv.getContext("2d"); let fAt = 0;
function drawField(){
  const step = 10, cols = Math.ceil(W / step), rows = Math.ceil(H / step);
  if (frameN - fAt >= 4 || fcv.width !== cols) {
    fAt = frameN; fcv.width = cols; fcv.height = rows; const img = fg.createImageData(cols, rows), big = B.filter(b => b.m >= .05);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const [wx, wy] = toWorld(i * step + step / 2, j * step + step / 2); let ax = 0, ay = 0; for (const b of big) { const dx = b.x - wx, dy = b.y - wy, r2 = dx * dx + dy * dy + SOFT, inv = ADV.G * b.m / (r2 * Math.sqrt(r2)); ax += dx * inv; ay += dy * inv; }
      const v = Math.max(0, Math.min(1, (Math.log10(Math.hypot(ax, ay) + 1e-9) + 4) / 4)), k = (j * cols + i) * 4; img.data[k] = 40 + v * 200; img.data[k + 1] = 30 + v * 90; img.data[k + 2] = 120 + (1 - v) * 100; img.data[k + 3] = 30 + v * 120; }
    fg.putImageData(img, 0, 0);
  }
  c.imageSmoothingEnabled = true; c.drawImage(fcv, 0, 0, cols * step, rows * step);
}
function overlays(){
  if (sel && B.includes(sel)) {
    const o = ADV.ellipse || ADV.lagr ? orbit(sel) : null;
    if (o && ADV.ellipse && o.bound && o.e < .99) { const ang = Math.atan2(o.ey, o.ex), bb = o.a * Math.sqrt(1 - o.e * o.e), cxw = o.d.x - Math.cos(ang) * o.a * o.e, cyw = o.d.y - Math.sin(ang) * o.a * o.e, [sx, sy] = toScreen(cxw, cyw);
      c.strokeStyle = "#ffffffaa"; c.setLineDash([2, 5]); c.lineWidth = 1.2; c.beginPath(); c.ellipse(sx, sy, o.a * view.s, bb * view.s, ang, 0, 7); c.stroke(); c.setLineDash([]);
      const pe = toScreen(o.d.x + Math.cos(ang) * o.a * (1 - o.e), o.d.y + Math.sin(ang) * o.a * (1 - o.e)), ap = toScreen(o.d.x - Math.cos(ang) * o.a * (1 + o.e), o.d.y - Math.sin(ang) * o.a * (1 + o.e));
      c.fillStyle = "#46e0a0"; c.fillRect(pe[0] - 3, pe[1] - 3, 6, 6); c.fillStyle = "#ff7a85"; c.fillRect(ap[0] - 3, ap[1] - 3, 6, 6); }
    if (o && ADV.lagr) { const d = o.d, b = sel, R = Math.hypot(b.x - d.x, b.y - d.y), ux = (b.x - d.x) / R, uy = (b.y - d.y) / R, q = b.m / (d.m + b.m), h = Math.cbrt(q / 3);
      const P = { L1:[1 - h, 0], L2:[1 + h, 0], L3:[-(1 + 5 * q / 12), 0], L4:[Math.cos(Math.PI / 3), Math.sin(Math.PI / 3)], L5:[Math.cos(Math.PI / 3), -Math.sin(Math.PI / 3)] };
      c.font = "11px system-ui"; for (const [k, [a, bq]] of Object.entries(P)) { const wx = d.x + R * (a * ux - bq * uy), wy = d.y + R * (a * uy + bq * ux), [x, y] = toScreen(wx, wy); c.strokeStyle = "#c78bff"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 5, y); c.lineTo(x + 5, y); c.moveTo(x, y - 5); c.lineTo(x, y + 5); c.stroke(); c.fillStyle = "#c78bff"; c.fillText(k, x + 6, y - 6); } }
  }
  if (launch && launch.kind === "launch" && launch.moved && ADV.predict) predict();
}
function predict(){
  const L = launch, [wx, wy] = toWorld(L.x0, L.y0), d0 = dominant(wx, wy), ty = $("#type").value, m = REALT[ty] ? REALT[ty][0] : TYPES[ty][0];
  const big = B.filter(b => b.m >= .05).map(b => ({ x:b.x, y:b.y, vx:b.vx, vy:b.vy, m:b.m }));
  const p = { x:wx, y:wy, vx:(d0 ? d0.vx : 0) + (L.x0 - L.x1) / view.s * .02, vy:(d0 ? d0.vy : 0) + (L.y0 - L.y1) / view.s * .02, m };
  const all = big.concat(p), dt = .08; c.strokeStyle = "#46e0a0aa"; c.setLineDash([3, 4]); c.lineWidth = 1.5; c.beginPath(); let [sx, sy] = toScreen(p.x, p.y); c.moveTo(sx, sy);
  for (let s = 0; s < 3000; s++) { for (const a of all) { let ax = 0, ay = 0; for (const b of all) { if (a === b) continue; const dx = b.x - a.x, dy = b.y - a.y, r2 = dx * dx + dy * dy + SOFT, inv = ADV.G * b.m / (r2 * Math.sqrt(r2)); ax += dx * inv; ay += dy * inv; } a.vx += ax * dt; a.vy += ay * dt; } for (const a of all) { a.x += a.vx * dt; a.y += a.vy * dt; }
    if (s % 3 === 0) { [sx, sy] = toScreen(p.x, p.y); c.lineTo(sx, sy); } if (big.some(b => Math.hypot(b.x - p.x, b.y - p.y) < 3)) break; }
  c.stroke(); c.setLineDash([]);
}
/* save / load / share */
function snapshot(){ return { v:1, G:ADV.G, B:B.map(b => [b.real || b.type, +b.x.toFixed(2), +b.y.toFixed(2), +b.vx.toFixed(4), +b.vy.toFixed(4), +b.m.toPrecision(4), +b.r.toFixed(2), b.col]) }; }
function restore(sn){ if (!sn || !Array.isArray(sn.B)) return false; B = []; merged = lost = 0; simT = 0; sel = null; follow = false;
  sn.B.slice(0, 600).forEach(([ty, x, y, vx, vy, m, r, col]) => { if (![x, y, vx, vy, m, r].every(Number.isFinite)) return; const b = REALT[ty] ? realBody(ty, x, y, vx, vy) : TYPES[ty] ? body(x, y, vx, vy, ty) : null; if (!b) return; b.m = m; b.r = r; if (typeof col === "string" && /^#[0-9a-f]{3,8}$/i.test(col)) b.col = col; });
  if (Number.isFinite(sn.G)) { ADV.G = Math.max(.1, Math.min(3, sn.G)); } advUI(); info(); return true; }
const msg = k => { $("#advMsg").textContent = t(k); clearTimeout(msg.t); msg.t = setTimeout(() => $("#advMsg").textContent = "", 4000); };
function advUI(){
  const el = $("#adv"); if (!el) return;
  const opt = (id, keys, cur, pre) => `<select id="${id}">${keys.map(k => `<option value="${k}" ${k === cur ? "selected" : ""}>${E(t(pre + k))}</option>`).join("")}</select>`;
  el.innerHTML = `<div class="advGrid"><div class="advCtl">
    <label>${E(t("integ"))}${opt("aInteg", ["leapfrog", "rk4", "euler"], ADV.integ, "i_")}</label>
    <label>${E(t("coll"))}${opt("aColl", ["merge", "bounce", "none"], ADV.coll, "c_")}</label>
    <label>${E(t("frame"))}${opt("aFrame", ["free", "bary"], ADV.frame, "f_")}</label>
    <label>${E(t("gL"))} <output id="aGo">${nf(ADV.G, 2)}</output><input type="range" id="aG" min="0.1" max="3" step="0.05" value="${ADV.G}"></label>
    ${[["field", "o_field"], ["ellipse", "o_ell"], ["lagr", "o_lagr"], ["predict", "o_pred"]].map(([k, l]) => `<label class="row"><input type="checkbox" data-o="${k}" ${ADV[k] ? "checked" : ""}> <span>${E(t(l))}</span></label>`).join("")}
    <div class="row"><button type="button" id="aRev">${E(t("rev"))}</button><button type="button" id="aSave">${E(t("save"))}</button><button type="button" id="aLoad">${E(t("load"))}</button><button type="button" id="aShare">${E(t("share"))}</button></div>
    <p class="muted small" id="advMsg" aria-live="polite"></p></div>
    <div><h3>${E(t("enH"))}</h3><canvas id="ecv"></canvas><div class="stats" id="enStats"></div><p class="muted small">${E(t("enNote"))}</p></div>
    <div><h3>${E(t("orbH"))}</h3><div id="orb" class="orb"></div></div></div>`;
  $("#aInteg").onchange = e => { ADV.integ = e.target.value; eBase = null; saveAdv(); };
  $("#aColl").onchange = e => { ADV.coll = e.target.value; saveAdv(); };
  $("#aFrame").onchange = e => { ADV.frame = e.target.value; saveAdv(); };
  $("#aG").oninput = e => { ADV.G = +e.target.value; $("#aGo").textContent = nf(ADV.G, 2); eBase = null; saveAdv(); };
  el.querySelectorAll("[data-o]").forEach(x => x.onchange = () => { ADV[x.dataset.o] = x.checked; saveAdv(); });
  $("#aRev").onclick = () => { B.forEach(b => { b.vx = -b.vx; b.vy = -b.vy; b.tr = []; }); };
  $("#aSave").onclick = () => { KIT.store.set("gl-save", snapshot()); msg("saved"); };
  $("#aLoad").onclick = () => { msg(restore(KIT.store.get("gl-save", null)) ? "loaded" : "noSave"); };
  $("#aShare").onclick = async () => { const h = "#s=" + btoa(unescape(encodeURIComponent(JSON.stringify(snapshot())))); history.replaceState(null, "", h); try { await navigator.clipboard.writeText(location.href); msg("copied"); } catch (e) { msg("copyFail"); } };
}
KIT.i18n(T, () => advUI());
setInterval(() => { if (!document.hidden) sampleEnergy(); }, 250);
if (location.hash.startsWith("#s=")) { try { restore(JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(3)))))); } catch (e) {} }
