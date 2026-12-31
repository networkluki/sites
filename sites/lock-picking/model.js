// A pin tumbler lock. Heights are in millimetres from where the key pins rest; pins are counted from the inside, as the pick comes in from the right.
import { dice } from "./paint.js?v=55c6bcd56b";

export const SHEAR = 6; // the height where the cylinder ends and the housing begins
export const LOW = 0.6;
export const HIGH = 4.2;
export const NOTCH = 0.4; // the step between two cuts on a key
export const OPEN = 90; // degrees
export const SLACK = 12; // degrees the cylinder has given when every pin is set
export const EXTRA = 10; // degrees more when a spool pin hangs
export const SOFT = 0.55; // press no harder than this to get past a spool pin
export const FAR = 2.4; // how far a loose pin can be lifted before everything starts over
export const TYPES = Object.freeze(["plain", "spool", "serrated"]);
export const TOOLS = Object.freeze(["hook", "rake", "key", "wrong"]);
export const LOCKS = Object.freeze({
  first: { count: 6, wear: 0.8, spring: 0.3, spool: 0, serrated: 0, look: "pad" },
  pad: { count: 4, wear: 0.6, spring: 0.4, spool: 0, serrated: 0, look: "pad" },
  door: { count: 5, wear: 0.4, spring: 0.5, spool: 0, serrated: 0, look: "door" },
  safe: { count: 5, wear: 0.4, spring: 0.5, spool: 2, serrated: 0, look: "door" },
  master: { count: 7, wear: 0.15, spring: 0.6, spool: 2, serrated: 2, look: "pad" },
});
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const near = (from, to, most) => from + clamp(to - from, -most, most);
/** How far from the shear line a pin may be and still count as right. */
export const play = (wear) => 0.08 + 0.3 * wear;
/** How far a set pin can be pushed on before it jams. */
export const margin = (wear) => 0.5 + 1.6 * wear;
/** The least turning that keeps the pins in place against their springs. */
export const hold = (spring) => 0.12 + 0.25 * spring;

