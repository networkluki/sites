const $ = s => document.querySelector(s), E = KIT.esc;
const D = {
  sv:{title:"QR-delning",h:"QR-delning",back:"← Alla sidor",local:"Allt skapas lokalt i din webbläsare – inget skickas någonstans.",qrA:"QR-kod",ecc:"Felkorrigering",fg:"Färg",bg:"Bakgrund",png:"⬇ PNG",svg:"⬇ SVG",copy:"📋 Kopiera bild",copied:"Kopierad!",
    tabs:{text:"📝 Text / länk",wifi:"📶 Wifi",contact:"👤 Kontakt",mail:"✉️ E-post",sms:"💬 SMS",geo:"📍 Plats"},
    f:{text:"Text eller länk",ssid:"Nätverksnamn (SSID)",pass:"Lösenord",sec:"Säkerhet",hidden:"Dolt nätverk",first:"Förnamn",last:"Efternamn",org:"Företag",phone:"Telefon",email:"E-post",url:"Webbplats",to:"Till",subject:"Ämne",body:"Meddelande",number:"Telefonnummer",lat:"Latitud",lon:"Longitud"},
    wifiTip:"Gäster kan skanna koden med kameran för att ansluta – du behöver inte läsa upp lösenordet. Skriv ut den och sätt upp hemma.",
    info:"Version {v} · {n}×{n} moduler · {c} tecken",tooLong:"För mycket text för en QR-kod.",lowContrast:"⚠️ Låg kontrast – vissa läsare klarar inte koden.",sampleText:"https://nqu97.github.io/"},
  en:{title:"QR share",h:"QR share",back:"← All sites",local:"Everything is generated locally in your browser – nothing is sent anywhere.",qrA:"QR code",ecc:"Error correction",fg:"Colour",bg:"Background",png:"⬇ PNG",svg:"⬇ SVG",copy:"📋 Copy image",copied:"Copied!",
    tabs:{text:"📝 Text / link",wifi:"📶 Wi-Fi",contact:"👤 Contact",mail:"✉️ Email",sms:"💬 SMS",geo:"📍 Location"},
    f:{text:"Text or link",ssid:"Network name (SSID)",pass:"Password",sec:"Security",hidden:"Hidden network",first:"First name",last:"Last name",org:"Company",phone:"Phone",email:"Email",url:"Website",to:"To",subject:"Subject",body:"Message",number:"Phone number",lat:"Latitude",lon:"Longitude"},
    wifiTip:"Guests can scan the code with their camera to connect – no need to read the password aloud. Print it and put it up at home.",
    info:"Version {v} · {n}×{n} modules · {c} characters",tooLong:"Too much text for a QR code.",lowContrast:"⚠️ Low contrast – some readers may fail.",sampleText:"https://nqu97.github.io/"}
};
const t = (k, v) => KIT.t(k, v);
const FIELDS = { text:[["text", "textarea"]], wifi:[["ssid"], ["pass", "password"], ["sec", "select"], ["hidden", "checkbox"]], contact:[["first"], ["last"], ["org"], ["phone", "tel"], ["email", "email"], ["url", "url"]], mail:[["to", "email"], ["subject"], ["body", "textarea"]], sms:[["number", "tel"], ["body", "textarea"]], geo:[["lat", "number"], ["lon", "number"]] };
let tab = "text", vals = {};
const esc = s => String(s || "").replace(/([\;,:"])/g, "\\$1");
function payload(){ const v = vals;
  if (tab === "text") return v.text || "";
  if (tab === "wifi") return `WIFI:T:${v.sec || "WPA"};S:${esc(v.ssid)};${v.sec === "nopass" ? "" : `P:${esc(v.pass)};`}${v.hidden ? "H:true;" : ""};`;
  if (tab === "contact") return ["BEGIN:VCARD", "VERSION:3.0", `N:${esc(v.last)};${esc(v.first)};;;`, `FN:${esc([v.first, v.last].filter(Boolean).join(" "))}`, v.org && `ORG:${esc(v.org)}`, v.phone && `TEL;TYPE=CELL:${v.phone}`, v.email && `EMAIL:${v.email}`, v.url && `URL:${v.url}`, "END:VCARD"].filter(Boolean).join("\n");
  if (tab === "mail") return `mailto:${v.to || ""}?subject=${encodeURIComponent(v.subject || "")}&body=${encodeURIComponent(v.body || "")}`;
  if (tab === "sms") return `SMSTO:${v.number || ""}:${v.body || ""}`;
  if (tab === "geo") return `geo:${v.lat || 0},${v.lon || 0}`; }
function form(){ const F = t("f");
  $("#form").innerHTML = FIELDS[tab].map(([k, type]) => type === "textarea" ? `<label>${E(F[k])}<textarea data-k="${k}" rows="5">${E(vals[k] || "")}</textarea></label>` : type === "select" ? `<label>${E(F[k])}<select data-k="${k}"><option value="WPA">WPA/WPA2/WPA3</option><option value="WEP">WEP</option><option value="nopass">${KIT.lang === "sv" ? "Inget lösenord" : "No password"}</option></select></label>` : type === "checkbox" ? `<label class="row"><input type="checkbox" data-k="${k}" ${vals[k] ? "checked" : ""}> <span>${E(F[k])}</span></label>` : `<label>${E(F[k])}<input data-k="${k}" type="${type || "text"}" value="${E(vals[k] || "")}" autocomplete="off"></label>`).join("") + (tab === "wifi" ? `<p class="small muted">${E(t("wifiTip"))}</p>` : "");
  const s = $("#form select"); if (s) s.value = vals.sec || "WPA"; }
$("#form").addEventListener("input", e => { const k = e.target.dataset.k; if (!k) return; vals[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value; draw(); });
let qr = null;
function draw(){
  const data = payload(), c = $("#qr"), g = c.getContext("2d"), fg = $("#fg").value, bg = $("#bgc").value;
  g.fillStyle = bg; g.fillRect(0, 0, 600, 600); qr = null; if (!data) { $("#info").textContent = ""; return; }
  try { qr = qrcode(0, $("#ecc").value); qr.addData(unescape(encodeURIComponent(data)), "Byte"); qr.make(); } catch (e) { $("#info").textContent = t("tooLong"); return; }
  const n = qr.getModuleCount(), q = 4, s = Math.floor(600 / (n + q * 2)), off = Math.floor((600 - s * n) / 2);
  g.fillStyle = fg; for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (qr.isDark(r, col)) g.fillRect(off + col * s, off + r * s, s, s);
  const lum = h => { const v = parseInt(h.slice(1), 16), ch = [v >> 16, v >> 8 & 255, v & 255].map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * ch[0] + .7152 * ch[1] + .0722 * ch[2]; };
  const cr = (Math.max(lum(fg), lum(bg)) + .05) / (Math.min(lum(fg), lum(bg)) + .05);
  $("#info").innerHTML = E(t("info", { v:(n - 17) / 4, n, c:data.length })) + (cr < 4 || lum(fg) > lum(bg) ? `<br><span class="warn">${E(t("lowContrast"))}</span>` : "");
}
const dl = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
$("#png").onclick = () => $("#qr").toBlob(b => dl(b, "qr.png"));
$("#svg").onclick = () => { if (!qr) return; const n = qr.getModuleCount(), q = 4; let p = ""; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) p += `M${c + q} ${r + q}h1v1h-1z`; dl(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + q * 2} ${n + q * 2}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${$("#bgc").value}"/><path d="${p}" fill="${$("#fg").value}"/></svg>`], { type:"image/svg+xml" }), "qr.svg"); };
$("#copy").onclick = () => $("#qr").toBlob(async b => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png":b })]); $("#copy").textContent = t("copied"); setTimeout(() => $("#copy").textContent = t("copy"), 1500); } catch (e) {} });
["ecc", "fg", "bgc"].forEach(id => $("#" + id).addEventListener("input", draw));
$("#tabs").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; tab = b.dataset.k; tabs(); form(); draw(); });
function tabs(){ $("#tabs").innerHTML = Object.entries(t("tabs")).map(([k, v]) => `<button type="button" role="tab" data-k="${k}" aria-selected="${k === tab}">${E(v)}</button>`).join(""); }
vals.text = "https://nqu97.github.io/";
KIT.i18n(D, () => { tabs(); form(); draw(); });
