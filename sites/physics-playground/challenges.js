// The challenges: each is solved when its test is true for the state of the playground. Pure.
import * as charges from "./charges.js?v=37965fda08";
import * as gas from "./gas.js?v=37965fda08";
import { AWAY, precession } from "./orbit.js?v=37965fda08";
import { ROOM, totals } from "./sandbox.js?v=37965fda08";

const off = (laws, id) => !laws[id].on;
const noGravity = (laws) => !laws.gravity.on || laws.gravity.value === 0;
const speed = (o) => Math.hypot(o.vx, o.vy);

/** id, the scene and set-up its button opens, and the test (world, laws) → boolean. */
export const CHALLENGES = Object.freeze(
  [
    ["tangent", "orbit", "ellipse", (w, l) => off(l, "gravity") && l.inertia.on && !w.grab && Math.hypot(w.x, w.y) >= AWAY],
    ["feather", "sandbox", "feather", (w) => {
      const feather = w.objects.find((o) => o.kind === "feather");
      const hammer = w.objects.find((o) => o.kind === "hammer");
      if (!feather || !hammer || feather.landed === null || hammer.landed === null) return false;
      const fall = Math.min(feather.dropY, hammer.dropY);
      return fall > 3 && Math.abs(feather.dropY - hammer.dropY) < 0.3 && Math.abs(feather.landed - hammer.landed) < 0.08;
    }],
    ["demon", "gas", "hotcold", (w, l) => {
      const m = gas.measure(w);
      return off(l, "second") && m.left !== null && m.right !== null && m.left - m.right > w.startGap + 150;
    }],
    ["rosette", "orbit", "ellipse", (w, l) => off(l, "inverse") && l.inertia.on && w.status === "flying" && w.peri.length >= 4 && Math.abs(precession(w)) >= 10],
    ["starfall", "orbit", "circle", (w) => w.status === "crashed"],
    ["glide", "sandbox", "slide", (w) => w.objects.some((o) => o.kind === "stone" && o.run >= 7 && o.runV > 1 && speed(o) >= 0.97 * o.runV && Math.abs(o.y - o.r) < 0.1)],
    ["ghosts", "sandbox", "play", (w, l) => off(l, "solid") && w.returned >= 3],
    ["perpetual", "sandbox", "bouncy", (w, l) => off(l, "energy") && w.base > 1 && totals(w).total >= 2 * w.base],
    ["frozen", "sandbox", "bouncy", (w, l) => off(l, "inertia") && noGravity(l) && w.steps > 0 && w.objects.filter((o) => o.y - o.r > 1 && o.y < ROOM.height && speed(o) < 0.01).length >= 3],
    ["apart", "charges", "crystal", (w, l) => off(l, "electric") && w.objects.length >= 10 && w.startSpread > 0 && charges.spread(w) >= 2 * w.startSpread],
    ["likes", "charges", "soup", (w, l) => off(l, "opposites") && l.electric.on && charges.largestLikeGroup(w) >= 4],
    ["instant", "light", "star", (w, l) => off(l, "light") && w.setup === "star" && w.t > 0 && w.seen > 0],
  ].map(([id, scene, setup, test]) => Object.freeze({ id, scene, setup, test })),
);
export const CHALLENGE_IDS = Object.freeze(CHALLENGES.map((c) => c.id));

/** The ids of the challenges that the current state solves. */
export const solvedBy = (world, laws) => CHALLENGES.filter((c) => c.scene === world.scene && c.test(world, laws)).map((c) => c.id);
