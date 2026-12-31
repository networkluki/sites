// The base: what each part makes and uses, what the crew does, and what can go wrong.
// One unit of time is one sol (a Martian day). Energy in kWh, stores in kg.
import { dice } from "./paint.js?v=af8c828c98";

export const LENGTH = 500; // sols until the ship home
export const CARGO = 250; // the sol when the cargo lands
export const CREW = 6;
export const SCIENCE = 600; // for the third star
/** Per person and sol: oxygen and dry food from NASA's planning values, water including washing. */
export const NEEDS = Object.freeze({ oxygen: 0.84, food: 0.62, water: 12 });
/** use: kWh per sol. make: per sol at full power. cost: building material. Listed in order of who gets power first. */
export const PARTS = Object.freeze({
  habitat: { use: 60, cost: 0 },
  recycler: { use: 12, cost: 0 },
  oxygen: { use: 32, cost: 10, make: 3 },
  water: { use: 25, cost: 10, make: 20 },
  greenhouse: { use: 55, cost: 15, make: 0.62 },
  workshop: { use: 12, cost: 0 },
  solar: { use: 0, cost: 8, make: 125 },
  battery: { use: 0, cost: 6, make: 50 },
  reactor: { use: 0, cost: 45, make: 246 },
});
export const USERS = Object.freeze(["habitat", "recycler", "oxygen", "water", "greenhouse", "workshop"]);
export const BUILDS = Object.freeze(["solar", "battery", "oxygen", "water", "greenhouse", "reactor"]);
export const JOBS = Object.freeze(["repair", "sweep", "build", "science"]);
const PERSON = 8; // kWh per person for air cleaning, cooking and lights
const GROW = 60; // sols until a greenhouse gives a harvest
const MOST = { oxygen: 400, water: 3000, food: 3000 };

export const STARTS = Object.freeze({
  normal: { seed: 11, storms: 0.0045, breaks: 0.004, stores: { oxygen: 120, water: 900, food: 900, parts: 14, material: 50 }, base: { solar: 4, battery: 3, oxygen: 2, water: 1, greenhouse: 1, reactor: 0 } },
  dusty: { seed: 5, storms: 0.011, breaks: 0.004, stores: { oxygen: 140, water: 900, food: 1000, parts: 14, material: 60 }, base: { solar: 4, battery: 3, oxygen: 2, water: 1, greenhouse: 1, reactor: 0 } },
  tough: { seed: 3, storms: 0.006, breaks: 0.006, stores: { oxygen: 70, water: 700, food: 900, parts: 12, material: 48 }, base: { solar: 3, battery: 2, oxygen: 2, water: 1, greenhouse: 0, reactor: 0 } },
});
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export function newBase(start = "normal", seed = STARTS[start].seed) {
  const s = STARTS[start];
  return {
    start, random: dice(seed), sol: 0, crew: CREW, health: 100, science: 0,
    stores: { ...s.stores },
    parts: Object.fromEntries(Object.keys(PARTS).map((id) => [id, { n: s.base[id] ?? 1, broken: 0, on: true, share: 1, grown: 1 }])),
    jobs: { repair: 1, sweep: 1, build: 2, science: 2 },
    queue: [], dust: 0, storm: null, leak: 0, hiding: 0, saving: false, cargo: null,
    choice: null, asked: { cargo: false }, log: [], day: 0,
    energy: { made: 0, wanted: 0, given: 0, night: 0 }, flow: { oxygen: 0, water: 0, food: 0 },
  };
}
export const over = (b) => b.crew <= 0 || b.sol >= LENGTH;
export const working = (b, id) => b.parts[id].n - b.parts[id].broken;
export const idle = (b) => b.crew - JOBS.reduce((s, j) => s + b.jobs[j], 0);
const note = (b, id, values = {}) => {
  b.log.push({ sol: Math.floor(b.sol), id, values });
  if (b.log.length > 80) b.log.shift();
};
/** How strong the sun is: the orbit of Mars is not round, so it varies about 20 % each way over 669 sols. */
export const season = (b) => 1 + 0.2 * Math.cos((2 * Math.PI * (b.sol - 120)) / 669);
export const sunlight = (b) => season(b) * (b.storm ? b.storm.light : 1);

// ---- Energy ---------------------------------------------------------------------------------------

export function energy(b) {
  const solar = working(b, "solar") * PARTS.solar.make * sunlight(b) * (1 - b.dust);
  const reactor = working(b, "reactor") * PARTS.reactor.make;
  const wants = {};
  for (const id of USERS) {
    const p = b.parts[id];
    let use = PARTS[id].use * working(b, id) + (id === "habitat" ? PERSON * b.crew : 0);
    if (id === "habitat" && b.saving) use *= 0.6;
    wants[id] = p.on || id === "habitat" ? use : 0;
  }
  const wanted = Object.values(wants).reduce((s, x) => s + x, 0);
  // Half of everything is used when it is dark. Then only the reactor and what the batteries hold remain.
  const day = solar + reactor / 2;
  const stored = Math.min(working(b, "battery") * PARTS.battery.make, Math.max(0, day - wanted / 2));
  const night = reactor / 2 + stored;
  let left = Math.min(day, wanted / 2) + Math.min(night, wanted / 2);
  const given = left;
  const share = {};
  for (const id of USERS) {
    const got = Math.min(left, wants[id]);
    share[id] = wants[id] > 0 ? got / wants[id] : 0;
    left -= got;
  }
  return { made: solar + reactor, solar, reactor, wanted, given, share, wants, stored, nightShort: Math.max(0, wanted / 2 - night) };
}

