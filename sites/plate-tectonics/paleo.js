// Where the continents were and may go. Times are in million years: negative is the past, 0 is today,
// positive is the future. Pure; the rotations are in rotations.js.
import { CENTRES, BLOCKS, SWEDEN } from "./continents.js?v=7074266cf0";
import { IDENTITY, compose, normalize, rotate, rotation, slerp, toLonLat, toVec, wrapLon } from "./geo.js?v=7074266cf0";
import { POLES } from "./plates-data.js?v=7074266cf0";
import { EUR_OLDER, FUTURE, OLDER, PAST, ROTATIONS } from "./rotations.js?v=7074266cf0";

export const OLDEST = -340;
/** The futures, and how far each one reaches. The first follows published numbers, the others published words. */
export const FUTURES = Object.freeze({ proxima: 250, novo: 200, aurica: 250, amasia: 200, steady: 50 });
export const FUTURE_IDS = Object.freeze(Object.keys(FUTURES));
export const STEPS = Object.freeze([-335, -300, -250, -200, -150, -100, -50, 0]);

/** Which plate of today each block rides on (for "if today's speeds stay the same"). */
export const RIDES = Object.freeze({ nam: "NA", grn: "NA", sam: "SA", afr: "AF", mad: "SO", arb: "AR", ind: "IN", eur: "EU", sib: "EU", nch: "EU", sea: "EU", irn: "EU", tib: "EU", aus: "AU", nzl: "AU", ant: "AN" });

// Our own arrangement for the futures that are described in words. For each block: where its middle ends
// up [longitude, latitude] and how far it has turned (degrees anticlockwise). See the text on the page.
const PLACES = Object.freeze({
  // The Pacific closes: the Americas meet Asia and Australia on the far side, Africa and Europe behind.
  novo: { nam: [-172, 42, 12], grn: [-146, 66, 20], sam: [-150, -14, 24], afr: [42, 14, -12], mad: [58, -12, 0], arb: [64, 30, -8], ind: [84, 24, 0], eur: [48, 55, -14], sib: [112, 60, -4], nch: [122, 38, 0], sea: [116, 22, 0], irn: [68, 38, -6], tib: [94, 33, 0], aus: [142, 0, 14], nzl: [172, -12, 20], ant: [172, -46, 60] },
  // Both the Atlantic and the Pacific close; a new ocean opens through Asia. The Americas are in the middle.
  aurica: { nam: [-158, 30, 0], grn: [-118, 52, 0], sam: [-128, -18, 6], afr: [-72, 6, 10], mad: [-44, -22, 10], arb: [-46, 26, 12], ind: [-34, 14, 0], eur: [-72, 48, 14], sib: [142, 46, 0], nch: [150, 20, 0], sea: [152, 2, 0], irn: [-42, 38, 10], tib: [132, 10, 0], aus: [176, -16, 0], nzl: [-160, -34, 0], ant: [-128, -52, 40] },
  // The Arctic Ocean closes: all but Antarctica gather around the North Pole.
  amasia: { nam: [-104, 62, 0], grn: [-60, 82, 0], sam: [-92, 24, 6], afr: [24, 34, 0], mad: [52, 12, 0], arb: [50, 46, 0], ind: [80, 42, 0], eur: [24, 68, 0], sib: [110, 78, 0], nch: [116, 58, 0], sea: [116, 42, 0], irn: [56, 54, 0], tib: [88, 54, 0], aus: [142, 24, 0], nzl: [174, 14, 0], ant: [60, -80, 0] },
});
/** The rotation that takes a block's middle to a place and turns it there. */
export function placed(block, [lon, lat, turn]) {
  const [lon0, lat0] = CENTRES[block];
  // Along the meridian to the equator, around the globe, up to the new latitude; then turn on the spot.
  const down = rotation([lon0 + 90, 0], lat0);
  const up = rotation([lon + 90, 0], -lat);
  const around = rotation([0, 90], wrapLon(lon - lon0));
  return normalize(compose(rotation([lon, lat], turn), compose(up, compose(around, down))));
}
const TARGETS = Object.freeze(Object.fromEntries(Object.entries(PLACES).map(([id, set]) => [id, Object.fromEntries(BLOCKS.map((b) => [b, placed(b, set[b])]))])));

