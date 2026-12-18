/* Regex inifrån worker: runs the browser's own RegExp so a catastrophic pattern can be stopped by terminating the worker. */
"use strict";
self.onmessage = e => {
  const { id, src, flags, text } = e.data;
  try {
    let f = flags.replace(/[^dgimsuyv]/g, ""); if (!f.includes("d")) f += "d";
    const re = new RegExp(src, f), out = [], t0 = performance.now();
    if (re.global || re.sticky) {
      let m; while ((m = re.exec(text)) && out.length < 1000) { out.push({ i: m.index, s: m[0], g: m.slice(1), gi: m.indices ? m.indices.slice(1) : [], names: m.groups ? Object.keys(m.groups) : [] }); if (m[0] === "") re.lastIndex++; }
    } else { const m = re.exec(text); if (m) out.push({ i: m.index, s: m[0], g: m.slice(1), gi: m.indices ? m.indices.slice(1) : [], names: m.groups ? Object.keys(m.groups) : [] }); }
    self.postMessage({ id, ok: true, matches: out, ms: performance.now() - t0 });
  } catch (err) { self.postMessage({ id, ok: false, error: err.message }); }
};
