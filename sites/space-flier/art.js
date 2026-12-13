// Vector artwork for the flier, generated as SVG with a fixed seed so the
// screen and the printout always match. Colours come from CSS custom
// properties, so the ink-saving mode can restyle the same shapes.

const NS = "http://www.w3.org/2000/svg";
export const VIEW = { width: 1000, height: 640 };
const TOP = 80; // extra sky above the composition, cropped first on wide boxes
const ART_SEED = 20261213;

/** mulberry32: a small seeded random number generator. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Big Dipper (part of Ursa Major), J2000 positions: RA in hours, Dec in degrees.
export const BIG_DIPPER = [
  { name: "Dubhe", ra: 11 + 3 / 60 + 43.7 / 3600, dec: 61 + 45 / 60 + 3.7 / 3600, mag: 1.8 },
  { name: "Merak", ra: 11 + 1 / 60 + 50.5 / 3600, dec: 56 + 22 / 60 + 56.7 / 3600, mag: 2.3 },
  { name: "Phecda", ra: 11 + 53 / 60 + 49.8 / 3600, dec: 53 + 41 / 60 + 41.1 / 3600, mag: 2.4 },
  { name: "Megrez", ra: 12 + 15 / 60 + 25.6 / 3600, dec: 57 + 1 / 60 + 57.3 / 3600, mag: 3.3 },
  { name: "Alioth", ra: 12 + 54 / 60 + 1.7 / 3600, dec: 55 + 57 / 60 + 35 / 3600, mag: 1.8 },
  { name: "Mizar", ra: 13 + 23 / 60 + 55.5 / 3600, dec: 54 + 55 / 60 + 31 / 3600, mag: 2.2 },
  { name: "Alkaid", ra: 13 + 47 / 60 + 32.4 / 3600, dec: 49 + 18 / 60 + 48 / 3600, mag: 1.9 },
];
const DIPPER_LINES = [
  ["Alkaid", "Mizar"],
  ["Mizar", "Alioth"],
  ["Alioth", "Megrez"],
  ["Megrez", "Phecda"],
  ["Phecda", "Merak"],
  ["Merak", "Dubhe"],
  ["Dubhe", "Megrez"],
];

/**
 * Gnomonic projection of the Big Dipper onto the artwork, as seen looking up:
 * north up and east to the left.
 */
export function projectDipper(box) {
  const rad = Math.PI / 180;
  const ra0 = 12.4 * 15 * rad;
  const dec0 = 55.5 * rad;
  const raw = BIG_DIPPER.map((star) => {
    const ra = star.ra * 15 * rad;
    const dec = star.dec * rad;
    const cosc = Math.sin(dec0) * Math.sin(dec) + Math.cos(dec0) * Math.cos(dec) * Math.cos(ra - ra0);
    const x = (Math.cos(dec) * Math.sin(ra - ra0)) / cosc;
    const y = (Math.cos(dec0) * Math.sin(dec) - Math.sin(dec0) * Math.cos(dec) * Math.cos(ra - ra0)) / cosc;
    return { ...star, x: -x, y: -y };
  });
  const xs = raw.map((s) => s.x);
  const ys = raw.map((s) => s.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const scale = Math.min(box.width / (Math.max(...xs) - minX), box.height / (Math.max(...ys) - minY));
  return raw.map((s) => ({ ...s, x: box.x + (s.x - minX) * scale, y: box.y + (s.y - minY) * scale }));
}

function el(name, attrs = {}, parent = null) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (parent) parent.append(node);
  return node;
}

const round = (v) => Math.round(v * 10) / 10;

function sparkle(x, y, r) {
  const k = r * 0.22;
  return `M${round(x)} ${round(y - r)} L${round(x + k)} ${round(y - k)} L${round(x + r)} ${round(y)} L${round(x + k)} ${round(y + k)} L${round(x)} ${round(y + r)} L${round(x - k)} ${round(y + k)} L${round(x - r)} ${round(y)} L${round(x - k)} ${round(y - k)} Z`;
}

