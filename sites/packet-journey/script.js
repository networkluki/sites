"use strict";
const $ = s => document.querySelector(s);
const T = {
 sv:{title:"Paketresan i 3D",back:"← Alla sidor",h:"Paketresan i 3D",dest:"Mål",prevA:"Föregående",nextA:"Nästa",play:"▶ Spela",pause:"⏸ Paus",pkt:"Paketet just nu",tip:"Dra i 3D-vyn för att vrida. Tryck på en nod för att hoppa dit.",step:"Steg {n} av {m}",total:"≈ {ms} ms enkel väg",
  d_se:"Webbplats i Stockholm",d_eu:"Server i Frankfurt",d_us:"Server i New York",d_jp:"Server i Tokyo"},
 en:{title:"Packet Journey 3D",back:"← All sites",h:"Packet Journey 3D",dest:"Destination",prevA:"Previous",nextA:"Next",play:"▶ Play",pause:"⏸ Pause",pkt:"The packet right now",tip:"Drag the 3D view to rotate. Tap a node to jump there.",step:"Step {n} of {m}",total:"≈ {ms} ms one way",
  d_se:"Website in Stockholm",d_eu:"Server in Frankfurt",d_us:"Server in New York",d_jp:"Server in Tokyo"}};
const t = KIT.t;
/* stops: [key, colour, sv title, sv text, en title, en text, latency ms, packet change] */
const S = {
 pc:["#5ab0ff","Din dator","Webbläsaren vill hämta en sida. Datan delas upp i paket och varje paket får en etikett: avsändare (din privata IP 192.168.1.23), mottagare och port 443 (HTTPS). Innehållet krypteras med TLS.","Your computer","The browser wants a page. The data is split into packets and each gets a label: sender (your private IP 192.168.1.23), receiver and port 443 (HTTPS). The content is encrypted with TLS.",0.1,null],
 wifi:["#46e0a0","Wi-Fi / kabel","Paketet blir radiovågor (Wi-Fi) eller elektriska signaler och når routern. På länklagret får det en MAC-adress som bara gäller i ditt hemnät.","Wi-Fi / cable","The packet becomes radio waves (Wi-Fi) or electrical signals and reaches the router. At the link layer it gets a MAC address that only matters inside your home network.",2,"mac"],
 router:["#ffb35a","Hemroutern (NAT)","Routern byter ut din privata avsändaradress mot hemmets publika IP (NAT) och minns kopplingen så att svaret hittar tillbaka. Brandväggen släpper ut paketet.","Home router (NAT)","The router swaps your private sender address for the home's public IP (NAT) and remembers the mapping so the reply finds its way back. The firewall lets the packet out.",0.5,"nat"],
 isp:["#b06bff","Internetleverantören","Via fiber, kabel eller 5G går paketet in i ISP:ns accessnät och kärnnät. Deras routrar slår upp mål-IP:n i routingtabeller och skickar paketet ett hopp närmare.","Internet provider","Over fibre, cable or 5G the packet enters the ISP's access and core network. Their routers look up the destination IP in routing tables and send it one hop closer.",4,"ttl"],
 ixp:["#36d1ff","Knutpunkt (IXP)","I en internetknutpunkt som Netnod möts många nät och byter trafik direkt (peering). Kortare väg och lägre kostnad än att gå via en mellanhand.","Exchange point (IXP)","At an internet exchange like Netnod many networks meet and swap traffic directly (peering). A shorter path and lower cost than going through a middleman.",1,"ttl"],
 tier1:["#ff7ac8","Stamnät (Tier 1)","Globala operatörer bär trafiken långa sträckor. BGP avgör vägen mellan de självständiga näten (autonoma system).","Backbone (Tier 1)","Global carriers move traffic over long distances. BGP decides the path between the independent networks (autonomous systems).",5,"ttl"],
 sea:["#7cf2ff","Undervattenskabel","Ljuspulser i glasfiber på havets botten – över 99 % av trafiken mellan kontinenter går så. Ljuset går ca 200 000 km/s i fibern, så avståndet sätter en gräns.","Undersea cable","Light pulses in glass fibre on the sea floor – over 99% of traffic between continents travels this way. Light moves about 200,000 km/s in fibre, so distance sets a limit.",0,"ttl"],
 cdn:["#ffd36e","Datacenter / CDN","Paketet når en lastbalanserare i ett datacenter eller en CDN-nod nära dig som kanske redan har en kopia av sidan.","Data centre / CDN","The packet reaches a load balancer in a data centre or a CDN node near you that may already have a copy of the page.",1,"ttl"],
 srv:["#46e0a0","Servern","Servern dekrypterar, läser förfrågan och skickar tillbaka svaret – som tar samma typ av resa åt andra hållet, i omvänd ordning genom NAT:en hemma.","The server","The server decrypts, reads the request and sends back the answer – which makes the same kind of trip the other way, back through your home NAT.",2,"done"]};
