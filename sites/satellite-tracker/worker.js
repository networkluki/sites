/* Propagates many satellites with SGP4 off the main thread. In: {load: OMM[]} or {tick: ms}. Out: Float32Array of Earth-fixed positions (km). */
import { json2satrec, propagate, gstime, eciToEcf } from "./vendor/satellite.es.js";
let recs = [];
self.onmessage = e => {
  const m = e.data;
  if (m.load) {
    recs = m.load.map(o => { try { return json2satrec(o); } catch (err) { return null; } });
    self.postMessage({ loaded: recs.filter(Boolean).length });
  }
  if (m.tick) {
    const d = new Date(m.tick), g = gstime(d), out = new Float32Array(recs.length * 3);
    let bad = 0;
    recs.forEach((r, i) => {
      const pv = r && propagate(r, d);
      if (!pv || !pv.position || typeof pv.position === "boolean" || !isFinite(pv.position.x)) { out[i * 3] = NaN; bad++; return; }
      const f = eciToEcf(pv.position, g);
      out[i * 3] = f.x; out[i * 3 + 1] = f.y; out[i * 3 + 2] = f.z;
    });
    self.postMessage({ pos: out, bad, t: m.tick }, [out.buffer]);
  }
};
