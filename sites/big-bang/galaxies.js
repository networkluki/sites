// The field of galaxies in the expansion demo, and the recession every galaxy shows as seen from
// any other. Pure functions. Positions are comoving coordinates in megaparsecs: where the
// galaxies are today (scale factor 1). At scale factor a every separation is a times as large.
//
// The galaxies' own small motions are left out: the demo shows the expansion alone.

export const GALAXY_COUNT = 14;
export const FIELD = Object.freeze({ halfWidth: 300, halfHeight: 200 }); // Mpc
export const FIELD_SEED = 11;
export const MIN_SEPARATION = 85; // Mpc, so that the marks never overlap
export const MIN_SCALE = 0.25;
export const MAX_SCALE = 2;
export const SCALE_STEP = 0.05;

/** A small seeded generator (mulberry32): the same seed always gives the same field. */
export function seededRandom(seed) {
  if (!Number.isInteger(seed)) throw new RangeError("seed must be an integer");
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The galaxies: [{ id: "A", x, y }] with whole-number coordinates inside the field, kept apart. */
export function makeField(count = GALAXY_COUNT, seed = FIELD_SEED) {
  if (!Number.isInteger(count) || count < 2 || count > 26) throw new RangeError("count must be an integer from 2 to 26");
  const random = seededRandom(seed);
  const galaxies = [];
  for (let attempt = 0; galaxies.length < count; attempt += 1) {
    if (attempt > 20_000) throw new RangeError("the field is too crowded");
    const x = Math.round((random() * 2 - 1) * (FIELD.halfWidth - 20));
    const y = Math.round((random() * 2 - 1) * (FIELD.halfHeight - 20));
    if (galaxies.every((g) => Math.hypot(g.x - x, g.y - y) >= MIN_SEPARATION)) {
      galaxies.push(Object.freeze({ id: String.fromCharCode(65 + galaxies.length), x, y }));
    }
  }
  return Object.freeze(galaxies);
}

export const GALAXIES = makeField();

/**
 * What an observer in galaxy `home` measures when the scale factor is `scale` and the Hubble
 * parameter is `hubble` (km/s/Mpc): for every other galaxy its distance (Mpc), the direction to
 * it (unit vector) and its recession speed v = H · d (km/s).
 */
export function recession(galaxies, home, scale, hubble) {
  if (!Array.isArray(galaxies) || galaxies.length < 2) throw new RangeError("at least two galaxies are needed");
  if (!Number.isInteger(home) || home < 0 || home >= galaxies.length) throw new RangeError("home must be the index of a galaxy");
  for (const [value, name] of [[scale, "scale"], [hubble, "hubble"]]) {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be a positive number`);
  }
  const origin = galaxies[home];
  return galaxies
    .map((g, index) => ({ g, index }))
    .filter(({ index }) => index !== home)
    .map(({ g, index }) => {
      const dx = (g.x - origin.x) * scale;
      const dy = (g.y - origin.y) * scale;
      const distance = Math.hypot(dx, dy);
      return { id: g.id, index, dx, dy, distance, ux: dx / distance, uy: dy / distance, speed: hubble * distance };
    });
}
