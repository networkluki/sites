const $ = s => document.querySelector(s), E = KIT.esc;
const TYPES = { A:1, AAAA:28, CNAME:5, MX:15, TXT:16, NS:2, SOA:6, CAA:257, SRV:33, PTR:12 };
const D = {
  sv:{nameA: "Domännamn", typeA: "Posttyp", title:"DNS-utforskaren",h:"DNS-utforskaren",back:"← Alla sidor",animH:"Hur en DNS-uppslagning går till",play:"▶ Spela upp",step:"Nästa steg",cached:"Finns redan i cachen",liveH:"Gör en riktig uppslagning",lookup:"Slå upp",all:"Alla typer",doh:"Frågan skickas krypterat via DNS-over-HTTPS till Cloudflare (1.1.1.1), med Google som reserv.",typesH:"Vanliga posttyper",
    nodes:["Din dator","Resolver (ISP / 1.1.1.1)","Rotserver (.)","TLD-server (.{tld})","Auktoritativ server"],sub:["webbläsare + OS-cache","rekursiv","13 rotnamn","toppdomän","{dom}"],
    s:["Du skriver {name} i webbläsaren. Webbläsaren och operativsystemet kollar först sin egen cache.","Inget svar i cachen – frågan skickas till din resolver (från internetleverantören eller t.ex. 1.1.1.1).","Resolvern frågar en rotserver: ”Vem ansvarar för .{tld}?”","Rotservern svarar med adressen till .{tld}-servrarna. Resolvern frågar en av dem.","TLD-servern svarar: ”{dom} hanteras av de här namnservrarna.” Resolvern frågar den auktoritativa servern.","Den auktoritativa servern svarar med IP-adressen. Resolvern sparar svaret (TTL) och skickar det till dig.","Webbläsaren kan nu ansluta till IP-adressen. Hela kedjan tar ofta 20–120 ms – med cache under 1 ms."],
    sc:["Du skriver {name}. Svaret finns redan i cachen (inom TTL-tiden) …","… så webbläsaren får IP-adressen direkt utan att fråga någon server. Det tar under en millisekund."],
    name:"Namn",type:"Typ",ttl:"TTL",data:"Data",took:"{type} för {name} · {ms} ms · status {st}",none:"Inga poster av typen {type}.",err:"Kunde inte slå upp: {e}",nx:"Domänen finns inte (NXDOMAIN).",invalid:"Skriv ett giltigt domännamn.",
    st:{0:"OK",2:"SERVFAIL",3:"NXDOMAIN",5:"REFUSED"},
    td:{A:"IPv4-adress, t.ex. 140.82.112.4",AAAA:"IPv6-adress",CNAME:"Alias – pekar på ett annat namn",MX:"E-postserver för domänen, med prioritet",TXT:"Fri text – används för SPF, DKIM, verifiering m.m.",NS:"Vilka namnservrar som ansvarar för domänen",SOA:"Start of authority – zonens huvudinformation",CAA:"Vilka certifikatutfärdare som får utfärda TLS-certifikat",SRV:"Tjänstpost: värd och port för en tjänst",PTR:"Omvänd uppslagning: IP → namn"}},
  en:{nameA: "Domain name", typeA: "Record type", title:"DNS explorer",h:"DNS explorer",back:"← All sites",animH:"How a DNS lookup works",play:"▶ Play",step:"Next step",cached:"Already in cache",liveH:"Do a real lookup",lookup:"Look up",all:"All types",doh:"The query is sent encrypted via DNS-over-HTTPS to Cloudflare (1.1.1.1), with Google as fallback.",typesH:"Common record types",
    nodes:["Your computer","Resolver (ISP / 1.1.1.1)","Root server (.)","TLD server (.{tld})","Authoritative server"],sub:["browser + OS cache","recursive","13 root names","top-level domain","{dom}"],
    s:["You type {name} in the browser. The browser and operating system first check their own cache.","No answer cached – the query goes to your resolver (from your ISP or e.g. 1.1.1.1).","The resolver asks a root server: “Who is responsible for .{tld}?”","The root server answers with the .{tld} servers. The resolver asks one of them.","The TLD server answers: “{dom} is handled by these name servers.” The resolver asks the authoritative server.","The authoritative server answers with the IP address. The resolver stores the answer (TTL) and sends it to you.","The browser can now connect to the IP address. The whole chain often takes 20–120 ms – under 1 ms with cache."],
    sc:["You type {name}. The answer is already cached (within its TTL) …","… so the browser gets the IP address immediately without asking any server. It takes under a millisecond."],
    name:"Name",type:"Type",ttl:"TTL",data:"Data",took:"{type} for {name} · {ms} ms · status {st}",none:"No {type} records.",err:"Lookup failed: {e}",nx:"The domain does not exist (NXDOMAIN).",invalid:"Enter a valid domain name.",
    st:{0:"OK",2:"SERVFAIL",3:"NXDOMAIN",5:"REFUSED"},
    td:{A:"IPv4 address, e.g. 140.82.112.4",AAAA:"IPv6 address",CNAME:"Alias – points to another name",MX:"Mail server for the domain, with priority",TXT:"Free text – used for SPF, DKIM, verification etc.",NS:"Which name servers are responsible for the domain",SOA:"Start of authority – the zone's main info",CAA:"Which certificate authorities may issue TLS certificates",SRV:"Service record: host and port for a service",PTR:"Reverse lookup: IP → name"}}
};
const t = (k, v) => KIT.t(k, v);
const POS = [[90,150],[290,150],[540,45],[540,150],[540,255]];
// each step: active nodes + active edge [from,to]
const FLOW = [[[0],null],[[0,1],[0,1]],[[1,2],[1,2]],[[1,3],[1,3]],[[1,4],[1,4]],[[1,0],[1,0]],[[0],null]];
const FLOWC = [[[0],null],[[0],null]];
let step = -1, timer = null;
function parts(){ const n = $("#aname").value.trim().toLowerCase().replace(/\.$/, "") || "www.example.se"; const p = n.split("."); return { name:n, tld:p[p.length - 1], dom:p.slice(-2).join(".") }; }
function drawAnim(){
  const v = parts(), flow = $("#cached").checked ? FLOWC : FLOW, cur = flow[step] || [[], null];
  const edges = [[0,1],[1,2],[1,3],[1,4]];
  let s = edges.map(([a, b]) => { const on = cur[1] && cur[1].includes(a) && cur[1].includes(b); const [x1, y1] = POS[a], [x2, y2] = POS[b]; return `<path class="${on ? "on" : ""}" d="M${x1 + 80} ${y1} C ${(x1 + x2) / 2 + 40} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2 - 80} ${y2}"/>`; }).join("");
  s += POS.map(([x, y], i) => `<g class="nd ${cur[0].includes(i) ? "on" : ""}"><rect x="${x - 80}" y="${y - 30}" width="160" height="60" rx="10"/><text x="${x}" y="${y - 4}">${E(t("nodes")[i].replace("{tld}", v.tld))}</text><text class="s" x="${x}" y="${y + 15}">${E(t("sub")[i].replace("{dom}", v.dom))}</text></g>`).join("");
  if (cur[1]) { const [a, b] = cur[1], [x1, y1] = POS[a], [x2, y2] = POS[b]; const sx = x1 + (x2 > x1 ? 80 : -80), ex = x2 + (x2 > x1 ? -80 : 80); s += `<circle r="7" fill="#ffb35a"><animateMotion dur="1s" repeatCount="indefinite" path="M${sx} ${y1} C ${(sx + ex) / 2} ${y1}, ${(sx + ex) / 2} ${y2}, ${ex} ${y2}"/></circle>`; }
  $("#svg").innerHTML = s;
  const txt = $("#cached").checked ? t("sc") : t("s");
  $("#steps").innerHTML = txt.map((x, i) => `<li class="${i === step ? "on" : i < step ? "done" : ""}">${E(x.replace(/\{name\}/g, v.name).replace(/\{tld\}/g, v.tld).replace(/\{dom\}/g, v.dom))}</li>`).join("");
}
function next(){ const n = ($("#cached").checked ? FLOWC : FLOW).length; step = (step + 1) % n; drawAnim(); return step === n - 1; }
$("#next").addEventListener("click", () => { clearInterval(timer); timer = null; next(); });
$("#play").addEventListener("click", () => { clearInterval(timer); step = -1; next(); timer = setInterval(() => { if (next()) { clearInterval(timer); timer = null; } }, 1900); });
$("#cached").addEventListener("change", () => { step = -1; drawAnim(); });
$("#aname").addEventListener("input", drawAnim);

