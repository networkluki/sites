// Real astronomy facts shown next to the generated pictures, with their
// sources. Checked against the NASA and ESA pages listed here (December 2026).

export const SOURCES = {
  "nasa-nebula": { org: "NASA", title: "What Is a Nebula? (NASA Space Place)", url: "https://spaceplace.nasa.gov/nebula/en/" },
  "nasa-decoding-nebulae": { org: "NASA", title: "Decoding Nebulae (NASA Science)", url: "https://science.nasa.gov/universe/decoding-nebulae/" },
  "nasa-webb-pillars": { org: "NASA", title: "Pillars of Creation, NIRCam image (NASA Webb)", url: "https://science.nasa.gov/asset/webb/pillars-of-creation-nircam-image/" },
  "esa-webb-pillars": {
    org: "ESA",
    title: "Webb takes a star-filled portrait of the Pillars of Creation (ESA)",
    url: "https://www.esa.int/Science_Exploration/Space_Science/Webb/Webb_takes_a_stunning_star-filled_portrait_of_the_Pillars_of_Creation",
  },
  "nasa-solar-system-facts": { org: "NASA", title: "Solar System: Facts (NASA Science)", url: "https://science.nasa.gov/solar-system/solar-system-facts/" },
  "nasa-imagine-milkyway": { org: "NASA", title: "The Milky Way Galaxy (Imagine the Universe!, NASA Goddard)", url: "https://imagine.gsfc.nasa.gov/science/objects/milkyway1.html" },
  "nasa-m31": {
    org: "NASA",
    title: "Messier 31, the Andromeda Galaxy (NASA Hubble)",
    url: "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-31/",
  },
  "nasa-galaxy-types": { org: "NASA", title: "Galaxy types (NASA Science)", url: "https://science.nasa.gov/universe/galaxies/types/" },
  "nasa-hubble-galaxies": { org: "NASA", title: "Hubble's Galaxies (NASA Science)", url: "https://science.nasa.gov/mission/hubble/science/universe-uncovered/hubble-galaxies/" },
  "nasa-ngc4150": { org: "NASA", title: "Hubble Captures New Life in an Ancient Galaxy (NASA)", url: "https://science.nasa.gov/missions/hubble/hubble-captures-new-life-in-an-ancient-galaxy/" },
  "nasa-ask-stars": { org: "NASA", title: "Ask an Astrophysicist: Stars (Imagine the Universe!, NASA Goddard)", url: "https://imagine.gsfc.nasa.gov/ask_astro/stars.html" },
  "nasa-visible-light": { org: "NASA", title: "Visible Light (NASA Science)", url: "https://science.nasa.gov/ems/09_visiblelight/" },
  "nasa-star-types": { org: "NASA", title: "Star types (NASA Science)", url: "https://science.nasa.gov/universe/stars/types/" },
  "esa-gaia-dr3": {
    org: "ESA",
    title: "Gaia sees strange stars in most detailed Milky Way survey to date (ESA)",
    url: "https://www.esa.int/Science_Exploration/Space_Science/Gaia/Gaia_sees_strange_stars_in_most_detailed_Milky_Way_survey_to_date",
  },
  "nasa-saturn-facts": { org: "NASA", title: "Saturn: Facts (NASA Science)", url: "https://science.nasa.gov/saturn/facts/" },
  "nasa-ames-rings": {
    org: "NASA",
    title: "Saturn's Rings: Young and Ephemeral, Three NASA Ames Studies Say (NASA)",
    url: "https://www.nasa.gov/solar-system/saturns-rings-young-and-ephemeral-three-nasa-ames-studies-say/",
  },
  "nasa-moon-craters": { org: "NASA", title: "Moon Craters (NASA Science)", url: "https://science.nasa.gov/moon/lunar-craters/" },
  "nasa-spaceplace-craters": { org: "NASA", title: "Why Does the Moon Have Craters? (NASA Space Place)", url: "https://spaceplace.nasa.gov/craters/en/" },
  "esa-smart1-moon": { org: "ESA", title: "Moon (SMART-1, ESA Science & Technology)", url: "https://sci.esa.int/web/smart-1/-/31412-moon" },
  "nasa-eclipse-laser": { org: "NASA", title: "Accuracy of Eclipse Predictions: lunar laser ranging (NASA Goddard)", url: "https://eclipse.gsfc.nasa.gov/SEhelp/ApolloLaser.html" },
  "nasa-comets": { org: "NASA", title: "Comets (NASA Science)", url: "https://science.nasa.gov/solar-system/comets/" },
  "nasa-comet-facts": { org: "NASA", title: "Comet Facts (NASA Science)", url: "https://science.nasa.gov/solar-system/comets/facts/" },
  "esa-philae": { org: "ESA", title: "Touchdown! Rosetta's Philae probe lands on comet (ESA)", url: "https://www.esa.int/Newsroom/Press_Releases/Touchdown!_Rosetta_s_Philae_probe_lands_on_comet" },
  "nasa-auroras": { org: "NASA", title: "Auroras (NASA Science)", url: "https://science.nasa.gov/sun/auroras/" },
  "nasa-atmosphere-after-dark": { org: "NASA", title: "The Atmosphere... After Dark! (NASA Science)", url: "https://science.nasa.gov/sun/the-atmosphere-after-dark/" },
  "nasa-hubble-jupiter-aurora": {
    org: "NASA",
    title: "Hubble Captures Vivid Auroras in Jupiter's Atmosphere (NASA)",
    url: "https://science.nasa.gov/missions/hubble/hubble-captures-vivid-auroras-in-jupiters-atmosphere/",
  },
  "nasa-hubble-planets": {
    org: "NASA",
    title: "Studying the Planets and Moons (NASA Hubble)",
    url: "https://science.nasa.gov/mission/hubble/science/science-highlights/studying-the-planets-and-moons/",
  },
};

