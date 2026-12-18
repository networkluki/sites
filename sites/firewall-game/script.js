const $ = s => document.querySelector(s), E = KIT.esc;
// packet templates: [proto, port, srcPool, bad, svLabel, enLabel]
const POOL = { web:["198.51.100.","192.0.2.","100.64.3."], bad:["203.0.113."], office:["10.20.30."], any:["198.51.100.","192.0.2.","100.64.3.","203.0.113."] };
const LEVELS = [
  { name:["Webbserver","Web server"], brief:["Du har en webbserver. Släpp in webbtrafik (HTTP 80, HTTPS 443) och stoppa allt annat – angripare skannar efter Telnet (23) och databaser (3306).","You run a web server. Let web traffic in (HTTP 80, HTTPS 443) and stop everything else – attackers scan for Telnet (23) and databases (3306)."],
    start:"# Skriv en regel per rad\ndefault allow", mix:[["tcp",443,"web",0,"HTTPS","HTTPS",5],["tcp",80,"web",0,"HTTP","HTTP",3],["tcp",23,"any",1,"Telnet-skanning","Telnet scan",2],["tcp",3306,"any",1,"MySQL-attack","MySQL attack",2],["tcp",445,"any",1,"SMB-mask","SMB worm",1]] },
  { name:["Blockera angriparen","Block the attacker"], brief:["Nätet 203.0.113.0/24 attackerar din webbplats med HTTPS-trafik. Stoppa allt därifrån men släpp in vanliga besökare.","The network 203.0.113.0/24 attacks your website over HTTPS. Stop everything from there but let normal visitors in."],
    start:"allow tcp port 443\nallow tcp port 80\ndefault deny", mix:[["tcp",443,"web",0,"Besökare","Visitor",6],["tcp",443,"bad",1,"Attack (HTTPS-flod)","Attack (HTTPS flood)",4],["tcp",80,"bad",1,"Attack (HTTP)","Attack (HTTP)",2],["tcp",80,"web",0,"Besökare","Visitor",2]], order:true },
  { name:["SSH bara från kontoret","SSH from the office only"], brief:["Administratörer loggar in med SSH (22) från kontorsnätet 10.20.30.0/24. Alla andra SSH-försök är lösenordsgissare. Webbtrafik ska fortfarande fungera.","Admins log in with SSH (22) from the office network 10.20.30.0/24. All other SSH attempts are password guessers. Web traffic must still work."],
    start:"allow tcp port 443\ndefault deny", mix:[["tcp",22,"office",0,"Admin-SSH","Admin SSH",3],["tcp",22,"web",1,"SSH-brute force","SSH brute force",4],["tcp",443,"web",0,"HTTPS","HTTPS",4],["tcp",3389,"any",1,"RDP-skanning","RDP scan",2]] },
  { name:["DNS-server","DNS server"], brief:["Nu kör du en DNS-server. Den tar emot frågor på UDP 53 (och TCP 53 för stora svar). Ping (ICMP) från kontoret är ok, men ICMP utifrån är en flod. Allt annat ska stoppas.","Now you run a DNS server. It receives queries on UDP 53 (and TCP 53 for big answers). Ping (ICMP) from the office is fine, but ICMP from outside is a flood. Block everything else."],
    start:"default deny", mix:[["udp",53,"web",0,"DNS-fråga","DNS query",6],["tcp",53,"web",0,"DNS (stor)","DNS (large)",1],["icmp",0,"office",0,"Ping från kontoret","Office ping",1],["icmp",0,"web",1,"ICMP-flod","ICMP flood",3],["udp",123,"any",1,"NTP-förstärkning","NTP amplification",2],["udp",161,"any",1,"SNMP-skanning","SNMP scan",1]] },
  { name:["Allt på en gång","Everything at once"], brief:["Webb (80/443) för alla, SSH bara från kontoret, DNS (UDP 53) för alla – men 203.0.113.0/24 är helt spärrat. Tänk på ordningen: första regeln som matchar vinner!","Web (80/443) for all, SSH from the office only, DNS (UDP 53) for all – but 203.0.113.0/24 is completely banned. Mind the order: the first matching rule wins!"],
    start:"default deny", mix:[["tcp",443,"web",0,"HTTPS","HTTPS",4],["tcp",80,"web",0,"HTTP","HTTP",2],["udp",53,"web",0,"DNS","DNS",2],["tcp",22,"office",0,"Admin-SSH","Admin SSH",2],["tcp",22,"web",1,"SSH-gissare","SSH guesser",2],["tcp",443,"bad",1,"Angripare (HTTPS)","Attacker (HTTPS)",3],["udp",53,"bad",1,"Angripare (DNS)","Attacker (DNS)",1],["tcp",3306,"any",1,"MySQL-attack","MySQL attack",1]], order:true }
];
const D = {
  sv:{title:"Brandväggsspelet",h:"Brandväggsspelet",back:"← Alla sidor",go:"▶ Starta trafiken",stop:"⏸ Stoppa",reset:"↺ Börja om nivån",rulesH:"Dina regler",syntaxH:"Syntax och tips",
    syntax:"<ul><li><code>allow tcp port 443</code> – släpp in TCP till port 443</li><li><code>deny udp port 1000-2000</code> – portintervall</li><li><code>allow any from 10.0.0.0/8</code> – allt från ett nät (CIDR)</li><li><code>allow tcp port 22 from 10.20.30.0/24</code> – kombinera</li><li><code>allow icmp</code> – ping</li><li><code>default deny</code> – vad som händer om ingen regel matchar</li><li><code>#</code> = kommentar</li></ul><p>Reglerna läses uppifrån och ner – <b>första regeln som matchar vinner</b>. Bästa praxis: <code>default deny</code> och tillåt bara det som behövs.</p>",
    score:"Poäng {s} · rätt {ok}/{n}",prog:"{n} av {t} paket",win:"🎉 Nivån klar! {p} % rätt.",lose:"Bara {p} % rätt – du behöver 90 %. Justera reglerna och försök igen.",
    lOk:"✔ {l} – släppt in",lBlock:"✔ {l} – stoppad",lLeak:"✘ {l} släpptes IN!",lDrop:"✘ {l} blockerades (skulle släppts in)",err:"Rad {n}: förstår inte ”{x}”",noDef:"Tips: lägg till en default-regel sist."},
  en:{title:"Firewall game",h:"Firewall game",back:"← All sites",go:"▶ Start traffic",stop:"⏸ Stop",reset:"↺ Restart level",rulesH:"Your rules",syntaxH:"Syntax and tips",
    syntax:"<ul><li><code>allow tcp port 443</code> – let TCP to port 443 in</li><li><code>deny udp port 1000-2000</code> – port range</li><li><code>allow any from 10.0.0.0/8</code> – everything from a network (CIDR)</li><li><code>allow tcp port 22 from 10.20.30.0/24</code> – combine</li><li><code>allow icmp</code> – ping</li><li><code>default deny</code> – what happens if no rule matches</li><li><code>#</code> = comment</li></ul><p>Rules are read top to bottom – <b>the first matching rule wins</b>. Best practice: <code>default deny</code> and only allow what is needed.</p>",
    score:"Score {s} · correct {ok}/{n}",prog:"{n} of {t} packets",win:"🎉 Level complete! {p}% correct.",lose:"Only {p}% correct – you need 90%. Adjust the rules and try again.",
    lOk:"✔ {l} – let in",lBlock:"✔ {l} – stopped",lLeak:"✘ {l} got IN!",lDrop:"✘ {l} was blocked (should be allowed)",err:"Line {n}: don't understand “{x}”",noDef:"Tip: add a default rule last."}
};
const t = (k, v) => KIT.t(k, v), Li = () => KIT.lang === "en" ? 1 : 0;
let lv = 0, packets = [], queue = [], running = false, stats = { ok:0, n:0, s:0 }, done = KIT.store.get("fw-done", []), TOTAL = 40;
const ip2n = s => s.split(".").reduce((a, x) => (a * 256 + +x) >>> 0, 0);
function parseRules(txt){
  const rules = [], errs = []; let def = null;
  txt.split("\n").forEach((raw, i) => { const line = raw.replace(/#.*/, "").trim().toLowerCase(); if (!line) return;
    let m = line.match(/^default\s+(allow|deny)$/); if (m) { def = m[1]; return; }
    m = line.match(/^(allow|deny)(?:\s+(tcp|udp|icmp|any))?(?:\s+port\s+(\d{1,5})(?:\s*-\s*(\d{1,5}))?)?(?:\s+from\s+(\d{1,3}(?:\.\d{1,3}){3})(?:\/(\d{1,2}))?)?$/);
    if (!m) { errs.push(t("err", { n:i + 1, x:raw.trim() })); return; }
    const bits = m[6] != null ? +m[6] : 32; rules.push({ act:m[1], proto:m[2] || "any", p1:m[3] ? +m[3] : null, p2:m[4] ? +m[4] : m[3] ? +m[3] : null, net:m[5] ? ip2n(m[5]) : null, mask:bits === 0 ? 0 : (0xFFFFFFFF << (32 - bits)) >>> 0, line:i + 1 }); });
  return { rules, def:def || "allow", errs, hasDef:def != null };
}
function decide(R, p){ for (const r of R.rules) { if (r.proto !== "any" && r.proto !== p.proto) continue; if (r.p1 != null && (p.proto === "icmp" || p.port < r.p1 || p.port > r.p2)) continue; if (r.net != null && ((ip2n(p.src) & r.mask) >>> 0) !== ((r.net & r.mask) >>> 0)) continue; return [r.act, r.line]; } return [R.def, 0]; }
function gen(){
  const L = LEVELS[lv], bag = []; L.mix.forEach(m => { for (let i = 0; i < m[6]; i++) bag.push(m); });
  queue = Array.from({ length:TOTAL }, () => { const m = bag[Math.floor(Math.random() * bag.length)], pool = POOL[m[2]], src = pool[Math.floor(Math.random() * pool.length)] + (2 + Math.floor(Math.random() * 250)); return { proto:m[0], port:m[1], src, bad:m[3], label:[m[4], m[5]] }; });
}
function ui(){
  $("#levels").innerHTML = LEVELS.map((l, i) => `<button type="button" data-i="${i}" aria-pressed="${i === lv}" class="${done.includes(i) ? "done" : ""}">${i + 1}. ${E(l.name[Li()])}</button>`).join("");
  $("#brief").textContent = LEVELS[lv].brief[Li()];
  $("#score").textContent = t("score", stats);
  $("#go").textContent = running ? t("stop") : t("go");
  $("#quick").innerHTML = ["allow tcp port 443", "allow tcp port 80", "allow udp port 53", "deny any from 203.0.113.0/24", "allow tcp port 22 from 10.20.30.0/24", "allow icmp from 10.20.30.0/24", "default deny"].map(r => `<button type="button">${r}</button>`).join("");
}
function loadLevel(i){ lv = i; running = false; packets = []; stats = { ok:0, n:0, s:0 }; $("#rules").value = KIT.store.get("fw-rules-" + i, LEVELS[i].start); $("#log").innerHTML = ""; $("#result").textContent = ""; gen(); check(); ui(); }
function check(){ const R = parseRules($("#rules").value); $("#errs").innerHTML = R.errs.map(E).join("<br>") + (!R.hasDef && !R.errs.length ? `<span class="muted">${E(t("noDef"))}</span>` : ""); KIT.store.set("fw-rules-" + lv, $("#rules").value); return R; }
$("#rules").addEventListener("input", check);
$("#quick").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const ta = $("#rules"), lines = ta.value.split("\n"), di = lines.findIndex(l => /^\s*default/.test(l)); const r = b.textContent; if (r.startsWith("default")) lines.push(r); else if (di >= 0) lines.splice(di, 0, r); else lines.push(r); ta.value = lines.join("\n"); check(); });
$("#levels").addEventListener("click", e => { const b = e.target.closest("button"); if (b) loadLevel(+b.dataset.i); });
$("#reset").onclick = () => loadLevel(lv);
$("#go").onclick = () => { if (!queue.length && !packets.length) { gen(); stats = { ok:0, n:0, s:0 }; $("#log").innerHTML = ""; $("#result").textContent = ""; } running = !running; ui(); };
/* canvas */
const cv = $("#cv"), g = cv.getContext("2d"), W = 760, H = 300, FW = 470;
let spawnT = 0, last = 0;
function log(cls, txt){ const li = document.createElement("li"); li.className = cls; li.textContent = txt; $("#log").prepend(li); }
function frame(ts){
  const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
  if (running) { spawnT -= dt; if (spawnT <= 0 && queue.length) { const p = queue.shift(); p.x = -40; p.y = 40 + Math.random() * (H - 80); p.v = 150 + Math.random() * 60; p.state = "fly"; packets.push(p); spawnT = .55; } }
  g.clearRect(0, 0, W, H);
  g.fillStyle = "#0f1a2e"; g.fillRect(FW - 8, 0, 16, H); for (let y = 0; y < H; y += 20) { g.fillStyle = (y / 20) % 2 ? "#ff7a5533" : "#ff7a5566"; g.fillRect(FW - 8, y, 16, 18); }
  g.fillStyle = "#c9d4ea"; g.font = "bold 13px system-ui"; g.fillText("🔥 firewall", FW - 34, 16); g.fillText("🌍 Internet", 8, 16);
  g.fillStyle = "#162136"; g.fillRect(W - 90, H / 2 - 50, 70, 100); g.fillStyle = "#c9d4ea"; g.fillText("🖥️", W - 67, H / 2 + 6); g.font = "11px system-ui"; g.fillText("server", W - 75, H / 2 + 34);
  const R = parseRules($("#rules").value);
  packets.forEach(p => {
    if (running || p.state !== "fly") p.x += p.v * dt * (p.state === "drop" ? -.4 : 1);
    if (p.state === "fly" && p.x >= FW - 30) { const [act, line] = decide(R, p); const lab = p.label[Li()] + ` (${p.proto}${p.proto !== "icmp" ? ":" + p.port : ""} ${p.src})`; stats.n++;
      if (act === "allow") { p.state = "pass"; if (p.bad) { stats.s -= 2; log("b", t("lLeak", { l:lab })); } else { stats.ok++; stats.s += 1; log("g", t("lOk", { l:lab })); } }
      else { p.state = "drop"; p.fade = 1; if (p.bad) { stats.ok++; stats.s += 1; log("g", t("lBlock", { l:lab })); } else { stats.s -= 1; log("w", t("lDrop", { l:lab })); } }
      if (line) p.rule = "#" + line; ui(); }
    if (p.state === "drop") p.fade -= dt * 1.2;
    const col = p.bad ? "#ff5b6b" : "#46e0a0", txt = p.proto === "icmp" ? "icmp" : `${p.proto}:${p.port}`;
    g.globalAlpha = p.state === "drop" ? Math.max(0, p.fade) : 1; g.fillStyle = "#0b1220"; g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.roundRect(p.x - 32, p.y - 11, 64, 22, 6); g.fill(); g.stroke();
    g.fillStyle = col; g.font = "11px ui-monospace,monospace"; g.textAlign = "center"; g.fillText(txt, p.x, p.y + 4); g.textAlign = "left";
    if (p.state === "drop") { g.fillStyle = "#ff5b6b"; g.font = "bold 16px system-ui"; g.fillText("✋", FW - 52, p.y + 5); }
    g.globalAlpha = 1;
  });
  packets = packets.filter(p => p.x < W - 60 && !(p.state === "drop" && p.fade <= 0));
  $("#prog").textContent = t("prog", { n:stats.n, t:TOTAL });
  if (running && !queue.length && !packets.length) { running = false; const pct = Math.round(stats.ok / Math.max(1, stats.n) * 100);
    if (pct >= 90) { if (!done.includes(lv)) { done.push(lv); KIT.store.set("fw-done", done); } $("#result").innerHTML = `<span class="ok">${E(t("win", { p:pct }))}</span>`; } else $("#result").innerHTML = `<span class="bad">${E(t("lose", { p:pct }))}</span>`; ui(); }
  requestAnimationFrame(frame);
}
KIT.i18n(D, () => ui());
loadLevel(Math.min(done.length, LEVELS.length - 1));
requestAnimationFrame(frame);
