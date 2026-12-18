/* Datautforskaren worker: parses CSV text (RFC 4180 quoting), detects the delimiter and decimal comma,
   infers a type per column and computes summary statistics. */
"use strict";
function detectDelim(text) {
  const lines = []; let inQ = false, cur = "";
  for (let i = 0; i < text.length && lines.length < 12; i++) { const c = text[i]; if (c === '"') inQ = !inQ; if (!inQ && (c === "\n")) { lines.push(cur); cur = ""; } else cur += c; }
  if (cur && lines.length < 12) lines.push(cur);
  let best = ",", score = -1;
  for (const d of [",", ";", "\t", "|"]) {
    const counts = lines.filter(l => l.trim()).map(l => { let n = 0, q = false; for (const c of l) { if (c === '"') q = !q; else if (c === d && !q) n++; } return n; });
    if (!counts.length || !counts[0]) continue;
    const same = counts.filter(n => n === counts[0]).length / counts.length, s = counts[0] * same;
    if (s > score) { score = s; best = d; }
  }
  return best;
}
function parseCsv(text, d) {
  const rows = []; let row = [], f = "", q = false, i = 0; const n = text.length;
  while (i < n) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i += 2; continue; } q = false; i++; continue; } f += c; i++; continue; }
    if (c === '"' && f === "") { q = true; i++; continue; }
    if (c === d) { row.push(f); f = ""; i++; continue; }
    if (c === "\r") { i++; continue; }
    if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; i++; continue; }
    f += c; i++;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.length > 1 || (r[0] || "").trim() !== "");
}
const NUM_DOT = /^[-+−]?(\d{1,3}([ \u00a0\u202f]\d{3})+|\d+)(\.\d+)?([eE][-+]?\d+)?\s*%?$/, NUM_COMMA = /^[-+−]?(\d{1,3}([ .\u00a0\u202f]\d{3})+|\d+)(,\d+)?\s*%?$/;
const DATE = /^(\d{4})-(\d{2})(-(\d{2})([ T](\d{2}):(\d{2})(:(\d{2}))?)?)?$/, BOOL = /^(true|false|ja|nej|yes|no|sant|falskt)$/i;
function toNum(s, comma) {
  s = s.trim().replace(/%$/, "").replace(/^−/, "-").replace(/[\s\u00a0\u202f]/g, "");
  if (comma) s = s.replace(/\./g, "").replace(",", ".");
  const v = Number(s); return Number.isFinite(v) ? v : NaN;
}
function toDate(s) { const m = DATE.exec(s.trim()); if (!m) return NaN; return Date.UTC(+m[1], +m[2] - 1, m[4] ? +m[4] : 1, m[6] ? +m[6] : 0, m[7] ? +m[7] : 0, m[9] ? +m[9] : 0); }
const isNA = s => s == null || /^\s*$|^(na|n\/a|null|nan|-|–|\.\.)$/i.test(s);
self.onmessage = e => {
  try {
    const { text, name } = e.data;
    const d = detectDelim(text); const rows = parseCsv(text, d);
    if (rows.length < 1) throw new Error("empty");
    const width = Math.max(...rows.slice(0, 50).map(r => r.length));
    let header = rows[0].map(s => s.trim()), body = rows.slice(1);
    const headerLooksNumeric = header.length && header.every(h => h && (NUM_DOT.test(h) || NUM_COMMA.test(h) || DATE.test(h)));
    if (headerLooksNumeric) { body = rows; header = []; }
    for (let i = 0; i < width; i++) if (!header[i]) header[i] = "#" + (i + 1);
    // decimal comma: only possible when the delimiter is not a comma
    let commaVotes = 0, dotVotes = 0;
    if (d !== ",") for (const r of body.slice(0, 500)) for (const v of r) { const s = (v || "").trim(); if (/^[-+−]?\d+,\d+$/.test(s)) commaVotes++; else if (/^[-+−]?\d+\.\d+$/.test(s)) dotVotes++; }
    const comma = d !== "," && commaVotes > dotVotes;
    const cols = header.map((h, ci) => {
      const raw = body.map(r => r[ci] == null ? "" : r[ci]);
      const non = raw.filter(s => !isNA(s)), sample = non.slice(0, 2000);
      const ratio = re => sample.length ? sample.filter(s => re.test(s.trim())).length / sample.length : 0;
      let type = "text";
      if (sample.length && ratio(comma ? NUM_COMMA : NUM_DOT) >= 0.9) type = "num";
      else if (sample.length && ratio(DATE) >= 0.9) type = "date";
      else if (sample.length && ratio(BOOL) >= 0.9) type = "bool";
      const col = { name: h, type, missing: raw.length - non.length, n: raw.length };
      if (type === "num" || type === "date") {
        const vals = new Float64Array(raw.length); let bad = 0;
        raw.forEach((s, i) => { const v = isNA(s) ? NaN : type === "num" ? toNum(s, comma) : toDate(s); if (!isNA(s) && Number.isNaN(v)) bad++; vals[i] = v; });
        const ok = Array.from(vals).filter(v => !Number.isNaN(v)).sort((a, b) => a - b), k = ok.length;
        col.values = vals; col.bad = bad;
        if (k) {
          const mean = ok.reduce((a, b) => a + b, 0) / k, sd = k > 1 ? Math.sqrt(ok.reduce((a, b) => a + (b - mean) ** 2, 0) / (k - 1)) : 0;
          const med = k % 2 ? ok[(k - 1) / 2] : (ok[k / 2 - 1] + ok[k / 2]) / 2;
          col.stats = { min: ok[0], max: ok[k - 1], mean, sd, med, sum: ok.reduce((a, b) => a + b, 0), count: k, unique: new Set(ok).size };
          const B = 24, lo = ok[0], hi = ok[k - 1], w = (hi - lo) / B || 1, hist = new Array(B).fill(0);
          for (const v of ok) hist[Math.min(B - 1, Math.floor((v - lo) / w))]++;
          col.hist = hist;
        }
      } else {
        const counts = new Map(); for (const s of non) { const v = s.trim(); counts.set(v, (counts.get(v) || 0) + 1); }
        col.values = raw.map(s => isNA(s) ? null : s.trim());
        col.stats = { unique: counts.size, count: non.length, top: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8) };
      }
      return col;
    });
    self.postMessage({ ok: true, name, delim: d, comma, rows: body.length, headerless: headerLooksNumeric, cols }, cols.filter(c => c.values instanceof Float64Array).map(c => c.values.buffer));
  } catch (err) { self.postMessage({ ok: false, error: String(err && err.message || err) }); }
};