export const FACTS = {
  nebula: [
    {
      text: "A nebula is a giant cloud of dust and gas in space, mostly hydrogen and helium. Some are “star nurseries”: clumps that grow big enough collapse under their own gravity and become new stars.",
      sources: ["nasa-nebula"],
    },
    {
      text: "The famous Pillars of Creation lie in the Eagle Nebula (M16), about 6,500 light-years from Earth, inside an active star-forming region.",
      sources: ["nasa-webb-pillars", "esa-webb-pillars"],
    },
    {
      text: "Not every nebula is a nursery: a planetary nebula is the expanding cloud of gas left behind when a Sun-like star sheds its outer layers.",
      sources: ["nasa-decoding-nebulae"],
    },
  ],
  spiral: [
    {
      text: "Our own galaxy, the Milky Way, is a barred spiral. The Sun sits in a small, partial arm called the Orion Arm (or Orion Spur), between the Sagittarius and Perseus arms.",
      sources: ["nasa-solar-system-facts", "nasa-imagine-milkyway"],
    },
    {
      text: "Our solar system takes about 230 million years to complete one orbit around the centre of the Milky Way.",
      sources: ["nasa-solar-system-facts"],
    },
    {
      text: "The Andromeda Galaxy, a spiral about 2.5 million light-years away, can be seen without a telescope from a dark site.",
      sources: ["nasa-m31"],
    },
  ],
  elliptical: [
    {
      text: "Elliptical galaxies hold less gas and dust than other types of galaxy. Their stars are mostly old, and few new stars form in them.",
      sources: ["nasa-galaxy-types"],
    },
    {
      text: "Elliptical galaxies range from nearly round to very elongated. Galaxies are thought to form and grow through collisions and mergers.",
      sources: ["nasa-hubble-galaxies"],
    },
    {
      text: "Ellipticals are not all quiet: ultraviolet images show that at least a third of elliptical galaxies glow with the blue light of young stars.",
      sources: ["nasa-ngc4150"],
    },
  ],
  starfield: [
    {
      text: "A star's colour shows its surface temperature: the coolest stars glow red, below about 4,000 K, and the hottest are blue-white. The Sun's surface, about 5,500 °C (about 5,800 K), lies in between.",
      sources: ["nasa-ask-stars", "nasa-visible-light"],
    },
    {
      text: "Red dwarfs are the most common stars: roughly three out of four stars in the Milky Way are red dwarfs.",
      sources: ["nasa-star-types"],
    },
    {
      text: "ESA's Gaia mission is mapping our galaxy: its third data release, in 2022, held details for almost two billion stars.",
      sources: ["esa-gaia-dr3"],
    },
  ],
  ringed: [
    {
      text: "Saturn's rings are made of billions of chunks of ice and rock, from tiny dust-sized grains to pieces as big as a house.",
      sources: ["nasa-saturn-facts"],
    },
    {
      text: "Saturn's ring system reaches up to 282,000 km from the planet, yet the main rings are typically only about 10 metres thick.",
      sources: ["nasa-saturn-facts"],
    },
    {
      text: "All four giant planets have rings: Jupiter, Saturn, Uranus and Neptune. Saturn's are by far the most massive.",
      sources: ["nasa-ames-rings"],
    },
  ],
  moon: [
    {
      text: "The Moon has almost no atmosphere, wind or weather to wear its surface down, so its impact craters stay well preserved.",
      sources: ["nasa-moon-craters", "nasa-spaceplace-craters"],
    },
    {
      text: "The Moon's dark patches, the maria, are plains of ancient lava that filled huge impact basins billions of years ago.",
      sources: ["esa-smart1-moon"],
    },
    {
      text: "The Moon is drifting away from Earth by about 3.8 cm a year, measured by timing laser pulses bounced off reflectors that Apollo astronauts left on the Moon.",
      sources: ["nasa-eclipse-laser"],
    },
  ],
  comet: [
    {
      text: "Comets are frozen leftovers from the formation of the solar system, about 4.6 billion years ago: mixtures of ice, dust and rock.",
      sources: ["nasa-comets"],
    },
    {
      text: "Near the Sun a comet grows a dust tail and a tail of ionised gas. Sunlight and the solar wind push them away from the Sun, and they can stretch for millions of miles.",
      sources: ["nasa-comet-facts"],
    },
    {
      text: "On 12 November 2014, ESA's Rosetta mission set its Philae lander down on comet 67P/Churyumov–Gerasimenko: the first landing on a comet.",
      sources: ["esa-philae"],
    },
  ],
  aurora: [
    {
      text: "Auroras happen when charged particles from the Sun are funnelled by Earth's magnetic field towards the poles, where they collide with oxygen and nitrogen high in the atmosphere and make them glow.",
      sources: ["nasa-auroras"],
    },
    {
      text: "Green, the most common aurora colour, comes from oxygen roughly 100 to 200 km up; oxygen higher than that glows red, and nitrogen adds blues and pinks.",
      sources: ["nasa-auroras", "nasa-atmosphere-after-dark"],
    },
    {
      text: "Earth is not alone: Hubble has photographed auroras on Jupiter, Saturn and Uranus, and Jupiter's auroras cover areas bigger than Earth.",
      sources: ["nasa-hubble-jupiter-aurora", "nasa-hubble-planets"],
    },
  ],
};

