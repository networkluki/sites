const $ = s => document.querySelector(s), E = KIT.esc;
const CAT = { am:"#ff8a80", aem:"#ffcc80", tm:"#ffe082", pm:"#c5e1a5", met:"#80cbc4", nm:"#81d4fa", hal:"#b39ddb", ng:"#f48fb1", lan:"#bcaaa4", act:"#ce93d8" };
const STATE = { s:"#b0bec5", l:"#4fc3f7", g:"#fff176" };
const D = {
  sv:{title:"Periodiska systemet",h:"Periodiska systemet",back:"← Alla sidor",qPh:"Sök namn, symbol eller nummer …",colorBy:"Färga efter",
    modes:{cat:"Kategori",state:"Aggregationstillstånd (20 °C)",mass:"Atommassa",block:"Block (s, p, d, f)"},
    cats:{am:"Alkalimetaller",aem:"Alkaliska jordartsmetaller",tm:"Övergångsmetaller",pm:"Övriga metaller",met:"Halvmetaller",nm:"Icke-metaller",hal:"Halogener",ng:"Ädelgaser",lan:"Lantanoider",act:"Aktinoider"},
    states:{s:"Fast",l:"Flytande",g:"Gas"},z:"Atomnummer",mass:"Atommassa",cat:"Kategori",state:"Tillstånd",period:"Period",group:"Grupp",config:"Elektronkonfiguration",shells:"Elektroner per skal",val:"Valenselektroner",prot:"Protoner / neutroner (vanligaste)",radio:"Radioaktivt (inga stabila isotoper)",block:"Block",pick:"Klicka på ett grundämne."},
  en:{title:"Periodic table",h:"Periodic table",back:"← All sites",qPh:"Search name, symbol or number …",colorBy:"Colour by",
    modes:{cat:"Category",state:"State (20 °C)",mass:"Atomic mass",block:"Block (s, p, d, f)"},
    cats:{am:"Alkali metals",aem:"Alkaline earth metals",tm:"Transition metals",pm:"Post-transition metals",met:"Metalloids",nm:"Non-metals",hal:"Halogens",ng:"Noble gases",lan:"Lanthanides",act:"Actinides"},
    states:{s:"Solid",l:"Liquid",g:"Gas"},z:"Atomic number",mass:"Atomic mass",cat:"Category",state:"State",period:"Period",group:"Group",config:"Electron configuration",shells:"Electrons per shell",val:"Valence electrons",prot:"Protons / neutrons (most common)",radio:"Radioactive (no stable isotopes)",block:"Block",pick:"Click an element."}
};
const t = (k, v) => KIT.t(k, v), L = () => KIT.lang === "en" ? 2 : 1;
const EL = window.ELEMENTS.map((e, i) => ({ z:i + 1, s:e[0], sv:e[1], en:e[2], m:e[3], c:e[4], st:e[5] }));
/* grid position */
function pos(z){
  const P = [[1, 2], [3, 10], [11, 18], [19, 36], [37, 54], [55, 86], [87, 118]];
  const p = P.findIndex(([a, b]) => z >= a && z <= b) + 1, i = z - P[p - 1][0];
  if (p === 1) return [p, z === 1 ? 1 : 18];
  if (p <= 3) return [p, i < 2 ? i + 1 : i + 11];
  if (p <= 5) return [p, i + 1];
  if (i < 2) return [p, i + 1];
  if (i < 17) return [p + 3, i + 1, true]; // f-block row (La–Lu / Ac–Lr), columns 3–17
  return [p, i - 14 + 1];
}
/* electron configuration by Aufbau with common exceptions */
const ORB = ["1s", "2s", "2p", "3s", "3p", "4s", "3d", "4p", "5s", "4d", "5p", "6s", "4f", "5d", "6p", "7s", "5f", "6d", "7p"], CAP = { s:2, p:6, d:10, f:14 };
const EXC = { 24:[["4s", -1], ["3d", 1]], 29:[["4s", -1], ["3d", 1]], 41:[["5s", -1], ["4d", 1]], 42:[["5s", -1], ["4d", 1]], 44:[["5s", -1], ["4d", 1]], 45:[["5s", -1], ["4d", 1]], 46:[["5s", -2], ["4d", 2]], 47:[["5s", -1], ["4d", 1]], 78:[["6s", -1], ["5d", 1]], 79:[["6s", -1], ["5d", 1]], 57:[["4f", -1], ["5d", 1]], 64:[["4f", -1], ["5d", 1]], 89:[["5f", -1], ["6d", 1]], 90:[["5f", -2], ["6d", 2]], 58:[["4f", -1], ["5d", 1]], 91:[["5f", -1], ["6d", 1]], 92:[["5f", -1], ["6d", 1]], 93:[["5f", -1], ["6d", 1]], 96:[["5f", -1], ["6d", 1]] };
function config(z){ let n = z; const c = {}; for (const o of ORB) { if (!n) break; const k = Math.min(n, CAP[o[1]]); c[o] = k; n -= k; } (EXC[z] || []).forEach(([o, d]) => c[o] = (c[o] || 0) + d); Object.keys(c).forEach(o => { if (!c[o]) delete c[o]; }); return c; }
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹", sup = n => String(n).split("").map(d => SUP[d]).join("");
const cfgStr = c => Object.entries(c).sort((a, b) => a[0][0] - b[0][0] || "spdf".indexOf(a[0][1]) - "spdf".indexOf(b[0][1])).map(([o, n]) => o + sup(n)).join(" ");
const shells = c => { const s = []; for (const [o, n] of Object.entries(c)) s[+o[0] - 1] = (s[+o[0] - 1] || 0) + n; return s.map(x => x || 0); };
const blockOf = z => { if ((z >= 57 && z <= 71) || (z >= 89 && z <= 103)) return "f"; if (z <= 2) return "s"; let n = z, last = "1s"; for (const o of ORB) { if (!n) break; n -= Math.min(n, CAP[o[1]]); last = o; } return last[1]; };
let mode = "cat", hidden = new Set(), sel = null;
function colour(e){
  if (mode === "state") return STATE[e.st]; if (mode === "block") return { s:"#ff8a80", p:"#81d4fa", d:"#ffe082", f:"#ce93d8" }[blockOf(e.z)];
  if (mode === "mass") { const v = Math.log(e.m) / Math.log(300); return `hsl(${200 - v * 200},80%,${70 - v * 15}%)`; } return CAT[e.c]; }