const ROUTES = { se: ["pc","wifi","router","isp","ixp","cdn","srv"], eu: ["pc","wifi","router","isp","ixp","tier1","cdn","srv"], us: ["pc","wifi","router","isp","tier1","sea","tier1","cdn","srv"], jp: ["pc","wifi","router","isp","tier1","sea","tier1","sea","cdn","srv"] };
const SEA_MS = { us: 30, jp: 45 };
let route = "us", step = 0, playing = true, prog = 0, yaw = 0.5, pitch = 0.32, drag = null;
let nodes = [];
function build(){
  const r = ROUTES[route]; nodes = r.map((k, i) => { const u = i / (r.length - 1), a = u * Math.PI * 1.4 - .7; return { k, x: Math.sin(a) * 2.6, y: (k === "sea" ? -0.9 : Math.cos(u * 6) * .35), z: Math.cos(a) * 1.4 - u * .5 }; });
}
function lat(k){ return k === "sea" ? (SEA_MS[route] || 30) / (ROUTES[route].filter(x => x === "sea").length) : S[k][5]; }
const cv = $("#cv"), cx = cv.getContext("2d"); let W = 0, H = 0;
function size(){ const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); }
function P(x, y, z){ const cy = Math.cos(yaw), sy = Math.sin(yaw), x1 = x * cy - z * sy, z1 = x * sy + z * cy, cp = Math.cos(pitch), sp = Math.sin(pitch), y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, f = 5.5 / (5.5 + z2), s = Math.min(W, H * 1.6) * .17; return [W / 2 + x1 * s * f, H * .56 - y1 * s * f, f, z2]; }
const stars = Array.from({ length: 140 }, () => [Math.random(), Math.random(), Math.random()]);
function frame(){
  cx.clearRect(0, 0, W, H);
  stars.forEach(([a, b, c]) => { cx.fillStyle = `rgba(200,220,255,${c * .5})`; cx.fillRect(a * W, b * H, 1.2, 1.2); });
  // ground grid
  cx.strokeStyle = "#ffffff10"; for (let i = -5; i <= 5; i++) { const a = P(i, -1.3, -3), b = P(i, -1.3, 3); cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke(); const c = P(-5, -1.3, i * .6), d = P(5, -1.3, i * .6); cx.beginPath(); cx.moveTo(c[0], c[1]); cx.lineTo(d[0], d[1]); cx.stroke(); }
  // links
  for (let i = 0; i < nodes.length - 1; i++) { const a = nodes[i], b = nodes[i + 1], sea = a.k === "sea" || b.k === "sea"; cx.strokeStyle = i < step ? "#5ab0ff" : sea ? "#7cf2ff66" : "#ffffff30"; cx.lineWidth = i < step ? 3 : 2; cx.setLineDash(sea && i >= step ? [6, 6] : []); cx.beginPath(); for (let s = 0; s <= 20; s++) { const u = s / 20, p = P(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u + Math.sin(u * Math.PI) * .35, a.z + (b.z - a.z) * u); s ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1]); } cx.stroke(); }
  cx.setLineDash([]);
  // nodes (back to front)
  nodes.map((n, i) => ({ n, i, p: P(n.x, n.y, n.z) })).sort((a, b) => b.p[3] - a.p[3]).forEach(({ n, i, p }) => { const col = S[n.k][0], r = (i === step ? 15 : 10) * p[2]; const g = cx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 2.4); g.addColorStop(0, col + "aa"); g.addColorStop(1, col + "00"); cx.fillStyle = g; cx.beginPath(); cx.arc(p[0], p[1], r * 2.4, 0, 7); cx.fill(); cx.fillStyle = col; cx.beginPath(); cx.arc(p[0], p[1], r, 0, 7); cx.fill(); cx.fillStyle = "#e8edf7"; cx.font = `${Math.round(11 * p[2] + 1)}px system-ui`; cx.textAlign = "center"; cx.fillText(KIT.lang === "sv" ? S[n.k][1] : S[n.k][3], p[0], p[1] - r - 6); n.sx = p[0]; n.sy = p[1]; n.sr = r + 6; });
  // packet
  if (step < nodes.length - 1 || prog > 0) { const a = nodes[step], b = nodes[Math.min(step + 1, nodes.length - 1)], u = prog, p = P(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u + Math.sin(u * Math.PI) * .35, a.z + (b.z - a.z) * u); cx.fillStyle = "#fff"; cx.shadowColor = "#5ab0ff"; cx.shadowBlur = 16; cx.fillRect(p[0] - 6, p[1] - 4, 12, 8); cx.shadowBlur = 0; }
  if (playing && !drag) { prog += .006; if (prog >= 1) { prog = 0; if (step < nodes.length - 1) { step++; show(); } if (step >= nodes.length - 1) playing = false, syncPlay(); } }
  if (!drag) yaw += .0012;
  requestAnimationFrame(frame);
}
function show(){
  const k = nodes[step].k, s = S[k], sv = KIT.lang === "sv";
  $("#stepNo").textContent = t("step", { n: step + 1, m: nodes.length });
  $("#stepH").textContent = sv ? s[1] : s[3]; $("#stepP").textContent = sv ? s[2] : s[4];
  const done = nodes.slice(0, step + 1).map(n => n.k), nat = done.includes("router"), hops = done.filter(x => ["isp","ixp","tier1","cdn"].includes(x)).length, ms = done.reduce((a, x) => a + lat(x), 0);
  const L = [["#5ab0ff33", sv ? "Länk" : "Link", done.includes("wifi") ? (k === "sea" ? (sv ? "ljus i fiber" : "light in fibre") : "MAC a4:5e:…  →  router") : "–", s[6] === "mac"],
    ["#ffb35a33", "IP", `${nat ? "85.228.14.7" : "192.168.1.23"} → 93.184.216.34 · TTL ${64 - hops}`, s[6] === "nat" || s[6] === "ttl"],
    ["#b06bff33", "TCP", sv ? "port 51514 → 443" : "port 51514 → 443", false],
    ["#46e0a033", "TLS", sv ? "krypterat 🔒" : "encrypted 🔒", false],
    ["#ffffff14", "HTTP", k === "srv" ? (sv ? "GET /  → 200 OK" : "GET /  → 200 OK") : "GET /", s[6] === "done"]];
  $("#pkt").innerHTML = L.map(([bg, n, v, c]) => `<div style="background:${bg}" class="${c ? "chg" : ""}"><b>${n}</b>${KIT.esc(v)}</div>`).join("");
  $("#ms").textContent = t("total", { ms: Math.round(ms) });
}
function syncPlay(){ $("#play").textContent = playing ? t("pause") : t("play"); }
$("#play").onclick = () => { if (!playing && step >= nodes.length - 1) { step = 0; prog = 0; show(); } playing = !playing; syncPlay(); };
$("#next").onclick = () => { if (step < nodes.length - 1) { step++; prog = 0; show(); } };
$("#prev").onclick = () => { if (step > 0) { step--; prog = 0; show(); } };
$("#dest").onchange = e => { route = e.target.value; build(); step = 0; prog = 0; playing = true; syncPlay(); show(); };
cv.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, m: 0 }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener("pointermove", e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.m += Math.abs(dx) + Math.abs(dy); yaw += dx * .008; pitch = Math.max(-.2, Math.min(1.1, pitch + dy * .006)); drag.x = e.clientX; drag.y = e.clientY; });
cv.addEventListener("pointerup", e => { const d = drag; drag = null; if (!d || d.m > 6) return; const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, hit = nodes.findIndex(n => Math.hypot(n.sx - x, n.sy - y) < n.sr); if (hit >= 0) { step = hit; prog = 0; playing = false; syncPlay(); show(); } });
addEventListener("resize", size);
build(); size();
KIT.i18n(T, () => { const v = $("#dest").value || route; $("#dest").innerHTML = ["se","eu","us","jp"].map(k => `<option value="${k}">${t("d_" + k)}</option>`).join(""); $("#dest").value = v; syncPlay(); show(); });
requestAnimationFrame(frame);
