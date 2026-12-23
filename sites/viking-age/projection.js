// The map projection: a conformal cone (Lambert) touching 42° and 64° north, centred on 5° east. The
// same constants were used to make outlines.js. Pure.
const rad = (deg) => (deg * Math.PI) / 180;
const [P1, P2, LON0, LAT0] = [rad(42), rad(64), 5, rad(55)];
const tan = (lat) => Math.tan(Math.PI / 4 + lat / 2);
const N = Math.log(Math.cos(P1) / Math.cos(P2)) / Math.log(tan(P2) / tan(P1));
const F = (Math.cos(P1) * tan(P1) ** N) / N;
const RHO0 = F / tan(LAT0) ** N;
/** [longitude, latitude] to [x, y] in the units of the outlines. */
export function project([lon, lat]) {
  const rho = F / tan(rad(lat)) ** N;
  const angle = N * rad(lon - LON0);
  return [rho * Math.sin(angle) * 1000, (rho * Math.cos(angle) - RHO0) * 1000];
}
export const WHOLE = Object.freeze({ x: -610, y: -320, w: 1360, h: 680 });
/** A view of the given shape (width : height) that holds all the points, with a margin. */
export function viewFor(points, ratio, margin = 0.12) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  let w = Math.max(60, Math.max(...xs) - Math.min(...xs)) * (1 + 2 * margin);
  let h = Math.max(60, Math.max(...ys) - Math.min(...ys)) * (1 + 2 * margin);
  if (w / h < ratio) w = h * ratio;
  else h = w / ratio;
  return { x: (Math.max(...xs) + Math.min(...xs)) / 2 - w / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 - h / 2, w, h };
}
