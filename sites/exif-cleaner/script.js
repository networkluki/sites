/* Bildtvätten: reads metadata (EXIF incl. GPS, XMP, IPTC, comments; PNG text chunks; WebP EXIF/XMP) and strips it losslessly
   at byte level. JPEG keeps ICC/JFIF/Adobe segments and, if needed, a minimal EXIF with only Orientation. Everything is local. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Bildtvätten", h: "Bildtvätten", back: "← Alla sidor", h1: "Bildtvätten",
    lead: "Foton från mobilen innehåller ofta mer än själva bilden. Där kan finnas exakt var och när bilden togs, vilken kamera den togs med, ibland kamerans serienummer och vilken AI-prompt som skapade bilden. Välj bilder för att se vad som finns, och tvätta bort det innan du delar dem.",
    pick: "Välj bilder", demo: "Prova med en exempelbild", cleanAll: "Tvätta alla", drop: "… eller dra och släpp bilder här",
    privacy: "Bilderna läses bara i din webbläsare och laddas aldrig upp. Sidan får inte skicka något, eftersom dess säkerhetsregler bara tillåter anrop till sajten själv.",
    clean: "Tvätta och ladda ner", cleaned: "Tvättad: {a} → {b}. Kvar: {k}.", onlyOrient: "bara orienteringen", nothingLeft: "ingen metadata", nothing: "Ingen metadata hittades. Bilden är redan ren.",
    gpsWarn: "⚠️ Bilden visar var den togs!", map: "Visa platsen på OpenStreetMap", unsupported: "Det här formatet stöds inte ({f}). Gör om bilden till JPEG eller PNG först.", heic: "HEIC från iPhone stöds inte i webbläsare. Dela bilden som JPEG i stället.",
    g: { place: "Plats", camera: "Kamera", time: "Tid", soft: "Program och upphov", ai: "AI-generering", other: "Övrigt" },
    f: { gps: "GPS-position", alt: "Höjd", dir: "Riktning", gpsTime: "GPS-tid", make: "Tillverkare", model: "Modell", lens: "Objektiv", serial: "Kamerans serienummer", lensSerial: "Objektivets serienummer", uid: "Unikt bild-id", owner: "Ägare", dt: "Datum", dto: "Fotograferad", tz: "Tidszon", soft: "Program", artist: "Fotograf", copy: "Upphovsrätt", orient: "Orientering", exp: "Exponering", fnum: "Bländare", iso: "ISO", focal: "Brännvidd", maker: "Tillverkarens egna data", thumb: "Inbäddad miniatyrbild", xmp: "XMP-data", iptc: "IPTC-data", comment: "Kommentar", text: "Textfält", size: "Storlek" },
    present: "finns", bytes: "{n} byte" },
  en: { title: "Image cleaner", h: "Image cleaner", back: "← All sites", h1: "Image cleaner",
    lead: "Photos from your phone often contain more than the picture. There may be exactly where and when it was taken, which camera took it, sometimes the camera's serial number and which AI prompt created the image. Pick images to see what is there, and clean it away before you share them.",
    pick: "Pick images", demo: "Try with a sample image", cleanAll: "Clean all", drop: "… or drag and drop images here",
    privacy: "The images are only read in your browser and never uploaded. The page cannot send anything, because its security rules only allow requests to the site itself.",
    clean: "Clean and download", cleaned: "Cleaned: {a} → {b}. Left: {k}.", onlyOrient: "only the orientation", nothingLeft: "no metadata", nothing: "No metadata found. The image is already clean.",
    gpsWarn: "⚠️ The image shows where it was taken!", map: "Show the place on OpenStreetMap", unsupported: "This format is not supported ({f}). Convert the image to JPEG or PNG first.", heic: "HEIC from iPhone is not supported in browsers. Share the image as JPEG instead.",
    g: { place: "Place", camera: "Camera", time: "Time", soft: "Software and author", ai: "AI generation", other: "Other" },
    f: { gps: "GPS position", alt: "Altitude", dir: "Direction", gpsTime: "GPS time", make: "Make", model: "Model", lens: "Lens", serial: "Camera serial number", lensSerial: "Lens serial number", uid: "Unique image id", owner: "Owner", dt: "Date", dto: "Taken", tz: "Time zone", soft: "Software", artist: "Photographer", copy: "Copyright", orient: "Orientation", exp: "Exposure", fnum: "Aperture", iso: "ISO", focal: "Focal length", maker: "Maker notes", thumb: "Embedded thumbnail", xmp: "XMP data", iptc: "IPTC data", comment: "Comment", text: "Text field", size: "Size" },
    present: "present", bytes: "{n} bytes" }
};
const GROUP = { gps: "place", alt: "place", dir: "place", gpsTime: "place", make: "camera", model: "camera", lens: "camera", serial: "camera", lensSerial: "camera", uid: "camera", owner: "camera", exp: "camera", fnum: "camera", iso: "camera", focal: "camera", dt: "time", dto: "time", tz: "time", soft: "soft", artist: "soft", copy: "soft", ai: "ai", orient: "other", maker: "other", thumb: "other", xmp: "other", iptc: "other", comment: "other", text: "other" };
const SENSITIVE = new Set(["gps", "alt", "gpsTime", "serial", "lensSerial", "uid", "owner", "artist", "ai"]);

/* ---------- TIFF / EXIF reader ---------- */
function readTiff(dv, base) {
  const le = dv.getUint16(base) === 0x4949, u16 = o => dv.getUint16(base + o, le), u32 = o => dv.getUint32(base + o, le);
  const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  function ifd(off) {
    const out = {}; if (!off || base + off + 2 > dv.byteLength) return { tags: out, next: 0 };
    const n = u16(off);
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12; if (base + e + 12 > dv.byteLength) break;
      const tag = u16(e), type = u16(e + 2), count = u32(e + 4), sz = (SIZE[type] || 1) * count, vo = sz > 4 ? u32(e + 8) : e + 8;
      if (base + vo + sz > dv.byteLength) continue;
      let val;
      if (type === 2) { let s = ""; for (let k = 0; k < count; k++) { const c = dv.getUint8(base + vo + k); if (!c) break; s += String.fromCharCode(c); } try { val = decodeURIComponent(escape(s)); } catch (er) { val = s; } }
      else if (type === 3) val = Array.from({ length: count }, (_, k) => u16(vo + k * 2));
      else if (type === 4 || type === 9) val = Array.from({ length: count }, (_, k) => u32(vo + k * 4));
      else if (type === 5 || type === 10) val = Array.from({ length: count }, (_, k) => { const a = u32(vo + k * 8), b = u32(vo + k * 8 + 4); return b ? a / b : 0; });
      else val = { bytes: sz };
      out[tag] = val;
    }
    return { tags: out, next: u32(off + 2 + n * 12) };
  }
  const i0 = ifd(u32(4)), exif = i0.tags[0x8769] ? ifd(i0.tags[0x8769][0]).tags : {}, gps = i0.tags[0x8825] ? ifd(i0.tags[0x8825][0]).tags : {};
  return { ifd0: i0.tags, exif, gps, thumb: !!i0.next };
}
const one = v => Array.isArray(v) ? v[0] : v;
function exifFields(x, add) {
  const s = (k, v) => { if (v != null && v !== "" && !(typeof v === "string" && !v.trim())) add(k, v); };
  s("make", x.ifd0[0x010F]); s("model", x.ifd0[0x0110]); s("soft", x.ifd0[0x0131]); s("dt", x.ifd0[0x0132]); s("artist", x.ifd0[0x013B]); s("copy", x.ifd0[0x8298]);
  if (x.ifd0[0x0112]) s("orient", one(x.ifd0[0x0112]));
  const e = x.exif;
  s("dto", e[0x9003]); s("tz", e[0x9011] || e[0x9010]); s("lens", [e[0xA433], e[0xA434]].filter(Boolean).join(" ")); s("serial", e[0xA431]); s("lensSerial", e[0xA435]); s("uid", e[0xA420]); s("owner", e[0xA430]);
  if (e[0x829A]) { const v = one(e[0x829A]); s("exp", v >= 1 ? v + " s" : "1/" + Math.round(1 / v) + " s"); }
  if (e[0x829D]) s("fnum", "f/" + one(e[0x829D]).toFixed(1));
  if (e[0x8827]) s("iso", one(e[0x8827]));
  if (e[0x920A]) s("focal", one(e[0x920A]).toFixed(1) + " mm");
  if (e[0x927C]) s("maker", t("bytes", { n: e[0x927C].bytes }));
  const g = x.gps;
  if (g[2] && g[4]) {
    const dms = a => a[0] + a[1] / 60 + a[2] / 3600, lat = dms(g[2]) * (g[1] === "S" ? -1 : 1), lon = dms(g[4]) * (g[3] === "W" ? -1 : 1);
    add("gps", `${lat.toFixed(6)}, ${lon.toFixed(6)}`, { lat, lon });
  }
  if (g[6]) s("alt", one(g[6]).toFixed(1) + " m");
  if (g[17]) s("dir", Math.round(one(g[17])) + "°");
  if (g[29] || g[7]) s("gpsTime", [g[29], g[7] ? g[7].map(v => String(Math.floor(v)).padStart(2, "0")).join(":") + " UTC" : ""].filter(Boolean).join(" "));
  if (x.thumb) add("thumb", t("present"));
}