/** Special pins need some way to go, or their notches would never reach the line. */
export const least = (type) => ({ spool: 1.4, serrated: 2.2 }[type] ?? LOW);
export const fit = (p) => ({ ...p, need: Math.min(HIGH, Math.max(least(p.type), p.need)) });
export function makePins(spec, seed) {
  const roll = dice(seed);
  const n = spec.count;
  const shuffled = () => {
    const list = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i -= 1) {
      const j = Math.floor(roll() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const steps = Math.round((HIGH - LOW) / NOTCH);
  const cuts = Array.from({ length: n }, () => Math.floor(roll() * (steps + 1)));
  if (n > 1 && cuts.every((c) => c === cuts[0])) cuts[0] = (cuts[0] + 3) % (steps + 1);
  const turn = shuffled();
  const special = shuffled();
  return cuts.map((c, i) => fit({
    need: LOW + c * NOTCH, turn: turn[i],
    type: special[i] < spec.spool ? "spool" : special[i] < spec.spool + spec.serrated ? "serrated" : "plain",
  }));
}
export function makeLock(spec, pins) {
  return {
    wear: spec.wear, spring: spec.spring, pins: pins.map((p) => ({ ...p, ...REST })),
    tip: { x: pins.length, y: -4 }, press: 0, angle: 0, open: false, slip: false, time: 0, jams: 0, begun: false, events: [],
  };
}
const REST = { lift: 0, drive: 0, set: false, over: false, hung: false, notch: 0, wait: 0, shook: 0 };

/** How high the tool pushes every pin. The key has a cut for each of them; one cut is wrong on the wrong key. */
export function heights(lock, tool) {
  const { x, y } = lock.tip;
  return lock.pins.map((p, i) => {
    if (tool === "key") return p.need;
    if (tool === "wrong") return i === Math.floor(lock.pins.length / 2) ? (p.need > 2.4 ? p.need - 1.2 : p.need + 1.2) : p.need;
    const under = (at, h) => {
      const d = Math.abs(i - at);
      return d < 0.45 ? h - d * d : 0;
    };
    if (tool === "rake") return Math.max(0, under(x, y), under(x + 1, y - 0.9), under(x + 2, y - 0.3));
    return Math.max(0, under(x, y));
  });
}
/** The pins that carry the turning force just now. A jammed pin takes all of it. */
export function binding(lock) {
  if (lock.press < hold(lock.spring) || lock.open) return [];
  const jammed = lock.pins.filter((p) => p.over);
  if (jammed.length) return jammed;
  const left = lock.pins.filter((p) => !p.set).sort((a, b) => a.turn - b.turn);
  return left.slice(0, lock.press > 0.9 ? 3 : lock.press > 0.7 ? 2 : 1);
}
/** The pins that are loose while the cylinder is turned: neither set nor squeezed. */
export function loose(lock) {
  if (lock.press < hold(lock.spring) || lock.open) return [];
  const tight = binding(lock);
  return lock.pins.filter((p) => !p.set && !tight.includes(p));
}
/** The pins that a pick pushes up just now. A key pushes them all, so it tells nothing about any of them. */
export function pushed(lock, tool) {
  if (tool !== "hook" && tool !== "rake") return [];
  const up = heights(lock, tool);
  return lock.pins.filter((_, i) => up[i] > 0);
}
/** The pins that rattle: loose ones, from the moment they are lifted. */
export const shaky = (lock, tool) => {
  const up = pushed(lock, tool);
  return loose(lock).filter((p) => up.includes(p));
};
/** Decides anew which pin is squeezed first, second and so on. roll gives numbers from 0 to 1. */
export function mix(lock, roll) {
  const { pins } = lock;
  const turns = pins.map((_, i) => i);
  for (let i = turns.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll() * (i + 1));
    [turns[i], turns[j]] = [turns[j], turns[i]];
  }
  pins.forEach((p, i) => {
    p.turn = turns[i];
  });
}
const drop = (p) => Object.assign(p, { set: false, over: false, hung: false, notch: 0, wait: 0 });

/**
 * Moves everything dt seconds. want: { x, y, down, force, tool, strict }; x and y are where the hand wants the tip.
 * strict: lifting a loose pin too far makes every pin fall, and nothing is turned again until the pick is lowered or D is let go.
 */
export function step(lock, want, dt) {
  const { tip, pins } = lock;
  const say = (kind, pin = null) => lock.events.push({ kind, pin: pin && pins.indexOf(pin) });
  const need = hold(lock.spring);
  if (!want.down || want.y < 0) lock.slip = false;
  if (want.down && !lock.begun && !lock.open) lock.begun = true;
  if (lock.begun && !lock.open) lock.time += dt;
  lock.press = want.down && !lock.slip ? near(lock.press, want.force, 8 * dt) : Math.max(0, lock.press - 1.5 * dt);
  tip.x = near(tip.x, want.x, 16 * dt);
  tip.y = near(tip.y, lock.slip ? -1 : want.y, (lock.caught > 0 ? 3 : 25) * dt);
  lock.caught = Math.max(0, (lock.caught ?? 0) - dt);
  if (lock.open) return;
  if (lock.angle < SLACK + EXTRA + 1) {
    const bound = binding(lock);
    const up = heights(lock, want.tool);
    const free = play(lock.wear);
    const most = margin(lock.wear) + (want.tool === "rake" ? 1.2 : 0);
    const wrong = want.strict && want.tool === "hook" && lock.press >= need ? pushed(lock, want.tool) : [];
    let failed = null;
    let kept = 0;
    pins.forEach((p, i) => {
      if (p.over && lock.press < 1.6 * need) drop(p);
      if (p.set && lock.press < need * (1 - (0.5 * kept) / pins.length)) {
        drop(p);
        say("drop", p);
      }
      if (p.set) {
        kept += 1;
        p.lift = near(p.lift, Math.min(up[i], p.need + most + 0.01), 40 * dt);
        p.drive = Math.max(p.need, p.lift);
        if (p.lift > p.need + most) {
          drop(p);
          if (lock.press >= 1.6 * need) {
            p.over = true;
            lock.jams += 1;
            say("jam", p);
          } else say("drop", p);
        }
        return;
      }
      if (p.over) return;
      if (!bound.includes(p)) {
        // A loose pin goes up slowly enough for the hand to feel that it shakes and stop.
        const slow = wrong.includes(p);
        p.shook = slow ? p.shook + dt : 0;
        p.lift = near(p.lift, up[i], (up[i] <= p.lift ? 25 + 30 * lock.spring : slow ? 4 : 60) * dt);
        if (slow && Math.abs(tip.x - i) < 0.45) tip.y = Math.min(tip.y, p.lift + (tip.x - i) ** 2 + 0.05);
        if (p.shook > 0.5 && p.lift > FAR) failed = p;
        p.drive = p.lift;
        p.hung = false;
        p.notch = 0;
        return;
      }
      if (p.lift - p.need > free) { // the key pin was already across the line when the turning began
        p.over = true;
        lock.jams += 1;
        say("jam", p);
        return;
      }
      p.wait = Math.max(0, p.wait - dt);
      const blocked = p.type === "spool" && p.lift >= p.need - 1 && lock.press > SOFT;
      if (up[i] > p.lift && !p.wait && !blocked) p.lift = Math.min(up[i], p.lift + (15 - 8 * lock.press) * dt);
      if (p.type === "spool" && !p.hung && p.lift >= p.need - 1) {
        p.hung = true;
        if (p.lift < p.need - free) {
          say("hang", p);
          if (lock.press > SOFT) p.lift = p.need - 1;
        }
      }
      if (p.type === "serrated" && p.notch < 2 && p.lift >= p.need - 1.6 + 0.8 * p.notch && p.lift < p.need - free) {
        p.notch += 1;
        p.wait = 0.15;
        say("tick", p);
      }
      p.drive = p.lift;
      if (p.lift >= p.need - free) {
        drop(p);
        Object.assign(p, { set: true, drive: p.need, lift: Math.min(p.lift, p.need) });
        lock.caught = 0.3;
        say("set", p);
      } else if (up[i] > p.lift && want.tool === "hook" && Math.abs(tip.x - i) < 0.45) tip.y = Math.min(tip.y, p.lift + (tip.x - i) ** 2 + 0.05); // the tip feels the pin
    });
    if (failed) {
      pins.forEach(drop);
      Object.assign(lock, { slip: true, press: 0, jams: lock.jams + 1 });
      say("fail", failed);
    }
  }
  const all = pins.every((p) => p.set);
  const hung = pins.find((p) => p.hung);
  const part = (SLACK * pins.filter((p) => p.set).length) / pins.length;
  // Lifting a hanging spool pin the last bit turns the cylinder back a little.
  const goal = lock.press < need * 0.5 ? 0 : all ? OPEN : hung ? part + EXTRA - 5 * clamp(hung.lift - hung.need + 1, 0, 1) : part;
  lock.angle = near(lock.angle, goal, (all && goal ? 130 : 60) * dt);
  if (lock.angle >= OPEN) {
    lock.open = true;
    say("open");
  }
}
/** Nothing more will happen until somebody touches something. */
export const idle = (lock, want) => !want.down && (lock.open || (lock.press === 0 && lock.angle === 0 && lock.pins.every((p, i) => !p.set && !p.over && Math.abs(p.lift - heights(lock, want.tool)[i]) < 1e-9)))
  && Math.abs(lock.tip.x - want.x) < 1e-9 && Math.abs(lock.tip.y - want.y) < 1e-9;

export const GOALS = Object.freeze([
  { id: "open", test: (r) => r.open && r.picked },
  { id: "wrong", test: (r) => r.tool === "wrong" && r.press > 0.3 },
  { id: "clean", test: (r) => r.open && r.picked && r.count >= 4 && r.jams === 0 },
  { id: "rake", test: (r) => r.open && r.tool === "rake" && r.count >= 4 },
  { id: "spool", test: (r) => r.open && r.picked && r.spools > 0 },
  { id: "blind", test: (r) => r.open && r.picked && r.blind && r.count >= 3 },
]);
