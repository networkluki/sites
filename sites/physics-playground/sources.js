// Sources: [id, title, publisher, url, how]. how: "excerpt" when only a search excerpt could be read
// while the page was made, "memory" when the entry is a pointer that was not opened.
const ROWS = [
  ["nist", "CODATA recommended values of the fundamental physical constants (2018 and 2022)", "NIST", "https://physics.nist.gov/cuu/Constants/", "excerpt"],
  ["nasa-earth", "Earth Fact Sheet", "NASA NSSDC", "https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html", "excerpt"],
  ["nasa-planets", "Planetary Fact Sheet (metric)", "NASA NSSDC", "https://nssdc.gsfc.nasa.gov/planetary/factsheet/", "excerpt"],
  ["nasa-moon", "How Far Away Is the Moon?", "NASA Space Place", "https://spaceplace.nasa.gov/moon-distance/en/", "excerpt"],
  ["nasa-proxima", "The Nearest Star to the Sun", "NASA, Imagine the Universe", "https://imagine.gsfc.nasa.gov/features/cosmic/nearest_star_info.html", "excerpt"],
  ["nasa-feather", "The Apollo 15 Hammer-Feather Drop", "NASA NSSDC", "https://nssdc.gsfc.nasa.gov/planetary/lunar/apollo_15_feather_drop.html", "excerpt"],
  ["nasa-rain", "How fast do raindrops fall?", "NASA Global Precipitation Measurement", "https://gpm.nasa.gov/resources/faq/how-fast-do-raindrops-fall", "excerpt"],
  ["sun-light", "How long does light take from the Sun to the Earth?", "Sterngucker.de", "https://www.sterngucker.de/en/sun/light-travel-time-sun-earth/", "excerpt"],
  ["ut-rotation", "How Fast Does the Earth Rotate?", "Universe Today", "https://www.universetoday.com/articles/how-fast-does-the-earth-rotate", "excerpt"],
  ["ut-orbit", "What Direction Does the Earth Rotate? (with the orbital speed)", "Universe Today", "https://www.universetoday.com/articles/what-direction-does-the-earth-rotate", "excerpt"],
  ["openstax-third", "University Physics Volume 1, 5.5: Newton's Third Law", "OpenStax", "https://openstax.org/books/university-physics-volume-1/pages/5-5-newtons-third-law", "excerpt"],
  ["openstax-friction", "College Physics, chapter 5: Friction, Drag, and Elasticity", "OpenStax", "https://openstax.org/books/college-physics/pages/5-introduction-further-applications-of-newtons-laws", "excerpt"],
  ["openstax-drag", "University Physics Volume 1, 6.4: Drag Force and Terminal Speed", "OpenStax", "https://openstax.org/books/university-physics-volume-1/pages/6-4-drag-force-and-terminal-speed", "excerpt"],
  ["openstax-summary", "University Physics Volume 1", "OpenStax", "https://openstax.org/details/books/university-physics-volume-1", "memory"],
  ["openstax-momentum", "University Physics Volume 1, 9.3: Conservation of Linear Momentum", "OpenStax", "https://openstax.org/books/university-physics-volume-1/pages/9-3-conservation-of-linear-momentum", "excerpt"],
  ["openstax-entropy", "University Physics Volume 2, 4.6: Entropy", "OpenStax", "https://openstax.org/books/university-physics-volume-2/pages/4-6-entropy", "excerpt"],
  ["openstax-stat", "College Physics 2e, 15.7: Statistical Interpretation of Entropy and the Second Law", "OpenStax", "https://openstax.org/books/college-physics-2e/pages/15-7-statistical-interpretation-of-entropy-and-the-second-law-of-thermodynamics-the-underlying-explanation", "excerpt"],
  ["bodyphysics", "Body Physics: Locomotion Forces", "Open Oregon", "https://openoregon.pressbooks.pub/bodyphysics2ed/chapter/motion-laws/", "excerpt"],
  ["feynman-4", "The Feynman Lectures on Physics, Vol. I, ch. 4: Conservation of Energy", "California Institute of Technology", "https://www.feynmanlectures.caltech.edu/I_04.html", "excerpt"],
  ["feynman-52", "The Feynman Lectures on Physics, Vol. I, ch. 52: Symmetry in Physical Laws", "California Institute of Technology", "https://www.feynmanlectures.caltech.edu/I_52.html", "excerpt"],
  ["feynman-electric", "The Feynman Lectures on Physics, Vol. II, ch. 1: Electromagnetism", "California Institute of Technology", "https://www.feynmanlectures.caltech.edu/II_01.html", "excerpt"],
  ["noether", "Noether's theorem", "Wikipedia", "https://en.wikipedia.org/wiki/Noether%27s_theorem", "excerpt"],
  ["bertrand", "A truly elementary proof of Bertrand's theorem", "arXiv 1411.7057", "https://arxiv.org/abs/1411.7057", "excerpt"],
  ["wiki-inertia", "Inertia", "Wikipedia", "https://en.wikipedia.org/wiki/Inertia", "excerpt"],
  ["rochester", "The Physics of Aristotle versus the Physics of Galileo", "University of Rochester", "https://www.pas.rochester.edu/~blackman/ast104/aristotle_dynamics13.html", "excerpt"],
  ["tf-friction", "Friction (book chapter)", "Taylor & Francis", "https://www.taylorfrancis.com/books/9781315137599/chapters/10.1201/9781315137599-4", "excerpt"],
  ["friction-table", "Coefficients of friction (table)", "TeachEngineering, NYU", "https://www.teachengineering.org/content/nyu_/activities/nyu_heavy/nyu_heavy_activity1_coftable.pdf", "excerpt"],
  ["tunnel", "How Long Would It Take to Fall Through the Earth?", "Live Science", "https://www.livescience.com/50312-how-long-to-fall-through-earth.html", "excerpt"],
  ["lieb", "The Stability of Matter and Quantum Electrodynamics (E. H. Lieb)", "arXiv math-ph/0209034", "https://arxiv.org/abs/math-ph/0209034", "excerpt"],
  ["wiki-stability", "Stability of matter", "Wikipedia", "https://en.wikipedia.org/wiki/Stability_of_matter", "excerpt"],
  ["einstein-pauli", "Pauli exclusion principle", "Einstein Online, Max Planck Institute", "https://www.einstein-online.info/en/?p=4149", "excerpt"],
  ["sep-demon", "Information Processing and Thermodynamic Entropy", "Stanford Encyclopedia of Philosophy", "https://plato.stanford.edu/entries/information-entropy/", "excerpt"],
  ["vt-relativity", "Special Relativity, lecture notes, section 10", "Virginia Tech (T. Takeuchi)", "https://www1.phys.vt.edu/~takeuchi/relativity/notes/section10.html", "excerpt"],
  ["doe-strong", "DOE Explains: the Strong Force", "U.S. Department of Energy", "https://www.energy.gov/science/doe-explainsthe-strong-force", "excerpt"],
  ["wiki-strong", "Strong interaction", "Wikipedia", "https://en.wikipedia.org/wiki/Strong_interaction", "excerpt"],
];
export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, how]) => Object.freeze({ id, title, publisher, url, how })));
export const SOURCE_IDS = Object.freeze(SOURCES.map((s) => s.id));
export const getSource = (id) => SOURCES.find((s) => s.id === id) ?? null;
/** What the scenes of the playground build on. */
export const SCENE_SOURCES = Object.freeze({
  sandbox: ["nasa-planets", "openstax-drag", "openstax-momentum"],
  orbit: ["bertrand", "ut-orbit"],
  gas: ["openstax-entropy", "sep-demon"],
  charges: ["feynman-electric", "wiki-stability"],
  light: ["nist", "nasa-moon", "sun-light", "nasa-proxima"],
});
/** Only plain https links without credentials may become links on the page. */
export function isSafeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