// ---- What the player can do -----------------------------------------------------------------------

export function assign(b, job, change) {
  if (change > 0 && idle(b) < change) return false;
  if (b.jobs[job] + change < 0) return false;
  b.jobs[job] += change;
  return true;
}
export function build(b, id) {
  if (!BUILDS.includes(id) || b.stores.material < PARTS[id].cost || b.queue.length >= 5) return false;
  b.stores.material -= PARTS[id].cost;
  b.queue.push({ id, left: PARTS[id].cost, all: PARTS[id].cost });
  return true;
}
export function cancel(b) {
  const last = b.queue.pop();
  if (last) b.stores.material += last.left;
  return Boolean(last);
}
export const CHOICES = Object.freeze({ flare: ["hide", "work"], cargo: ["food", "parts", "reactor", "solar"], injury: ["rest", "on"], find: ["dig", "leave"] });
export function choose(b, answer) {
  const { choice } = b;
  if (!choice || !CHOICES[choice.id].includes(answer)) return false;
  b.choice = null;
  note(b, `${choice.id}-${answer}`);
  if (choice.id === "flare") {
    if (answer === "hide") b.hiding = 3;
    else b.health = Math.max(5, b.health - 25);
  } else if (choice.id === "cargo") b.cargo = answer;
  else if (choice.id === "injury") {
    if (answer === "rest") b.hiding = 4;
    else b.health = Math.max(5, b.health - 15);
  } else if (answer === "dig") {
    b.science += 25;
    b.stores.parts = Math.max(0, b.stores.parts - 3);
    b.stores.oxygen = Math.max(0, b.stores.oxygen - 15);
  }
  return true;
}
function land(b) {
  const what = b.cargo ?? "food";
  b.stores.material += 25;
  b.stores.parts += 4;
  if (what === "food") b.stores.food += 700;
  if (what === "parts") Object.assign(b.stores, { parts: b.stores.parts + 14, material: b.stores.material + 35 });
  if (what === "reactor") b.parts.reactor.n += 1;
  if (what === "solar") {
    b.parts.solar.n += 3;
    b.parts.battery.n += 3;
  }
  note(b, "landed", { cargo: what });
}

// ---- What happens by itself -----------------------------------------------------------------------

/** Once per sol: storms, breakdowns and other surprises. */
function events(b) {
  const s = STARTS[b.start];
  const r = b.random;
  if (b.storm) {
    b.storm.left -= 1;
    if (b.storm.left <= 0) {
      b.storm = null;
      note(b, "calm");
    }
  } else if (b.sol > 40 && r() < s.storms * (season(b) > 1 ? 1.6 : 0.6)) {
    const big = r() < 0.35;
    b.storm = { left: Math.round(big ? 25 + r() * 25 : 6 + r() * 10), light: big ? 0.18 : 0.45, big };
    note(b, big ? "bigStorm" : "storm");
  }
  const care = b.jobs.repair > 0 && !b.hiding ? 1 : 1.8;
  for (const [id, p] of Object.entries(b.parts)) {
    if (id === "habitat") continue;
    for (let i = p.n - p.broken; i > 0; i -= 1) {
      if (r() < s.breaks * care * (id === "battery" || id === "reactor" ? 0.35 : 1)) {
        p.broken += 1;
        note(b, "broke", { part: id });
      }
    }
  }
  const luck = r();
  if (b.sol < 15 || b.choice) return;
  if (luck < 0.004 && !b.leak) {
    b.leak = 1;
    note(b, "leak");
  } else if (luck < 0.01) {
    b.choice = { id: "flare" };
  } else if (luck < 0.014) {
    b.choice = { id: "injury" };
  } else if (luck < 0.02) {
    b.choice = { id: "find" };
  } else if (luck < 0.026 && b.dust > 0.1) {
    b.dust *= 0.25;
    note(b, "wind");
  }
}
function newSol(b) {
  events(b);
  if (b.hiding > 0) b.hiding -= 1;
  if (!b.asked.cargo && b.sol >= 150) {
    b.asked.cargo = true;
    b.choice = { id: "cargo" };
  }
  if (Math.floor(b.sol) === CARGO) land(b);
}

