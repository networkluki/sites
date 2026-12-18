"use strict";
const $ = s => document.querySelector(s), t = KIT.t, esc = KIT.esc;
const T = {
 sv:{title:"Gissa landet",back:"← Alla sidor",h:"Gissa landet",mode:"Läge",lvl:"Nivå",start:"Ny omgång",m_flag:"Flagga → land",m_cap:"Land → huvudstad",m_rev:"Huvudstad → land",l_eu:"Lätt – Europa",l_mid:"Medel – hela världen (kända)",l_all:"Svår – alla länder",
  q:"Fråga {n}/{m}",score:"Poäng {n}",streak:"Svit 🔥 {n}",best:"Rekord {n}",askFlag:"Vilket land har den här flaggan?",askCap:"Vad heter huvudstaden?",askRev:"Huvudstad i vilket land?",right:"Rätt! 🎉",wrong:"Fel – rätt svar: {a}",done:"Klart!",of:"av {m} rätt",again:"Spela igen",newBest:"Nytt rekord! 🏆"},
 en:{title:"Guess the Country",back:"← All sites",h:"Guess the Country",mode:"Mode",lvl:"Level",start:"New round",m_flag:"Flag → country",m_cap:"Country → capital",m_rev:"Capital → country",l_eu:"Easy – Europe",l_mid:"Medium – world (well known)",l_all:"Hard – every country",
  q:"Question {n}/{m}",score:"Score {n}",streak:"Streak 🔥 {n}",best:"Best {n}",askFlag:"Which country has this flag?",askCap:"What is the capital?",askRev:"Capital of which country?",right:"Correct! 🎉",wrong:"Wrong – the answer was: {a}",done:"Done!",of:"of {m} correct",again:"Play again",newBest:"New record! 🏆"}};