function grid(){
  const q = $("#q").value.trim().toLowerCase();
  let h = EL.map(e => { const [r, c] = pos(e.z), nm = e[KIT.lang], match = (!q || e.s.toLowerCase() === q || nm.toLowerCase().includes(q) || e[KIT.lang === "sv" ? "en" : "sv"].toLowerCase().includes(q) || String(e.z) === q) && !hidden.has(mode === "cat" ? e.c : mode === "state" ? e.st : "");
    return `<button type="button" class="el ${match ? "" : "dim"} ${sel === e.z ? "sel" : ""}" data-z="${e.z}" style="grid-row:${r};grid-column:${c};background:${colour(e)}" aria-label="${e.z} ${E(nm)}"><span class="z">${e.z}</span><span class="s">${e.s}</span><span class="n">${E(nm)}</span></button>`; }).join("");
  h += `<div class="gap" style="grid-row:6;grid-column:3">57–71</div><div class="gap" style="grid-row:7;grid-column:3">89–103</div>`;
  $("#pt").innerHTML = h;
  $("#legend").innerHTML = mode === "cat" ? Object.entries(t("cats")).map(([k, v]) => `<span data-k="${k}" class="${hidden.has(k) ? "off" : ""}"><i style="background:${CAT[k]}"></i>${E(v)}</span>`).join("") : mode === "state" ? Object.entries(t("states")).map(([k, v]) => `<span data-k="${k}" class="${hidden.has(k) ? "off" : ""}"><i style="background:${STATE[k]}"></i>${E(v)}</span>`).join("") : mode === "block" ? ["s", "p", "d", "f"].map((b, i) => `<span><i style="background:${["#ff8a80", "#81d4fa", "#ffe082", "#ce93d8"][i]}"></i>${b}</span>`).join("") : `<span><i style="background:hsl(200,80%,70%)"></i>1 u</span><span><i style="background:hsl(0,80%,55%)"></i>300 u</span>`;
}
let atomT = 0, atomRaf = null;
function detail(){
  const el = $("#detail"); if (!sel) { el.innerHTML = `<p class="muted">${E(t("pick"))}</p>`; return; }
  const e = EL[sel - 1], [r, c, f] = pos(e.z), cf = config(e.z), sh = shells(cf), period = f ? r - 3 : r, nm = e[KIT.lang], radio = e.z === 43 || e.z === 61 || e.z >= 84;
  const neut = Math.round(e.m) - e.z, group = f ? "–" : c, last = sh[sh.length - 1];
  el.innerHTML = `<div class="big" style="background:${colour(e)}"><span class="z">${e.z}</span><span class="s">${e.s}</span><span>${E(nm)}</span></div>
    <dl class="kv"><dt>${E(t("mass"))}</dt><dd>${e.m} u</dd><dt>${E(t("cat"))}</dt><dd>${E(t("cats")[e.c])}</dd><dt>${E(t("state"))}</dt><dd>${E(t("states")[e.st])}</dd><dt>${E(t("period"))} / ${E(t("group"))}</dt><dd>${period} / ${group}</dd><dt>${E(t("block"))}</dt><dd>${blockOf(e.z)}</dd>
    <dt>${E(t("config"))}</dt><dd>${cfgStr(cf)}</dd><dt>${E(t("shells"))}</dt><dd>${sh.join(", ")}</dd><dt>${E(t("val"))}</dt><dd>${e.c === "tm" || e.c === "lan" || e.c === "act" ? "–" : last}</dd><dt>${E(t("prot"))}</dt><dd>${e.z} / ${neut}</dd>${radio ? `<dt>☢️</dt><dd>${E(t("radio"))}</dd>` : ""}</dl>
    <canvas id="atom" width="440" height="440" aria-hidden="true"></canvas>`;
  cancelAnimationFrame(atomRaf); const g = $("#atom").getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0);
  const loop = () => { atomT += .01; g.clearRect(0, 0, 220, 220); const cx = 110, cy = 110, R0 = 22, step = Math.min(14, 80 / sh.length);
    g.fillStyle = "#ff8a80"; g.beginPath(); g.arc(cx, cy, Math.min(18, 6 + Math.cbrt(e.z) * 2.2), 0, 7); g.fill(); g.fillStyle = "#0b1220"; g.font = "bold 11px system-ui"; g.textAlign = "center"; g.fillText(e.s, cx, cy + 4);
    sh.forEach((n, i) => { const r = R0 + (i + 1) * step; g.strokeStyle = "#ffffff30"; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); for (let k = 0; k < n; k++) { const a = atomT * (1.6 / (i + 1)) + k / n * Math.PI * 2; g.fillStyle = "#5ab0ff"; g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.6, 0, 7); g.fill(); } });
    atomRaf = requestAnimationFrame(loop); };
  loop();
}
$("#pt").addEventListener("click", e => { const b = e.target.closest(".el"); if (!b) return; sel = +b.dataset.z; KIT.store.set("pt-sel", sel); grid(); detail(); });
$("#pt").addEventListener("keydown", e => { if (!sel || !["ArrowLeft", "ArrowRight"].includes(e.key)) return; sel = Math.max(1, Math.min(118, sel + (e.key === "ArrowRight" ? 1 : -1))); grid(); detail(); document.querySelector(`.el[data-z="${sel}"]`).focus(); });
$("#legend").addEventListener("click", e => { const s = e.target.closest("[data-k]"); if (!s) return; const k = s.dataset.k; hidden.has(k) ? hidden.delete(k) : hidden.add(k); grid(); });
$("#q").addEventListener("input", () => { grid(); const q = $("#q").value.trim().toLowerCase(); const m = EL.find(e => e.s.toLowerCase() === q || String(e.z) === q || e[KIT.lang].toLowerCase() === q); if (m) { sel = m.z; detail(); } });
$("#mode").onchange = () => { mode = $("#mode").value; hidden.clear(); grid(); detail(); };
sel = KIT.store.get("pt-sel", 6);
KIT.i18n(D, () => { $("#mode").innerHTML = Object.entries(t("modes")).map(([k, v]) => `<option value="${k}" ${k === mode ? "selected" : ""}>${E(v)}</option>`).join(""); grid(); detail(); });
