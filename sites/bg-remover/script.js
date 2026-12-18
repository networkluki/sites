/* Bakgrundsborttagaren: background removal with transformers.js in the shared AI worker (ormbg, Apache 2.0).
   The image is scaled to at most 1024 px for the model; the mask is scaled back up. (BiRefNet lite was tried too but
   runs out of memory in the WebAssembly runtime.) */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Bakgrundsborttagaren", h: "Bakgrundsborttagaren", back: "← Alla sidor", h1: "Bakgrundsborttagaren",
    lead: "Välj ett foto så tar en AI-modell i din webbläsare bort bakgrunden. Bilden laddas aldrig upp. Byt sedan till en ny bakgrund eller spara motivet som en genomskinlig PNG.",
    pick: "Välj en bild", cam: "📷 Ta en bild", dropL: "… eller dra och släpp den här", snap: "Ta bilden", camClose: "Avbryt",
    loading: "Laddar ner modellen ({p} av {t} MB). Det görs bara första gången.", working: "Tar bort bakgrunden …", done: "Klart på {s} sekunder ({w} × {h} bildpunkter).", camErr: "Kameran gick inte att starta: {e}", imgErr: "Bilden gick inte att läsa.", err: "Något gick fel: {e}",
    resH: "Resultat", before: "Före", after: "Efter", origA: "Originalbilden", outA: "Bilden utan bakgrund", bgA: "Ny bakgrund", bgL: "Bakgrund:", bgNone: "Genomskinlig", bgWhite: "Vit", bgBlack: "Svart", bgBlur: "Suddig", bgMask: "Visa masken", colorL: "Egen färg", edgeL: "Kantskärpa", dlPng: "⬇ Spara PNG", dlJpg: "⬇ Spara JPG",
    aboutH: "Så fungerar det",
    a1: "Modellen har tränats på hundratusentals bilder där motivet är utmålat. För varje bildpunkt gissar den hur säkert det är att punkten hör till motivet, från 0 till 255. Det blir bildens genomskinlighet, den så kallade masken.",
    a2: "Modellen heter ormbg (44 MB, Apache 2.0) och är bäst på människor, men fungerar ofta också på djur och föremål med tydliga kanter. Den laddas ner från Hugging Face första gången och sparas sedan i webbläsaren.",
    a3: "Bilden skalas ner till högst 1 024 bildpunkter innan modellen räknar, och masken skalas sedan upp till bildens storlek. Hår, glas och genomskinliga saker är svårast. Kantskärpan gör övergången hårdare eller mjukare.",
    a4: "Sidan får inte skicka något, eftersom dess säkerhetsregler bara tillåter anrop till sajten själv. Det enda som laddas ner är modellen och programmet som kör den." },
  en: { title: "Background remover", h: "Background remover", back: "← All sites", h1: "Background remover",
    lead: "Pick a photo and an AI model in your browser removes the background. The image is never uploaded. Then switch to a new background or save the subject as a transparent PNG.",
    pick: "Choose an image", cam: "📷 Take a photo", dropL: "… or drag and drop it here", snap: "Take the photo", camClose: "Cancel",
    loading: "Downloading the model ({p} of {t} MB). This only happens the first time.", working: "Removing the background …", done: "Done in {s} seconds ({w} × {h} pixels).", camErr: "The camera could not be started: {e}", imgErr: "The image could not be read.", err: "Something went wrong: {e}",
    resH: "Result", before: "Before", after: "After", origA: "The original image", outA: "The image without background", bgA: "New background", bgL: "Background:", bgNone: "Transparent", bgWhite: "White", bgBlack: "Black", bgBlur: "Blurred", bgMask: "Show the mask", colorL: "Own colour", edgeL: "Edge sharpness", dlPng: "⬇ Save PNG", dlJpg: "⬇ Save JPG",
    aboutH: "How it works",
    a1: "The model has been trained on hundreds of thousands of images with the subject marked out. For every pixel it guesses how sure it is that the pixel belongs to the subject, from 0 to 255. That becomes the image's transparency, the so-called mask.",
    a2: "The model is called ormbg (44 MB, Apache 2.0) and works best with people, but often also with animals and objects with clear edges. It is downloaded from Hugging Face the first time and then kept in the browser.",
    a3: "The image is scaled down to at most 1,024 pixels before the model runs, and the mask is then scaled up to the image size. Hair, glass and see-through things are hardest. Edge sharpness makes the transition harder or softer.",
    a4: "The page cannot send anything, because its security rules only allow requests to the site itself. The only downloads are the model and the program that runs it." }
};
const MODEL = ["onnx-community/ormbg-ONNX", "q8"];
const MAXOUT = 2048, MAXMODEL = 1024;
let ai = null, src = null, maskC = null, bg = "none", busy = false, stream = null, name = "bild";
async function getAi() {
  if (ai) return ai; ai = await import("../_kit/ai.js");
  ai.progressTracker(p => { if (!busy) return; const box = $("#prog"); if (!p || p.ratio >= 1) { box.hidden = true; return; } box.hidden = false; $("#bar").style.width = (p.ratio * 100).toFixed(1) + "%"; $("#progT").textContent = t("loading", { p: (p.loaded / 1e6).toFixed(0), t: (p.total / 1e6).toFixed(0) }); });
  return ai;
}
function err(m) { const e = $("#err"); e.textContent = m || ""; e.hidden = !m; }
const fit = (w, h, max) => { const s = Math.min(1, max / Math.max(w, h)); return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))]; };
async function useImage(bitmap, nm) {
  if (busy) return; err(""); name = (nm || "bild").replace(/\.[^.]+$/, "");
  const [w, h] = fit(bitmap.width, bitmap.height, MAXOUT); src = document.createElement("canvas"); src.width = w; src.height = h; src.getContext("2d").drawImage(bitmap, 0, 0, w, h);
  const o = $("#orig"); o.width = w; o.height = h; o.getContext("2d").drawImage(src, 0, 0);
  $("#res").hidden = false; maskC = null; draw(); await removeBg();
}
async function removeBg() {
  if (!src) return; busy = true; $("#status").textContent = t("working"); const t0 = performance.now();
  try {
    const a = await getAi(), [w, h] = fit(src.width, src.height, MAXMODEL), c = document.createElement("canvas"); c.width = w; c.height = h;
    const cx = c.getContext("2d", { willReadFrequently: true }); cx.drawImage(src, 0, 0, w, h); const img = cx.getImageData(0, 0, w, h);
    const [model, dtype] = MODEL;
    const r = await a.run("background-removal", model, { data: img.data.buffer, width: w, height: h }, { dtype }, [img.data.buffer]);
    maskC = document.createElement("canvas"); maskC.width = r.width; maskC.height = r.height;
    const md = new ImageData(r.width, r.height); for (let i = 0; i < r.alpha.length; i++) { md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = 255; md.data[i * 4 + 3] = r.alpha[i]; }
    maskC.getContext("2d").putImageData(md, 0, 0); maskC.raw = r.alpha;
    $("#status").textContent = t("done", { s: ((performance.now() - t0) / 1000).toFixed(1).replace(".", KIT.lang === "sv" ? "," : "."), w: src.width, h: src.height });
    draw();
  } catch (e) { err(t("err", { e: e.message })); $("#status").textContent = ""; }
  finally { busy = false; $("#prog").hidden = true; }
}
/* alpha curve for edge sharpness, applied to a full-size copy of the mask */
function sizedMask() {
  const k = +$("#edge").value, m = document.createElement("canvas"); m.width = src.width; m.height = src.height;
  const c = m.getContext("2d", { willReadFrequently: true }); c.imageSmoothingQuality = "high"; c.drawImage(maskC, 0, 0, m.width, m.height);
  const d = c.getImageData(0, 0, m.width, m.height); for (let i = 3; i < d.data.length; i += 4) d.data[i] = Math.max(0, Math.min(255, (d.data[i] - 128) * k + 128));
  c.putImageData(d, 0, 0); return m;
}
function draw() {
  const out = $("#out"); if (!src) return; out.width = src.width; out.height = src.height; const c = out.getContext("2d");
  c.clearRect(0, 0, out.width, out.height);
  if (!maskC) { c.globalAlpha = 0.35; c.drawImage(src, 0, 0); c.globalAlpha = 1; return; }
  const m = sizedMask();
  if (bg === "mask") { c.fillStyle = "#000"; c.fillRect(0, 0, out.width, out.height); c.drawImage(m, 0, 0); return; }
  const fg = document.createElement("canvas"); fg.width = src.width; fg.height = src.height; const f = fg.getContext("2d");
  f.drawImage(src, 0, 0); f.globalCompositeOperation = "destination-in"; f.drawImage(m, 0, 0);
  if (bg === "white" || bg === "black" || bg === "color") { c.fillStyle = bg === "color" ? $("#color").value : bg; c.fillRect(0, 0, out.width, out.height); }
  if (bg === "blur") { c.filter = `blur(${Math.round(Math.max(out.width, out.height) / 90)}px)`; c.drawImage(src, 0, 0); c.filter = "none"; }
  c.drawImage(fg, 0, 0);
}
function download(type) {
  const out = $("#out"); if (!maskC) return;
  let canvas = out;
  if (type === "image/jpeg" && bg === "none") { canvas = document.createElement("canvas"); canvas.width = out.width; canvas.height = out.height; const c = canvas.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, canvas.width, canvas.height); c.drawImage(out, 0, 0); }
  canvas.toBlob(b => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `${name}-${type === "image/png" ? "utan-bakgrund.png" : "ny-bakgrund.jpg"}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); }, type, 0.92);
}
/* ---------- inputs ---------- */
async function fromFile(f) { try { await useImage(await createImageBitmap(f), f.name); } catch (e) { err(t("imgErr")); } }
$("#file").addEventListener("change", e => { const f = e.target.files[0]; if (f) fromFile(f); e.target.value = ""; });
const drop = $("#drop");
["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("on"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("on"); }));
drop.addEventListener("drop", e => { const f = e.dataTransfer.files[0]; if (f) fromFile(f); });
$("#camBtn").addEventListener("click", async () => {
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 } }, audio: false }); const v = $("#video"); v.srcObject = stream; await v.play(); $("#camWrap").hidden = false; }
  catch (e) { err(t("camErr", { e: e.message || e.name })); }
});
const stopCam = () => { if (stream) stream.getTracks().forEach(tr => tr.stop()); stream = null; $("#camWrap").hidden = true; };
$("#camClose").addEventListener("click", stopCam);
$("#snap").addEventListener("click", async () => { const v = $("#video"), c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0); stopCam(); await useImage(c, "kamera"); });
$$("[data-bg]").forEach(b => b.addEventListener("click", () => { bg = b.dataset.bg; $$("[data-bg]").forEach(x => x.setAttribute("aria-pressed", x === b)); draw(); }));
$("#color").addEventListener("input", () => { bg = "color"; $$("[data-bg]").forEach(x => x.setAttribute("aria-pressed", "false")); draw(); });
$("#edge").addEventListener("input", draw);
$("#dlPng").addEventListener("click", () => download("image/png"));
$("#dlJpg").addEventListener("click", () => download("image/jpeg"));
KIT.i18n(D);
