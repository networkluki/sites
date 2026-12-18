const $ = s => document.querySelector(s), E = KIT.esc;
const D = {
  sv:{title:"Kaospendeln",h:"Kaospendeln",back:"← Alla sidor",hint:"Dra i den första pendelns kulor för att välja startläge.",play:"▶ Kör",pause:"⏸ Paus",reset:"↺ Släpp igen",rnd:"🎲 Slumpa start",count:"Antal pendlar",eps:"Skillnad i startvinkel",g:"Gravitation",l2:"Längd nedre arm (relativ)",m2:"Massa nedre kula (relativ)",damp:"Friktion",trail:"Spår",divH:"Hur snabbt de skiljer sig",whatH:"Vad är kaos?",
    what:"<p>En dubbelpendel är en pendel som hänger i en annan pendel. Den följer enkla, helt bestämda fysiklagar – men rörelsen är <b>kaotisk</b>: en pytteliten skillnad i starten växer exponentiellt tills pendlarna gör helt olika saker.</p><p>Diagrammet visar skillnaden i vinkel mellan pendel 1 och 2 på en logaritmisk skala. En rak, stigande linje betyder exponentiell tillväxt – kännetecknet för kaos. Lutningen kallas <i>Lyapunov-exponent</i>.</p><p>Det är därför väderprognoser blir osäkra efter ungefär en vecka: atmosfären är kaotisk, och vi kan aldrig mäta starttillståndet perfekt (”fjärilseffekten”).</p><p>Med liten startvinkel är rörelsen däremot regelbunden – prova att dra kulorna nästan rakt ner!</p>",
    diverged:"Pendlarna skiljde sig helt (> 1 radian) efter {t} s – trots att de startade bara {e} radianer ifrån varandra.",notYet:"Startskillnad {e} radianer. Väntar på att de ska skiljas åt …",one:"Lägg till minst 2 pendlar för att se kaoset."},
  en:{title:"Chaos pendulum",h:"Chaos pendulum",back:"← All sites",hint:"Drag the first pendulum's bobs to choose the starting position.",play:"▶ Run",pause:"⏸ Pause",reset:"↺ Release again",rnd:"🎲 Random start",count:"Number of pendulums",eps:"Difference in start angle",g:"Gravity",l2:"Lower arm length (relative)",m2:"Lower bob mass (relative)",damp:"Friction",trail:"Trails",divH:"How fast they diverge",whatH:"What is chaos?",
    what:"<p>A double pendulum is a pendulum hanging from another pendulum. It follows simple, fully deterministic laws of physics – but the motion is <b>chaotic</b>: a tiny difference at the start grows exponentially until the pendulums do completely different things.</p><p>The chart shows the angle difference between pendulum 1 and 2 on a logarithmic scale. A straight rising line means exponential growth – the hallmark of chaos. The slope is called the <i>Lyapunov exponent</i>.</p><p>This is why weather forecasts become uncertain after about a week: the atmosphere is chaotic and we can never measure the starting state perfectly (the “butterfly effect”).</p><p>With a small starting angle the motion is regular – try dragging the bobs almost straight down!</p>",
    diverged:"The pendulums fully diverged (> 1 radian) after {t} s – even though they started only {e} radians apart.",notYet:"Start difference {e} radians. Waiting for them to diverge …",one:"Add at least 2 pendulums to see the chaos."}
};
const t = (k, v) => KIT.t(k, v);
let P = [], playing = true, simT = 0, start = { a1:2.4, a2:2.6 }, divH = [], divAt = null, drag = null;
const cv = $("#cv"), g = cv.getContext("2d"); let W = 0, H = 0;
const prm = () => ({ g:+$("#g").value, l1:1, l2:+$("#l2").value, m1:1, m2:+$("#m2").value, damp:+$("#damp").value });
function deriv([a1, a2, w1, w2], p){
  const { g:G, l1, l2, m1, m2, damp } = p, d = a1 - a2, den = 2 * m1 + m2 - m2 * Math.cos(2 * d);
  const dw1 = (-G * (2 * m1 + m2) * Math.sin(a1) - m2 * G * Math.sin(a1 - 2 * a2) - 2 * Math.sin(d) * m2 * (w2 * w2 * l2 + w1 * w1 * l1 * Math.cos(d))) / (l1 * den) - damp * w1;
  const dw2 = (2 * Math.sin(d) * (w1 * w1 * l1 * (m1 + m2) + G * (m1 + m2) * Math.cos(a1) + w2 * w2 * l2 * m2 * Math.cos(d))) / (l2 * den) - damp * w2;
  return [w1, w2, dw1, dw2];
}
function rk4(s, h, p){ const k1 = deriv(s, p), k2 = deriv(s.map((v, i) => v + k1[i] * h / 2), p), k3 = deriv(s.map((v, i) => v + k2[i] * h / 2), p), k4 = deriv(s.map((v, i) => v + k3[i] * h), p); return s.map((v, i) => v + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])); }
const epsV = () => Math.pow(10, -+$("#eps").value);
function reset(){ const n = +$("#n").value, e = epsV(); P = Array.from({ length:n }, (_, i) => ({ s:[start.a1, start.a2 + i * e, 0, 0], tr:[], col:`hsl(${(i / Math.max(1, n)) * 300 + 190},90%,62%)` })); simT = 0; divH = []; divAt = null; g.clearRect(0, 0, W, H); labels(); }
function size(){ const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); }
const scale = () => Math.min(W, H) / (2 * (1 + +$("#l2").value)) * .92;
function pos(s){ const L = scale(), l2 = +$("#l2").value, ox = W / 2, oy = H / 2 - (H > W ? 0 : 0); const x1 = ox + Math.sin(s[0]) * L, y1 = oy + Math.cos(s[0]) * L; return [ox, oy, x1, y1, x1 + Math.sin(s[1]) * L * l2, y1 + Math.cos(s[1]) * L * l2]; }
function frame(){
  if (playing && !drag) { const p = prm(), h = 1 / 600; for (let k = 0; k < 10; k++) { P.forEach(q => q.s = rk4(q.s, h, p)); simT += h; }
    if (P.length > 1) { const dd = Math.abs(Math.atan2(Math.sin(P[0].s[1] - P[1].s[1]), Math.cos(P[0].s[1] - P[1].s[1]))) + 1e-16; divH.push([simT, Math.log10(dd)]); if (divH.length > 1200) divH.shift(); if (divAt == null && dd > 1) divAt = simT; } }
  g.fillStyle = $("#trail").checked ? "rgba(5,8,15,.08)" : "#05080f"; g.fillRect(0, 0, W, H);
  const m2 = +$("#m2").value;
  P.forEach((q, i) => { const [ox, oy, x1, y1, x2, y2] = pos(q.s); g.strokeStyle = i === 0 ? "#e8edf7cc" : q.col.replace("62%)", "62%,.45)").replace("hsl", "hsla"); g.lineWidth = i === 0 ? 2.5 : 1.2; g.beginPath(); g.moveTo(ox, oy); g.lineTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.fillStyle = q.col; g.beginPath(); g.arc(x2, y2, (i === 0 ? 7 : 4) * Math.sqrt(m2), 0, 7); g.fill(); if (i === 0) { g.fillStyle = "#e8edf7"; g.beginPath(); g.arc(x1, y1, 7, 0, 7); g.fill(); } });
  g.fillStyle = "#8c99b3"; g.beginPath(); g.arc(W / 2, H / 2, 4, 0, 7); g.fill();
  divChart(); requestAnimationFrame(frame);
}
function divChart(){
  const c = $("#div"), r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(r.width * d)) { c.width = r.width * d; c.height = r.height * d; } const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, r.width, r.height);
  const lo = -12, hi = 1, y = v => r.height - 6 - (v - lo) / (hi - lo) * (r.height - 12);
  x.strokeStyle = "#ffffff18"; x.fillStyle = "#8c99b3"; x.font = "10px system-ui"; [-12, -8, -4, 0].forEach(v => { x.beginPath(); x.moveTo(0, y(v)); x.lineTo(r.width, y(v)); x.stroke(); x.fillText("10^" + v, 3, y(v) - 2); });
  if (divH.length > 1) { const t0 = divH[0][0], t1 = Math.max(t0 + 1, divH[divH.length - 1][0]); x.strokeStyle = "#ffb35a"; x.lineWidth = 2; x.beginPath(); divH.forEach(([tt, v], i) => { const px = (tt - t0) / (t1 - t0) * r.width; i ? x.lineTo(px, y(v)) : x.moveTo(px, y(v)); }); x.stroke(); }
  $("#divTxt").textContent = P.length < 2 ? t("one") : divAt != null ? t("diverged", { t:divAt.toFixed(1), e:epsV().toExponential(0) }) : t("notYet", { e:epsV().toExponential(0) });
}
function labels(){ $("#nO").textContent = $("#n").value; $("#eO").textContent = epsV().toExponential(0) + " rad"; $("#gO").textContent = (+$("#g").value).toFixed(1) + " m/s²"; $("#lO").textContent = (+$("#l2").value).toFixed(2); $("#mO").textContent = (+$("#m2").value).toFixed(1); $("#dO").textContent = (+$("#damp").value).toFixed(2); }
["n", "eps", "l2", "m2"].forEach(id => $("#" + id).addEventListener("input", () => { labels(); reset(); }));
["g", "damp"].forEach(id => $("#" + id).addEventListener("input", labels));
$("#play").onclick = () => { playing = !playing; $("#play").textContent = t(playing ? "pause" : "play"); };
$("#reset").onclick = reset;
$("#rnd").onclick = () => { start = { a1:(Math.random() * 2 - 1) * Math.PI, a2:(Math.random() * 2 - 1) * Math.PI }; reset(); };
const pt = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.addEventListener("pointerdown", e => { const [x, y] = pt(e), [ox, oy, x1, y1, x2, y2] = pos(P[0].s); const d1 = Math.hypot(x - x1, y - y1), d2 = Math.hypot(x - x2, y - y2); if (Math.min(d1, d2) < 30) { drag = d2 < d1 ? 2 : 1; cv.setPointerCapture(e.pointerId); } });
cv.addEventListener("pointermove", e => { if (!drag) return; const [x, y] = pt(e), [ox, oy, x1, y1] = pos(P[0].s); if (drag === 1) start.a1 = Math.atan2(x - ox, y - oy); else start.a2 = Math.atan2(x - x1, y - y1); reset(); });
addEventListener("pointerup", () => { drag = null; });
addEventListener("resize", () => { size(); });
KIT.i18n(D, () => { $("#play").textContent = t(playing ? "pause" : "play"); labels(); });
size(); reset(); requestAnimationFrame(frame);