/* code, capital sv, capital en, continent, well-known */
const C = `SE|Stockholm|Stockholm|EU|1;NO|Oslo|Oslo|EU|1;DK|Köpenhamn|Copenhagen|EU|1;FI|Helsingfors|Helsinki|EU|1;IS|Reykjavík|Reykjavík|EU|1;EE|Tallinn|Tallinn|EU|1;LV|Riga|Riga|EU|1;LT|Vilnius|Vilnius|EU|1;DE|Berlin|Berlin|EU|1;FR|Paris|Paris|EU|1;ES|Madrid|Madrid|EU|1;PT|Lissabon|Lisbon|EU|1;IT|Rom|Rome|EU|1;GB|London|London|EU|1;IE|Dublin|Dublin|EU|1;NL|Amsterdam|Amsterdam|EU|1;BE|Bryssel|Brussels|EU|1;LU|Luxemburg|Luxembourg|EU|0;CH|Bern|Bern|EU|1;AT|Wien|Vienna|EU|1;PL|Warszawa|Warsaw|EU|1;CZ|Prag|Prague|EU|1;SK|Bratislava|Bratislava|EU|0;HU|Budapest|Budapest|EU|1;RO|Bukarest|Bucharest|EU|0;BG|Sofia|Sofia|EU|0;GR|Aten|Athens|EU|1;HR|Zagreb|Zagreb|EU|0;SI|Ljubljana|Ljubljana|EU|0;RS|Belgrad|Belgrade|EU|0;UA|Kyiv|Kyiv|EU|1;TR|Ankara|Ankara|EU|1;MT|Valletta|Valletta|EU|0;AL|Tirana|Tirana|EU|0;
US|Washington D.C.|Washington, D.C.|NA|1;CA|Ottawa|Ottawa|NA|1;MX|Mexico City|Mexico City|NA|1;CU|Havanna|Havana|NA|0;JM|Kingston|Kingston|NA|0;CR|San José|San José|NA|0;PA|Panama City|Panama City|NA|0;
BR|Brasília|Brasília|SA|1;AR|Buenos Aires|Buenos Aires|SA|1;CL|Santiago|Santiago|SA|1;CO|Bogotá|Bogotá|SA|1;PE|Lima|Lima|SA|1;VE|Caracas|Caracas|SA|0;UY|Montevideo|Montevideo|SA|0;EC|Quito|Quito|SA|0;
EG|Kairo|Cairo|AF|1;MA|Rabat|Rabat|AF|1;NG|Abuja|Abuja|AF|1;KE|Nairobi|Nairobi|AF|1;ZA|Pretoria|Pretoria|AF|1;ET|Addis Abeba|Addis Ababa|AF|0;GH|Accra|Accra|AF|0;SN|Dakar|Dakar|AF|0;TZ|Dodoma|Dodoma|AF|0;TN|Tunis|Tunis|AF|0;DZ|Alger|Algiers|AF|0;UG|Kampala|Kampala|AF|0;RW|Kigali|Kigali|AF|0;
CN|Peking|Beijing|AS|1;JP|Tokyo|Tokyo|AS|1;KR|Seoul|Seoul|AS|1;IN|New Delhi|New Delhi|AS|1;PK|Islamabad|Islamabad|AS|0;TH|Bangkok|Bangkok|AS|1;VN|Hanoi|Hanoi|AS|1;ID|Jakarta|Jakarta|AS|1;PH|Manila|Manila|AS|1;MY|Kuala Lumpur|Kuala Lumpur|AS|0;SG|Singapore|Singapore|AS|1;SA|Riyadh|Riyadh|AS|1;AE|Abu Dhabi|Abu Dhabi|AS|1;IR|Teheran|Tehran|AS|0;IQ|Bagdad|Baghdad|AS|0;QA|Doha|Doha|AS|0;JO|Amman|Amman|AS|0;MN|Ulan Bator|Ulaanbaatar|AS|0;NP|Katmandu|Kathmandu|AS|0;BD|Dhaka|Dhaka|AS|0;KZ|Astana|Astana|AS|0;
AU|Canberra|Canberra|OC|1;NZ|Wellington|Wellington|OC|1;FJ|Suva|Suva|OC|0`.replace(/\n/g, "").split(";").map(r => { const [c, s, e, k, w] = r.split("|"); return { c, cs: s, ce: e, k, w: w === "1" }; });
const flagEmoji = cc => [...cc].map(ch => String.fromCodePoint(0x1F1E6 + ch.charCodeAt(0) - 65)).join("");
/* Some systems (e.g. Chrome on Windows) can't draw flag emoji – detect it and fall back to images from flagcdn.com */
const EMOJI_OK = (() => { try { const c = document.createElement("canvas"); c.width = c.height = 20; const x = c.getContext("2d"); x.font = "16px sans-serif"; x.textBaseline = "top"; x.fillText(flagEmoji("SE"), 0, 0); const d = x.getImageData(0, 0, 20, 20).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && Math.abs(d[i] - d[i + 1]) > 40) return true; return false; } catch (e) { return true; } })();
const flag = (cc, big) => EMOJI_OK ? flagEmoji(cc) : `<img class="${big ? "fimg" : "fsm"}" src="https://flagcdn.com/${big ? "w320" : "w40"}/${cc.toLowerCase()}.png" alt="">`;
const nameOf = cc => { try { return new Intl.DisplayNames([KIT.lang === "sv" ? "sv" : "en"], { type: "region" }).of(cc); } catch (e) { return cc; } };
const cap = x => KIT.lang === "sv" ? x.cs : x.ce;
let round = [], i = 0, score = 0, streak = 0, locked = false, N = 10;
function pool(){ const l = $("#lvl").value; return l === "l_eu" ? C.filter(x => x.k === "EU") : l === "l_mid" ? C.filter(x => x.w) : C; }
function shuffle(a){ for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; }
function start(){ round = shuffle([...pool()]).slice(0, N); i = 0; score = 0; streak = 0; show(); }
function stats(){ $("#qn").textContent = t("q", { n: Math.min(i + 1, round.length), m: round.length }); $("#sc").textContent = t("score", { n: score }); $("#st").textContent = t("streak", { n: streak }); $("#best").textContent = t("best", { n: KIT.store.get("gc-best-" + $("#mode").value + $("#lvl").value, 0) }); }
function show(){
  locked = false; $("#fb").textContent = ""; stats(); const x = round[i], m = $("#mode").value, p = pool();
  const wrong = shuffle(p.filter(y => y.c !== x.c && (y.k === x.k || Math.random() < .3))).slice(0, 3); while (wrong.length < 3) { const y = p[Math.floor(Math.random() * p.length)]; if (y.c !== x.c && !wrong.includes(y)) wrong.push(y); }
  const opts = shuffle([x, ...wrong]);
  if (m === "m_flag") $("#q").innerHTML = `<div class="flag" role="img" aria-label="flag">${flag(x.c, true)}</div><div class="sub">${t("askFlag")}</div>`;
  if (m === "m_cap") $("#q").innerHTML = `<div class="flag">${flag(x.c, true)}</div><div class="big">${esc(nameOf(x.c))}</div><div class="sub">${t("askCap")}</div>`;
  if (m === "m_rev") $("#q").innerHTML = `<div class="big">🏙️ ${esc(cap(x))}</div><div class="sub">${t("askRev")}</div>`;
  $("#opts").innerHTML = opts.map(o => `<button type="button" data-c="${o.c}">${m === "m_rev" ? flag(o.c) + " " : ""}${esc(m === "m_cap" ? cap(o) : nameOf(o.c))}</button>`).join("");
}
$("#opts").onclick = e => { const b = e.target.closest("[data-c]"); if (!b || locked) return; locked = true; const x = round[i], ok = b.dataset.c === x.c, m = $("#mode").value;
  if (ok) { score += 10 + Math.min(streak, 5) * 2; streak++; b.classList.add("right"); $("#fb").innerHTML = `<span class="ok">${t("right")}</span>`; }
  else { streak = 0; b.classList.add("wrong"); document.querySelector(`#opts [data-c="${x.c}"]`).classList.add("right"); $("#fb").innerHTML = `<span class="bad">${esc(t("wrong", { a: m === "m_cap" ? cap(x) : nameOf(x.c) }))}</span>`; }
  stats(); setTimeout(() => { i++; if (i < round.length) show(); else end(); }, ok ? 900 : 1800); };
function end(){ const key = "gc-best-" + $("#mode").value + $("#lvl").value, best = KIT.store.get(key, 0), nb = score > best; if (nb) KIT.store.set(key, score); stats();
  $("#q").innerHTML = `<div class="end"><h2>${t("done")}</h2><div class="big">${score}</div>${nb ? `<p class="ok">${t("newBest")}</p>` : ""}</div>`; $("#opts").innerHTML = `<button type="button" class="primary" id="again" style="grid-column:1/-1">${t("again")}</button>`; $("#again").onclick = start; $("#fb").textContent = ""; }
$("#start").onclick = start; $("#mode").onchange = start; $("#lvl").onchange = start;
KIT.i18n(T, () => { const m = $("#mode").value || "m_flag", l = $("#lvl").value || "l_eu"; $("#mode").innerHTML = ["m_flag","m_cap","m_rev"].map(k => `<option value="${k}">${t(k)}</option>`).join(""); $("#lvl").innerHTML = ["l_eu","l_mid","l_all"].map(k => `<option value="${k}">${t(k)}</option>`).join(""); $("#mode").value = m; $("#lvl").value = l; if (round.length && i < round.length && !locked) show(); else stats(); });
start();
