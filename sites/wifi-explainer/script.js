const $ = s => document.querySelector(s), E = KIT.esc;
const D = {
  sv:{title:"Wifi förklarat",h:"Wifi förklarat",back:"← Alla sidor",tabs:["📶 Kanaler","🏠 Täckning","🔐 Säkerhet"],addNet:"＋ Grannätverk",clrNet:"Töm",mine:"Mitt nätverk på kanal",width:"Bredd",specA:"Kanalspektrum",mapHint:"Dra routern. Klicka på en vägg för att byta material.",mapA:"Täckningskarta",
    chTxt:"<p>Wifi sänder på radiokanaler. På <b>2,4 GHz</b> är varje kanal 20–22 MHz bred men kanalerna ligger bara 5 MHz isär – därför överlappar de. Bara <b>1, 6 och 11</b> krockar inte med varandra. Nätverk på överlappande kanaler stör varandra mer än nätverk på exakt samma kanal (som turas om).</p><p><b>5 GHz</b> har många fler kanaler som inte överlappar, och kan använda breda kanaler (40/80 MHz) för högre fart – men räckvidden är kortare.</p>",
    sigTxt:"<p>Signalen mäts i <b>dBm</b>: −30 är utmärkt, −67 räcker för videosamtal, −80 är på gränsen. Den försvagas med avståndet och för varje vägg. <b>2,4 GHz</b> går längre och igenom väggar bättre; <b>5 GHz</b> är snabbare men dämpas mer. Betong och metall stoppar mest – därför är det bra att ställa routern centralt och högt.</p>",
    advice:"Bästa kanal just nu: {c} ({n} störande nätverk)",adviceOk:"Din kanal {c} är ett bra val.",ch:"kanal",net:"Granne",me:"Mitt nät",
    walls:{wood:"Trä/gips (−3 dB)",brick:"Tegel (−8 dB)",concrete:"Betong (−15 dB)",glass:"Glas (−2 dB)",metal:"Metall (−25 dB)"},lg:["Utmärkt > −50","Bra > −67","Okej > −75","Svag > −85","Ingen"],
    hsH:"Så ansluter din enhet (WPA2 4-vägshandskakning)",hsPlay:"▶ Spela upp",hsNext:"Nästa steg",client:"📱 Din telefon",ap:"📡 Routern",
    hs:[["Båda känner redan till lösenordet. Från det och nätverkets namn räknas en huvudnyckel (PMK) ut – lösenordet skickas aldrig.",0],["<b>Meddelande 1:</b> Routern skickar ett slumptal (ANonce).",1],["<b>Meddelande 2:</b> Telefonen skickar sitt slumptal (SNonce) + en kontrollsumma (MIC). Nu kan båda räkna ut sessionsnyckeln (PTK).",-1],["<b>Meddelande 3:</b> Routern bekräftar och skickar gruppnyckeln (GTK) krypterat.",1],["<b>Meddelande 4:</b> Telefonen kvitterar. Nu krypteras all trafik med AES-CCMP.",-1],["⚠️ Svaghet i WPA2: den som spelar in handskakningen kan sedan gissa lösenordet offline, hur många gånger som helst. Därför måste WPA2-lösenord vara långa. WPA3 (SAE) stoppar det – varje gissning kräver ett nytt försök mot routern.",0]],
    cmpH:"Säkerhetsstandarder",cmp:[["Standard","År","Kryptering","Säkerhet"],["WEP","1997","RC4","❌ Knäcks på minuter – använd aldrig"],["WPA","2003","TKIP","❌ Föråldrad"],["WPA2-Personal","2004","AES-CCMP","⚠️ Okej med långt lösenord (> 14 tecken)"],["WPA2-Enterprise","2004","AES + 802.1X","✅ Bra – inloggning per användare"],["WPA3-Personal","2018","AES + SAE","✅ Bäst för hemmet – skyddar mot offline-gissning"]],
    tipsH:"Tips för ditt hemnätverk",tips:["Välj WPA3 (eller WPA2/WPA3-blandat läge) i routerns inställningar.","Använd ett långt lösenord – en lösenfras på 4–5 ord.","Stäng av WPS – det har kända svagheter.","Byt routerns administratörslösenord och uppdatera dess programvara.","Lägg smarta prylar (TV, lampor) på ett separat gästnät.","Byt kanal om grannarnas nät stör – se fliken Kanaler."]},
  en:{title:"Wi-Fi explained",h:"Wi-Fi explained",back:"← All sites",tabs:["📶 Channels","🏠 Coverage","🔐 Security"],addNet:"＋ Neighbour network",clrNet:"Clear",mine:"My network on channel",width:"Width",specA:"Channel spectrum",mapHint:"Drag the router. Click a wall to change its material.",mapA:"Coverage map",
    chTxt:"<p>Wi-Fi transmits on radio channels. On <b>2.4 GHz</b> each channel is 20–22 MHz wide but channels are only 5 MHz apart – so they overlap. Only <b>1, 6 and 11</b> don't collide. Networks on overlapping channels interfere more than networks on exactly the same channel (which take turns).</p><p><b>5 GHz</b> has many more non-overlapping channels and can use wide channels (40/80 MHz) for more speed – but the range is shorter.</p>",
    sigTxt:"<p>Signal is measured in <b>dBm</b>: −30 is excellent, −67 is enough for video calls, −80 is borderline. It weakens with distance and with every wall. <b>2.4 GHz</b> reaches further and passes walls better; <b>5 GHz</b> is faster but is absorbed more. Concrete and metal block the most – that's why the router should sit central and high.</p>",
    advice:"Best channel right now: {c} ({n} interfering networks)",adviceOk:"Your channel {c} is a good choice.",ch:"channel",net:"Neighbour",me:"My network",
    walls:{wood:"Wood/plaster (−3 dB)",brick:"Brick (−8 dB)",concrete:"Concrete (−15 dB)",glass:"Glass (−2 dB)",metal:"Metal (−25 dB)"},lg:["Excellent > −50","Good > −67","OK > −75","Weak > −85","None"],
    hsH:"How your device connects (WPA2 4-way handshake)",hsPlay:"▶ Play",hsNext:"Next step",client:"📱 Your phone",ap:"📡 Router",
    hs:[["Both already know the password. From it and the network name a master key (PMK) is derived – the password is never sent.",0],["<b>Message 1:</b> The router sends a random number (ANonce).",1],["<b>Message 2:</b> The phone sends its random number (SNonce) + a checksum (MIC). Now both can derive the session key (PTK).",-1],["<b>Message 3:</b> The router confirms and sends the group key (GTK) encrypted.",1],["<b>Message 4:</b> The phone acknowledges. All traffic is now encrypted with AES-CCMP.",-1],["⚠️ Weakness in WPA2: anyone who records the handshake can then guess the password offline as many times as they like. That's why WPA2 passwords must be long. WPA3 (SAE) stops this – every guess requires a new attempt against the router.",0]],
    cmpH:"Security standards",cmp:[["Standard","Year","Encryption","Security"],["WEP","1997","RC4","❌ Cracked in minutes – never use"],["WPA","2003","TKIP","❌ Obsolete"],["WPA2-Personal","2004","AES-CCMP","⚠️ OK with a long password (> 14 chars)"],["WPA2-Enterprise","2004","AES + 802.1X","✅ Good – per-user login"],["WPA3-Personal","2018","AES + SAE","✅ Best for home – resists offline guessing"]],
    tipsH:"Tips for your home network",tips:["Choose WPA3 (or WPA2/WPA3 mixed mode) in the router settings.","Use a long password – a passphrase of 4–5 words.","Turn off WPS – it has known weaknesses.","Change the router's admin password and update its firmware.","Put smart gadgets (TV, lights) on a separate guest network.","Change channel if neighbours' networks interfere – see the Channels tab."]}
};
const t = (k, v) => KIT.t(k, v);
let tab = 0, band = "24", nets = [{ ch:1, w:20, s:-55 }, { ch:6, w:20, s:-70 }, { ch:3, w:20, s:-62 }, { ch:11, w:20, s:-75 }, { ch:9, w:20, s:-80 }], my = 6, mapBand = "24";
const CH5 = [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 149, 153, 157, 161, 165];
const freq = ch => band === "24" ? 2407 + 5 * ch : 5000 + 5 * ch;
function tabs(){ $("#tabs").innerHTML = t("tabs").map((x, i) => `<button type="button" role="tab" aria-selected="${i === tab}" data-i="${i}">${E(x)}</button>`).join(""); [0, 1, 2].forEach(i => $("#p" + i).hidden = i !== tab); if (tab === 1) mapDraw(); if (tab === 0) spec(); }
$("#tabs").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { tab = +b.dataset.i; tabs(); } });
function fit(c){ const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); c.width = r.width * d; c.height = r.height * d; const g = c.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); return [g, r.width, r.height]; }
function bandUI(){ const b = (id, cur) => `<button type="button" data-b="24" aria-pressed="${cur === "24"}">2,4 GHz</button><button type="button" data-b="5" aria-pressed="${cur === "5"}">5 GHz</button>`; $("#band").innerHTML = b("band", band); $("#band2").innerHTML = b("band2", mapBand);
  const list = band === "24" ? Array.from({ length:13 }, (_, i) => i + 1) : CH5; $("#myCh").innerHTML = list.map(c => `<option ${c === my ? "selected" : ""}>${c}</option>`).join(""); $("#wL").hidden = band === "24"; }