/* ---------- format parsers ---------- */
function parseJpeg(buf) {
  const dv = new DataView(buf), segs = []; let o = 2;
  while (o + 4 <= dv.byteLength) {
    if (dv.getUint8(o) !== 0xFF) { o++; continue; }
    const m = dv.getUint8(o + 1);
    if (m === 0xD8 || (m >= 0xD0 && m <= 0xD7) || m === 0x01 || m === 0xFF) { o += m === 0xFF ? 1 : 2; continue; }
    if (m === 0xD9) break;
    const len = dv.getUint16(o + 2); segs.push({ m, off: o, len: len + 2 });
    if (m === 0xDA) { segs.push({ m: "data", off: o + len + 2, len: dv.byteLength - (o + len + 2) }); break; }
    o += len + 2;
  }
  return segs;
}
const ascii = (u8, o, n) => String.fromCharCode(...u8.subarray(o, o + n));
function analyse(buf, name, type) {
  const u8 = new Uint8Array(buf), found = [], add = (k, v, extra) => found.push({ k, v, extra });
  let fmt = null, orient = 1;
  if (u8[0] === 0xFF && u8[1] === 0xD8) {
    fmt = "jpeg";
    for (const s of parseJpeg(buf)) {
      if (s.m === 0xE1 && ascii(u8, s.off + 4, 6) === "Exif\0\0") { try { const x = readTiff(new DataView(buf), s.off + 10); exifFields(x, add); orient = one(x.ifd0[0x0112]) || 1; } catch (e) {} }
      else if (s.m === 0xE1 && ascii(u8, s.off + 4, 28).startsWith("http://ns.adobe.com/xap/1.0/")) {
        const xmp = new TextDecoder().decode(u8.subarray(s.off + 33, s.off + s.len));
        add("xmp", t("bytes", { n: s.len }));
        const tool = /CreatorTool(?:>|=")([^<"]+)/.exec(xmp); if (tool) add("soft", tool[1]);
        if (/c2pa|DigitalSourceType[^>]*trainedAlgorithmicMedia|ai:|parameters/i.test(xmp)) add("ai", "XMP: " + ((/DigitalSourceType(?:>|=")([^<"]+)/.exec(xmp) || [])[1] || "AI"));
      }
      else if (s.m === 0xED) add("iptc", t("bytes", { n: s.len }));
      else if (s.m === 0xFE) add("comment", new TextDecoder().decode(u8.subarray(s.off + 4, s.off + s.len)).slice(0, 200));
    }
  } else if (ascii(u8, 1, 3) === "PNG") {
    fmt = "png"; let o = 8; const dv = new DataView(buf);
    while (o + 12 <= u8.length) {
      const len = dv.getUint32(o), ty = ascii(u8, o + 4, 4), d = u8.subarray(o + 8, o + 8 + len);
      if (ty === "tEXt" || ty === "iTXt" || ty === "zTXt") {
        const z = d.indexOf(0), key = ascii(d, 0, z);
        let val = ty === "tEXt" ? new TextDecoder("latin1").decode(d.subarray(z + 1)) : ty === "iTXt" && d[z + 1] === 0 ? (() => { let p = z + 3; p = d.indexOf(0, p) + 1; p = d.indexOf(0, p) + 1; return new TextDecoder().decode(d.subarray(p)); })() : t("bytes", { n: len });
        const isAi = /^(parameters|prompt|workflow|Comment|Dream|sd-metadata|invokeai)/i.test(key) && /steps|seed|sampler|prompt|cfg/i.test(val);
        if (/XML:com.adobe.xmp/.test(key)) add("xmp", t("bytes", { n: len }));
        else add(isAi ? "ai" : "text", `${key}: ${val.slice(0, 300)}${val.length > 300 ? " …" : ""}`);
      } else if (ty === "eXIf") { try { exifFields(readTiff(new DataView(buf), o + 8), add); } catch (e) {} }
      else if (ty === "tIME") add("dt", `${dv.getUint16(o + 8)}-${String(d[2]).padStart(2, "0")}-${String(d[3]).padStart(2, "0")} ${String(d[4]).padStart(2, "0")}:${String(d[5]).padStart(2, "0")}`);
      if (ty === "IEND") break;
      o += 12 + len;
    }
  } else if (ascii(u8, 0, 4) === "RIFF" && ascii(u8, 8, 4) === "WEBP") {
    fmt = "webp"; let o = 12; const dv = new DataView(buf);
    while (o + 8 <= u8.length) {
      const ty = ascii(u8, o, 4), len = dv.getUint32(o + 4, true);
      if (ty === "EXIF") { const start = ascii(u8, o + 8, 6) === "Exif\0\0" ? o + 14 : o + 8; try { exifFields(readTiff(dv, start), add); } catch (e) {} }
      if (ty === "XMP ") add("xmp", t("bytes", { n: len }));
      o += 8 + len + (len & 1);
    }
  } else if (/heic|heif/i.test(type) || /\.hei[cf]$/i.test(name) || ascii(u8, 4, 8).startsWith("ftyphei")) fmt = "heic";
  return { fmt, found, orient };
}

