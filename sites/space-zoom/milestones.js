// Milestones for "Zoom out to infinity". Pure data plus lookup helpers.
// Each size is the width that frames the milestone, in metres. Figures were
// checked against the linked sources (NASA, IAU, ESA/peer-reviewed papers).
import { LOG_LY, M_PER_AU, M_PER_LY, M_PER_PC } from "./scale.js";

const KM = 1000;
const LY = M_PER_LY;

function milestone(data) {
  const log = Math.log10(data.size);
  return Object.freeze({ approx: false, estimate: false, imagined: false, ...data, log, frame: log + (data.pad ?? 0.3) });
}

export const MILESTONES = Object.freeze([
  milestone({
    id: "earth",
    name: "Earth",
    size: 12_742 * KM,
    pad: 0.45,
    value: "About 12,742 km across",
    detail:
      "Our planet's mean diameter is twice NASA's mean radius of 6,371 km; across the equator it is 12,756 km. Every scale below is measured as the width of your view.",
    sources: [{ label: "NASA Earth Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html" }],
  }),
  milestone({
    id: "moon",
    name: "The Moon's orbit",
    size: 2 * 384_400 * KM,
    value: "Mean distance 384,400 km",
    detail: "The Moon circles Earth at a mean distance of 384,400 km. Light covers that in about 1.3 seconds.",
    sources: [{ label: "NASA Moon Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html" }],
  }),
  milestone({
    id: "sun",
    name: "The Sun (to scale)",
    size: 2 * 695_700 * KM,
    pad: 0.4,
    value: "About 1.39 million km across",
    detail:
      "The dashed circle shows how big the Sun is: its diameter is about 1.39 million km (mean radius 695,700 km), wider than the Moon's whole orbit. The Sun itself is about 150 million km away; it comes into view as you zoom out.",
    sources: [{ label: "NASA Sun Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html" }],
  }),
  milestone({
    id: "au",
    name: "1 au: Earth to Sun",
    size: 2 * M_PER_AU,
    pad: 0.25,
    value: "149,597,870,700 m (exact)",
    detail:
      "The astronomical unit, close to the average Earth–Sun distance, has been defined as exactly 149,597,870,700 m since 2012. Sunlight takes about 8 minutes 19 seconds to cross it.",
    sources: [{ label: "IAU 2012 Resolution B2 (Paris Observatory summary)", url: "https://syrte.obspm.fr/IAU_resolutions/Sumredef_au.html" }],
  }),
  milestone({
    id: "inner",
    name: "The inner planets",
    size: 2 * 228.0e6 * KM,
    value: "Mars orbits at about 228 million km",
    detail: "Mercury, Venus, Earth and Mars orbit the Sun at average distances of about 57.9, 108.2, 149.6 and 228.0 million km.",
    sources: [{ label: "NASA Planetary Fact Sheet", url: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/" }],
  }),
  milestone({
    id: "neptune",
    name: "Neptune's orbit",
    size: 2 * 30 * M_PER_AU,
    value: "About 30 au (4.5 billion km)",
    detail: "The outermost planet orbits about 30 au from the Sun, some 4.5 billion km. Sunlight needs about four hours to get there.",
    sources: [{ label: "NASA: Neptune facts", url: "https://science.nasa.gov/neptune/facts/" }],
  }),
  milestone({
    id: "kuiper",
    name: "The Kuiper belt",
    size: 2 * 50 * M_PER_AU,
    approx: true,
    value: "About 30 to 50 au",
    detail: "A doughnut-shaped region of icy bodies beyond Neptune, home to Pluto. Its main part runs from about 30 au to about 50 au from the Sun.",
    sources: [{ label: "NASA: Kuiper belt facts", url: "https://science.nasa.gov/solar-system/kuiper-belt/facts/" }],
  }),
  milestone({
    id: "heliopause",
    name: "The heliopause",
    size: 2 * 120 * M_PER_AU,
    approx: true,
    value: "About 120 au (crossed by both Voyagers)",
    detail:
      "Where the solar wind gives way to interstellar space. Voyager 1 crossed it on 25 August 2012 at about 122 au; Voyager 2 on 5 November 2018 at about 119 au. Its real shape is not a circle.",
    sources: [
      { label: "NASA: Voyager 2 enters interstellar space", url: "https://science.nasa.gov/missions/voyager-program/voyager-2/nasas-voyager-2-probe-enters-interstellar-space/" },
      { label: "University of Iowa: Voyager 2 reaches interstellar space", url: "https://now.uiowa.edu/2019/11/voyager-2-reaches-interstellar-space" },
    ],
  }),
  milestone({
    id: "oort",
    name: "The Oort cloud (estimate)",
    size: 2 * 100_000 * M_PER_AU,
    pad: 0.15,
    estimate: true,
    value: "Perhaps 2,000 to 100,000 au",
    detail:
      "A shell of icy objects that has never been seen directly. NASA estimates its inner edge at 2,000 to 5,000 au and its outer edge at 10,000 or even 100,000 au.",
    sources: [{ label: "NASA: Oort cloud", url: "https://science.nasa.gov/solar-system/oort-cloud/" }],
  }),
  milestone({
    id: "proxima",
    name: "Proxima Centauri",
    size: 2 * 4.24 * LY,
    value: "About 4.24 light-years away",
    detail: "The nearest known star to the Sun. Its light has been travelling for more than four years by the time it reaches us.",
    sources: [{ label: "NASA: nearest star (about 4.2 light-years)", url: "https://science.nasa.gov/universe/exoplanets/eso-discovers-earth-size-planet-in-habitable-zone-of-nearest-star" }],
  }),
  milestone({
    id: "neighbourhood",
    name: "The stellar neighbourhood",
    size: 2 * 100 * M_PER_PC,
    pad: 0.2,
    value: "331,312 objects within 100 parsecs",
    detail:
      "The Gaia Catalogue of Nearby Stars lists 331,312 objects estimated to lie within 100 parsecs (326 light-years) of the Sun. The unnamed dots here are illustrative, not real positions.",
    sources: [{ label: "Gaia Collaboration, Smart et al. 2021, A&A 649, A6", url: "https://arxiv.org/abs/2012.02061" }],
  }),
  milestone({
    id: "milkyway",
    name: "The Milky Way",
    size: 100_000 * LY,
    pad: 0.35,
    approx: true,
    value: "Roughly 100,000 light-years across",
    detail:
      "Our home is a barred spiral galaxy. The Sun orbits about 26,000 light-years from the centre, in a minor arm called the Orion Spur. The drawing is a stylised impression.",
    sources: [
      { label: "NASA Imagine the Universe: the Milky Way", url: "https://imagine.gsfc.nasa.gov/features/cosmic/milkyway_info.html" },
      { label: "NASA: the Milky Way galaxy", url: "https://science.nasa.gov/resource/the-milky-way-galaxy/" },
    ],
  }),
  milestone({
    id: "andromeda",
    name: "The Andromeda galaxy",
    size: 2 * 2.5e6 * LY,
    pad: 0.15,
    value: "About 2.5 million light-years away",
    detail: "The nearest large spiral galaxy. The light we see from it left about 2.5 million years ago.",
    sources: [{ label: "NASA Hubble: Messier 31", url: "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-31/" }],
  }),
  milestone({
    id: "localgroup",
    name: "The Local Group",
    size: 10e6 * LY,
    pad: 0.25,
    approx: true,
    value: "Nearly 10 million light-years across",
    detail: "The Milky Way, Andromeda and dozens of smaller galaxies, held together by gravity. The small galaxies drawn here are illustrative.",
    sources: [{ label: "NASA Imagine the Universe: the Local Group", url: "https://imagine.gsfc.nasa.gov/features/cosmic/local_group_info.html" }],
  }),
  milestone({
    id: "virgo",
    name: "The Virgo Supercluster",
    size: 110e6 * LY,
    approx: true,
    value: "Roughly 100 million light-years across",
    detail:
      "Also called the Local Supercluster. It is centred on the Virgo Cluster of galaxies, about 50 to 55 million light-years away, with the Local Group near its edge. Size estimates vary.",
    sources: [
      { label: "NASA Imagine the Universe: the Local Supercluster", url: "https://imagine.gsfc.nasa.gov/features/cosmic/local_supercluster_info.html" },
      { label: "NASA HEASARC: the Virgo Cluster", url: "https://heasarc.gsfc.nasa.gov/docs/rosat/gallery/clus_virgo.html" },
    ],
  }),
  milestone({
    id: "laniakea",
    name: "Laniakea",
    size: 520e6 * LY,
    approx: true,
    value: "About 520 million light-years across",
    detail:
      "In 2014 astronomers mapped how galaxies move and outlined Laniakea, a supercluster about 160 megaparsecs (520 million light-years) across with some 100,000 large galaxies. The Virgo Supercluster is one part of it.",
    sources: [{ label: "Tully et al. 2014, Nature 513, 71", url: "https://www.nature.com/articles/nature13674" }],
  }),
  milestone({
    id: "observable",
    name: "The observable universe",
    size: 93e9 * LY,
    pad: 0.25,
    approx: true,
    value: "About 93 billion light-years across",
    detail:
      "The farthest we can see, even in principle. Space kept expanding while the light travelled, so the edge is now about 46 billion light-years away in every direction (comoving distance). The web of filaments drawn inside it is an illustration.",
    sources: [{ label: "Gott et al. 2005, ApJ 624, 463: A Map of the Universe", url: "https://arxiv.org/abs/astro-ph/0310571" }],
  }),
]);

/** Where real data ends and imagined structure begins (log10 metres). */
export const OBSERVABLE_LOG = MILESTONES[MILESTONES.length - 1].log;
export const IMAGINED_FROM = OBSERVABLE_LOG + 0.6;

/** Extra jump targets beyond the observable universe. Clearly imagined. */
export const IMAGINED_JUMPS = Object.freeze([
  { id: "beyond-40", name: "10⁴⁰ m (imagined)", frame: 40, imagined: true },
  { id: "beyond-60", name: "10⁶⁰ m (imagined)", frame: 60, imagined: true },
  { id: "googol", name: "10¹⁰⁰ m, a googol metres (imagined)", frame: 100, imagined: true },
]);

export function findMilestone(id) {
  return MILESTONES.find((m) => m.id === id) ?? IMAGINED_JUMPS.find((m) => m.id === id) ?? null;
}

/**
 * The milestone to describe at zoom z: the closest frame within `reach`
 * decades, or null when between milestones. Beyond the observable universe
 * there is no real milestone.
 */
export function milestoneAt(z, reach = 0.55) {
  if (!Number.isFinite(z) || z >= IMAGINED_FROM) return null;
  let best = null;
  let bestDistance = Infinity;
  for (const m of MILESTONES) {
    const d = Math.abs(z - m.frame);
    if (d < bestDistance) {
      best = m;
      bestDistance = d;
    }
  }
  return bestDistance <= reach ? best : null;
}

/** Previous and next milestones around z (for stepping with buttons/keys). */
export function neighbours(z) {
  const eps = 0.02;
  let previous = null;
  let next = null;
  for (const m of MILESTONES) {
    if (m.frame < z - eps) previous = m;
    if (!next && m.frame > z + eps) next = m;
  }
  return { previous, next };
}

/** The real milestones on either side of z, for "between" descriptions. */
export function bracket(z) {
  let below = null;
  let above = null;
  for (const m of MILESTONES) {
    if (m.frame <= z) below = m;
    else if (!above) above = m;
  }
  return { below, above };
}

export const LIGHT_YEAR_LOG = LOG_LY;