$("#band").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; band = b.dataset.b; nets = band === "24" ? [{ ch:1, w:20, s:-55 }, { ch:6, w:20, s:-70 }, { ch:3, w:20, s:-62 }, { ch:11, w:20, s:-75 }] : [{ ch:36, w:80, s:-60 }, { ch:149, w:40, s:-72 }, { ch:100, w:20, s:-78 }]; my = band === "24" ? 6 : 52; bandUI(); spec(); });
$("#band2").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; mapBand = b.dataset.b; bandUI(); mapDraw(); });
$("#myCh").onchange = () => { my = +$("#myCh").value; spec(); }; $("#width").onchange = spec;
$("#addNet").onclick = () => { const list = band === "24" ? Array.from({ length:13 }, (_, i) => i + 1) : CH5; nets.push({ ch:list[Math.floor(Math.random() * list.length)], w:band === "24" ? 20 : [20, 40, 80][Math.floor(Math.random() * 3)], s:-50 - Math.random() * 35 }); spec(); };
$("#clrNet").onclick = () => { nets = []; spec(); };
function overlap(a, aw, b, bw){ const fa = freq(a), fb = freq(b); return Math.max(0, Math.min(fa + aw / 2, fb + bw / 2) - Math.max(fa - aw / 2, fb - bw / 2)) / Math.min(aw, bw); }
function spec(){
  const [g, W, H] = fit($("#spec")), list = band === "24" ? Array.from({ length:13 }, (_, i) => i + 1) : CH5, f0 = freq(list[0]) - 20, f1 = freq(list[list.length - 1]) + 20, x = f => (f - f0) / (f1 - f0) * (W - 20) + 10, y = s => H - 30 - (s + 95) / 65 * (H - 50);
  g.clearRect(0, 0, W, H); g.strokeStyle = "#ffffff15"; [-90, -70, -50, -30].forEach(s => { g.beginPath(); g.moveTo(0, y(s)); g.lineTo(W, y(s)); g.stroke(); g.fillStyle = "#8c99b3"; g.font = "10px system-ui"; g.fillText(s + " dBm", 4, y(s) - 2); });
  g.fillStyle = "#8c99b3"; g.font = "11px system-ui"; g.textAlign = "center"; list.forEach(c => { if (band === "5" && W < 600 && c % 8 !== 4 && c < 149) return; g.fillText(c, x(freq(c)), H - 10); }); g.textAlign = "left";
  const mw = band === "24" ? 22 : +$("#width").value, all = nets.map((n, i) => ({ ...n, w:band === "24" ? 22 : n.w, col:`hsl(${i * 67 % 360},70%,60%)`, me:false })).concat([{ ch:my, w:mw, s:-45, col:"#46e0a0", me:true }]);
  all.forEach(n => { const fc = freq(n.ch), a = x(fc - n.w / 2), b = x(fc + n.w / 2), top = y(n.s); g.beginPath(); g.moveTo(a, H - 30); g.bezierCurveTo(a + (b - a) * .15, top, b - (b - a) * .15, top, b, H - 30); g.fillStyle = n.col + (n.me ? "55" : "33"); g.strokeStyle = n.col; g.lineWidth = n.me ? 2.5 : 1.5; g.fill(); g.stroke(); g.fillStyle = n.col; g.font = (n.me ? "bold " : "") + "11px system-ui"; g.textAlign = "center"; g.fillText(n.me ? t("me") : `${n.ch}`, x(fc), top - 6); g.textAlign = "left"; });
  // advice
  const score = c => nets.reduce((a, n) => a + overlap(c, mw, n.ch, band === "24" ? 22 : n.w) * Math.pow(10, (n.s + 90) / 20), 0);
  const cands = band === "24" ? [1, 6, 11] : CH5; let best = cands[0]; cands.forEach(c => { if (score(c) < score(best)) best = c; });
  const intf = nets.filter(n => overlap(best, mw, n.ch, band === "24" ? 22 : n.w) > 0).length;
  $("#advice").textContent = score(my) <= score(best) * 1.05 + .01 ? t("adviceOk", { c:my }) : t("advice", { c:best, n:intf });
}
/* coverage map: 2D floor with walls; signal via log-distance path loss + wall attenuation */
const WALLS_DB = { wood:3, brick:8, concrete:15, glass:2, metal:25 }, ORDERW = Object.keys(WALLS_DB);
let walls = [[40, 40, 720, 40, "brick"], [720, 40, 720, 400, "brick"], [720, 400, 40, 400, "brick"], [40, 400, 40, 40, "brick"], [300, 40, 300, 250, "wood"], [300, 320, 300, 400, "wood"], [300, 220, 500, 220, "concrete"], [560, 220, 720, 220, "wood"], [500, 220, 500, 400, "glass"], [600, 300, 660, 300, "metal"]], router = [170, 220];
const map = $("#map"), mg = map.getContext("2d"); const MW = 760, MH = 440;
function inter(ax, ay, bx, by, cx, cy, dx, dy){ const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (!d) return false; const u = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, v = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d; return u > 0 && u < 1 && v > 0 && v < 1; }
function sig(x, y){ const d = Math.max(1, Math.hypot(x - router[0], y - router[1]) / 40), f = mapBand === "24" ? 2400 : 5200; let loss = 20 * Math.log10(f) - 28 + 38 * Math.log10(d); for (const [ax, ay, bx, by, m] of walls) if (inter(router[0], router[1], x, y, ax, ay, bx, by)) loss += WALLS_DB[m] * (mapBand === "5" ? 1.5 : 1); return 17 - loss; }
const col = s => s > -50 ? [70, 224, 160] : s > -67 ? [155, 227, 143] : s > -75 ? [255, 216, 77] : s > -85 ? [255, 122, 85] : [60, 30, 40];
const wallCol = { wood:"#c49a6c", brick:"#b5533c", concrete:"#9aa0a6", glass:"#7cc8ff", metal:"#e8edf7" };
function mapDraw(){
  const d = Math.min(2, devicePixelRatio || 1), r = map.getBoundingClientRect(), sc = r.width / MW; map.width = r.width * d; map.height = r.width * MH / MW * d; mg.setTransform(d * sc, 0, 0, d * sc, 0, 0);
  const step = 10; for (let y = 0; y < MH; y += step) for (let x = 0; x < MW; x += step) { const [R, G, B] = col(sig(x + 5, y + 5)); mg.fillStyle = `rgba(${R},${G},${B},.55)`; mg.fillRect(x, y, step, step); }
  walls.forEach(([ax, ay, bx, by, m]) => { mg.strokeStyle = wallCol[m]; mg.lineWidth = 6; mg.lineCap = "round"; mg.beginPath(); mg.moveTo(ax, ay); mg.lineTo(bx, by); mg.stroke(); });
  mg.font = "28px system-ui"; mg.textAlign = "center"; mg.fillText("📡", router[0], router[1] + 10); mg.textAlign = "left";
  $("#legend").innerHTML = t("lg").map((l, i) => `<span><i style="background:rgb(${col([-40, -60, -70, -80, -95][i]).join(",")})"></i>${E(l)}</span>`).join("") + " · " + ORDERW.map(m => `<span><i style="background:${wallCol[m]}"></i>${E(t("walls")[m])}</span>`).join(" ");
}
let dragR = false;
const mpt = e => { const r = map.getBoundingClientRect(), s = MW / r.width; return [(e.clientX - r.left) * s, (e.clientY - r.top) * s]; };
map.addEventListener("pointerdown", e => { const [x, y] = mpt(e); if (Math.hypot(x - router[0], y - router[1]) < 30) { dragR = true; map.setPointerCapture(e.pointerId); return; }
  let best = null, bd = 12; walls.forEach(w => { const [ax, ay, bx, by] = w, ex = bx - ax, ey = by - ay, u = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey))), dd = Math.hypot(x - ax - u * ex, y - ay - u * ey); if (dd < bd) { bd = dd; best = w; } });
  if (best) { best[4] = ORDERW[(ORDERW.indexOf(best[4]) + 1) % ORDERW.length]; mapDraw(); } });
