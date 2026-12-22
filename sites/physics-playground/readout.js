// The readings of each scene as text, and the short description of the picture. Pure.
import * as charges from "./charges.js?v=37965fda08";
import { duration, fill, fixed, reading, sig } from "./format.js?v=37965fda08";
import * as gas from "./gas.js?v=37965fda08";
import * as light from "./light.js?v=37965fda08";
import * as orbit from "./orbit.js?v=37965fda08";
import * as sandbox from "./sandbox.js?v=37965fda08";

const nb = "\u00a0";
/** Close to zero counts as zero, measured against the size of what is going on. */
const settle = (value, scale) => (Math.abs(value) < Math.max(0.05, scale * 1e-4) ? 0 : value);

/** [key, text] pairs, in the order they are shown. */
export function readings(world, laws, lang, t) {
  const num = (v) => reading(v, lang);
  if (world.scene === "sandbox") {
    const m = sandbox.totals(world);
    const scale = Math.abs(world.base) + m.kinetic;
    return [
      ["kinetic", `${num(m.kinetic)}${nb}J`],
      ["potential", `${num(settle(m.potential, scale))}${nb}J`],
      ["heat", `${num(settle(m.heat, scale))}${nb}J`],
      ["total", `${num(m.total)}${nb}J`],
      ["created", `${num(settle(m.created, scale))}${nb}J`],
      ["momentum", `${num(Math.hypot(m.px, m.py))}${nb}kg·m/s`],
      ["createdP", `${num(m.createdP)}${nb}kg·m/s`],
      ["returned", fixed(world.returned, lang, 0)],
    ];
  }
  if (world.scene === "orbit") {
    const m = orbit.totals(world);
    const turn = orbit.precession(world);
    return [
      ["status", t.orbitStatus[world.status]],
      ["speed", `${num(m.speed)}${nb}km/s`],
      ["distance", `${num(m.r)}${nb}AU`],
      ["laps", fixed(Math.abs(world.turned) / (2 * Math.PI), lang, 1)],
      ["turn", turn === null ? t.notYet : `${fixed(turn, lang, 1)}°`],
      ["total", `${num(m.total)}${nb}MJ/kg`],
    ];
  }
  if (world.scene === "gas") {
    const m = gas.measure(world);
    const kelvin = (v) => (v === null ? "–" : `${fixed(v, lang, 0)}${nb}K`);
    return [
      ["left", kelvin(m.left)],
      ["right", kelvin(m.right)],
      ["mean", kelvin(m.mean)],
      ["mixing", `${fixed(100 * m.mixing, lang, 0)}${lang === "sv" ? nb : ""}%`],
      ["entropy", `${m.entropy >= 0.05 ? "+" : ""}${fixed(m.entropy, lang, 1)}${nb}k`],
      ["passed", fixed(world.passed, lang, 0)],
    ];
  }
  if (world.scene === "charges") {
    const m = charges.totals(world);
    return [
      ["kinetic", num(m.kinetic)],
      ["potential", num(m.potential)],
      ["heat", num(m.heat)],
      ["total", num(m.total)],
      ["momentum", num(Math.hypot(m.px, m.py))],
    ];
  }
  const late = light.delay(world.distance, laws);
  return [
    ["lightSpeed", laws.light.on ? `${sig(light.lightSpeed(laws), lang)}${nb}km/s` : t.infinite],
    ["distance", world.setup === "star" ? `${fixed(world.distance / light.LIGHT_YEAR, lang, 2)}${nb}${lang === "sv" ? "ljusår" : "light-years"}` : `${sig(world.distance, lang)}${nb}km`],
    ["delay", late === 0 ? t.noDelay : duration(late, lang)],
    ["elapsed", duration(world.t, lang)],
    ["seen", seen(world, laws, lang, t)],
    ["behind", late === 0 ? t.now : duration(late, lang)],
  ];
}
function seen(world, laws, lang, t) {
  const clock = light.seenClock(world, laws);
  return clock === null ? t.seenNothing : fill(t.seenAt, { t: duration(clock, lang) });
}

/** One or two sentences about what the picture shows right now. */
export function summary(world, laws, selected, lang, t) {
  const num = (v) => reading(v, lang);
  if (world.scene === "sandbox") {
    const m = sandbox.totals(world);
    const v = Math.max(0, ...world.objects.map((o) => Math.hypot(o.vx, o.vy)));
    let text = fill(t.summary.sandbox, { n: world.objects.length, v: num(v), e: num(m.total) });
    const o = sandbox.find(world, selected);
    if (o) text += fill(t.summary.selected, { name: t.things[o.kind], x: fixed(o.x, lang, 1), y: fixed(o.y, lang, 1), v: num(Math.hypot(o.vx, o.vy)) });
    return text;
  }
  if (world.scene === "orbit") {
    const m = orbit.totals(world);
    return fill(t.summary.orbit, { d: num(m.r), v: num(m.speed), status: t.orbitStatus[world.status] });
  }
  if (world.scene === "gas") {
    const m = gas.measure(world);
    return fill(t.summary.gas, { l: m.left === null ? "–" : fixed(m.left, lang, 0), r: m.right === null ? "–" : fixed(m.right, lang, 0), m: fixed(100 * m.mixing, lang, 0) });
  }
  if (world.scene === "charges") return fill(t.summary.charges, { n: world.objects.length, d: num(charges.spread(world)) });
  const late = light.delay(world.distance, laws);
  return fill(t.summary.light, { d: late === 0 ? t.noDelay : duration(late, lang), s: seen(world, laws, lang, t) });
}