async function query(name, type){
  const urls = [`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`];
  let last;
  for (const u of urls) { try { const r = await fetch(u, { headers:{ accept:"application/dns-json" } }); if (r.ok) return await r.json(); last = new Error("HTTP " + r.status); } catch (e) { last = e; } }
  throw last;
}
const okName = n => /^(?=.{1,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9])?\.)*[a-z0-9-]{1,63}\.?$/i.test(n) || /^[\d.:a-f]+$/i.test(n);
function revName(n){ if (/^\d+\.\d+\.\d+\.\d+$/.test(n)) return n.split(".").reverse().join(".") + ".in-addr.arpa"; return n; }
async function lookup(types){
  let name = $("#name").value.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!okName(name)) { $("#meta").textContent = t("invalid"); $("#res").innerHTML = ""; return; }
  $("#meta").textContent = "…"; $("#res").innerHTML = "";
  const rows = [], metas = [];
  await Promise.all(types.map(async ty => {
    const q = ty === "PTR" ? revName(name) : name, t0 = performance.now();
    try { const j = await query(q, ty), ms = Math.round(performance.now() - t0);
      metas.push(t("took", { type:ty, name:q, ms, st:t("st")[j.Status] || j.Status }));
      (j.Answer || []).forEach(a => rows.push({ ty:Object.keys(TYPES).find(k => TYPES[k] === a.type) || a.type, ...a }));
      if (j.Status === 3 && types.length === 1) metas.push(t("nx"));
      else if (!(j.Answer || []).length && types.length === 1) metas.push(t("none", { type:ty }));
    } catch (e) { metas.push(t("err", { e:e.message })); }
  }));
  const order = Object.keys(TYPES); rows.sort((a, b) => order.indexOf(a.ty) - order.indexOf(b.ty));
  $("#meta").textContent = types.length === 1 ? metas.join(" · ") : metas.filter(m => /NXDOMAIN|fail|kunde/i.test(m)).join(" · ");
  if (rows.length) $("#res").innerHTML = `<div class="tw"><table class="tbl"><thead><tr><th>${E(t("type"))}</th><th>${E(t("name"))}</th><th>${E(t("ttl"))}</th><th>${E(t("data"))}</th></tr></thead><tbody>${rows.map(r => `<tr><td><span class="tag">${E(r.ty)}</span></td><td>${E(r.name)}</td><td>${r.TTL}s</td><td class="d">${E(r.data)}</td></tr>`).join("")}</tbody></table></div>`;
}
$("#type").innerHTML = Object.keys(TYPES).map(k => `<option>${k}</option>`).join("");
$("#f").addEventListener("submit", e => { e.preventDefault(); lookup([$("#type").value]); });
$("#all").addEventListener("click", () => lookup(["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SOA", "CAA"]));
KIT.i18n(D, () => { drawAnim(); $("#types").innerHTML = Object.entries(t("td")).map(([k, v]) => `<dt>${k}</dt><dd>${E(v)}</dd>`).join(""); });
lookup(["A"]);