/** How each kind of picture is made, for the speaker notes. */
export const METHODS = {
  nebula:
    "Layered fractal noise (fBm) with domain warping shapes the gas. Two colour gradients stand in for glowing gas, and ridged noise carves dark dust lanes that also dim the stars behind them.",
  spiral:
    "Logarithmic spiral arms modulate an exponential disc, around a bright central bulge (and sometimes a bar). Pink knots mark star-forming regions, and dust lanes follow the inner edges of the arms.",
  elliptical:
    "Brightness follows de Vaucouleurs' r^¼ law, compressed for the screen. The small star-like dots around it are globular clusters.",
  starfield:
    "Star colours come from a blackbody approximation between about 2,600 K and 30,000 K. Brightness follows a power law, so faint stars far outnumber bright ones.",
  ringed:
    "Every pixel is ray-traced: a banded sphere lit from one side, a ring plane with a radial density profile and gaps, the planet's shadow on the rings and the rings' shadow on the planet.",
  moon:
    "A height map with hundreds of craters (bowl, raised rim, central peak for big ones), sized by a power law. Darker, smoother patches stand in for maria, and the light direction sets the phase.",
  comet:
    "A tinted coma around a bright nucleus, a straight blue ion tail pointing directly away from the off-screen Sun, and a broader, curved dust tail with streaks.",
  aurora:
    "Curtains with a sharp lower edge and vertical rays fade from green to red with height. Mountains, trees and sometimes a rippled lake reflection are drawn as silhouettes.",
};

/** Every source used by at least one fact, in a stable order. */
export function allSources() {
  const seen = new Set();
  const list = [];
  for (const facts of Object.values(FACTS)) {
    for (const fact of facts) {
      for (const id of fact.sources) {
        if (seen.has(id)) continue;
        seen.add(id);
        list.push({ id, ...SOURCES[id] });
      }
    }
  }
  return list;
}
