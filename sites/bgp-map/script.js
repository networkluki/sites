/* Internetkartan: who owns an IP/domain/AS, its neighbours and the AS paths seen from RIPE RIS. Data: RIPEstat. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const RIPE = "https://stat.ripe.net/data/";
const D = {
  sv: { title: "Internetkartan", h: "Internetkartan", back: "← Alla sidor", h1: "Vem äger den här delen av internet?",
    lead: "Internet består av drygt 75 000 nätverk (autonoma system, AS) som berättar för varandra vilka adresser de når med protokollet BGP. Sök på en IP-adress, en domän, ett AS-nummer eller ett företag.",
    qL: "Sök", qP: "t.ex. svt.se, 8.8.8.8, AS1653 eller spotify", go: "Visa", pathsH: "Vägar genom internet",
    pathsLead: "Så ser andra nätverk vägen hit, enligt RIPE:s mätpunkter (RIS) runt om i världen. Varje ruta är ett nätverk. Vägen läses från vänster (mätpunkten) till höger (målet).",
    rrcL: "Mätpunkt", graphA: "Graf över AS-vägar", upH: "Uppströms (leverantörer och partner)", downH: "Nedströms (kunder)", pfxH: "Annonserade adressblock",
    howH: "Så fungerar det", how1: "Varje nätverk har ett AS-nummer och annonserar sina adressblock (prefix) till grannarna. Grannarna skickar annonseringen vidare och lägger till sitt eget nummer. Därför visar AS-vägen hela kedjan av nätverk som trafiken passerar.",
    how2: "Källa: RIPEstat (RIPE NCC). Domäner slås upp med DNS-over-HTTPS via Cloudflare. Sökningarna går direkt från din webbläsare.",
    looking: "Slår upp {q} …", resolving: "Slår upp {q} i DNS …", noDns: "Hittade ingen adress för {q}.", notRouted: "{q} annonseras inte på internet (privat eller oanvänd adress?).",
    pick: "Välj en träff:", noHit: "Inga träffar för ”{q}”.", err: "Något gick fel: {e}", done: "Klart.",
    fAsn: "AS-nummer", fHolder: "Ägare", fCountry: "Registrerat i", fPrefix: "Adressblock", fIp: "IP-adress", fNb: "Grannar", fAnn: "Annonseras", yes: "ja", no: "nej",
    nbNone: "Inga kända.", hops: "{n} nätverk", pathCount: "{n} olika vägar", origin: "mål", peers: "syns i {n} vägar",
    pfxInfo: "{v4} IPv4-block ({a} adresser) och {v6} IPv6-block. De första visas.", country: { EU: "Europa (RIPE)" } },
  en: { title: "Internet map", h: "Internet map", back: "← All sites", h1: "Who owns this part of the internet?",
    lead: "The internet is made of more than 75,000 networks (autonomous systems, AS) that tell each other which addresses they can reach, using the BGP protocol. Search for an IP address, a domain, an AS number or a company.",
    qL: "Search", qP: "e.g. bbc.co.uk, 8.8.8.8, AS1653 or spotify", go: "Show", pathsH: "Paths through the internet",
    pathsLead: "How other networks see the way here, according to RIPE's collectors (RIS) around the world. Each box is a network. Read the path from left (the collector) to right (the target).",
    rrcL: "Collector", graphA: "Graph of AS paths", upH: "Upstream (providers and peers)", downH: "Downstream (customers)", pfxH: "Announced address blocks",
    howH: "How it works", how1: "Every network has an AS number and announces its address blocks (prefixes) to its neighbours. They pass the announcement on and add their own number. That is why the AS path shows the whole chain of networks the traffic passes through.",
    how2: "Source: RIPEstat (RIPE NCC). Domains are resolved with DNS-over-HTTPS via Cloudflare. Requests go straight from your browser.",
    looking: "Looking up {q} …", resolving: "Resolving {q} in DNS …", noDns: "Found no address for {q}.", notRouted: "{q} is not announced on the internet (private or unused address?).",
    pick: "Pick a match:", noHit: "No matches for “{q}”.", err: "Something went wrong: {e}", done: "Done.",
    fAsn: "AS number", fHolder: "Holder", fCountry: "Registered in", fPrefix: "Address block", fIp: "IP address", fNb: "Neighbours", fAnn: "Announced", yes: "yes", no: "no",
    nbNone: "None known.", hops: "{n} networks", pathCount: "{n} different paths", origin: "target", peers: "seen in {n} paths",
    pfxInfo: "{v4} IPv4 blocks ({a} addresses) and {v6} IPv6 blocks. The first ones are shown.", country: { EU: "Europe (RIPE)" } }
};
const EX = ["svt.se", "8.8.8.8", "AS1653", "spotify", "AS13335", "2a00:1450:4001::1"];

const cache = new Map();
function getJSON(url, ms = 20000, headers = {}) {
  if (cache.has(url)) return cache.get(url);
  const p = (async () => {
    const c = new AbortController(), tm = setTimeout(() => c.abort(), ms);
    try { const r = await fetch(url, { signal: c.signal, referrerPolicy: "no-referrer", headers }); if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); }
    finally { clearTimeout(tm); }
  })();
  cache.set(url, p); p.catch(() => cache.delete(url));
  return p;
}
const ripe = (call, res, extra = "", ms = 25000) => getJSON(`${RIPE}${call}/data.json?resource=${encodeURIComponent(res)}${extra}&sourceapp=nqu97-bgp-map`, ms).then(d => d.data);
const names = new Map();
async function asName(asn) {
  if (!names.has(asn)) names.set(asn, ripe("as-overview", "AS" + asn).then(d => d.holder || "").catch(() => ""));
  return names.get(asn);
}
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); })); }
const status = (k, v) => { $("#status").textContent = k ? t(k, v) : ""; };
const isIp = q => /^\d{1,3}(\.\d{1,3}){3}$/.test(q) || (/^[0-9a-f:]+$/i.test(q) && q.includes(":"));
const nf = n => new Intl.NumberFormat(KIT.lang === "sv" ? "sv-SE" : "en-GB").format(n);

let run = 0, current = null;
async function search(q) {
  q = q.trim(); if (!q) return;
  const my = ++run;
  $("#sugg").hidden = true;
  history.replaceState(null, "", "#q=" + encodeURIComponent(q));
  try {
    let m;
    if ((m = q.match(/^as\s*(\d+)$/i)) || /^\d{1,10}$/.test(q)) return show(my, { asn: m ? m[1] : q, label: q });
    if (isIp(q)) return byIp(my, q, q);
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+\.?$/i.test(q)) {
      status("resolving", { q });
      let ip = null;
      for (const type of ["A", "AAAA"]) {
        const d = await getJSON(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(q)}&type=${type}`, 10000, { Accept: "application/dns-json" }).catch(() => null);
        const a = d && (d.Answer || []).find(x => x.type === (type === "A" ? 1 : 28));
        if (a) { ip = a.data; break; }
      }
      if (my !== run) return;
      if (!ip) return status("noDns", { q });
      return byIp(my, ip, q);
    }
    status("looking", { q });
    const d = await ripe("searchcomplete", q);
    if (my !== run) return;
    const items = [];
    for (const c of d.categories || []) for (const s of (c.suggestions || []).slice(0, 6)) if (/^(ASNs|Domains|IPv4|IPv6|Prefixes)/i.test(c.category)) items.push([c.category, s.value, s.description || s.label]);
    if (!items.length) return status("noHit", { q });
    status("pick");
    $("#sugg").innerHTML = items.slice(0, 14).map(([c, v, d2]) => `<li><button type="button" data-q="${E(v)}"><b>${E(v)}</b> <small>${E(c)} · ${E(String(d2).slice(0, 70))}</small></button></li>`).join("");
    $("#sugg").hidden = false;
  } catch (e) { if (my === run) status("err", { e: e.message }); }
}
async function byIp(my, ip, label) {
  status("looking", { q: ip });
  const d = await ripe("network-info", ip);
  if (my !== run) return;
  if (!d.asns || !d.asns.length) return status("notRouted", { q: ip });
  show(my, { asn: d.asns[0], prefix: d.prefix, ip, label });
}

async function show(my, s) {
  status("looking", { q: "AS" + s.asn });
  const ov = await ripe("as-overview", "AS" + s.asn);
  if (my !== run) return;
  names.set(String(s.asn), Promise.resolve(ov.holder || ""));
  current = { ...s, ov };
  $("#out").hidden = false;
  $("#asTitle").textContent = `AS${s.asn} – ${ov.holder || "?"}`;
  const rows = [["fAsn", "AS" + s.asn], ["fHolder", ov.holder || "—"], ["fCountry", "…"], ["fAnn", ov.announced ? t("yes") : t("no")]];
  if (s.ip) rows.push(["fIp", s.ip]); if (s.prefix) rows.push(["fPrefix", s.prefix]);
  rows.push(["fNb", "…"]);
  $("#facts").innerHTML = rows.map(([k, v]) => `<dt>${E(t(k))}</dt><dd data-k="${k}">${E(v)}</dd>`).join("");
  ["#up", "#down", "#paths"].forEach(x => { $(x).innerHTML = `<li class="muted">…</li>`; });
  $("#graph").innerHTML = ""; $("#pfx").innerHTML = ""; $("#pfxInfo").textContent = "…"; $("#rrc").innerHTML = "";
  const setFact = (k, v) => { const el = $(`#facts dd[data-k="${k}"]`); if (el) el.textContent = v; };

  const country = ripe("rir-stats-country", "AS" + s.asn).then(c => {
    const loc = c && c.located_resources && c.located_resources[0] && c.located_resources[0].location;
    if (my === run) setFact("fCountry", loc ? (t("country")[loc] || (() => { try { return new Intl.DisplayNames([KIT.lang], { type: "region" }).of(loc); } catch (e) { return loc; } })()) : "—");
  });
  const neigh = ripe("asn-neighbours", "AS" + s.asn).then(async nb => {
    if (my !== run) return;
    setFact("fNb", nf(nb.neighbour_counts.unique));
    const fill = async (sel, type) => {
      const n = nb.neighbours.filter(x => x.type === type).sort((a, b) => b.power - a.power).slice(0, 12);
      $(sel).innerHTML = n.length ? n.map(x => `<li data-asn="${x.asn}"><button type="button" class="linkish" data-q="AS${x.asn}">AS${x.asn}</button> <span class="nm"></span> <small class="muted">${E(t("peers", { n: nf(x.v4_peers + x.v6_peers) }))}</small></li>`).join("") : `<li class="muted">${E(t("nbNone"))}</li>`;
      await pool(n, 6, async x => { const name = await asName(String(x.asn)); const li = $(`${sel} li[data-asn="${x.asn}"] .nm`); if (li && my === run) li.textContent = name; });
    };
    await Promise.all([fill("#up", "left"), fill("#down", "right")]);
  });
  const prefixes = ripe("announced-prefixes", "AS" + s.asn, "", 45000).then(pfx => {
    if (my !== run) return [];
    const list = (pfx && pfx.prefixes || []).map(p => p.prefix), v4 = list.filter(p => !p.includes(":")), v6 = list.filter(p => p.includes(":"));
    const addrs = v4.reduce((a, p) => a + 2 ** (32 - +p.split("/")[1]), 0);
    $("#pfxInfo").textContent = t("pfxInfo", { v4: nf(v4.length), a: nf(addrs), v6: nf(v6.length) });
    $("#pfx").innerHTML = list.slice(0, 60).map(p => `<button type="button" class="tag" data-q="${E(p.split("/")[0])}">${E(p)}</button>`).join("");
    return list;
  });
  const paths = (async () => {
    const target = s.prefix || (await prefixes.catch(() => []))[0];
    if (!target) { $("#paths").innerHTML = ""; return; }
    const lg = await ripe("looking-glass", target, "", 45000);
    if (my !== run) return;
    current.lg = lg;
    const rrcs = (lg && lg.rrcs || []).filter(r => r.peers && r.peers.length);
    const def = rrcs.findIndex(r => /Stockholm|Sweden/i.test(r.location));
    $("#rrc").innerHTML = rrcs.map((r, i) => `<option value="${i}">${E(r.rrc)} – ${E(r.location)} (${r.peers.length})</option>`).join("");
    $("#rrc").value = String(def >= 0 ? def : 0);
    await drawPaths();
  })();
  const res = await Promise.allSettled([country, neigh, prefixes, paths]);
  if (my !== run) return;
  const bad = res.find(r => r.status === "rejected");
  bad ? status("err", { e: bad.reason.message }) : status("done");
}

async function drawPaths() {
  const lg = current && current.lg; if (!lg) return;
  const rrcs = lg.rrcs.filter(r => r.peers && r.peers.length), r = rrcs[+$("#rrc").value || 0];
  if (!r) return;
  const seen = new Set(), paths = [];
  for (const p of r.peers) {
    const hops = p.as_path.split(" ").filter((x, i, a) => x && a[i - 1] !== x && /^\d+$/.test(x));
    const key = hops.join(" ");
    if (!seen.has(key)) { seen.add(key); paths.push(hops); }
  }
  paths.sort((a, b) => a.length - b.length);
  const shown = paths.slice(0, 8), origin = String(current.asn);
  $("#paths").innerHTML = shown.map(p => `<li>${p.map(a => `<button type="button" class="hop${a === origin ? " o" : ""}" data-q="AS${a}">AS${a}</button>`).join(" → ")} <small class="muted">${E(t("hops", { n: p.length }))}</small></li>`).join("") + (paths.length > 8 ? `<li class="muted small">${E(t("pathCount", { n: paths.length }))}</li>` : "");
  // layered graph: column = distance from the origin
  const col = new Map();
  for (const p of shown) p.forEach((a, i) => { const d = p.length - 1 - i; col.set(a, Math.max(col.get(a) ?? 0, d)); });
  const maxC = Math.max(0, ...col.values()), cols = Array.from({ length: maxC + 1 }, () => []);
  for (const [a, c] of col) cols[maxC - c].push(a);
  const W = 156, H = 54, padX = 16, padY = 34, rowsMax = Math.max(...cols.map(c => c.length), 1);
  const pos = new Map();
  cols.forEach((c, ci) => c.forEach((a, ri) => pos.set(a, [padX + (ci + 1) * W, padY + (ri + (rowsMax - c.length) / 2) * H])));
  const svgW = padX * 2 + (cols.length + 1) * W, svgH = padY + rowsMax * H + 10, edges = new Set();
  for (const p of shown) for (let i = 0; i < p.length - 1; i++) if (p[i] !== p[i + 1]) edges.add(p[i] + ">" + p[i + 1]);
  const collector = [padX, padY + (rowsMax - 1) / 2 * H];
  const firsts = new Set(shown.map(p => p[0]));
  const curve = (a, b) => { const [x1, y1] = a, [x2, y2] = b, mx = (x1 + x2) / 2 + 60; return `M${x1 + 120} ${y1 + 18}C${mx} ${y1 + 18} ${mx - 60} ${y2 + 18} ${x2} ${y2 + 18}`; };
  let svg = `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 10 5 0 10z" class="ahp"/></marker></defs>`;
  for (const f of firsts) svg += `<path class="e" d="${curve(collector, pos.get(f))}" marker-end="url(#ah)"/>`;
  for (const e of edges) { const [a, b] = e.split(">"); if (pos.has(a) && pos.has(b)) svg += `<path class="e" d="${curve(pos.get(a), pos.get(b))}" marker-end="url(#ah)"/>`; }
  svg += `<g class="n c"><rect x="${collector[0]}" y="${collector[1]}" width="120" height="36" rx="9"/><text x="${collector[0] + 60}" y="${collector[1] + 15}">${E(r.rrc)}</text><text x="${collector[0] + 60}" y="${collector[1] + 29}" class="s">${E(r.location.split(",")[0])}</text></g>`;
  for (const [a, [x, y]] of pos) svg += `<g class="n${a === origin ? " o" : ""}" data-q="AS${a}" tabindex="0" role="button"><rect x="${x}" y="${y}" width="120" height="36" rx="9"/><text x="${x + 60}" y="${y + 15}">AS${a}</text><text x="${x + 60}" y="${y + 29}" class="s" data-asn="${a}"></text></g>`;
  const g = $("#graph"); g.setAttribute("viewBox", `0 0 ${svgW} ${svgH}`); g.style.width = svgW + "px"; g.innerHTML = svg;
  await pool([...pos.keys()], 6, async a => { const n = await asName(a); const el = g.querySelector(`text[data-asn="${a}"]`); if (el) el.textContent = n.length > 18 ? n.slice(0, 17) + "…" : n; });
}

$("#f").addEventListener("submit", e => { e.preventDefault(); search($("#q").value); });
document.addEventListener("click", e => { const b = e.target.closest("[data-q]"); if (b) { $("#q").value = b.dataset.q; search(b.dataset.q); window.scrollTo({ top: 0, behavior: "smooth" }); } });
$("#graph").addEventListener("keydown", e => { const b = e.target.closest("[data-q]"); if (b && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); $("#q").value = b.dataset.q; search(b.dataset.q); } });
$("#rrc").addEventListener("change", drawPaths);
KIT.i18n(D, () => {
  $("#ex").innerHTML = EX.map(x => `<button type="button" class="chip" data-q="${E(x)}">${E(x)}</button>`).join("");
  if (current && $("#q").value) search($("#q").value); // redraw labels in the new language (data is cached)
});
const h = decodeURIComponent((location.hash.match(/q=([^&]+)/) || [])[1] || "");
if (h) { $("#q").value = h; search(h); }
