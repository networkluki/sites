const $ = s => document.querySelector(s), E = KIT.esc;
/* deterministic RNG so each case always produces the same logs */
const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = (r, a) => a[Math.floor(r() * a.length)];
const USERS = ["anna", "erik", "maja", "omar", "lisa", "jonas", "deploy", "backup"];
const PATHS = ["/", "/index.html", "/produkter", "/om-oss", "/kontakt", "/blogg/sakerhet-2026", "/static/app.js", "/static/style.css", "/img/logo.png", "/api/varukorg", "/login"];
const UA = ["Mozilla/5.0 (Windows NT 10.0) Firefox/133.0", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Safari", "Mozilla/5.0 (Macintosh) Chrome/131.0", "Mozilla/5.0 (Linux; Android 15) Chrome/131.0"];
function genCase(k){
  const r = rng(k === 0 ? 4242 : 9001), L = [], base = Date.UTC(2026, 10, 14, k ? 1 : 2, 0, 0);
  const goodIps = Array.from({ length:28 }, () => `198.51.100.${Math.floor(r() * 250) + 2}`).concat(Array.from({ length:10 }, () => `192.0.2.${Math.floor(r() * 250) + 2}`));
  const atk = k === 0 ? "203.0.113.77" : "203.0.113.150", atk2 = "203.0.113.151", victim = k === 0 ? "backup" : "lisa", file = k === 0 ? "/srv/backup/kunder_2026.sql.gz" : "/admin/export?format=csv&table=users";
  const add = (min, src, lvl, msg, ip) => L.push({ t:base + min * 6e4 + Math.floor(r() * 59000), src, lvl, msg, ip });
  for (let m = 0; m < 180; m++) { // normal traffic
    for (let i = 0; i < 3 + Math.floor(r() * 4); i++) { const ip = pick(r, goodIps), p = pick(r, PATHS); add(m, "web", "info", `${ip} "GET ${p} HTTP/1.1" ${r() < .04 ? 404 : 200} ${Math.floor(r() * 40000) + 300} "${pick(r, UA)}"`, ip); }
    if (r() < .25) { const u = pick(r, ["anna", "erik", "maja", "omar", "jonas"]), ip = pick(r, goodIps); add(m, "auth", "info", `sshd: Accepted publickey for ${u} from ${ip} port ${40000 + Math.floor(r() * 20000)}`, ip); }
    if (r() < .08) { const u = pick(r, ["anna", "erik"]), ip = pick(r, goodIps); add(m, "auth", "warn", `sshd: Failed password for ${u} from ${ip} port ${40000 + Math.floor(r() * 20000)}`, ip); }
    if (r() < .1) add(m, "sys", "info", pick(r, ["cron: backup job finished (2.1 GB)", "systemd: Started Daily apt upgrade", "kernel: eth0 link up 1000Mbps", "nginx: reloaded configuration"]), null); }
  if (k === 0) {
    for (let p = 0; p < 40; p++) add(20 + Math.floor(p / 20), "fw", "warn", `firewall: DROP IN=eth0 SRC=${atk} DST=10.0.0.5 PROTO=TCP DPT=${[21, 22, 23, 25, 80, 110, 139, 143, 443, 445, 3306, 3389, 5432, 5900, 8080, 8443][p % 16]}`, atk);
    for (let i = 0; i < 160; i++) add(35 + Math.floor(i / 8), "auth", "warn", `sshd: Failed password for ${pick(r, ["root", "admin", "backup", "test", "oracle", "ubuntu", victim])} from ${atk} port ${50000 + i}`, atk);
    add(56, "auth", "info", `sshd: Accepted password for ${victim} from ${atk} port 51234`, atk);
    add(57, "auth", "warn", `sudo: ${victim} : TTY=pts/3 ; PWD=/home/${victim} ; USER=root ; COMMAND=/bin/cat /etc/shadow`, atk);
    add(61, "sys", "warn", `audit: user=${victim} read ${file} (812 MB)`, atk);
    add(63, "fw", "warn", `firewall: ACCEPT OUT=eth0 SRC=10.0.0.5 DST=${atk} PROTO=TCP DPT=443 bytes=851443712`, atk);
    add(66, "auth", "info", `sshd: Disconnected from user ${victim} ${atk} port 51234`, atk);
  } else {
    for (let i = 0; i < 60; i++) add(40 + Math.floor(i / 10), "web", "warn", `${atk2} "GET /produkter?id=${pick(r, ["1'", "1 OR 1=1", "1' UNION SELECT username,password FROM users--", "1;DROP TABLE x", "../../etc/passwd"])} HTTP/1.1" ${r() < .7 ? 500 : 400} 312 "sqlmap/1.8"`, atk2);
    for (let i = 0; i < 90; i++) add(60 + Math.floor(i / 6), "web", "warn", `${atk} "POST /login HTTP/1.1" 401 88 "python-requests/2.32" user=${pick(r, ["anna", "erik", "maja", victim, "admin"])}`, atk);
    add(76, "web", "info", `${atk} "POST /login HTTP/1.1" 302 0 "python-requests/2.32" user=${victim}`, atk);
    add(77, "web", "info", `${atk} "GET /admin HTTP/1.1" 200 5120 "python-requests/2.32"`, atk);
    add(78, "web", "warn", `${atk} "GET ${file} HTTP/1.1" 200 9482113 "python-requests/2.32"`, atk);
    add(79, "app", "warn", `app: admin export of table users by ${victim} (24 911 rows)`, atk);
  }
  L.sort((a, b) => a.t - b.t);
  return { L, atk, victim, file, base, firstLogin:L.find(x => x.ip === atk && /Accepted password|302 0/.test(x.msg)).t, kind:k };
}
const D = {
  sv:{title:"Loggdetektiven",h:"Loggdetektiven",back:"← Alla sidor",fict:"Alla loggar, IP-adresser och namn är påhittade för övningen.",qPh:"Sök i loggarna (t.ex. Failed, 401, sqlmap) …",clr:"Rensa filter",tlA:"Tidslinje",qH:"Frågor",topH:"Toppadresser",
    cases:["Fall 1: Natten på filservern","Fall 2: Webbutiken"],brief:["Larmet gick kl 03:05: filservern skickade ovanligt mycket data ut på natten. Ta reda på vad som hände.","Kunder rapporterar konstiga mejl efter att webbutiken har ”läckt”. Gå igenom webbloggarna."],
    src:{all:"Alla källor",web:"Webb",auth:"Inloggning",fw:"Brandvägg",sys:"System",app:"Applikation"},lvl:{all:"Alla nivåer",info:"Info",warn:"Varning"},
    q:["Vilken IP-adress tillhör angriparen som tog sig in?","Vilket användarkonto blev kapat?","Vilken tid (UTC, hh:mm) loggade angriparen in första gången?","Vilken fil eller resurs fördes ut?"],qx:{0:"Vad gjorde angriparen först? (skanning, sqli, brute)",1:"Vilken attack provades först mot webben? (skanning, sqli, brute)"},
    check:"Svara",right:"✔ Rätt!",wrong:"✘ Inte riktigt – leta vidare.",score:"Löst {n}/{t}",count:"Visar {n} av {t} rader",done:"🕵️ Fallet är löst! Bra jobbat, detektiv.",ans:"Svar",
    opts:{scan:"Portskanning",sqli:"SQL-injektion",brute:"Lösenordsgissning (brute force)"}},
  en:{title:"Log detective",h:"Log detective",back:"← All sites",fict:"All logs, IP addresses and names are made up for practice.",qPh:"Search the logs (e.g. Failed, 401, sqlmap) …",clr:"Clear filters",tlA:"Timeline",qH:"Questions",topH:"Top addresses",
    cases:["Case 1: Night on the file server","Case 2: The web shop"],brief:["The alarm went off at 03:05: the file server sent unusually much data out at night. Find out what happened.","Customers report strange emails after the web shop “leaked”. Go through the web logs."],
    src:{all:"All sources",web:"Web",auth:"Login",fw:"Firewall",sys:"System",app:"Application"},lvl:{all:"All levels",info:"Info",warn:"Warning"},
    q:["Which IP address belongs to the attacker who got in?","Which user account was hijacked?","At what time (UTC, hh:mm) did the attacker first log in?","Which file or resource was taken?"],qx:{0:"What did the attacker do first? (scan, sqli, brute)",1:"Which attack was tried first against the web? (scan, sqli, brute)"},
    check:"Answer",right:"✔ Correct!",wrong:"✘ Not quite – keep looking.",score:"Solved {n}/{t}",count:"Showing {n} of {t} lines",done:"🕵️ Case solved! Well done, detective.",ans:"Answer",
    opts:{scan:"Port scan",sqli:"SQL injection",brute:"Password guessing (brute force)"}}
};
const t = (k, v) => KIT.t(k, v);
let ci = KIT.store.get("ld-case", 0), C = genCase(ci), solved = KIT.store.get("ld-solved-" + ci, {});
const hhmm = ms => new Date(ms).toISOString().slice(11, 16), ts = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
function filtered(){ const q = $("#q").value.trim().toLowerCase(), s = $("#src").value, l = $("#lvl").value; return C.L.filter(x => (s === "all" || x.src === s) && (l === "all" || x.lvl === l) && (!q || (x.msg.toLowerCase().includes(q) || x.src.includes(q)))); }
function render(){
  const F = filtered(), q = $("#q").value.trim(), re = q ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi") : null;
  $("#logs").innerHTML = F.slice(0, 1500).map(x => { let m = E(x.msg); if (x.ip) m = m.split(E(x.ip)).join(`<span class="ip" data-ip="${E(x.ip)}">${E(x.ip)}</span>`); if (re) m = m.replace(/(<[^>]+>)|([^<]+)/g, (all, tag, txt) => tag || txt.replace(re, s => `<mark>${s}</mark>`)); return `<div class="${x.lvl === "warn" ? "w" : ""}"><span class="ts">${ts(x.t)}</span> [${x.src}] ${m}</div>`; }).join("");
  $("#cnt").textContent = t("count", { n:F.length, t:C.L.length });
  // timeline: per 5 min bins, warn in orange
  const c = $("#tl"), r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); c.width = r.width * d; c.height = r.height * d; const g = c.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0);
  const bins = 36, bw = r.width / bins, cntI = Array(bins).fill(0), cntW = Array(bins).fill(0); F.forEach(x => { const b = Math.min(bins - 1, Math.floor((x.t - C.base) / 3e5)); (x.lvl === "warn" ? cntW : cntI)[b]++; }); const mx = Math.max(1, ...cntI.map((v, i) => v + cntW[i]));
  for (let i = 0; i < bins; i++) { const hi = cntI[i] / mx * (r.height - 14), hw = cntW[i] / mx * (r.height - 14); g.fillStyle = "#5ab0ff88"; g.fillRect(i * bw + 1, r.height - 12 - hi, bw - 2, hi); g.fillStyle = "#ffb35a"; g.fillRect(i * bw + 1, r.height - 12 - hi - hw, bw - 2, hw); if (i % 6 === 0) { g.fillStyle = "#8c99b3"; g.font = "10px system-ui"; g.fillText(hhmm(C.base + i * 3e5), i * bw + 2, r.height - 2); } }
  const counts = {}; F.forEach(x => { if (x.ip) counts[x.ip] = (counts[x.ip] || 0) + 1; });
  $("#top").innerHTML = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([ip, n]) => `<li data-ip="${E(ip)}">${E(ip)} <span class="muted">(${n})</span></li>`).join("");
}
function qs(){
  const QS = [[t("q")[0], "ip"], [t("q")[1], "user"], [t("q")[2], "time"], [t("q")[3], "file"], [t("qx")[ci], "first"]];
  $("#qs").innerHTML = QS.map(([q, k]) => `<div class="q"><p>${E(q)}</p><form class="row" data-k="${k}">${k === "first" ? `<select aria-label="${E(q)}">${Object.entries(t("opts")).map(([v, l]) => `<option value="${v}" ${solved[k] === v ? "selected" : ""}>${E(l)}</option>`).join("")}</select>` : `<input aria-label="${E(q)}" autocomplete="off" spellcheck="false" placeholder="${E(t("ans"))}" value="${E(solved[k] || "")}">`}<button>${E(t("check"))}</button></form><div class="res">${solved[k] ? `<span class="ok">${E(t("right"))}</span>` : ""}</div></div>`).join("") + (Object.keys(solved).length === 5 ? `<p class="ok"><b>${E(t("done"))}</b></p>` : "");
  $("#score").textContent = t("score", { n:Object.keys(solved).length, t:5 });
}
function correct(k, v){ v = v.trim().toLowerCase();
  if (k === "ip") return v === C.atk; if (k === "user") return v === C.victim; if (k === "time") return v.replace(".", ":") === hhmm(C.firstLogin);
  if (k === "file") return v.length > 4 && C.file.toLowerCase().includes(v.replace(/^https?:\/\/[^/]+/, "")); if (k === "first") return v === (C.kind === 0 ? "scan" : "sqli"); }
