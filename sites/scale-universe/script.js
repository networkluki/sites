"use strict";
const $ = s => document.querySelector(s), t = KIT.t, esc = KIT.esc;
const T = {
 sv:{title:"Från atom till universum",back:"← Alla sidor",h:"Från atom till universum",play:"▶ Res genom skalan",stop:"⏸ Stanna",zoomA:"Zoom",m:"meter",j_atom:"Atom",j_cell:"Cell",j_human:"Människa",j_earth:"Jorden",j_sun:"Solen",j_ly:"Ljusår",j_gal:"Vintergatan",j_uni:"Universum",
  u:{fm:"femtometer",pm:"pikometer",nm:"nanometer",um:"mikrometer",mm:"millimeter",cm:"centimeter",m:"meter",km:"kilometer",au:"astronomiska enheter",ly:"ljusår"}},
 en:{title:"From Atom to Universe",back:"← All sites",h:"From Atom to Universe",play:"▶ Travel through scale",stop:"⏸ Stop",zoomA:"Zoom",m:"metres",j_atom:"Atom",j_cell:"Cell",j_human:"Human",j_earth:"Earth",j_sun:"Sun",j_ly:"Light-year",j_gal:"Milky Way",j_uni:"Universe",
  u:{fm:"femtometres",pm:"picometres",nm:"nanometres",um:"micrometres",mm:"millimetres",cm:"centimetres",m:"metres",km:"kilometres",au:"astronomical units",ly:"light-years"}}};
