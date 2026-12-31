// Three engines. Angles in degrees of the crankshaft, pressure in bar, torque in Nm, power in kW, energy in joules.

const RAD = Math.PI / 180;
export const BORE = 0.086; // metres
export const STROKE = 0.086;
export const ROD = 0.143;
const AREA = (Math.PI / 4) * BORE ** 2;
const SWEPT = AREA * STROKE; // half a litre
export const CYLINDERS = 4;
export const LITRES = SWEPT * CYLINDERS * 1000;
const AIR = 1; // bar around the engine
/** When each cylinder starts its own cycle: the order of firing is 1, 3, 4, 2. */
export const OFFSETS = Object.freeze([0, 540, 180, 360]);
export const KINDS = Object.freeze({
  petrol: { idle: 800, top: 6500, ratio: [8, 14], start: 10.5, best: 4000, wide: 4600, boost: 1, burn: [345, 48], heat: 3.5 },
  diesel: { idle: 700, top: 4500, ratio: [11, 22], start: 17, best: 2300, wide: 3300, boost: 2, burn: [357, 62], heat: 2.75 },
  electric: { idle: 0, top: 12000 },
});
/** The parts of the four-stroke cycle, in order, each 180 degrees. */
export const STROKES = Object.freeze(["intake", "compression", "power", "exhaust"]);
export const strokeAt = (deg) => STROKES[Math.floor((((deg % 720) + 720) % 720) / 180)];

/** How far the piston has gone down from its highest place, in metres. */
export function down(deg) {
  const r = STROKE / 2;
  const a = deg * RAD;
  return r * (1 - Math.cos(a)) + ROD - Math.sqrt(ROD ** 2 - (r * Math.sin(a)) ** 2);
}
/** Lever arm of the piston force: metres of piston travel per radian of crank. */
export function lever(deg) {
  const r = STROKE / 2;
  const a = deg * RAD;
  return r * Math.sin(a) + (r * r * Math.sin(a) * Math.cos(a)) / Math.sqrt(ROD ** 2 - (r * Math.sin(a)) ** 2);
}
/** How open a valve is, 0–1. The intake opens just before the piston goes down, the exhaust just before the bottom. */
export function valve(which, deg) {
  const [from, to] = which === "intake" ? [-12, 225] : [495, 732];
  const d = (((deg - from) % 720) + 720) % 720;
  return d < to - from ? Math.sin((d / (to - from)) * Math.PI) ** 1.4 : 0;
}
const wiebe = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-5 * x ** 2.6));

/**
 * The pressure in one cylinder through 720 degrees, the torque it gives and where the energy of the fuel goes.
 * gas: how far down the pedal is, 0–1.
 */