$("#qs").addEventListener("submit", e => { e.preventDefault(); const f = e.target, k = f.dataset.k, v = f.querySelector("input,select").value, ok = correct(k, v); if (ok) { solved[k] = v; KIT.store.set("ld-solved-" + ci, solved); qs(); } else f.nextElementSibling.innerHTML = `<span class="bad">${E(t("wrong"))}</span>`; });
document.addEventListener("click", e => { const ip = e.target.closest("[data-ip]"); if (ip) { $("#q").value = ip.dataset.ip; render(); } });
$("#tl").addEventListener("click", e => { const r = $("#tl").getBoundingClientRect(), b = Math.floor((e.clientX - r.left) / r.width * 36), from = C.base + b * 3e5, F = filtered(), idx = F.findIndex(x => x.t >= from); if (idx >= 0) { const el = $("#logs").children[idx]; if (el) el.scrollIntoView({ block:"start" }); } });
["q", "src", "lvl"].forEach(id => $("#" + id).addEventListener("input", render));
$("#clr").onclick = () => { $("#q").value = ""; $("#src").value = "all"; $("#lvl").value = "all"; render(); };
$("#cases").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; ci = +b.dataset.i; KIT.store.set("ld-case", ci); C = genCase(ci); solved = KIT.store.get("ld-solved-" + ci, {}); ui(); });
function ui(){
  $("#cases").innerHTML = t("cases").map((c, i) => `<button type="button" data-i="${i}" aria-pressed="${i === ci}">${E(c)}</button>`).join("");
  $("#caseH").textContent = t("cases")[ci]; $("#caseTxt").textContent = t("brief")[ci];
  const sv = $("#src").value || "all", lv = $("#lvl").value || "all";
  $("#src").innerHTML = Object.entries(t("src")).map(([k, v]) => `<option value="${k}">${E(v)}</option>`).join(""); $("#src").value = sv;
  $("#lvl").innerHTML = Object.entries(t("lvl")).map(([k, v]) => `<option value="${k}">${E(v)}</option>`).join(""); $("#lvl").value = lv;
  qs(); render();
}
addEventListener("resize", render);
KIT.i18n(D, ui);