/* [size in m, emoji, colour, sv name, en name, sv fact, en fact] */
const O = [
 [1.7e-15,"⚛️","#ff7a85","Proton","Proton","En proton är så liten att 600 miljarder skulle få plats bredvid varandra på en millimeter.","A proton is so small that 600 billion would fit side by side in a millimetre."],
 [1.4e-14,"🔴","#ff9a5a","Atomkärna (guld)","Atomic nucleus (gold)","Nästan all atomens massa sitter i kärnan – men den är 10 000 gånger mindre än atomen.","Almost all of an atom's mass is in the nucleus – yet it is 10,000 times smaller than the atom."],
 [1.06e-10,"🔵","#5ab0ff","Väteatom","Hydrogen atom","En atom är mest tomrum. Om kärnan vore en ärta skulle elektronerna svärma en fotbollsarena bort.","An atom is mostly empty space. If the nucleus were a pea, the electrons would swarm a stadium away."],
 [2e-9,"🧬","#46e0a0","DNA-spiralens bredd","Width of a DNA helix","Allt DNA i en enda cell är ca 2 meter långt om man drar ut det.","All the DNA in a single cell is about 2 metres long if stretched out."],
 [1e-7,"🦠","#b06bff","Virus","Virus","De flesta virus är för små för vanliga ljusmikroskop – man behöver elektronmikroskop.","Most viruses are too small for ordinary light microscopes – you need an electron microscope."],
 [2e-6,"🧫","#7cf2ff","Bakterie (E. coli)","Bacterium (E. coli)","I din tarm finns ungefär lika många bakterier som det finns celler i hela kroppen.","Your gut holds roughly as many bacteria as there are cells in your whole body."],
 [7.5e-6,"🩸","#ff5d6c","Röd blodkropp","Red blood cell","Du har runt 25 biljoner röda blodkroppar som varvar kroppen på ungefär en minut.","You have about 25 trillion red blood cells that lap your body in about a minute."],
 [7e-5,"〰️","#d9c3a5","Hårstrå (tjocklek)","Human hair (width)","Ett hårstrå är ungefär 70 mikrometer tjockt – gränsen för vad ögat ser.","A hair is about 70 micrometres thick – about the limit of what the eye can see."],
 [1e-3,"⏳","#e6d49a","Sandkorn","Grain of sand","Det finns uppskattningsvis fler stjärnor i universum än sandkorn på jordens stränder.","There are estimated to be more stars in the universe than grains of sand on Earth's beaches."],
 [4e-3,"🐜","#a0522d","Myra","Ant","Myror kan bära många gånger sin egen vikt.","Ants can carry many times their own weight."],
 [2.3e-2,"🪙","#ffd36e","Mynt","Coin","Ett vanligt mynt – början på den värld vi kan ta på.","An ordinary coin – the start of the world we can touch."],
 [1.5e-1,"📱","#8c99b3","Mobiltelefon","Smartphone","Din mobil har miljarder transistorer, var och en bara några nanometer stor.","Your phone has billions of transistors, each just a few nanometres across."],
 [1.75,"🧍","#5ab0ff","Människa","Human","Du! Ungefär mitt emellan atomens och universums storlek på en logaritmisk skala.","You! Roughly halfway between an atom and the universe on a logarithmic scale."],
 [30,"🐋","#4f8fff","Blåval","Blue whale","Det största djuret som någonsin levt – hjärtat är stort som en liten bil.","The largest animal that has ever lived – its heart is the size of a small car."],
 [105,"⚽","#46e0a0","Fotbollsplan","Football pitch","En fotbollsplan är ungefär 105 meter lång.","A football pitch is about 105 metres long."],
 [330,"🗼","#c9b37a","Eiffeltornet","Eiffel Tower","330 meter högt och kan växa några centimeter när det är varmt.","330 metres tall and can grow a few centimetres in the heat."],
 [8849,"🏔️","#e6ecfa","Mount Everest","Mount Everest","Jordens högsta berg – flygplan flyger ungefär på den höjden.","Earth's highest mountain – airliners fly at about this height."],
 [5e4,"🏙️","#ffb35a","En storstad","A big city","En storstad som Stockholm sträcker sig några mil.","A big city like Stockholm stretches a few tens of kilometres."],
 [1.57e6,"🇸🇪","#ffd36e","Sverige (längd)","Sweden (length)","Sverige är ca 157 mil långt från Smygehuk till Treriksröset.","Sweden is about 1,570 km long from south to north."],
 [3.47e6,"🌕","#cfd3dc","Månen","The Moon","Månen är ungefär en fjärdedel så bred som jorden.","The Moon is about a quarter as wide as Earth."],
 [1.274e7,"🌍","#4f8fff","Jorden","Earth","Jorden är 12 742 km i diameter. Ljuset tar sig runt den 7,5 gånger på en sekund.","Earth is 12,742 km across. Light could circle it 7.5 times in one second."],
 [1.43e8,"🪐","#d9b38c","Jupiter","Jupiter","Över 1 300 jordklot skulle få plats i Jupiter.","More than 1,300 Earths would fit inside Jupiter."],
 [1.39e9,"☀️","#ffcf4a","Solen","The Sun","Solen innehåller 99,8 % av solsystemets massa.","The Sun holds 99.8% of the solar system's mass."],
 [3e11,"🛰️","#5ab0ff","Jordens bana","Earth's orbit","Jordens bana är ca 300 miljoner km bred. Solljuset tar drygt 8 minuter hit.","Earth's orbit is about 300 million km across. Sunlight takes just over 8 minutes to get here."],
 [9e12,"🌌","#b06bff","Solsystemet (Neptunus bana)","Solar system (Neptune's orbit)","Voyager 1 har färdats i nästan 50 år och är ändå bara ca 165 AU bort.","Voyager 1 has travelled for almost 50 years and is still only about 165 AU away."],
 [9.46e15,"💡","#fff","Ett ljusår","One light-year","Sträckan ljuset färdas på ett år: ca 9,5 biljoner km.","The distance light travels in a year: about 9.5 trillion km."],
 [4e16,"⭐","#ff9a5a","Avståndet till närmaste stjärna","Distance to the nearest star","Proxima Centauri ligger 4,2 ljusår bort – dagens rymdsonder skulle behöva tiotusentals år.","Proxima Centauri is 4.2 light-years away – today's probes would need tens of thousands of years."],
 [2.3e17,"🌫️","#ff7ac8","Orionnebulosan","Orion Nebula","Ett stjärnbarnkammare ca 24 ljusår bred där nya stjärnor föds.","A stellar nursery about 24 light-years wide where new stars are born."],
 [9.5e20,"🌀","#7cf2ff","Vintergatan","The Milky Way","Vår galax är ca 100 000 ljusår bred och har 100–400 miljarder stjärnor.","Our galaxy is about 100,000 light-years across with 100–400 billion stars."],
 [9.5e22,"✨","#b0c4ff","Lokala galaxhopen","The Local Group","Vintergatan, Andromeda och ett 80-tal mindre galaxer – ca 10 miljoner ljusår.","The Milky Way, Andromeda and some 80 smaller galaxies – about 10 million light-years."],
 [4.9e24,"🕸️","#ffb35a","Laniakea-superhopen","Laniakea Supercluster","Vår 'hemmasuperhop' med ca 100 000 galaxer, över 500 miljoner ljusår bred.","Our 'home supercluster' with about 100,000 galaxies, over 500 million light-years wide."],
 [8.8e26,"🔭","#fff","Det observerbara universum","The observable universe","Ca 93 miljarder ljusår brett – allt ljus vi någonsin kan se. Vad som finns bortom vet ingen.","About 93 billion light-years across – all the light we can ever see. Nobody knows what lies beyond."]];
let z = 0.25, target = null, playing = false;
const cv = $("#cv"), c = cv.getContext("2d"); let W = 0, H = 0;
function size(){ const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); }
function human(m){ const L = KIT.lang === "sv" ? "sv-SE" : "en-GB", u = T[KIT.lang].u, f = (v, d = 2) => v.toLocaleString(L, { maximumSignificantDigits: 3 });
  if (m < 1e-12) return f(m / 1e-15) + " " + u.fm; if (m < 1e-9) return f(m / 1e-12) + " " + u.pm; if (m < 1e-6) return f(m / 1e-9) + " " + u.nm; if (m < 1e-3) return f(m / 1e-6) + " " + u.um; if (m < 1e-2) return f(m / 1e-3) + " " + u.mm; if (m < 1) return f(m / 1e-2) + " " + u.cm; if (m < 1e3) return f(m) + " " + u.m; if (m < 1.5e11 * 50) return f(m / 1e3) + " " + u.km; if (m < 9.46e14) return f(m / 1.496e11) + " " + u.au; return f(m / 9.46e15) + " " + u.ly; }