export function cycle(kind, { rpm, gas, ratio }) {
  const k = KINDS[kind];
  const petrol = kind === "petrol";
  const breathe = 0.98 * Math.max(0.35, 1 - ((rpm - k.best) / k.wide) ** 2 * 0.55);
  // Petrol: the throttle lets in less air. Diesel: always all the air, but less fuel. The turbo needs some speed.
  const turbo = petrol ? 1 : 1 + (k.boost - 1) * Math.min(1, Math.max(0, (rpm - 900) / 900));
  const inlet = petrol ? 0.25 + 0.75 * gas : turbo;
  const dead = SWEPT / (ratio - 1);
  const hot = petrol ? 320 : 330;
  const squeezed = hot * ratio ** 0.35; // kelvin at the end of the compression
  const fires = petrol || squeezed > 805;
  const knocks = petrol && ratio * (0.55 + 0.45 * inlet) * (1 - 0.00001 * rpm) > 11.4;
  const air = inlet * breathe; // compared with a cylinder full of ordinary air
  const fuel = (petrol ? air : air * (0.08 + 0.92 * gas)) * k.heat * SWEPT * 1e6; // joules in one cylinder and cycle
  const heat = fires ? fuel * 0.98 * (petrol ? 0.94 : 1) : 0;
  const cooled = (petrol ? 0.13 : 0.09) + 0.1 * Math.min(1, 900 / Math.max(rpm, 300)); // part of the heat that goes straight into the walls
  const [from, long] = knocks ? [k.burn[0], 22] : k.burn;
  const p = new Float32Array(721);
  const torque = new Float32Array(721);
  const volume = (d) => dead + AREA * down(d);
  const out = AIR * (1.08 + (0.12 * rpm) / k.top);
  let now = inlet * (0.6 + 0.4 * breathe);
  let work = 0;
  let most = 0;
  for (let d = 0; d <= 720; d += 1) {
    if (d <= 180) now = inlet * (0.6 + 0.4 * breathe);
    else if (d <= 530) {
      const [v0, v1] = [volume(d - 1), volume(d)];
      const burnt = heat * (1 - cooled) * (wiebe((d - from) / long) - wiebe((d - 1 - from) / long));
      const g = d < from ? 1.35 : petrol ? 1.31 : 1.33;
      now = (now * v0 ** g) / v1 ** g + ((g - 1) * burnt) / v1 / 1e5;
    } else now = Math.max(out, out + (now - out) * 0.93);
    p[d] = now;
    torque[d] = (now - AIR) * 1e5 * AREA * lever(d);
    if (d) work += torque[d] * RAD;
    most = Math.max(most, now);
  }
  // Rubbing parts, pumps and everything else that the engine has to turn itself.
  const rub = (0.75 + (0.95 * rpm) / 6000 + (petrol ? 0 : 0.35)) * 1e5 * SWEPT;
  const useful = work - rub;
  const mean = (useful * CYLINDERS) / (4 * Math.PI);
  return { p, torque, fuel, work, rub, mean, most, fires, knocks, squeezed, power: (mean * rpm * Math.PI) / 30 / 1000, efficiency: fuel ? useful / fuel : 0, walls: fuel ? (fuel * cooled) / fuel : 0 };
}
const PEAK = 310; // Nm
const STRONG = 150; // kW
export function motor({ rpm, gas }) {
  const limit = rpm > 0 ? Math.min(PEAK, (STRONG * 1000 * 30) / Math.PI / rpm) : PEAK;
  const mean = limit * gas;
  const power = (mean * rpm * Math.PI) / 30 / 1000;
  // Warm windings, iron that is magnetised back and forth, and the electronics.
  const lost = 5.2 * (mean / PEAK) ** 2 + 0.25 * gas + 2.6 * (rpm / 12000) ** 1.6 + 0.02 * power + 0.12;
  return { mean, power, lost, efficiency: power > 0 ? power / (power + lost) : 0, limit };
}
/** One set of numbers for every kind of engine. */
export function measure(kind, set) {
  if (kind === "electric") return motor(set);
  return cycle(kind, set);
}
/** Torque with the pedal to the floor, for the curve. */
export function curve(kind, steps = 48) {
  const k = KINDS[kind];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const rpm = k.idle + ((k.top - k.idle) * i) / steps;
    const m = measure(kind, { rpm, gas: 1, ratio: k.start });
    return [rpm, m.mean, m.power];
  });
}
/** Torque at one moment: every cylinder pushes at its own time, the electric motor hardly varies. */
export function pull(kind, m, deg) {
  if (kind === "electric") return m.mean * (1 + 0.03 * Math.cos(deg * 12 * RAD));
  let sum = -(m.rub * CYLINDERS) / (4 * Math.PI);
  for (const o of OFFSETS) sum += m.torque[Math.round((((deg - o) % 720) + 720) % 720)];
  return sum;
}
/** Currents in the three windings of the electric motor, -1 to 1. Two pairs of poles. */
export const currents = (deg, gas) => [0, 120, 240].map((o) => gas * Math.sin((deg * 2 - o) * RAD));
/** Things to try. Each is ticked off when it has happened. */
export const GOALS = Object.freeze([
  { id: "pulse", test: (kind, m, s) => kind === "petrol" && m.power >= 100 && !m.knocks && s.gas > 0 },
  { id: "low", test: (kind, m, s) => kind === "electric" && s.rpm <= 100 && m.mean >= 300 },
  { id: "thrifty", test: (kind, m) => kind === "diesel" && m.efficiency >= 0.4 },
  { id: "knock", test: (kind, m) => Boolean(m.knocks) },
  { id: "cold", test: (kind, m) => kind === "diesel" && !m.fires },
  { id: "waste", test: (kind, m) => kind === "petrol" && m.mean > 5 && m.efficiency < 0.18 },
]);
