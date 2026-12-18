const $ = s => document.querySelector(s), E = KIT.esc;
const D = {
  sv:{title:"Raketuppskjutningar",h:"Raketuppskjutningar",back:"← Alla sidor",loading:"Hämtar uppskjutningar …",search:"Sök raket, uppdrag, plats …",showPast:"Visa senaste genomförda",src:"Data: The Space Devs – Launch Library 2 (gratis-API, uppdateras högst var 30:e minut). Tider visas i din lokala tid.",
    next:"Nästa uppskjutning",d:"dagar",hr:"tim",m:"min",s:"sek",allProv:"Alla bolag/organisationer",cached:"Sparad data från {t}",err:"Kunde inte hämta data (API:t tillåter bara ett visst antal anrop per timme). Försök igen senare.",none:"Inga träffar.",
    watch:"▶ Webbsändning",info:"Mer info",map:"Karta",launched:"Uppskjuten för {x}",in:"om {x}",window:"Fönster {a}–{b}",prob:"{p} % chans för bra väder",
    stat:{Go:"Klar för start",TBD:"Datum ej bekräftat",TBC:"Ska bekräftas",Success:"Lyckad",Failure:"Misslyckad","Partial Failure":"Delvis misslyckad","In Flight":"I luften",Hold:"Paus"}},
  en:{title:"Rocket launches",h:"Rocket launches",back:"← All sites",loading:"Loading launches …",search:"Search rocket, mission, place …",showPast:"Show recent launches",src:"Data: The Space Devs – Launch Library 2 (free API, refreshed at most every 30 minutes). Times are shown in your local time.",
    next:"Next launch",d:"days",hr:"hrs",m:"min",s:"sec",allProv:"All providers",cached:"Saved data from {t}",err:"Could not load data (the API only allows a limited number of calls per hour). Try again later.",none:"No matches.",
    watch:"▶ Webcast",info:"More info",map:"Map",launched:"Launched {x} ago",in:"in {x}",window:"Window {a}–{b}",prob:"{p}% chance of good weather",
    stat:{Go:"Go for launch",TBD:"Date not confirmed",TBC:"To be confirmed",Success:"Success",Failure:"Failure","Partial Failure":"Partial failure","In Flight":"In flight",Hold:"Hold"}}
};
const t = (k, v) => KIT.t(k, v);
let up = [], past = [], cachedAt = 0;
const HOSTS = ["https://ll.thespacedevs.com/2.2.0", "https://lldev.thespacedevs.com/2.2.0"];
async function get(path){ let err; for (const h of HOSTS) { try { const r = await fetch(h + path); if (r.ok) return (await r.json()).results; err = new Error(r.status); } catch (e) { err = e; } } throw err; }
const slim = l => ({ id:l.id, name:l.name, net:l.net, ws:l.window_start, we:l.window_end, st:l.status && l.status.abbrev, prov:l.launch_service_provider && l.launch_service_provider.name, rocket:l.rocket && l.rocket.configuration && l.rocket.configuration.full_name, mission:l.mission && l.mission.name, desc:l.mission && l.mission.description, orbit:l.mission && l.mission.orbit && l.mission.orbit.abbrev, pad:l.pad && l.pad.name, loc:l.pad && l.pad.location && l.pad.location.name, map:l.pad && l.pad.map_url, img:l.image, prob:l.probability, vid:(l.vidURLs || l.vid_urls || []).map(v => v.url || v)[0], url:l.infoURLs && l.infoURLs[0] });
async function load(force){
  const c = KIT.store.get("sl-cache", null);
  if (c && !force && Date.now() - c.at < 30 * 6e4) { ({ up, past } = c); cachedAt = c.at; render(); return; }
  try {
    const [a, b] = await Promise.all([get("/launch/upcoming/?limit=30&hide_recent_previous=true"), get("/launch/previous/?limit=10")]);
    up = a.map(slim); past = b.map(slim); cachedAt = Date.now(); KIT.store.set("sl-cache", { up, past, at:cachedAt });
  } catch (e) { if (c) { ({ up, past } = c); cachedAt = c.at; } else { $("#hero").innerHTML = `<p class="bad">${E(t("err"))}</p>`; return; } }
  render();
}
function dur(ms){ ms = Math.abs(ms); const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60; return d ? `${d} ${t("d")} ${h} ${t("hr")}` : h ? `${h} ${t("hr")} ${m} ${t("m")}` : `${m} ${t("m")}`; }
const stCls = s => ({ Go:"go", TBD:"tbd", TBC:"tbd", Success:"ok", Failure:"fail", "Partial Failure":"fail" }[s] || "");
const when = d => new Date(d).toLocaleString(KIT.lang, { weekday:"short", day:"numeric", month:"short", hour:"2-digit", minute:"2-digit" });
function render(){
  const provs = [...new Set(up.concat(past).map(l => l.prov).filter(Boolean))].sort();
  const pv = $("#prov").value; $("#prov").innerHTML = `<option value="">${E(t("allProv"))}</option>` + provs.map(p => `<option>${E(p)}</option>`).join(""); $("#prov").value = provs.includes(pv) ? pv : "";
  $("#status").textContent = cachedAt ? t("cached", { t:new Date(cachedAt).toLocaleTimeString(KIT.lang, { hour:"2-digit", minute:"2-digit" }) }) : "";
  const next = up.find(l => new Date(l.net) > Date.now() - 36e5) || up[0];
  if (next) $("#hero").innerHTML = `${next.img ? `<img src="${E(next.img)}" alt="" loading="lazy">` : "<div></div>"}<div><div class="lbl">${E(t("next"))}</div><h1>${E(next.name)}</h1><div class="m muted">${E(next.prov || "")} · ${E(next.loc || "")}</div><div class="cd" id="cd"></div><div>${E(when(next.net))} <span class="st ${stCls(next.st)}">${E(t("stat")[next.st] || next.st || "")}</span></div>${next.vid ? `<p><a href="${E(next.vid)}" target="_blank" rel="noopener">${E(t("watch"))}</a></p>` : ""}</div>`;
  heroNet = next ? new Date(next.net) : null; tick();
  const q = $("#q").value.trim().toLowerCase(), p = $("#prov").value;
  const list = ($("#past").checked ? [...past].reverse().concat(up) : up).filter(l => (!p || l.prov === p) && (!q || [l.name, l.prov, l.rocket, l.loc, l.mission, l.orbit].join(" ").toLowerCase().includes(q)));
  $("#grid").innerHTML = list.length ? list.map(card).join("") : `<p class="muted">${E(t("none"))}</p>`;
}
function card(l){
  const ms = new Date(l.net) - Date.now();
  return `<article class="card l">${l.img ? `<img src="${E(l.img)}" alt="" loading="lazy">` : ""}<div class="b"><span><span class="st ${stCls(l.st)}">${E(t("stat")[l.st] || l.st || "")}</span>${l.orbit ? ` <span class="tag">${E(l.orbit)}</span>` : ""}</span><h2>${E(l.name)}</h2><div class="m">${E(l.prov || "")}${l.loc ? " · " + E(l.loc) : ""}</div><div class="tm" data-net="${E(l.net)}">${E(when(l.net))} · ${E(ms > 0 ? t("in", { x:dur(ms) }) : t("launched", { x:dur(ms) }))}</div>${l.prob != null && l.prob >= 0 ? `<div class="m">${E(t("prob", { p:l.prob }))}</div>` : ""}${l.desc ? `<p class="desc">${E(l.desc)}</p>` : ""}<div class="links">${l.vid ? `<a href="${E(l.vid)}" target="_blank" rel="noopener">${E(t("watch"))}</a>` : ""}${l.map ? `<a href="${E(l.map)}" target="_blank" rel="noopener">${E(t("map"))}</a>` : ""}</div></div></article>`;
}
let heroNet = null;
function tick(){
  const el = $("#cd"); if (!el || !heroNet) return;
  let ms = heroNet - Date.now(); const sign = ms < 0 ? "T+" : "T−"; ms = Math.abs(ms);
  const parts = [[Math.floor(ms / 864e5), "d"], [Math.floor(ms / 36e5) % 24, "hr"], [Math.floor(ms / 6e4) % 60, "m"], [Math.floor(ms / 1e3) % 60, "s"]];
  el.innerHTML = `<div><b>${sign}</b><span>&nbsp;</span></div>` + parts.map(([n, k]) => `<div><b>${String(n).padStart(2, "0")}</b><span>${E(t(k))}</span></div>`).join("");
}
setInterval(tick, 1000);
setInterval(() => document.querySelectorAll(".tm[data-net]").forEach(el => { const ms = new Date(el.dataset.net) - Date.now(); el.textContent = `${when(el.dataset.net)} · ${ms > 0 ? t("in", { x:dur(ms) }) : t("launched", { x:dur(ms) })}`; }), 30000);
$("#q").addEventListener("input", render); $("#prov").addEventListener("change", render); $("#past").addEventListener("change", render);
KIT.i18n(D, () => { if (up.length) render(); });
load();