const sup = n => String(n).replace(/-/g, "⁻").replace(/\d/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
function draw(){
  if (target != null) { z += (target - z) * .06; if (Math.abs(target - z) < .005) { z = target; target = null; } $("#z").value = z; }
  if (playing) { z += .012; if (z > 27) { z = 27; playing = false; syncPlay(); } $("#z").value = z; }
  c.clearRect(0, 0, W, H); const view = 10 ** z, px = Math.min(W, H) * .42 / view;
  // background stars appear at astronomical scales
  if (z > 7) { const a = Math.min(1, (z - 7) / 3); for (let i = 0; i < 120; i++) { const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1, y = (Math.sin(i * 78.233) * 12345.678 % 1 + 1) % 1; c.fillStyle = `rgba(255,255,255,${a * .5})`; c.fillRect(x * W, y * H, 1.2, 1.2); } }
  // scale bar
  const pw = Math.floor(z), barM = 10 ** pw, bar = barM * px; c.strokeStyle = "#8c99b3"; c.lineWidth = 2; c.beginPath(); c.moveTo(20, H - 24); c.lineTo(20 + bar, H - 24); c.moveTo(20, H - 30); c.lineTo(20, H - 18); c.moveTo(20 + bar, H - 30); c.lineTo(20 + bar, H - 18); c.stroke(); c.fillStyle = "#8c99b3"; c.font = "12px system-ui"; c.fillText(`10${sup(pw)} m`, 24, H - 32);
  let best = null, bd = 99;
  O.forEach(o => { const r = o[0] / 2 * px, d = Math.abs(Math.log10(o[0]) - z - .1); if (d < bd) { bd = d; best = o; } if (r < 1.2 || r > Math.max(W, H) * 3) return;
    const alpha = Math.max(0, Math.min(1, 1.8 - Math.abs(Math.log10(o[0]) - z - .1) * .7)); if (alpha <= 0) return; c.globalAlpha = alpha;
    c.strokeStyle = o[2]; c.lineWidth = 2; c.beginPath(); c.arc(W / 2, H / 2, r, 0, 7); c.stroke();
    if (r > 14) { c.font = `${Math.min(110, r * .9)}px system-ui`; c.textAlign = "center"; c.textBaseline = "middle"; if (r < Math.min(W, H) * .6) c.fillText(o[1], W / 2, H / 2); c.font = "13px system-ui"; c.fillStyle = "#e8edf7"; c.fillText(KIT.lang === "sv" ? o[3] : o[4], W / 2, H / 2 - r - 10); }
    c.globalAlpha = 1; c.textAlign = "left"; c.textBaseline = "alphabetic"; });
  $("#pow").innerHTML = `10<sup>${z.toFixed(1)}</sup> m`; $("#human").textContent = human(view * 2);
  if (best !== cur) { cur = best; $("#fact").innerHTML = `<b>${best[1]} ${esc(KIT.lang === "sv" ? best[3] : best[4])} · ${esc(human(best[0]))}</b>${esc(KIT.lang === "sv" ? best[5] : best[6])}`; }
  requestAnimationFrame(draw);
}
let cur = null;
const syncPlay = () => $("#play").textContent = playing ? t("stop") : t("play");
$("#play").onclick = () => { playing = !playing; target = null; if (playing && z > 26.5) z = -15.5; syncPlay(); };
$("#z").oninput = e => { z = +e.target.value; target = null; playing = false; syncPlay(); };
cv.addEventListener("wheel", e => { e.preventDefault(); playing = false; syncPlay(); z = Math.max(-15.5, Math.min(27, z + (e.deltaY > 0 ? .08 : -.08))); target = null; }, { passive: false });
let pinch = null; cv.addEventListener("touchmove", e => { if (e.touches.length !== 2) return; e.preventDefault(); const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) z = Math.max(-15.5, Math.min(27, z - Math.log10(d / pinch))); pinch = d; }, { passive: false }); cv.addEventListener("touchend", () => pinch = null);
const J = [["atom", -9.9], ["cell", -5.3], ["human", .1], ["earth", 6.9], ["sun", 8.95], ["ly", 15.8], ["gal", 20.8], ["uni", 26.7]];
addEventListener("resize", size); size();
KIT.i18n(T, () => { $("#jumps").innerHTML = J.map(([k, v]) => `<button type="button" data-z="${v}">${t("j_" + k)}</button>`).join(""); syncPlay(); cur = null; });
$("#jumps").onclick = e => { const b = e.target.closest("[data-z]"); if (b) { playing = false; syncPlay(); target = +b.dataset.z; } };
requestAnimationFrame(draw);
