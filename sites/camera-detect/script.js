/* Vad ser kameran?: object detection (YOLOS tiny, COCO) on webcam frames or an image, in a Web Worker (../_kit/ai.js). */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const MODEL = "Xenova/yolos-tiny";
const SV = { person: "människa", bicycle: "cykel", car: "bil", motorcycle: "motorcykel", airplane: "flygplan", bus: "buss", train: "tåg", truck: "lastbil", boat: "båt", "traffic light": "trafikljus", "fire hydrant": "brandpost", "stop sign": "stoppskylt", "parking meter": "parkeringsautomat", bench: "bänk", bird: "fågel", cat: "katt", dog: "hund", horse: "häst", sheep: "får", cow: "ko", elephant: "elefant", bear: "björn", zebra: "zebra", giraffe: "giraff", backpack: "ryggsäck", umbrella: "paraply", handbag: "handväska", tie: "slips", suitcase: "resväska", frisbee: "frisbee", skis: "skidor", snowboard: "snowboard", "sports ball": "boll", kite: "drake", "baseball bat": "basebollträ", "baseball glove": "basebollhandske", skateboard: "skateboard", surfboard: "surfbräda", "tennis racket": "tennisracket", bottle: "flaska", "wine glass": "vinglas", cup: "kopp", fork: "gaffel", knife: "kniv", spoon: "sked", bowl: "skål", banana: "banan", apple: "äpple", sandwich: "smörgås", orange: "apelsin", broccoli: "broccoli", carrot: "morot", "hot dog": "korv med bröd", pizza: "pizza", donut: "munk", cake: "tårta", chair: "stol", couch: "soffa", "potted plant": "krukväxt", bed: "säng", "dining table": "bord", toilet: "toalett", tv: "tv", laptop: "bärbar dator", mouse: "datormus", remote: "fjärrkontroll", keyboard: "tangentbord", "cell phone": "mobiltelefon", microwave: "mikrovågsugn", oven: "ugn", toaster: "brödrost", sink: "diskho", refrigerator: "kylskåp", book: "bok", clock: "klocka", vase: "vas", scissors: "sax", "teddy bear": "nallebjörn", "hair drier": "hårtork", toothbrush: "tandborste" };
const D = {
  sv: { title: "Vad ser kameran?", h: "Vad ser kameran?", back: "← Alla sidor", h1: "Vad ser kameran?",
    lead: "En liten AI-modell (YOLOS tiny, 10 MB) letar efter 80 sorters saker, till exempel människor, katter, cyklar och koppar, i webbkamerans bild eller i en bild du väljer. Allt räknas ut i din webbläsare och ingen bild skickas iväg.",
    camOn: "Starta kameran", camOff: "Stoppa kameran", file: "Välj en bild", thrL: "Säkerhet minst", ph: "Starta kameran eller välj en bild.", foundH: "Hittade", none: "Inget över gränsen.",
    dl: "Laddar ner modellen: {p} av {t} MB", loading: "Laddar modellen …", noCam: "Kunde inte starta kameran. Har sidan fått tillåtelse?", err: "Något gick fel: {e}", speed: "{ms} ms per bild", running: "Tittar …",
    howH: "Så fungerar det", how1: "YOLOS är en så kallad vision transformer. Bilden delas i små rutor som modellen jämför med varandra, och för varje fynd ger den en ruta, en klass och hur säker den är. Modellen är tränad på bildsamlingen COCO med 80 klasser, så den känner inte igen allt.",
    how2: "Modellen laddas ner från Hugging Face och körmotorn från jsdelivr första gången och sparas sedan i webbläsaren. Kamerabilden lämnar aldrig datorn, och sidan kan inte skicka något: dess säkerhetsregler tillåter bara anrop till sajten själv." },
  en: { title: "What does the camera see?", h: "What does the camera see?", back: "← All sites", h1: "What does the camera see?",
    lead: "A small AI model (YOLOS tiny, 10 MB) looks for 80 kinds of things, such as people, cats, bicycles and cups, in the webcam picture or in an image you pick. Everything is computed in your browser and no image is sent anywhere.",
    camOn: "Start the camera", camOff: "Stop the camera", file: "Pick an image", thrL: "Confidence at least", ph: "Start the camera or pick an image.", foundH: "Found", none: "Nothing above the limit.",
    dl: "Downloading the model: {p} of {t} MB", loading: "Loading the model …", noCam: "Could not start the camera. Has the page been allowed to use it?", err: "Something went wrong: {e}", speed: "{ms} ms per image", running: "Looking …",
    howH: "How it works", how1: "YOLOS is a so-called vision transformer. The image is split into small patches the model compares with each other, and for each find it gives a box, a class and how confident it is. The model is trained on the COCO image collection with 80 classes, so it does not recognise everything.",
    how2: "The model is downloaded from Hugging Face and the runtime from jsdelivr the first time and is then kept in the browser. The camera picture never leaves the computer, and the page cannot send anything: its security rules only allow requests to the site itself." }
};
let ai = null, stream = null, looping = false, last = [];
const getAi = async () => { if (!ai) { ai = await import("../_kit/ai.js"); ai.progressTracker(p => { if (!p) return; $("#prog").hidden = p.ratio >= 1; $("#pfill").style.width = (p.ratio * 100).toFixed(1) + "%"; $("#ptext").textContent = t("dl", { p: (p.loaded / 1e6).toFixed(1), t: (p.total / 1e6).toFixed(1) }); }); } return ai; };
const status = (k, v, bad) => { $("#status").textContent = k ? t(k, v) : ""; $("#status").className = "status small" + (bad ? " bad" : ""); };
const name = l => KIT.lang === "sv" ? (SV[l] || l) : l;
const COLORS = ["#5ab0ff", "#46e0a0", "#ffb35a", "#c084fc", "#ff7a85", "#ffd166"];
const colorOf = l => COLORS[[...l].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
async function detect(source, w, h, edge = 288) {
  const a = await getAi(), cv = document.createElement("canvas"), s = Math.min(1, 480 / Math.max(w, h));
  cv.width = Math.round(w * s); cv.height = Math.round(h * s);
  cv.getContext("2d").drawImage(source, 0, 0, cv.width, cv.height);
  const img = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height);
  const r = await a.run("object-detection", MODEL, { data: img.data.buffer, width: img.width, height: img.height }, { threshold: 0.3, shortest_edge: edge }, [img.data.buffer]);
  return r;
}
function draw(w, h) {
  const thr = +$("#thr").value / 100, items = last.filter(b => b.score >= thr), svg = $("#boxes");
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.innerHTML = items.map(b => { const x = b.box.xmin * w, y = b.box.ymin * h, bw = (b.box.xmax - b.box.xmin) * w, bh = (b.box.ymax - b.box.ymin) * h, c = colorOf(b.label), txt = `${name(b.label)} ${Math.round(b.score * 100)} %`;
    return `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" stroke="${c}"/><rect class="lb" x="${x}" y="${Math.max(0, y - 22)}" width="${txt.length * 8 + 10}" height="22" style="fill:${c}"/><text x="${x + 5}" y="${Math.max(0, y - 22) + 16}">${E(txt)}</text>`; }).join("");
  const counts = {}; items.forEach(b => { counts[b.label] = (counts[b.label] || 0) + 1; });
  $("#found").innerHTML = Object.keys(counts).length ? Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([l, n]) => `<li><i style="background:${colorOf(l)}"></i>${E(name(l))}${n > 1 ? ` <b>× ${n}</b>` : ""}</li>`).join("") : `<li class="muted">${E(t("none"))}</li>`;
}
async function loop() {
  const v = $("#video");
  while (looping && v.videoWidth) {
    try { const r = await detect(v, v.videoWidth, v.videoHeight); if (!looping) break; last = r.boxes; draw(v.videoWidth, v.videoHeight); $("#speed").textContent = t("speed", { ms: r.ms }); status("running"); }
    catch (e) { status("err", { e: e.message }, true); break; }
    await new Promise(r => setTimeout(r, 30));
  }
}
async function stopCam() { looping = false; if (stream) stream.getTracks().forEach(tr => tr.stop()); stream = null; $("#video").hidden = true; $("#cam").textContent = t("camOn"); }
$("#cam").addEventListener("click", async () => {
  if (stream) { await stopCam(); status(); return; }
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); }
  catch (e) { status("noCam", null, true); return; }
  const v = $("#video"); v.srcObject = stream; await v.play();
  $("#still").hidden = true; v.hidden = false; $("#ph").hidden = true; $("#cam").textContent = t("camOff");
  status("loading"); looping = true; loop();
});
$("#file").addEventListener("change", e => {
  const f = e.target.files[0]; if (!f) return; stopCam();
  const url = URL.createObjectURL(f), img = new Image();
  img.onload = async () => {
    const cv = $("#still"), s = Math.min(1, 900 / Math.max(img.width, img.height)); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
    cv.hidden = false; $("#video").hidden = true; $("#ph").hidden = true; $("#boxes").innerHTML = ""; status("loading");
    try { const r = await detect(cv, cv.width, cv.height, 512); last = r.boxes; draw(cv.width, cv.height); $("#speed").textContent = t("speed", { ms: r.ms }); status(); }
    catch (err) { status("err", { e: err.message }, true); }
  };
  img.src = url; e.target.value = "";
});
$("#thr").addEventListener("input", () => { $("#thrV").textContent = $("#thr").value + " %"; const v = $("#video"), c = $("#still"); if (!v.hidden && v.videoWidth) draw(v.videoWidth, v.videoHeight); else if (!c.hidden) draw(c.width, c.height); });
KIT.i18n(D, () => { $("#cam").textContent = t(stream ? "camOff" : "camOn"); const c = $("#still"); if (last.length && !c.hidden) draw(c.width, c.height); });