/* ---------- cleaners ---------- */
function minimalExif(orient) {
  const b = new Uint8Array(36), dv = new DataView(b.buffer);
  b.set([0xFF, 0xE1]); dv.setUint16(2, 34); b.set([0x45, 0x78, 0x69, 0x66, 0, 0], 4); b.set([0x4D, 0x4D, 0, 0x2A], 10); dv.setUint32(14, 8);
  dv.setUint16(18, 1); dv.setUint16(20, 0x0112); dv.setUint16(22, 3); dv.setUint32(24, 1); dv.setUint16(28, orient); dv.setUint32(32, 0);
  return b;
}
function cleanJpeg(buf, orient) {
  const u8 = new Uint8Array(buf), parts = [u8.subarray(0, 2)];
  for (const s of parseJpeg(buf)) {
    const keep = s.m === "data" || s.m === 0xE0 || s.m === 0xE2 || s.m === 0xEE || (typeof s.m === "number" && (s.m < 0xE0 || (s.m > 0xEF && s.m !== 0xFE)));
    if (s.m === 0xE0 && orient > 1 && parts.length === 1) { parts.push(u8.subarray(s.off, s.off + s.len)); parts.push(minimalExif(orient)); continue; }
    if (keep) parts.push(u8.subarray(s.off, s.off + s.len));
  }
  if (orient > 1 && !parts.some(p => p[0] === 0xFF && p[1] === 0xE1)) parts.splice(1, 0, minimalExif(orient));
  return new Blob(parts, { type: "image/jpeg" });
}
function cleanPng(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf), parts = [u8.subarray(0, 8)]; let o = 8;
  while (o + 12 <= u8.length) { const len = dv.getUint32(o), ty = ascii(u8, o + 4, 4); if (!["tEXt", "iTXt", "zTXt", "eXIf", "tIME"].includes(ty)) parts.push(u8.subarray(o, o + 12 + len)); if (ty === "IEND") break; o += 12 + len; }
  return new Blob(parts, { type: "image/png" });
}
function cleanWebp(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf), chunks = []; let o = 12;
  while (o + 8 <= u8.length) { const ty = ascii(u8, o, 4), len = dv.getUint32(o + 4, true), end = o + 8 + len + (len & 1); if (ty !== "EXIF" && ty !== "XMP ") chunks.push(u8.slice(o, Math.min(end, u8.length))); o = end; }
  const vp8x = chunks.find(c => ascii(c, 0, 4) === "VP8X"); if (vp8x) vp8x[8] &= ~(0x08 | 0x04);
  const size = 4 + chunks.reduce((a, c) => a + c.length, 0), head = new Uint8Array(12); head.set(u8.subarray(0, 12)); new DataView(head.buffer).setUint32(4, size, true);
  return new Blob([head, ...chunks], { type: "image/webp" });
}

