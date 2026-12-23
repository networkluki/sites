// The journeys through the body: stops on the figure, how long they really take (as ranges, in
// seconds) and the calculations behind the nerve signal and the reflex. Pure data and functions.
const MIN = 60;
const HOUR = 3600;

/** Nerve fibres and how fast they carry a signal (m/s, slowest–fastest in the sources). */
export const FIBRES = Object.freeze({
  touch: Object.freeze([35, 75]),
  sharp: Object.freeze([10, 30]),
  slow: Object.freeze([0.5, 2]),
});
export const FIBRE_IDS = Object.freeze(Object.keys(FIBRES));
export const MOTOR = Object.freeze([50, 80]); // from the spinal cord to a muscle
export const CORD = Object.freeze([50, 80]); // up and down between brain and spinal cord
export const HEIGHT = Object.freeze({ min: 100, max: 210, step: 5, def: 170 });

/** Distances in metres, as shares of the height (rough proportions of an adult). */
export const SHARES = Object.freeze({ arm: 0.49, up: 0.14, down: 0.14, forearm: 0.36, knee: 0.4 });
export function distances(heightCm) {
  if (!(heightCm >= HEIGHT.min && heightCm <= HEIGHT.max)) throw new RangeError("height outside the limits");
  const m = heightCm / 100;
  return Object.fromEntries(Object.entries(SHARES).map(([key, share]) => [key, m * share]));
}
/** Travel time as [shortest, longest] in seconds. */
export const travel = (metres, [slow, fast]) => [metres / fast, metres / slow];
const add = (...ranges) => ranges.reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
export const middle = ([a, b]) => Math.sqrt(Math.max(1e-6, a) * Math.max(1e-6, b));

// What happens at the switching points: sensing, synapses, deciding and starting a muscle.
export const SENSE = Object.freeze([0.001, 0.005]);
export const DECIDE = Object.freeze([0.1, 0.18]); // recognise the touch and choose to move
export const MUSCLE = Object.freeze([0.02, 0.05]);
export const SYNAPSE = Object.freeze([0.0005, 0.001]);

/** The signal from fingertip to brain and back to the muscles of the forearm: a list of [stage, range]. */
export function nerveStages(heightCm, fibre) {
  if (!Object.hasOwn(FIBRES, fibre)) throw new RangeError("unknown fibre");
  const d = distances(heightCm);
  const speed = FIBRES[fibre];
  // Fast touch fibres run on towards the brain. Pain signals change to a new, thin nerve cell in the cord.
  const cord = fibre === "touch" ? CORD : FIBRES.sharp;
  return [["sense", [...SENSE]], ["arm", travel(d.arm, speed)], ["up", travel(d.up, cord)], ["decide", [...DECIDE]], ["down", travel(d.down, CORD)], ["muscle", add(travel(d.forearm, MOTOR), MUSCLE)]];
}
/** The knee-jerk: tendon – spinal cord – thigh muscle, without waiting for the brain. */
export function reflexStages(heightCm) {
  const d = distances(heightCm);
  return [["tap", [0.001, 0.003]], ["in", travel(d.knee, [70, 120])], ["switch", [...SYNAPSE]], ["out", travel(d.knee, MOTOR)], ["jerk", [...MUSCLE]]];
}
/** Knee – brain – knee, if you decided to kick instead. */
export function voluntaryKick(heightCm) {
  const d = distances(heightCm);
  const trunk = (heightCm / 100) * 0.4;
  return add([0.001, 0.003], travel(d.knee, FIBRES.touch), travel(trunk, CORD), DECIDE, travel(trunk, CORD), travel(d.knee, MOTOR), MUSCLE);
}
export const total = (stages) => add(...stages.map(([, range]) => range));

