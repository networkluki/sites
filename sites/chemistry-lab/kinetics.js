// A box of particles that react when they meet hard enough: A + B → C + D. Discs in two dimensions
// that bounce without losing energy. A pair A-B reacts when the energy of the motion straight
// towards each other is at least the activation energy. For such collisions the share with enough
// energy is exactly e^(−Ea/RT) (the line-of-centres model), so the box follows Arrhenius' law. Pure.
import { STEP } from "./clock.js?v=40013b9cc0";
import { gaussianPair, makeRandom } from "./prng.js?v=40013b9cc0";

export const R = 8.314462618e-3; // kJ/(mol·K)
export const BOX = Object.freeze({ width: 16, height: 10 });
export const RADIUS = 0.24;
export const PAIRS = Object.freeze({ min: 10, max: 60, step: 5, def: 40 }); // of A and of B
export const TEMPERATURE = Object.freeze({ min: 250, max: 600, step: 10, def: 300 }); // kelvin
export const BARRIER = Object.freeze({ min: 2, max: 20, step: 1, def: 12 }); // kJ/mol: low, so that something happens
export const CATALYST_SHARE = 0.4; // of the barrier is left with the catalyst (chosen for the model)
const SPEED = 2.2; // √(kT/m) at 300 K in box units per second: very slow motion
const KT = (temperature) => SPEED * SPEED * (temperature / 300); // with mass 1
/** Energy in the box's own units to kJ/mol. */
const toKj = (energy, temperature) => (energy / KT(temperature)) * R * temperature;

export const barrierOf = ({ ea, catalyst }) => (catalyst ? ea * CATALYST_SHARE : ea);
/** The share of collisions with enough energy: e^(−Ea/RT). */
export const boltzmann = (ea, temperature) => Math.exp(-ea / (R * temperature));
/** How many times faster a reaction with barrier ea goes at t2 than at t1 (Arrhenius, same A). */
export const speedUp = (ea, t1, t2) => Math.exp((ea / R) * (1 / t1 - 1 / t2));

export function makeBox({ pairs = PAIRS.def, temperature = TEMPERATURE.def } = {}, seed = 7) {
  const random = makeRandom(seed);
  const total = pairs * 2;
  const columns = Math.ceil(Math.sqrt((total * BOX.width) / BOX.height));
  const rows = Math.ceil(total / columns);
  const particles = [];
  for (let i = 0; i < total; i += 1) {
    const [vx, vy] = gaussianPair(random);
    particles.push({
      kind: i % 2 ? "B" : "A",
      x: ((i % columns) + 0.5 + (random() - 0.5) * 0.2) * (BOX.width / columns),
      y: (Math.floor(i / columns) + 0.5 + (random() - 0.5) * 0.2) * (BOX.height / rows),
      vx, vy, flash: 0,
    });
  }
  // Mix the kinds without moving anything.
  for (let i = total - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [particles[i].kind, particles[j].kind] = [particles[j].kind, particles[i].kind];
  }
  const box = { t: 0, steps: 0, particles, pairs, products: 0, meetings: 0, hits: 0, samples: [{ t: 0, reactants: pairs, products: 0 }], half: null };
  setTemperature(box, temperature);
  return box;
}
export const kineticEnergy = (box) => box.particles.reduce((sum, p) => sum + (p.vx * p.vx + p.vy * p.vy) / 2, 0);
/** Scales all speeds so that the mean energy fits the temperature (kT per particle in two dimensions). */
export function setTemperature(box, temperature) {
  const n = box.particles.length;
  const mx = box.particles.reduce((s, p) => s + p.vx, 0) / n;
  const my = box.particles.reduce((s, p) => s + p.vy, 0) / n;
  for (const p of box.particles) {
    if (box.steps === 0) {
      p.vx -= mx;
      p.vy -= my;
    }
  }
  const factor = Math.sqrt((n * KT(temperature)) / kineticEnergy(box));
  for (const p of box.particles) {
    p.vx *= factor;
    p.vy *= factor;
  }
}

/** One step of the clock with settings { temperature, ea, catalyst }. */
export function stepBox(box, settings) {
  const { particles } = box;
  const need = barrierOf(settings);
  for (const p of particles) {
    p.x += p.vx * STEP;
    p.y += p.vy * STEP;
    if (p.x < RADIUS) [p.x, p.vx] = [RADIUS, Math.abs(p.vx)];
    else if (p.x > BOX.width - RADIUS) [p.x, p.vx] = [BOX.width - RADIUS, -Math.abs(p.vx)];
    if (p.y < RADIUS) [p.y, p.vy] = [RADIUS, Math.abs(p.vy)];
    else if (p.y > BOX.height - RADIUS) [p.y, p.vy] = [BOX.height - RADIUS, -Math.abs(p.vy)];
    if (p.flash > 0) p.flash = Math.max(0, p.flash - STEP);
  }
  const reach = 2 * RADIUS;
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    for (let j = i + 1; j < particles.length; j += 1) {
      const q = particles[j];
      const dx = q.x - p.x;
      if (dx > reach || dx < -reach) continue;
      const dy = q.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= reach * reach || d2 === 0) continue;
      const [wx, wy] = [q.vx - p.vx, q.vy - p.vy];
      const along = dx * wx + dy * wy;
      if (along >= 0) continue; // already on their way apart
      // Back to the moment they touched: within the step they have gone a little into each other, and
      // the line between the centres must be the one at the touch, or hard hits are underrated.
      const w2 = wx * wx + wy * wy;
      const ago = (along + Math.sqrt(along * along + w2 * (reach * reach - d2))) / w2;
      const [nx, ny] = [(dx - wx * ago) / reach, (dy - wy * ago) / reach];
      const closing = -(wx * nx + wy * ny);
      p.x -= p.vx * ago;
      p.y -= p.vy * ago;
      q.x -= q.vx * ago;
      q.y -= q.vy * ago;
      // Equal masses swap the speed along the line between the centres.
      p.vx -= closing * nx;
      p.vy -= closing * ny;
      q.vx += closing * nx;
      q.vy += closing * ny;
      p.x += p.vx * ago;
      p.y += p.vy * ago;
      q.x += q.vx * ago;
      q.y += q.vy * ago;
      if ((p.kind === "A" && q.kind === "B") || (p.kind === "B" && q.kind === "A")) {
        box.meetings += 1;
        // Energy along the line: half the reduced mass (1/2) times the closing speed squared.
        if (toKj((closing * closing) / 4, settings.temperature) >= need) {
          box.hits += 1;
          p.kind = p.kind === "A" ? "C" : "D";
          q.kind = q.kind === "A" ? "C" : "D";
          p.flash = q.flash = 0.6;
          box.products += 1;
        }
      }
    }
  }
  box.steps += 1;
  box.t = box.steps * STEP;
  if (box.half === null && box.products * 2 >= box.pairs) box.half = box.t;
  if (box.steps % 30 === 0) {
    box.samples.push({ t: box.t, reactants: box.pairs - box.products, products: box.products });
    if (box.samples.length > 1200) box.samples.splice(1, 1); // five minutes; the start is kept
  }
}