map.addEventListener("pointermove", e => { if (!dragR) return; router = mpt(e).map((v, i) => Math.max(20, Math.min(i ? MH - 20 : MW - 20, v))); mapDraw(); });
addEventListener("pointerup", () => dragR = false);
/* handshake */
let hsI = -1, hsT = null;
function hs(){ const steps = t("hs"); $("#hs").innerHTML = `<div class="end">${E(t("client"))}</div><div class="mid">${steps.map(([txt, dir], i) => `<div class="m ${i <= hsI ? "on" : ""} ${dir === 1 ? "r" : ""}">${dir === 1 ? "⬅ " : dir === -1 ? "" : "🔑 "}${txt}${dir === -1 ? " ➡" : ""}</div>`).join("")}</div><div class="end">${E(t("ap"))}</div>`; }
$("#hsNext").onclick = () => { clearInterval(hsT); hsI = hsI >= t("hs").length - 1 ? -1 : hsI + 1; hs(); };
$("#hsPlay").onclick = () => { clearInterval(hsT); hsI = -1; hs(); hsT = setInterval(() => { hsI++; hs(); if (hsI >= t("hs").length - 1) clearInterval(hsT); }, 1800); };
function sec(){ const c = t("cmp"); $("#cmp").innerHTML = `<tr>${c[0].map(h => `<th>${E(h)}</th>`).join("")}</tr>` + c.slice(1).map(r => `<tr>${r.map(v => `<td>${E(v)}</td>`).join("")}</tr>`).join(""); $("#tips").innerHTML = t("tips").map(x => `<li>${E(x)}</li>`).join(""); hs(); }
addEventListener("resize", () => { if (tab === 0) spec(); if (tab === 1) mapDraw(); });
KIT.i18n(D, () => { tabs(); bandUI(); spec(); sec(); });