/* ---------- UI ---------- */
const items = [];
const kb = n => n < 1024 ? t("bytes", { n }) : (n / 1024).toFixed(1).replace(".", KIT.lang === "sv" ? "," : ".") + " kB";
async function addFile(file) {
  const buf = await file.arrayBuffer(), res = analyse(buf, file.name, file.type);
  items.push({ file, buf, res, cleaned: null, url: URL.createObjectURL(file) }); render();
}
function fieldsHtml(found) {
  if (!found.length) return `<p class="ok small">${E(t("nothing"))}</p>`;
  const G = t("g"), F = t("f"), groups = {};
  found.forEach(f => { const g = f.k === "ai" ? "ai" : GROUP[f.k] || "other"; (groups[g] = groups[g] || []).push(f); });
  return ["place", "camera", "time", "ai", "soft", "other"].filter(g => groups[g]).map(g => `<div class="grp g-${g}"><h3>${E(G[g])}</h3><dl>${groups[g].map(f => `<dt>${E(f.k === "ai" ? "AI" : F[f.k] || f.k)}</dt><dd class="${SENSITIVE.has(f.k) ? "sens" : ""}">${E(String(f.v))}${f.extra ? ` <a href="https://www.openstreetmap.org/?mlat=${f.extra.lat.toFixed(6)}&amp;mlon=${f.extra.lon.toFixed(6)}#map=16/${f.extra.lat.toFixed(5)}/${f.extra.lon.toFixed(5)}" target="_blank" rel="noopener noreferrer">${E(t("map"))} ↗</a>` : ""}</dd>`).join("")}</dl></div>`).join("");
}
function render() {
  $("#cleanAll").hidden = items.filter(i => i.res.fmt && i.res.fmt !== "heic").length < 2;
  $("#list").innerHTML = items.map((it, i) => {
    const r = it.res, gps = r.found.some(f => f.k === "gps");
    const body = !r.fmt ? `<p class="bad">${E(t("unsupported", { f: it.file.type || it.file.name.split(".").pop() }))}</p>` : r.fmt === "heic" ? `<p class="bad">${E(t("heic"))}</p>`
      : `${gps ? `<p class="warn">${E(t("gpsWarn"))}</p>` : ""}${fieldsHtml(r.found)}
         <div class="row"><button type="button" class="primary" data-clean="${i}">${E(t("clean"))}</button>${it.cleaned ? `<a class="btn" href="${it.cleaned.url}" download="${E(it.cleaned.name)}">⬇ ${E(it.cleaned.name)}</a>` : ""}</div>
         ${it.cleaned ? `<p class="ok small">${E(t("cleaned", { a: kb(it.buf.byteLength), b: kb(it.cleaned.size), k: it.cleaned.left }))}</p>` : ""}`;
    return `<section class="card item"><div class="thumb">${r.fmt && r.fmt !== "heic" ? `<img src="${it.url}" alt="">` : ""}</div><div class="meta"><h2>${E(it.file.name)} <small class="muted">${E(kb(it.buf.byteLength))}</small></h2>${body}</div></section>`;
  }).join("");
}
async function clean(i) {
  const it = items[i], r = it.res;
  const blob = r.fmt === "jpeg" ? cleanJpeg(it.buf, r.orient) : r.fmt === "png" ? cleanPng(it.buf) : cleanWebp(it.buf);
  const after = analyse(await blob.arrayBuffer(), it.file.name, blob.type).found.filter(f => !(f.k === "orient"));
  const left = after.length ? after.map(f => t("f")[f.k] || f.k).join(", ") : r.orient > 1 ? t("onlyOrient") : t("nothingLeft");
  if (it.cleaned) URL.revokeObjectURL(it.cleaned.url);
  const name = it.file.name.replace(/(\.[^.]+)?$/, m => (KIT.lang === "sv" ? "-tvattad" : "-clean") + (m || ".jpg"));
  it.cleaned = { url: URL.createObjectURL(blob), size: blob.size, name, left };
  render();
}
$("#list").addEventListener("click", e => { const b = e.target.closest("[data-clean]"); if (b) clean(+b.dataset.clean); });
$("#cleanAll").addEventListener("click", async () => { for (let i = 0; i < items.length; i++) if (items[i].res.fmt && items[i].res.fmt !== "heic") await clean(i); });
$("#files").addEventListener("change", async e => { for (const f of e.target.files) await addFile(f); e.target.value = ""; });
const drop = $("#drop");
["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("on"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("on"); }));
drop.addEventListener("drop", async e => { for (const f of e.dataTransfer.files) await addFile(f); });

/* ---------- demo image with made-up metadata ---------- */
function tiffWriter(entries0, exifEntries, gpsEntries) {
  // big-endian TIFF with IFD0 (+ Exif and GPS sub-IFDs); entries: [tag, type, value]
  const blocks = []; let heapStart = 0;
  const ifds = [entries0.slice(), exifEntries, gpsEntries];
  if (exifEntries.length) ifds[0].push([0x8769, 4, 0]); if (gpsEntries.length) ifds[0].push([0x8825, 4, 0]);
  ifds[0].sort((a, b) => a[0] - b[0]);
  const ifdSize = es => 2 + es.length * 12 + 4, sizes = ifds.map(es => es.length ? ifdSize(es) : 0);
  const offs = [8, 8 + sizes[0], 8 + sizes[0] + sizes[1]]; heapStart = offs[2] + sizes[2];
  const heap = []; let heapLen = 0;
  const enc = (type, v) => { if (type === 2) return new TextEncoder().encode(v + "\0"); if (type === 3) { const b = new Uint8Array(2 * v.length); v.forEach((x, i) => new DataView(b.buffer).setUint16(i * 2, x)); return b; } if (type === 4) { const b = new Uint8Array(4 * v.length); v.forEach((x, i) => new DataView(b.buffer).setUint32(i * 4, x)); return b; } if (type === 5) { const b = new Uint8Array(8 * v.length); v.forEach(([n, d], i) => { new DataView(b.buffer).setUint32(i * 8, n); new DataView(b.buffer).setUint32(i * 8 + 4, d); }); return b; } return new Uint8Array(0); };
  const total = () => heapStart + heapLen, out = [];
  ifds.forEach((es, k) => {
    if (!es.length) return;
    const b = new Uint8Array(ifdSize(es)), dv = new DataView(b.buffer); dv.setUint16(0, es.length);
    es.forEach(([tag, type, v], i) => {
      let val = tag === 0x8769 ? [offs[1]] : tag === 0x8825 ? [offs[2]] : v;
      const data = enc(type, Array.isArray(val) || type === 2 ? val : [val]), cnt = type === 2 ? data.length : (Array.isArray(val) ? val.length : 1), e = 2 + i * 12;
      dv.setUint16(e, tag); dv.setUint16(e + 2, type); dv.setUint32(e + 4, cnt);
      if (data.length <= 4) b.set(data, e + 8); else { dv.setUint32(e + 8, total()); heap.push(data); heapLen += data.length + (data.length & 1); if (data.length & 1) heap.push(new Uint8Array(1)); }
    });
    out.push(b);
  });
  const head = new Uint8Array([0x4D, 0x4D, 0, 0x2A, 0, 0, 0, 8]);
  const parts = [head, ...out, ...heap], len = parts.reduce((a, p) => a + p.length, 0), tiff = new Uint8Array(len); let o = 0; parts.forEach(p => { tiff.set(p, o); o += p.length; });
  return tiff;
}
$("#demo").addEventListener("click", () => {
  const c = document.createElement("canvas"); c.width = 480; c.height = 320; const g = c.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, 320); sky.addColorStop(0, "#8ec5ff"); sky.addColorStop(1, "#fbe3b8"); g.fillStyle = sky; g.fillRect(0, 0, 480, 320);
  g.fillStyle = "#2f6b3a"; g.fillRect(0, 230, 480, 90); g.fillStyle = "#c9b08a"; g.fillRect(120, 120, 240, 110); g.fillStyle = "#8a6d4a"; for (let i = 0; i < 9; i++) g.fillRect(132 + i * 26, 140, 12, 70);
  g.fillStyle = "#1d3a5f"; g.font = "bold 22px system-ui"; g.fillText(KIT.lang === "sv" ? "Exempelbild – påhittad plats" : "Sample image – made-up place", 80, 280);
  c.toBlob(async jpg => {
    const u8 = new Uint8Array(await jpg.arrayBuffer());
    const tiff = tiffWriter([[0x010F, 2, "Exempelkamera AB"], [0x0110, 2, "Fotomodell X9"], [0x0112, 3, 1], [0x0131, 2, "Bildapp 4.2"], [0x0132, 2, "2026:06:21 14:32:07"], [0x013B, 2, "Anna Andersson"]],
      [[0x9003, 2, "2026:06:21 14:32:07"], [0xA431, 2, "SN-48213377"], [0xA434, 2, "26 mm f/1.8"]],
      [[1, 2, "N"], [2, 5, [[59, 1], [19, 1], [3180, 100]]], [3, 2, "E"], [4, 5, [[18, 1], [4, 1], [1110, 100]]], [6, 5, [[2100, 100]]]]);
    const app1 = new Uint8Array(4 + 6 + tiff.length); app1.set([0xFF, 0xE1]); new DataView(app1.buffer).setUint16(2, 2 + 6 + tiff.length); app1.set([0x45, 0x78, 0x69, 0x66, 0, 0], 4); app1.set(tiff, 10);
    const file = new File([u8.subarray(0, 2), app1, u8.subarray(2)], KIT.lang === "sv" ? "exempel-semester.jpg" : "sample-holiday.jpg", { type: "image/jpeg" });
    addFile(file);
  }, "image/jpeg", 0.9);
});
KIT.i18n(D, () => render());
