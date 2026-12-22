// From the units of a scene to pixels and back. Pure.
import { FIELD } from "./charges.js?v=37965fda08";
import { BOX } from "./gas.js?v=37965fda08";
import { AWAY } from "./orbit.js?v=37965fda08";
import { ROOM } from "./sandbox.js?v=37965fda08";

const MARGIN = Object.freeze({ sandbox: 0.25, gas: 0.04, charges: 0.3 });
const ORBIT_HALF = 1.25; // AU from the star to the top edge at first
const AREAS = Object.freeze({ sandbox: ROOM, gas: BOX, charges: FIELD });

/** { scale, left, top } so that x px = left + x·scale and y px = top − y·scale. */
export function fit(world, width, height) {
  if (world.scene === "orbit") {
    // Zooms out as the planet gets further away, up to a limit.
    const half = Math.max(ORBIT_HALF, Math.min(AWAY * 1.3, world.far) * 1.12);
    const scale = Math.min(height / (2 * half), width / (2 * half * 1.2));
    return { scale, left: width / 2, top: height / 2 };
  }
  const area = AREAS[world.scene];
  if (!area) return { scale: 1, left: 0, top: height };
  const m = MARGIN[world.scene];
  const scale = Math.min(width / (area.width + 2 * m), height / (area.height + 2 * m));
  return { scale, left: (width - area.width * scale) / 2, top: (height + area.height * scale) / 2 };
}
export const toScreen = (f, x, y) => [f.left + x * f.scale, f.top - y * f.scale];
export const toWorld = (f, px, py) => [(px - f.left) / f.scale, (f.top - py) / f.scale];

/** The object under a point (screen pixels), with at least `reach` px of tolerance, or null. */
export function pick(world, f, px, py, reach = 22) {
  if (world.scene === "orbit") {
    const [x, y] = toScreen(f, world.x, world.y);
    return Math.hypot(px - x, py - y) <= Math.max(reach, 14) + 8 ? 1 : null;
  }
  if (!world.objects) return null;
  let best = null;
  let bestGap = Infinity;
  for (const o of world.objects) {
    const [x, y] = toScreen(f, o.x, o.y);
    const r = (o.r ?? 0.42) * f.scale;
    const gap = Math.hypot(px - x, py - y) - r;
    if (gap <= Math.max(0, reach - r) && gap < bestGap) {
      best = o.id;
      bestGap = gap;
    }
  }
  return best;
}