const between = (times, rows, t) => {
  let i = 0;
  while (i < times.length - 2 && t > times[i + 1]) i += 1;
  const f = Math.min(1, Math.max(0, (t - times[i]) / (times[i + 1] - times[i])));
  return slerp(normalize(rows[i]), normalize(rows[i + 1]), f);
};
/** Keeps a time inside what a future covers. */
export function clampTime(t, future = "proxima") {
  if (typeof t !== "number" || !Number.isFinite(t)) return 0;
  return Math.round(Math.min(FUTURES[future] ?? 0, Math.max(OLDEST, t)));
}
/** The rotation of a block at a time, as a unit quaternion. */
export function blockRotation(block, t, future = "proxima") {
  const rows = ROTATIONS[block];
  if (!rows) throw new RangeError("unknown block");
  if (t <= 0) return t === 0 ? IDENTITY : between(PAST, rows.past, t);
  if (future === "proxima") return between(FUTURE, rows.future, Math.min(t, FUTURES.proxima));
  if (future === "steady") {
    const [lat, lon, rate] = POLES[RIDES[block]];
    return rotation([lon, lat], rate * Math.min(t, FUTURES.steady));
  }
  const target = TARGETS[future];
  if (!target) throw new RangeError("unknown future");
  return slerp(IDENTITY, target[block], Math.min(1, t / FUTURES[future]));
}
/** Where a point of today, on a block, is at a time. */
export const pointAt = (block, lonLat, t, future) => toLonLat(rotate(blockRotation(block, t, future), toVec(lonLat)));

export const swedenAt = (t, future) => pointAt("eur", SWEDEN, t, future);
/** Sweden's latitude from 540 million years ago: [[time, latitude], …], the same model all the way. */
export const SWEDEN_LATITUDES = Object.freeze([
  ...OLDER.map((t, i) => [t, toLonLat(rotate(normalize(EUR_OLDER[i]), toVec(SWEDEN)))[1]]),
  ...PAST.map((t) => [t, swedenAt(t)[1]]),
]);

/** Names of seas and supercontinents: when they are shown, and where at two or more times. */
export const NAMES = Object.freeze([
  { id: "pangaea", from: -335, to: -185, at: [[-335, 18, -30], [-250, 8, -14], [-190, -12, 6]] },
  { id: "panthalassa", from: -340, to: -170, at: [[-340, -150, 5], [-170, -140, 0]] },
  { id: "tethys", from: -290, to: -60, at: [[-290, 80, -14], [-200, 66, -2], [-100, 62, 2], [-60, 58, 12]] },
  { id: "pacific", from: -169, to: 40, at: [[-169, -150, 0], [40, -150, 0]] },
  { id: "atlanticN", from: -140, to: 0, at: [[-140, -32, 30], [0, -42, 32]] },
  { id: "atlanticS", from: -95, to: 0, at: [[-95, -14, -32], [0, -14, -24]] },
  { id: "indian", from: -110, to: 0, at: [[-110, 72, -38], [0, 80, -24]] },
  { id: "southern", from: -30, to: 0, at: [[-30, 20, -56], [0, 20, -56]] },
]);
export function namesAt(t) {
  return NAMES.filter((n) => t >= n.from && t <= n.to).map((n) => {
    let i = 0;
    while (i < n.at.length - 2 && t > n.at[i + 1][0]) i += 1;
    const [a, b] = [n.at[i], n.at[i + 1]];
    const f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
    return { id: n.id, at: [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f] };
  });
}