// Stops: [id, [points on the figure from the stop before], real time range in seconds or null].
// The figure is seen from the front, so the right half of the heart is on the viewer's left.
const BLOOD = [
  ["right-heart", [[198, 252], [200, 262]], [0.3, 1]],
  ["to-lung", [[204, 240], [206, 224], [178, 228], [158, 240]], [0.5, 1.5]],
  ["lung", [[150, 256], [146, 276], [156, 284]], [0.3, 0.75]],
  ["left-heart", [[152, 262], [180, 250], [214, 252], [222, 270]], [1, 2.5]],
  ["aorta", [[216, 240], [212, 208], [222, 214], [218, 262], [208, 330], [204, 402]], [0.5, 2]],
  ["leg", [[184, 426], [167, 470], [171, 560], [168, 650], [170, 740], [174, 846]], [2, 8]],
  ["tissue", [[162, 866], [176, 870]], [1, 3]],
  ["veins", [[184, 846], [187, 740], [190, 640], [186, 540], [178, 466], [192, 420]], [15, 40]],
  ["back", [[194, 404], [190, 330], [190, 264], [196, 254]], [2, 6]],
];
const BREATH = [
  ["nose", [[200, 60], [200, 92]], [0.05, 0.3]],
  ["throat", [[200, 118], [200, 160]], [0.05, 0.3]],
  ["windpipe", [[200, 190], [200, 214]], [0.1, 0.4]],
  ["branches", [[178, 234], [166, 258]], [0.3, 1]],
  ["sacs", [[158, 278], [158, 286]], [0.3, 0.75]],
  ["ride", [[152, 266], [180, 252], [214, 252], [220, 266]], [1, 2.5]],
  ["muscle", [[214, 236], [212, 206], [240, 186], [278, 200], [292, 262]], [1, 4]],
  ["out", [[278, 210], [236, 200], [212, 226], [204, 214], [200, 170], [200, 92], [200, 64]], [10, 30]],
];
const SANDWICH = [
  ["mouth", [[200, 96], [200, 112], [198, 122]], [10, MIN]],
  ["gullet", [[200, 142], [201, 200], [206, 280], [214, 312]], [5, 10]],
  ["stomach", [[238, 312], [244, 334], [222, 350]], [2 * HOUR, 5 * HOUR]],
  ["bend", [[200, 356], [184, 358], [180, 370], [188, 382], [204, 380]], [MIN, 10 * MIN]],
  ["small", [[222, 386], [186, 396], [180, 408], [222, 406], [214, 419], [174, 424], [218, 428], [196, 440]], [2 * HOUR, 7 * HOUR]],
  ["large", [[164, 440], [159, 400], [164, 370], [200, 378], [236, 366], [243, 390], [240, 424], [214, 444]], [10 * HOUR, 59 * HOUR]],
  ["end", [[202, 452], [200, 476]], null],
];
const NERVE = [
  ["sense", [[48, 534], [50, 520]], null],
  ["arm", [[62, 464], [74, 400], [92, 328], [104, 262], [122, 206], [160, 178], [198, 160]], null],
  ["up", [[200, 120], [200, 92], [214, 50]], null],
  ["decide", [[222, 44], [226, 36], [214, 34]], null], // the left half of the brain moves the right hand
  ["down", [[204, 70], [200, 90], [200, 120], [200, 160]], null],
  ["muscle", [[160, 178], [122, 206], [104, 262], [92, 328], [80, 370]], null],
];
const REFLEX = [
  ["tap", [[168, 676], [168, 664]], null],
  ["in", [[166, 600], [160, 520], [166, 470], [184, 430], [200, 392], [200, 340]], null],
  ["switch", [[203, 336], [200, 332]], null],
  ["out", [[196, 344], [198, 392], [180, 432], [160, 476], [156, 540]], null],
  ["jerk", [[164, 580], [168, 634]], null],
];
const make = (id, layers, rows) => Object.freeze({ id, layers: Object.freeze(layers), stops: Object.freeze(rows.map(([stop, path, time]) => Object.freeze({ id: stop, path, time }))) });
export const JOURNEYS = Object.freeze([
  make("blood", ["heart", "aorta", "vena-cava", "pulmonary-artery", "pulmonary-veins", "femoral-artery", "saphenous", "capillaries", "lungs"], BLOOD),
  make("breath", ["nasal-cavity", "pharynx", "larynx", "trachea", "bronchi", "lungs", "alveoli", "heart", "brachial-artery"], BREATH),
  make("sandwich", ["teeth", "tongue", "oesophagus", "stomach", "duodenum", "small-intestine", "large-intestine", "rectum", "liver", "gallbladder", "pancreas"], SANDWICH),
  make("nerve", ["cerebrum", "brainstem", "spinal-cord", "median-nerve"], NERVE),
  make("reflex", ["cerebrum", "spinal-cord", "quadriceps", "patella"], REFLEX),
]);
export const JOURNEY_IDS = Object.freeze(JOURNEYS.map((j) => j.id));
export const getJourney = (id) => JOURNEYS.find((j) => j.id === id) ?? null;

