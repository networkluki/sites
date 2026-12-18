const $ = s => document.querySelector(s), E = KIT.esc;
const D = {
  sv:{title:"Subnätstränaren",h:"Subnätstränaren",back:"← Alla sidor",check:"Svara",skip:"Hoppa över",hintB:"Ledtråd",answer:"Ditt svar",calcH:"Subnätskalkylator",cheatH:"Fusklapp",
    lv:["Lätt","Medel","Svår"],score:"Poäng {s} · svit {st} · rekord {b}",
    q:{net:"Vilken är <b>nätverksadressen</b> för {ip}?",bc:"Vilken är <b>broadcastadressen</b> för {ip}?",mask:"Vilken <b>nätmask</b> motsvarar /{c}?",hosts:"Hur många <b>användbara värdar</b> finns i ett /{c}-nät?",first:"Vilken är den <b>första användbara</b> adressen i {ip}?",last:"Vilken är den <b>sista användbara</b> adressen i {ip}?",cidr:"Vilket <b>prefix</b> (/n) motsvarar nätmasken {m}?",wild:"Vilken <b>wildcard-mask</b> har /{c}?",same:"Ligger {a} och {b} i <b>samma</b> /{c}-nät? (ja/nej)",need:"Du behöver plats för {n} värdar. Vilket är det <b>minsta prefixet</b> (/n)?"},
    ok:"Rätt! ✔",wrong:"Fel – rätt svar är {a}",skipped:"Rätt svar: {a}",
    hint:{net:"Sätt alla värdbitar (efter /{c}) till 0.",bc:"Sätt alla värdbitar (efter /{c}) till 1.",mask:"Skriv {c} ettor följt av nollor, i grupper om 8 bitar.",hosts:"2^(32−{c}) − 2 (nätverks- och broadcastadressen räknas bort).",first:"Nätverksadressen + 1.",last:"Broadcastadressen − 1.",cidr:"Räkna antalet ettor i masken.",wild:"255.255.255.255 minus nätmasken.",same:"Jämför nätverksadresserna för båda.",need:"Hitta minsta värdbitar h där 2^h − 2 ≥ antalet värdar. Prefix = 32 − h."},
    yes:"ja",no:"nej",netL:"Nätverk",bcL:"Broadcast",maskL:"Nätmask",wildL:"Wildcard",firstL:"Första värd",lastL:"Sista värd",hostsL:"Användbara värdar",classL:"Typ",binL:"Binärt",priv:"Privat (RFC 1918)",pub:"Publik",loop:"Loopback",link:"Link-local",cgn:"CGNAT (RFC 6598)",multi:"Multicast",invalidIp:"Skriv t.ex. 10.0.0.5/22",
    pfx:"Prefix",addrs:"Adresser",usable:"Värdar"},
  en:{title:"Subnet trainer",h:"Subnet trainer",back:"← All sites",check:"Answer",skip:"Skip",hintB:"Hint",answer:"Your answer",calcH:"Subnet calculator",cheatH:"Cheat sheet",
    lv:["Easy","Medium","Hard"],score:"Score {s} · streak {st} · best {b}",
    q:{net:"What is the <b>network address</b> of {ip}?",bc:"What is the <b>broadcast address</b> of {ip}?",mask:"Which <b>subnet mask</b> is /{c}?",hosts:"How many <b>usable hosts</b> are in a /{c} network?",first:"What is the <b>first usable</b> address in {ip}?",last:"What is the <b>last usable</b> address in {ip}?",cidr:"Which <b>prefix</b> (/n) is the mask {m}?",wild:"What is the <b>wildcard mask</b> of /{c}?",same:"Are {a} and {b} in the <b>same</b> /{c} network? (yes/no)",need:"You need room for {n} hosts. What is the <b>smallest prefix</b> (/n)?"},
    ok:"Correct! ✔",wrong:"Wrong – the answer is {a}",skipped:"Answer: {a}",
    hint:{net:"Set all host bits (after /{c}) to 0.",bc:"Set all host bits (after /{c}) to 1.",mask:"Write {c} ones followed by zeros, in groups of 8 bits.",hosts:"2^(32−{c}) − 2 (network and broadcast addresses are excluded).",first:"Network address + 1.",last:"Broadcast address − 1.",cidr:"Count the ones in the mask.",wild:"255.255.255.255 minus the mask.",same:"Compare the network addresses of both.",need:"Find the smallest host bits h where 2^h − 2 ≥ hosts. Prefix = 32 − h."},
    yes:"yes",no:"no",netL:"Network",bcL:"Broadcast",maskL:"Subnet mask",wildL:"Wildcard",firstL:"First host",lastL:"Last host",hostsL:"Usable hosts",classL:"Type",binL:"Binary",priv:"Private (RFC 1918)",pub:"Public",loop:"Loopback",link:"Link-local",cgn:"CGNAT (RFC 6598)",multi:"Multicast",invalidIp:"Enter e.g. 10.0.0.5/22",
    pfx:"Prefix",addrs:"Addresses",usable:"Hosts"}
};
const t = (k, v) => KIT.t(k, v);
const ip2s = n => [24, 16, 8, 0].map(s => (n >>> s) & 255).join(".");
const s2ip = s => { const p = s.trim().split("."); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => (a * 256 + +x) >>> 0, 0); };
const maskOf = c => c === 0 ? 0 : (0xFFFFFFFF << (32 - c)) >>> 0;
function info(ip, c){
  const m = maskOf(c), net = (ip & m) >>> 0, bc = (net | ~m) >>> 0;
  const hosts = c >= 31 ? (c === 31 ? 2 : 1) : 2 ** (32 - c) - 2;
  return { net, bc, m, w:(~m) >>> 0, first:c >= 31 ? net : net + 1, last:c >= 31 ? bc : bc - 1, hosts };
}
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
let level = KIT.store.get("st-level", 0), score = 0, streak = 0, best = KIT.store.get("st-best", 0), cur = null, answered = false;
function randIp(){ const f = [() => [10, R(0, 255)], () => [172, R(16, 31)], () => [192, 168], () => [R(1, 223), R(0, 255)]][R(0, 3)](); return s2ip([...f, R(0, 255), R(0, 255)].join(".")); }
function newQ(){
  const kinds = [["net", "bc", "mask", "hosts", "first", "last"], ["net", "bc", "mask", "hosts", "first", "last", "cidr", "same"], ["net", "bc", "hosts", "first", "last", "cidr", "wild", "same", "need"]][level];
  const kind = kinds[R(0, kinds.length - 1)];
  const c = level === 0 ? [8, 16, 24][R(0, 2)] : level === 1 ? R(17, 30) : R(9, 30);
  const ip = randIp(), i = info(ip, c), ipc = `<code>${ip2s(ip)}/${c}</code>`;
  let q, a;
  switch (kind) {
    case "net": q = { ip:ipc }; a = ip2s(i.net); break;
    case "bc": q = { ip:ipc }; a = ip2s(i.bc); break;
    case "first": q = { ip:ipc }; a = ip2s(i.first); break;
    case "last": q = { ip:ipc }; a = ip2s(i.last); break;
    case "mask": q = { c }; a = ip2s(i.m); break;
    case "wild": q = { c }; a = ip2s(i.w); break;
    case "hosts": q = { c }; a = String(i.hosts); break;
    case "cidr": q = { m:`<code>${ip2s(i.m)}</code>` }; a = "/" + c; break;
    case "same": { const same = Math.random() < .5, other = same ? (i.net + R(0, 2 ** (32 - c) - 1)) >>> 0 : (ip + (2 ** (32 - c)) * (Math.random() < .5 ? 1 : -1)) >>> 0; q = { a:`<code>${ip2s(ip)}</code>`, b:`<code>${ip2s(other)}</code>`, c }; a = same ? "yes" : "no"; break; }
    case "need": { const n = R(3, 4000); const h = Math.ceil(Math.log2(n + 2)); q = { n }; a = "/" + (32 - h); break; }
  }
  cur = { kind, q, a, ip, c }; answered = false; render(); $("#fb").innerHTML = ""; $("#ans").value = ""; $("#ans").focus({ preventScroll:true });
}
function render(){
  $("#levels").innerHTML = t("lv").map((l, i) => `<button type="button" data-i="${i}" aria-pressed="${i === level}">${E(l)}</button>`).join("");
  $("#score").textContent = t("score", { s:score, st:streak, b:best });
  if (cur) $("#q").innerHTML = t("q")[cur.kind].replace(/\{(\w+)\}/g, (_, k) => cur.q[k] ?? "");
}
const showA = a => a === "yes" ? t("yes") : a === "no" ? t("no") : a;
function binView(){
  if (!cur || !["net", "bc", "first", "last", "same"].includes(cur.kind)) return "";
  const b = n => n.toString(2).padStart(32, "0"), c = cur.c, col = s => `<span class="n">${s.slice(0, c).replace(/(.{8})(?=.)/g, "$1.")}</span><span class="h">${s.slice(c)}</span>`;
  const i = info(cur.ip, c);
  return `<div class="bin">IP     ${col(b(cur.ip))}\nmask   ${col(b(i.m))}\nnet    ${col(b(i.net))}  ${ip2s(i.net)}\nbcast  ${col(b(i.bc))}  ${ip2s(i.bc)}</div>`;
}
function check(e){
  e.preventDefault(); if (!cur) return;
  if (answered) { newQ(); return; }
  let v = $("#ans").value.trim().toLowerCase().replace(/\s+/g, "");
  if (cur.kind === "same") v = /^(j|ja|y|yes)$/.test(v) ? "yes" : /^(n|nej|no)$/.test(v) ? "no" : v;
  if (cur.kind === "cidr" || cur.kind === "need") v = "/" + v.replace(/^\//, "");
  const ok = v === cur.a.toLowerCase();
  answered = true;
  if (ok) { score += 10 + level * 5 + streak; streak++; } else streak = 0;
  if (score > best) { best = score; KIT.store.set("st-best", best); }
  $("#fb").innerHTML = `<p class="${ok ? "ok" : "bad"}"><b>${E(ok ? t("ok") : t("wrong", { a:showA(cur.a) }))}</b></p>${binView()}`;
  render();
}
$("#f").addEventListener("submit", check);
$("#skip").addEventListener("click", () => { if (!answered) { streak = 0; $("#fb").innerHTML = `<p class="muted">${E(t("skipped", { a:showA(cur.a) }))}</p>${binView()}`; answered = true; render(); } else newQ(); });
$("#hint").addEventListener("click", () => { if (cur && !answered) $("#fb").innerHTML = `<p class="muted">💡 ${E(t("hint")[cur.kind].replace("{c}", cur.c))}</p>`; });
$("#levels").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; level = +b.dataset.i; KIT.store.set("st-level", level); newQ(); });

