const WORDS = "abbot adlig agera akter aktie alarm album alger allra alpin ambra ampel andas anden andra ankel anlag annan anrop april arena armen arter askar atlas avbön avgas avsky avtal badar bakom banan barns basar bastu bebis behag beige berså betyg bidra bilar binda bjuda bland blank blick blixt block blond blues bluff blåsa bolag bonus borde brand bravo bredd brist brodd bruka bryta bränn bröst buske butik byrån bädda bärga chans chips civil cykel dagar dansa datum debut dekal delta djupt dolda domar drama drick driva dröja duger dusch efter elden eller enkel envis epost etapp etisk extra fabel facit falla fanns fasan fatta favör femte fiber figur filma finns fjäll fjärd flera flock flora flykt flöde fokus folie forma forum frakt frisk front frost frukt fruns fulla fyrar fäste fånga födda följa förut gamla garde gator gemen genom getto gifta glans glass glida gosse grant grepp grind grova grund gräns gräva grönt gubbe gunga gärna gåtor hamna harpa hatar havre hejda helig hemma herre hjälm hjälp hojta honom humor hunds hylla hyran hämta härma hålla ideal inget insjö intet ivrig jacka jubel juice julen junta jämna kabel kakao kalla kamel kanal kanon karta kasse kedja kexet kille klapp klara klipp kliva klubb klump klåda knapp knopp knäck kobra kodar kokar kolla komma konst korta kraft krans krita krona kropp krypa kudde kulor kunde kurva kusin kvart kyrka känna kärna köket köpte lakan lampa lappa laser latin ledig lejon leken lever ligga likna linje lista liter ljuga ljust locka lokal lucka lugna lukta lunch lycka lyfta lägga lärde läser långa löfte lösen magen magma mamma mango manus marin match matta medan melon menar meter midja miljö minne minus mjölk modig moget motor mulen mumla musik mynta märka mötte nacke nalle natur njuta nobel nyans nytta nämna närma nålar nöjen ocean ordet orgel orsak paket panna parad parti pasta pedal piano pilot pinne pirat pizza plank plast platt polis porto potta prata prosa puder pumpa punkt puppa pärla radio raket ramla rasta redan regel regna resan ringa ritar robot roman rosor rubin rulle runda rusta rygga räcke rädda räkna röker saker salta samba scarf sedan segla sekel serie sikta sitta sjuka sjöar skaka skala skapa skata skida skiva skjul skola skrik skuld skydd skämt skärm slang slapp slita slott slump sluta smaka smalt smart smula smärt snabb snack snart snäll solen spark spela spika spion sport spray språk spåra stack stark start stege stela stjäl stolt storm stuga stund styra städa stöta sucka summa super surfa svamp svara svart svett svika svära sylta synas säker sälja sätta talar tanke tavla tegel tejpa tempo texta tidig tiger timme tinga titta tolka tomat torka torsk total trakt trend trygg tröja trött tunga tunna tvätt tyget tyska täcke tänka tålig ugnen under unika vakna valen vapen varmt vecka vegan verka video vilja vinge vinka vinst virus visum vrida vägen välja värld zebra äldre ämnen ängel ärlig ärter åkare ångra åskan öppna öster".split(" ");
const $ = s => document.querySelector(s), E = KIT.esc;
const D = {
  sv:{title:"Ordjakten",h:"Ordjakten",back:"← Alla sidor",statsB:"📊 Statistik",helpB:"❓ Så spelar du",freeB:"🎲 Fritt spel",close:"Stäng",
    day:"Dagens ord nr {n}",free:"Fritt spel",short:"För få bokstäver",win:["Geni! 🤯","Fantastiskt! 🎉","Snyggt! ✨","Bra jobbat! 👍","Puh! 😅","Precis! 😮‍💨"],lose:"Ordet var {w}",next:"Nytt ord om {t}",copy:"📋 Dela resultat",copied:"Kopierat!",again:"🎲 Nytt fritt ord",
    statsH:"Statistik",played:"Spelade",winp:"Vinst %",streak:"Svit",best:"Bästa svit",distH:"Antal gissningar",
    help:"<h2>Så spelar du</h2><p>Gissa dagens svenska ord på fem bokstäver. Du har sex försök. Efter varje gissning visar färgerna hur nära du var:</p><div class='ex'><div class='tile g'>s</div><div class='tile'>o</div><div class='tile'>l</div><div class='tile'>e</div><div class='tile'>n</div></div><p><b>Grön</b> – rätt bokstav på rätt plats.</p><div class='ex'><div class='tile'>k</div><div class='tile y'>a</div><div class='tile'>t</div><div class='tile'>t</div><div class='tile'>a</div></div><p><b>Gul</b> – bokstaven finns men på annan plats.</p><p><b>Grå</b> – bokstaven finns inte i ordet.</p><p>Alla får samma ord samma dag. Å, Ä och Ö räknas som egna bokstäver.</p>"},
  en:{title:"Word hunt",h:"Word hunt (Swedish)",back:"← All sites",statsB:"📊 Stats",helpB:"❓ How to play",freeB:"🎲 Free play",close:"Close",
    day:"Daily word #{n}",free:"Free play",short:"Not enough letters",win:["Genius! 🤯","Fantastic! 🎉","Nice! ✨","Well done! 👍","Phew! 😅","Just made it! 😮‍💨"],lose:"The word was {w}",next:"New word in {t}",copy:"📋 Share result",copied:"Copied!",again:"🎲 New free word",
    statsH:"Statistics",played:"Played",winp:"Win %",streak:"Streak",best:"Best streak",distH:"Guess distribution",
    help:"<h2>How to play</h2><p>Guess today's <b>Swedish</b> five-letter word. You have six tries. After each guess the colours show how close you were:</p><div class='ex'><div class='tile g'>s</div><div class='tile'>o</div><div class='tile'>l</div><div class='tile'>e</div><div class='tile'>n</div></div><p><b>Green</b> – right letter in the right place.</p><div class='ex'><div class='tile'>k</div><div class='tile y'>a</div><div class='tile'>t</div><div class='tile'>t</div><div class='tile'>a</div></div><p><b>Yellow</b> – the letter is in the word but elsewhere.</p><p><b>Grey</b> – the letter isn't in the word.</p><p>Everyone gets the same word on the same day. Å, Ä and Ö are separate letters.</p>"}
};
const t = (k, v) => KIT.t(k, v);
const EPOCH = Date.UTC(2026, 0, 1);
const dayNo = () => Math.floor((Date.now() + 36e5 - EPOCH) / 864e5);  // Swedish day (UTC+1)
function hash(n){ let x = (n * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return x >>> 0; }
// fixed shuffled order so each word is used once before repeats
const ORDER = WORDS.map((w, i) => [hash(i + 7), w]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
let free = false, answer, guesses = [], cur = "", over = false;
const st = () => KIT.store.get("og-stats", { played:0, wins:0, streak:0, best:0, dist:[0, 0, 0, 0, 0, 0], last:-1 });
function start(){
  if (!free) { const n = dayNo(); answer = ORDER[((n % ORDER.length) + ORDER.length) % ORDER.length]; const sv = KIT.store.get("og-day", null); guesses = sv && sv.n === n ? sv.g : []; }
  else { answer = ORDER[Math.floor(Math.random() * ORDER.length)]; guesses = []; }
  cur = ""; over = guesses.includes(answer) || guesses.length >= 6; $("#msg").innerHTML = ""; render(); if (over) end(true);
}
function score(g, a){ const res = Array(5).fill("x"), left = {}; for (let i = 0; i < 5; i++) { if (g[i] === a[i]) res[i] = "g"; else left[a[i]] = (left[a[i]] || 0) + 1; } for (let i = 0; i < 5; i++) if (res[i] !== "g" && left[g[i]]) { res[i] = "y"; left[g[i]]--; } return res; }
function render(flipRow){
  let h = ""; for (let r = 0; r < 6; r++) { const g = guesses[r], sc = g ? score(g, answer) : null, txt = g || (r === guesses.length ? cur : "");
    h += `<div class="rowg" id="r${r}">` + Array.from({ length:5 }, (_, i) => `<div class="tile ${sc ? sc[i] : txt[i] ? "f" : ""} ${flipRow === r ? "flip" : ""}" style="${flipRow === r ? `animation-delay:${i * .12}s` : ""}">${E(txt[i] || "")}</div>`).join("") + "</div>"; }
  $("#board").innerHTML = h;
  const best = {}, pri = { x:1, y:2, g:3 }; guesses.forEach(g => score(g, answer).forEach((sc, i) => { const c = g[i]; if (pri[sc] > (pri[best[c]] || 0)) best[c] = sc; }));
  const rows = ["qwertyuiopå", "asdfghjklöä", ["⏎", ..."zxcvbnm", "⌫"]];
  $("#kb").innerHTML = rows.map(r => `<div class="kr">${[...r].map(k => `<button type="button" data-k="${k}" class="${k.length > 1 || k === "⏎" || k === "⌫" ? "wide " : ""}${best[k] || ""}">${k}</button>`).join("")}</div>`).join("");
  $("#day").textContent = free ? t("free") : t("day", { n:dayNo() + 1 });
}
function key(k){
  if (over) return;
  if (k === "⌫" || k === "Backspace") cur = cur.slice(0, -1);
  else if (k === "⏎" || k === "Enter") return submit();
  else if (/^[a-zåäö]$/i.test(k) && cur.length < 5) cur += k.toLowerCase();
  render();
}
function submit(){
  if (cur.length < 5) { $("#msg").textContent = t("short"); const r = $("#r" + guesses.length); r.classList.add("shake"); setTimeout(() => r.classList.remove("shake"), 400); return; }
  guesses.push(cur); cur = ""; $("#msg").textContent = "";
  if (!free) KIT.store.set("og-day", { n:dayNo(), g:guesses });
  render(guesses.length - 1);
  if (guesses[guesses.length - 1] === answer || guesses.length >= 6) setTimeout(() => end(false), 800);
}
function end(restored){
  over = true; const won = guesses.includes(answer);
  if (!free && !restored) { const s = st(), n = dayNo(); if (s.last !== n) { s.played++; if (won) { s.wins++; s.streak = s.last === n - 1 || s.played === 1 ? s.streak + 1 : 1; s.best = Math.max(s.best, s.streak); s.dist[guesses.length - 1]++; } else s.streak = 0; s.last = n; KIT.store.set("og-stats", s); } }
  const ms = EPOCH + (dayNo() + 1) * 864e5 - 36e5 - Date.now(), hh = Math.floor(ms / 36e5), mm = Math.floor(ms / 6e4) % 60;
  $("#msg").innerHTML = `${E(won ? t("win")[guesses.length - 1] : t("lose", { w:answer.toUpperCase() }))}<br><span class="muted small">${free ? "" : E(t("next", { t:`${hh} h ${mm} min` }))}</span><br><button type="button" id="share">${E(t("copy"))}</button> <button type="button" id="again">${E(t("again"))}</button>`;
  $("#share").onclick = async () => { const grid = guesses.map(g => score(g, answer).map(s => ({ g:"🟩", y:"🟨", x:"⬛" })[s]).join("")).join("\n"); const txt = `${free ? t("free") : t("day", { n:dayNo() + 1 })} ${won ? guesses.length : "X"}/6\n${grid}\n${location.href}`; try { await navigator.clipboard.writeText(txt); $("#share").textContent = t("copied"); } catch (e) { prompt("", txt); } };
  $("#again").onclick = () => { free = true; start(); };
  if (!restored && !free) setTimeout(showStats, 1200);
}
function showStats(){
  const s = st(), mx = Math.max(1, ...s.dist), lastG = !free && over && guesses.includes(answer) ? guesses.length - 1 : -1;
  $("#dlgBody").innerHTML = `<h2>${E(t("statsH"))}</h2><div class="nums">${[[s.played, t("played")], [s.played ? Math.round(s.wins / s.played * 100) : 0, t("winp")], [s.streak, t("streak")], [s.best, t("best")]].map(([b, l]) => `<div><b>${b}</b><span>${E(l)}</span></div>`).join("")}</div><h3>${E(t("distH"))}</h3><div class="dist">${s.dist.map((n, i) => `<div>${i + 1}<i class="${i === lastG ? "me" : ""}" style="width:${8 + n / mx * 85}%">${n}</i></div>`).join("")}</div>`;
  $("#dlg").showModal();
}
$("#kb").addEventListener("click", e => { const b = e.target.closest("button"); if (b) key(b.dataset.k); });
addEventListener("keydown", e => { if (e.ctrlKey || e.metaKey || e.altKey || $("#dlg").open) return; if (e.key === "Enter" || e.key === "Backspace" || /^[a-zåäö]$/i.test(e.key)) { e.preventDefault(); key(e.key); } });
$("#statsB").onclick = showStats;
$("#helpB").onclick = () => { $("#dlgBody").innerHTML = t("help"); $("#dlg").showModal(); };
$("#freeB").onclick = () => { free = true; start(); };
KIT.i18n(D, () => { render(); if (over) { const m = $("#msg"); } });
start();