/** Moves the base dt sols ahead. Returns the last new line in the log, or null. */
export function step(b, dt) {
  if (over(b) || b.choice) return null;
  const before = b.log.length ? b.log.at(-1) : null;
  b.sol += dt;
  while (b.day < Math.floor(b.sol)) {
    b.day += 1;
    newSol(b);
  }
  const hands = b.hiding > 0 ? 0 : clamp(b.health / 70, 0.3);
  const e = energy(b);
  b.energy = { made: e.made, wanted: e.wanted, given: e.given, night: e.nightShort };
  for (const id of USERS) b.parts[id].share = e.share[id];

  // Work.
  const repairs = b.jobs.repair * hands;
  const broken = Object.values(b.parts).reduce((s, p) => s + p.broken, 0);
  if (b.leak > 0 && repairs > 0) {
    b.leak = Math.max(0, b.leak - 0.6 * repairs * dt);
    if (b.leak === 0) note(b, "sealed");
  } else if (broken > 0 && repairs > 0) {
    // Without spare parts the crew has to patch things up from what is lying around. It takes four times as long.
    b.fixing = (b.fixing ?? 0) + (b.stores.parts >= 1 ? 0.5 : 0.125) * repairs * dt;
    if (b.fixing >= 1) {
      b.fixing = 0;
      const id = [...USERS, "reactor", "solar", "battery"].find((x) => b.parts[x].broken > 0);
      b.parts[id].broken -= 1;
      b.stores.parts = Math.max(0, b.stores.parts - 1);
      note(b, "fixed", { part: id });
    }
  }
  b.dust = clamp(b.dust + (b.storm ? 0.011 : 0.0028) * dt - (0.055 * b.jobs.sweep * hands * dt) / Math.max(1, b.parts.solar.n), 0, 0.85);
  if (b.queue.length && b.jobs.build > 0) {
    const job = b.queue[0];
    job.left -= 0.45 * b.jobs.build * hands * dt;
    if (job.left <= 0) {
      b.queue.shift();
      const p = b.parts[job.id];
      if (job.id === "greenhouse") p.grown = (p.grown * p.n) / (p.n + 1); // the new one starts from seeds
      p.n += 1;
      note(b, "built", { part: job.id });
    }
  }
  b.science += 0.36 * b.jobs.science * hands * dt * (b.storm ? 0.5 : 1);

  // Stores.
  const st = b.stores;
  const { share } = e;
  const start = { ...st };
  const green = b.parts.greenhouse;
  if (working(b, "greenhouse") > 0) {
    if (share.greenhouse > 0.6 && st.water > 0) green.grown = Math.min(1, green.grown + dt / GROW);
    else if (share.greenhouse < 0.35) {
      const was = green.grown;
      green.grown = Math.max(0, green.grown - dt / 12); // the plants freeze
      if (was > 0.5 && green.grown <= 0.5) note(b, "frozen");
    }
  }
  const crops = working(b, "greenhouse") * Math.max(0, green.grown - 0.25) / 0.75 * share.greenhouse;
  st.oxygen += (working(b, "oxygen") * PARTS.oxygen.make * share.oxygen + crops * 0.8 - b.crew * NEEDS.oxygen - b.leak * 9) * dt;
  st.food += (crops * PARTS.greenhouse.make - b.crew * NEEDS.food) * dt;
  const recovered = working(b, "recycler") > 0 ? 0.9 * share.recycler : 0;
  st.water += (working(b, "water") * PARTS.water.make * share.water - b.crew * NEEDS.water * (1 - recovered) - working(b, "greenhouse") * 5 * share.greenhouse) * dt;
  if (working(b, "workshop") > 0) {
    st.parts += 0.05 * share.workshop * dt;
    st.material += 0.13 * share.workshop * dt;
  }
  for (const id of ["oxygen", "water", "food"]) {
    st[id] = clamp(st[id], 0, MOST[id]);
    b.flow[id] = (st[id] - start[id]) / dt;
  }

  // The crew.
  const cold = Math.max(0, 0.95 - share.habitat * (b.saving ? 0.72 : 1));
  let change = 1.2;
  if (st.oxygen <= 0) change = -45;
  else if (cold > 0) change = -2.2 * cold * 4 + 0.4;
  if (st.water <= 0) change = Math.min(change, 0) - 25;
  if (st.food <= 0) change = Math.min(change, 0) - 2.5;
  b.health = Math.min(100, b.health + change * dt);
  b.why = st.oxygen <= 0 ? "oxygen" : st.water <= 0 ? "water" : st.food <= 0 ? "food" : change < 0 ? "cold" : null;
  if (b.health <= 0) {
    b.crew -= 1;
    b.health = b.crew > 0 ? 45 : 0;
    const busy = JOBS.find((j) => b.jobs[j] > 0 && idle(b) < 0);
    if (busy) b.jobs[busy] -= 1;
    note(b, "died", { why: b.why ?? "cold" });
  }
  if (b.sol >= LENGTH) note(b, "home");
  const last = b.log.length ? b.log.at(-1) : null;
  return last !== before ? last : null;
}
/** How many sols a store lasts at the present pace; Infinity when it grows. */
export const lasts = (b, id) => (b.flow[id] < -0.001 ? b.stores[id] / -b.flow[id] : Infinity);
export function result(b) {
  if (b.crew <= 0) return 0;
  return 1 + (b.crew === CREW ? 1 : 0) + (b.crew === CREW && b.science >= SCIENCE ? 1 : 0);
}