function gradientStops(gradient, stops) {
  for (const [offset, cls, opacity] of stops) {
    const stop = el("stop", { offset, class: cls }, gradient);
    if (opacity !== undefined) stop.setAttribute("stop-opacity", String(opacity));
  }
}

/** Fill an <svg> element with the night-sky artwork. */
export function buildArt(svg) {
  const rand = seeded(ART_SEED);
  const { width: W, height: H } = VIEW;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  // Keep the hills (bottom) in view; crop extra sky or the sides as needed.
  svg.setAttribute("preserveAspectRatio", "xMidYMax slice");
  svg.replaceChildren();

  const title = el("title", { id: "art-title" }, svg);
  title.textContent = "Night sky artwork";
  const desc = el("desc", { id: "art-desc" }, svg);
  desc.textContent = "A starry sky over dark hills, with the Big Dipper joined by constellation lines, a crescent moon, a ringed planet, a shooting star and two stargazers beside a telescope.";
  svg.setAttribute("aria-labelledby", "art-title art-desc");

  const defs = el("defs", {}, svg);
  const sky = el("linearGradient", { id: "flier-sky", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  gradientStops(sky, [["0", "sky-0"], ["0.55", "sky-1"], ["1", "sky-2"]]);
  const band = el("linearGradient", { id: "flier-band", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  gradientStops(band, [["0", "band-stop", 0], ["0.5", "band-stop", 0.55], ["1", "band-stop", 0]]);
  const ring = el("linearGradient", { id: "flier-ring", x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
  gradientStops(ring, [["0", "ring-a"], ["0.5", "ring-b"], ["1", "ring-a"]]);
  const shade = el("radialGradient", { id: "flier-shade", cx: 0.35, cy: 0.3, r: 0.85 }, defs);
  gradientStops(shade, [["0", "shade-stop", 0], ["0.6", "shade-stop", 0.15], ["1", "shade-stop", 0.75]]);
  const meteor = el("linearGradient", { id: "flier-meteor", x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
  gradientStops(meteor, [["0", "meteor-stop", 0], ["1", "meteor-stop", 1]]);
  const clip = el("clipPath", { id: "flier-planet-clip" }, defs);
  el("circle", { cx: 0, cy: 0, r: 56 }, clip);

  el("rect", { class: "art-sky", x: 0, y: 0, width: W, height: H, fill: "url(#flier-sky)" }, svg);
  // The composition below is laid out on a 1000 x 560 area under the extra sky.
  const scene = el("g", { transform: `translate(0 ${TOP})` }, svg);
  const SH = H - TOP;

  // Milky Way: a soft diagonal band with extra faint stars along it.
  const way = el("g", { class: "art-milkyway", transform: `rotate(-24 ${W / 2} ${SH / 2})` }, scene);
  el("rect", { x: -200, y: 170, width: W + 400, height: 150, fill: "url(#flier-band)" }, way);
  const wayStars = el("g", { class: "art-stars art-stars-faint" }, way);
  for (let i = 0; i < 160; i += 1) {
    const x = -150 + rand() * (W + 300);
    const y = 245 + (rand() + rand() + rand() - 1.5) * 70;
    el("circle", { cx: round(x), cy: round(y), r: round(0.5 + rand() * 0.9) }, wayStars);
  }

  // Field stars.
  const stars = el("g", { class: "art-stars" }, scene);
  for (let i = 0; i < 215; i += 1) {
    const x = rand() * W;
    const y = -TOP + rand() * (SH * 0.78 + TOP);
    const l = rand();
    el("circle", { cx: round(x), cy: round(y), r: round(0.6 + l * l * l * 2.2) }, stars);
  }
  const sparkles = el("g", { class: "art-sparkles" }, scene);
  for (const [x, y, r] of [[470, 60, 9], [930, 330, 8], [655, 250, 6], [40, 300, 7], [380, 300, 5]]) {
    el("path", { d: sparkle(x, y, r) }, sparkles);
  }

  // Big Dipper with constellation lines.
  const dipper = projectDipper({ x: 140, y: 40, width: 310, height: 140 });
  const byName = Object.fromEntries(dipper.map((s) => [s.name, s]));
  const lines = el("g", { class: "art-lines" }, scene);
  for (const [a, b] of DIPPER_LINES) {
    el("line", { x1: round(byName[a].x), y1: round(byName[a].y), x2: round(byName[b].x), y2: round(byName[b].y) }, lines);
  }
  const dipperStars = el("g", { class: "art-dipper" }, scene);
  for (const star of dipper) el("circle", { cx: round(star.x), cy: round(star.y), r: round(7.2 - star.mag * 1.25) }, dipperStars);
  const label = el("text", { class: "art-label", x: round(byName.Phecda.x - 30), y: round(byName.Phecda.y + 34) }, scene);
  label.textContent = "Big Dipper";

  // Shooting star.
  el("line", { class: "art-meteor", x1: 250, y1: 262, x2: 352, y2: 300, stroke: "url(#flier-meteor)" }, scene);

  // Crescent moon (two arcs).
  const mx = 600;
  const my = 92;
  const mr = 30;
  el("path", { class: "art-moon", d: `M${mx} ${my - mr} A${mr} ${mr} 0 1 0 ${mx} ${my + mr} A${mr * 0.78} ${mr} 0 1 1 ${mx} ${my - mr} Z` }, scene);

  // Ringed planet: back half of the rings, the banded globe, then the front half.
  const planet = el("g", { class: "art-planet", transform: "translate(790 160) rotate(-18)" }, scene);
  const ringBack = el("g", { class: "art-ring" }, planet);
  el("path", { d: "M-122 0 A122 27 0 0 1 122 0", stroke: "url(#flier-ring)", "stroke-width": 10 }, ringBack);
  el("path", { class: "art-ring-inner", d: "M-98 0 A98 21 0 0 1 98 0" }, ringBack);
  el("circle", { class: "art-globe", cx: 0, cy: 0, r: 56 }, planet);
  const bands = el("g", { "clip-path": "url(#flier-planet-clip)" }, planet);
  for (const [y, h, cls] of [[-40, 9, "band-a"], [-22, 12, "band-b"], [-4, 7, "band-a"], [10, 14, "band-b"], [30, 8, "band-a"]]) {
    el("rect", { class: cls, x: -60, y, width: 120, height: h }, bands);
  }
  el("circle", { cx: 0, cy: 0, r: 56, fill: "url(#flier-shade)" }, planet);
  el("circle", { class: "art-globe-outline", cx: 0, cy: 0, r: 56 }, planet);
  const ringFront = el("g", { class: "art-ring" }, planet);
  el("path", { d: "M-122 0 A122 27 0 0 0 122 0", stroke: "url(#flier-ring)", "stroke-width": 10 }, ringFront);
  el("path", { class: "art-ring-inner", d: "M-98 0 A98 21 0 0 0 98 0" }, ringFront);

  // Hills, with a telescope and two stargazers on the near crest.
  el("path", { class: "art-hill-back", d: `M0 410 C140 360 260 372 380 398 C520 428 640 352 790 372 C880 384 950 360 ${W} 352 L${W} ${H} L0 ${H} Z` }, scene);
  el("path", { class: "art-hill-front", d: `M0 470 C160 430 330 452 470 468 C610 484 720 430 860 428 C930 427 970 436 ${W} 444 L${W} ${H} L0 ${H} Z` }, scene);
  const people = el("g", { class: "art-figures" }, scene);
  // Telescope: tripod and tube.
  el("path", { class: "art-figure-line", d: "M792 430 L776 470 M792 430 L808 470 M792 430 L792 472" }, people);
  el("rect", { x: 752, y: 404, width: 58, height: 13, rx: 4, transform: "rotate(-32 781 410)" }, people);
  // Adult.
  el("circle", { cx: 842, cy: 392, r: 9 }, people);
  el("path", { d: "M828 432 C828 410 834 403 842 403 C850 403 856 410 856 432 L854 448 L830 448 Z" }, people);
  // Child, pointing up.
  el("circle", { cx: 884, cy: 412, r: 7 }, people);
  el("path", { d: "M874 444 C874 428 878 420 884 420 C890 420 894 428 894 444 Z" }, people);
  el("path", { class: "art-figure-line", d: "M889 425 L903 398" }, people);
  return svg;
}