/** The stops of a journey with their time ranges for this body. */
export function stopsOf(id, { height = HEIGHT.def, fibre = "touch" } = {}) {
  const journey = getJourney(id);
  if (!journey) throw new RangeError("unknown journey");
  const computed = id === "nerve" ? new Map(nerveStages(height, fibre)) : id === "reflex" ? new Map(reflexStages(height)) : null;
  return journey.stops.map((stop) => ({ ...stop, time: computed ? computed.get(stop.id) : stop.time }));
}
/** [shortest, longest] for the whole journey, without stops that have no time. */
export const totalTime = (stops) => add(...stops.map((s) => s.time ?? [0, 0]));

// --- Playback ------------------------------------------------------------------------------------------
// Every stop takes about the same time on the screen (the real times differ by a factor of ten
// million), so the drawing says "not to scale" and the text gives the real time.
export const MOVE = 2.2; // seconds of playback for moving to a stop
export const REST = 2.6; // seconds of playback at the stop
export const STOP_TIME = MOVE + REST;
export const journeyLength = (id) => getJourney(id).stops.length * STOP_TIME;

/** The path to a stop starts where the stop before ended. */
export function pathTo(stops, index) {
  const before = index > 0 ? stops[index - 1].path.at(-1) : null;
  return before ? [before, ...stops[index].path] : stops[index].path;
}
/** A point a share (0–1) of the way along a path. */
export function along(path, share) {
  const lengths = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  let left = Math.min(1, Math.max(0, share)) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i += 1) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const k = lengths[i] ? Math.min(1, left / lengths[i]) : 0;
      return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k];
    }
    left -= lengths[i];
  }
  return path[0];
}
/** Where the marker is after `time` seconds of playback: { index, point, moving, done }. */
export function position(id, time) {
  const { stops } = getJourney(id);
  const t = Math.min(stops.length * STOP_TIME, Math.max(0, Number.isFinite(time) ? time : 0));
  const index = Math.min(stops.length - 1, Math.floor(t / STOP_TIME + 1e-9));
  const inside = t - index * STOP_TIME;
  const x = Math.min(1, Math.max(0, inside / MOVE));
  return { index, point: along(pathTo(stops, index), x * x * (3 - 2 * x)), moving: inside < MOVE - 1e-9, done: t >= stops.length * STOP_TIME - 1e-9 };
}
/** The playback time at which the marker has arrived at a stop. */
export const arrival = (index) => index * STOP_TIME + MOVE;

/** The part of the figure [x, y, width, height] that has room for the whole route, with some air. */
export function viewOf(id) {
  const points = getJourney(id).stops.flatMap((stop) => stop.path);
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const pad = 45;
  const x = Math.max(0, Math.min(110, Math.min(...xs) - pad));
  const right = Math.min(400, Math.max(290, Math.max(...xs) + pad));
  const y = Math.max(0, Math.min(...ys) - pad);
  return [x, y, right - x, Math.min(900, Math.max(...ys) + pad) - y];
}