function typeOf(ip){
  const a = ip >>> 24, b = (ip >>> 16) & 255;
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return t("priv");
  if (a === 127) return t("loop"); if (a === 169 && b === 254) return t("link"); if (a === 100 && b >= 64 && b <= 127) return t("cgn"); if (a >= 224 && a <= 239) return t("multi");
  return t("pub");
}
function calc(){
  const m = $("#cip").value.trim().match(/^([\d.]+)\s*(?:\/\s*(\d{1,2}))?$/), ip = m && s2ip(m[1]), c = m ? +(m[2] ?? 24) : NaN;
  if (ip == null || !(c >= 0 && c <= 32)) { $("#calc").innerHTML = `<p class="muted">${E(t("invalidIp"))}</p>`; return; }
  const i = info(ip, c), b = n => n.toString(2).padStart(32, "0").replace(/(.{8})(?=.)/g, "$1.");
  const rows = [[t("netL"), `${ip2s(i.net)}/${c}`], [t("maskL"), ip2s(i.m)], [t("wildL"), ip2s(i.w)], [t("firstL"), ip2s(i.first)], [t("lastL"), ip2s(i.last)], [t("bcL"), ip2s(i.bc)], [t("hostsL"), i.hosts.toLocaleString(KIT.lang)], [t("classL"), typeOf(ip)], [t("binL") + " IP", b(ip)], [t("binL") + " mask", b(i.m)]];
  $("#calc").innerHTML = `<dl class="kv">${rows.map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join("")}</dl>`;
}
$("#cip").addEventListener("input", calc);
function cheat(){
  let r = `<tr><th>${E(t("pfx"))}</th><th>${E(t("maskL"))}</th><th>${E(t("addrs"))}</th><th>${E(t("usable"))}</th></tr>`;
  for (let c = 8; c <= 32; c++) { const i = info(0, c); r += `<tr><td>/${c}</td><td>${ip2s(i.m)}</td><td>${(2 ** (32 - c)).toLocaleString(KIT.lang)}</td><td>${i.hosts.toLocaleString(KIT.lang)}</td></tr>`; }
  $("#cheat").innerHTML = r;
}
KIT.i18n(D, () => { render(); calc(); cheat(); });
newQ();
