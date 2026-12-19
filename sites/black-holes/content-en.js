// The story in English. Same structure as content-sv.js (checked by the unit tests): the block
// types, figure ids and the index of each right answer must match. "r_s" is shown as r with a
// subscript s. Numbers are rounded as the sources give them; see sections.js for the sources.

export const CONTENT_EN = {
  what: {
    nav: "What a black hole is",
    title: "What is a black hole?",
    lead: "A black hole is a region where gravity is so strong that nothing that gets inside, not even light, can come out again.",
    blocks: [
      ["p", "The boundary of that region is called the event horizon. It is not a surface you could touch: it is the point of no return. Outside it, light and matter can still get away. Inside it, every possible path leads further in."],
      ["h", "The escape-velocity picture, and its limits"],
      ["p", "To leave Earth for good without an engine you must start at about 11.2 km/s; from the surface of the Sun at about 618 km/s. Pack the same mass into a smaller ball and the escape velocity at its surface rises. In 1783 the English clergyman John Michell worked out that a heavy and compact enough star would hold back even light."],
      ["fig", "escape"],
      ["note", "The Newtonian argument gives the right radius, r_s = 2GM/c², but by coincidence. In Newton's picture light would climb, slow down and fall back, and a rocket with an engine could still crawl out. The real description is Einstein's general relativity: space and time are curved so strongly that inside the horizon no direction leads outwards, whatever the speed and whatever the engine."],
      ["h", "Not a cosmic vacuum cleaner"],
      ["p", "At a distance a black hole's gravity is nothing special: it pulls exactly as hard as a star or a planet of the same mass. If the Sun were replaced by a black hole of one solar mass, the planets would keep to their orbits as before. (It cannot happen: the Sun is far too light to become one.) It would be dark and cold, but nothing would be sucked in. Only within a few r_s does gravity become very different from Newton's."],
    ],
    how: [
      "Nobody has visited a black hole. We know they exist because we see what their gravity does: stars whipping around an invisible mass, hot gas glowing in X-rays just before it disappears, ripples in space-time from two holes merging, and radio images of a dark shadow of the predicted size. Part 7 goes through each of these.",
    ],
    status: {
      known: "Compact, dark objects with masses from a few to billions of Suns exist, and in every test so far they behave as general relativity says black holes should.",
      inferred: "That each of them has an event horizon. No measurement can prove a perfect horizon, but the alternatives have been squeezed hard.",
      unknown: "What happens at the centre, and how gravity and quantum physics fit together there.",
    },
    quiz: [
      { q: "What is the event horizon?", a: ["A solid surface around the black hole", "The boundary beyond which nothing, not even light, can get back out", "The bright ring of gas around the hole"], correct: 1, why: "It is a boundary in space-time, not a material surface. The bright ring is hot gas outside it." },
      { q: "If the Sun were swapped for a black hole of the same mass, what would happen to Earth's orbit?", a: ["Earth would be pulled in within hours", "Earth would slowly spiral in", "The orbit would stay the same"], correct: 2, why: "At Earth's distance the pull depends only on the mass, which is unchanged. (The Sun is too light ever to become a black hole.)" },
      { q: "Why is \"the escape velocity reaches the speed of light\" not the real explanation?", a: ["It gives the wrong radius", "It treats light like a cannonball that slows down; the real description is curved space-time", "Because light has no speed limit"], correct: 1, why: "It happens to give the right radius, but the reasoning is Newton's. General relativity explains why not even a rocket could get out." },
    ],
  },
  anatomy: {
    nav: "Anatomy",
    title: "The anatomy of a black hole",
    lead: "From outside, a black hole is astonishingly simple: its mass and its rotation (and, in principle, an electric charge) describe it completely. The interesting places are set by the distance from the centre.",
    blocks: [
      ["p", "Distances near a black hole are measured in Schwarzschild radii, r_s: the radius of the event horizon of a hole that does not rotate. The diagram is drawn to scale in that unit."],
      ["fig", "anatomy"],
      ["h", "From the inside out"],
      ["ul", [
        "Singularity: where the equations of general relativity give infinite density and curvature. That is a sign that the theory breaks down there, not a description of a real place. A theory of quantum gravity is expected to replace it; none has been tested.",
        "Event horizon (1 r_s): the point of no return. At a large hole nothing special is felt when crossing it.",
        "Photon sphere (1.5 r_s): the distance at which light can circle the hole. The orbits are unstable: the slightest nudge sends the light in or out. It shapes the bright ring in telescope images.",
        "Innermost stable circular orbit, ISCO (3 r_s): inside this, matter cannot stay on a circular orbit and plunges in. It marks the inner edge of a typical accretion disk.",
        "Accretion disk: gas spiralling inwards, heated by friction until it shines. Around stellar-mass holes it glows in X-rays.",
        "Relativistic jets: narrow beams of particles shot out along the rotation axis at close to the speed of light, launched by magnetic fields just outside the horizon. Not every black hole has them.",
      ]],
      ["h", "A rotating hole"],
      ["p", "Real black holes rotate. The rotation drags space-time around with it, makes the horizon smaller and lets matter orbit closer in if it moves with the rotation. Around the horizon lies the ergosphere, a region where nothing can stand still relative to the distant stars; in principle, energy can be drawn from it."],
      ["fig", "spin"],
    ],
    how: [
      "The anatomy comes from solving Einstein's equations: Karl Schwarzschild's solution of 1916 for a hole that does not rotate, and Roy Kerr's of 1963 for one that does. Observations test it. The ring in the Event Horizon Telescope image of M87* is about 42 microarcseconds across, the size predicted for the measured mass, and X-ray light from accretion disks shows an inner edge where the innermost stable orbit should be.",
    ],
    status: {
      known: "The regions outside the horizon follow from general relativity, which has passed every test near black holes so far.",
      inferred: "How disks and jets work in detail. They are modelled with large computer simulations that match many observations, but not all.",
      unknown: "What a singularity really is. Most physicists expect quantum gravity to replace it with something else.",
    },
    quiz: [
      { q: "Where is the photon sphere of a non-rotating black hole?", a: ["At 1 r_s", "At 1.5 r_s", "At 3 r_s"], correct: 1, why: "Light can circle at 1.5 r_s. The horizon is at 1 r_s and the innermost stable orbit for matter at 3 r_s." },
      { q: "What is the singularity, as physicists see it today?", a: ["A tiny, extremely hard ball of matter", "A sign that the theory breaks down and something new is needed", "The same thing as the event horizon"], correct: 1, why: "The infinities mean that general relativity stops working there. What replaces it is unknown." },
      { q: "Where do the jets come from?", a: ["From inside the event horizon", "From matter and magnetic fields just outside the horizon", "From the singularity"], correct: 1, why: "Nothing comes out from inside. Jets are launched outside the horizon, from the surroundings of the hole." },
    ],
  },
  size: {
    nav: "Size",
    title: "How big is a black hole?",
    lead: "The size of a black hole is set by its mass alone: double the mass, and the radius of the horizon doubles.",
    blocks: [
      ["f", "r_s = 2GM / c²"],
      ["p", "G is the gravitational constant, M the mass and c the speed of light. Because c² is enormous, the radius is small by everyday standards: about 3 km for each solar mass. With Earth's mass the horizon would have a radius of about 8.9 mm; with the Sun's, about 2.95 km. Sagittarius A*, in the centre of the Milky Way, weighs about 4.3 million solar masses, and M87* about 6.5 billion."],
      ["fig", "size"],
      ["h", "Density: the surprise"],
      ["p", "Divide the mass by the volume of a ball with the Schwarzschild radius and you get a mean density. The radius grows in step with the mass, so the volume grows as the mass cubed, and the mean density falls as the mass squared. For one solar mass it is about 2 × 10¹⁹ kg/m³. Above roughly 140 million solar masses it is less than the density of water, and for M87* it is about 0.4 kg/m³."],
      ["note", "The mean density is only bookkeeping. The inside of a black hole is not a ball of evenly spread matter, and \"the volume inside the horizon\" is not even well defined in general relativity. What the number shows is that making a black hole does not have to take extreme compression: enough mass in one place is sufficient."],
    ],
    how: [
      "The formula follows from Schwarzschild's 1916 solution of Einstein's equations. The masses are measured: from the orbits of stars (Sagittarius A*), from the companion star's motion (Cygnus X-1), from the size of the shadow, which agrees with the mass found from the motion of stars around it (M87*), and from the width of spectral lines (TON 618, the least certain). The Event Horizon Telescope checks the size directly: the ring of M87* is about 42 microarcseconds across, as expected for 6.5 billion solar masses at a distance of 55 million light-years.",
    ],
    status: {
      known: "How the size of the horizon depends on the mass.",
      inferred: "The masses of the most distant holes. For TON 618, 66 billion solar masses is one estimate from the light of the gas around it; such estimates can be off by a factor of a few.",
      unknown: "Whether there is a limit to how massive a black hole can become.",
    },
    quiz: [
      { q: "One black hole has ten times the mass of another. How do their Schwarzschild radii compare?", a: ["They are the same", "The heavier one's is ten times larger", "The heavier one's is a thousand times larger"], correct: 1, why: "The radius is proportional to the mass: r_s = 2GM/c²." },
      { q: "How does the mean density inside the horizon change as the mass grows?", a: ["It rises", "It stays the same", "It falls, as the mass squared"], correct: 2, why: "The volume grows as the mass cubed, so mass divided by volume falls as the mass squared." },
      { q: "Roughly how large would the horizon be for a black hole with the mass of the Sun?", a: ["About 3 km in radius", "About 3,000 km in radius", "The size of an atom"], correct: 0, why: "About 2.95 km. (The Sun itself is too light ever to collapse into a black hole.)" },
    ],
  },
  kinds: {
    nav: "Kinds",
    title: "Kinds of black hole",
    lead: "Black holes are sorted by mass. Two kinds are well established, one is rare and hard to confirm, and one is a hypothesis.",
    blocks: [
      ["fig", "kinds"],
      ["h", "Stellar-mass black holes"],
      ["p", "When a star born with around 20 solar masses or more runs out of nuclear fuel, its core collapses. If the collapsed core is too heavy to hold itself up as a neutron star, it becomes a black hole of roughly 3 to 100 solar masses. The Milky Way is thought to hold something like 100 million of them, but only a small number have been found. The nearest one known, Gaia BH1, is about 1,560 light-years away and has about 10 solar masses."],
      ["h", "The limit between neutron star and black hole"],
      ["p", "The largest mass a neutron star can carry is called the Tolman–Oppenheimer–Volkoff limit. Its exact value is not known, because it depends on how matter behaves at densities that no laboratory can reach. An estimate based on the neutron-star merger observed in 2017 puts it at about 2.0 to 2.3 solar masses. That is why the lower end for black holes is given as \"roughly 3\": the numbers come with real uncertainty."],
      ["h", "Supermassive black holes"],
      ["p", "From a hundred thousand to tens of billions of solar masses, in the centres of most large galaxies. Ours is Sagittarius A*: about 4.3 million solar masses, about 27,000 light-years away (8.3 kiloparsecs). How they grew so large is not settled. They swallow gas and merge with each other, but whether they started from the remains of the first stars or from huge gas clouds that collapsed directly is an open question."],
      ["h", "Intermediate-mass black holes"],
      ["p", "Between about a hundred and a hundred thousand solar masses there ought to be a missing link, but few candidates are confirmed. The clearest came from the gravitational-wave signal GW190521: two holes of about 85 and 66 solar masses merged into one of about 142."],
      ["h", "Primordial black holes"],
      ["p", "A hypothesis: black holes formed from very dense regions in the first second after the Big Bang, not from stars. They could have almost any mass, even far less than a star. None has been found, and observations limit how many there can be."],
    ],
    how: [
      "Stellar black holes are weighed through the orbit of a companion star or through the gravitational waves from a merger; supermassive ones through the motion of stars and gas around them. The figure of 100 million in the Milky Way is an estimate from how many massive stars have lived and died, not a count.",
    ],
    status: {
      known: "Stellar-mass and supermassive black holes exist in large numbers.",
      inferred: "How the supermassive ones grew, and how common intermediate-mass black holes are.",
      unknown: "Whether primordial black holes exist at all, and exactly how heavy a neutron star can be.",
    },
    quiz: [
      { q: "How does a stellar-mass black hole usually form?", a: ["When any star, such as the Sun, burns out", "When the core of a very massive star collapses", "When two planets collide"], correct: 1, why: "Only stars born with around 20 solar masses or more leave a black hole. The Sun will end as a white dwarf." },
      { q: "Which kind of black hole is still only a hypothesis?", a: ["Supermassive", "Stellar-mass", "Primordial"], correct: 2, why: "Primordial black holes are allowed by theory, but none has been found." },
      { q: "Why is the upper mass limit for neutron stars uncertain?", a: ["Nobody has tried to calculate it", "It depends on how matter behaves at densities no laboratory can reach", "Neutron stars have never been observed"], correct: 1, why: "The limit depends on the properties of extremely dense matter, which are not known well enough." },
    ],
  },
  time: {
    nav: "Time and light",
    title: "Time and light near a black hole",
    lead: "Close to a black hole time runs slower, and light loses energy on its way out. Both effects are measured, in weaker form, near the Earth and the Sun as well.",
    blocks: [
      ["p", "Imagine a clock held still at a distance r from a non-rotating hole; it would take a mighty rocket engine to hover there. Compared with a clock far away, it ticks slower by the factor"],
      ["f", "dτ/dt = √(1 − r_s / r)"],
      ["p", "At 2 r_s the factor is about 0.71: while an hour passes far away, the hovering clock shows about 42 minutes. The closer to the horizon, the closer the factor comes to zero. Light sent outwards from there arrives with its waves stretched by the inverse of the same factor: it is redshifted."],
      ["fig", "time"],
      ["h", "Two viewpoints, both correct"],
      ["p", "A distant observer who watches something fall in never sees it cross the horizon. The light from it arrives ever later and ever redder, until the object fades from view, seemingly frozen just outside. The falling object notices nothing of the kind. By its own clock it crosses the horizon after a finite, quite short time and continues inwards. There is no contradiction: the two are comparing clocks that can never be brought together again."],
      ["h", "Bent light"],
      ["p", "Mass bends the path of light. The effect was first measured during the solar eclipse of 1919: starlight passing the edge of the Sun is deflected by 1.75 arcseconds, as general relativity predicts. Close to a black hole the bending is so strong that light can loop around the hole, and the far side of an accretion disk is seen lifted above and below the dark shadow."],
      ["fig", "lensing"],
    ],
    how: [
      "Gravitational time dilation is not exotic: atomic clocks at different heights on Earth tick at measurably different rates. Near a black hole, the light of the star S2 was redshifted as predicted when the star passed closest to Sagittarius A* in May 2018, about 120 AU from it and at about 7,650 km/s.",
    ],
    status: {
      known: "Time dilation, redshift and the bending of light, measured in weak and moderately strong gravity.",
      inferred: "What things look like just outside a horizon. It is calculated from the theory and agrees with the telescope images so far.",
      unknown: "Nothing can be observed from inside a horizon, so the falling observer's account cannot be checked from outside.",
    },
    quiz: [
      { q: "A clock hovers at 2 r_s. Compared with a clock far away it ticks…", a: ["faster", "at about 71 per cent of the rate", "not at all"], correct: 1, why: "The factor is √(1 − 1/2) ≈ 0.707." },
      { q: "What does a distant observer see when something falls towards the horizon?", a: ["It crosses quickly and vanishes in a flash", "It seems to slow down, redden and fade without quite crossing", "It bounces back"], correct: 1, why: "The light from it arrives later and later and more and more redshifted. The faller itself crosses in a finite time." },
      { q: "The lensing drawing on this page is…", a: ["a photograph", "a schematic drawing, not a ray-traced calculation", "an Event Horizon Telescope image"], correct: 1, why: "It shows the idea. The real images are described in part 7 and linked from the sources." },
    ],
  },
  falling: {
    nav: "Falling in",
    title: "Falling in",
    lead: "What would kill you near a black hole is not gravity itself but the difference in gravity between your head and your feet.",
    blocks: [
      ["p", "In free fall you feel no weight. But the part of you that is nearer the hole is pulled harder than the part further away, so you are stretched along the direction of the fall and squeezed from the sides. For a body of length h at a distance r, the difference in acceleration is roughly"],
      ["f", "Δa ≈ 2GM · h / r³"],
      ["p", "The stretching has a famous name: spaghettification. Because of the r³, it is far stronger at the horizon of a small hole than of a large one: at the horizon it falls as the mass squared."],
      ["fig", "tidal"],
      ["p", "Near a stellar-mass hole the stretch across a 2 m body already equals Earth's gravity thousands of kilometres out, long before the horizon: nothing made of atoms survives the approach. At the horizon of a supermassive hole such as Sagittarius A* the stretch is about a ten-thousandth of Earth's gravity. You would cross without feeling anything, though there is no way back."],
      ["h", "Inside"],
      ["p", "Inside the horizon, general relativity says that everything moves towards the centre whatever it does: the singularity lies in the future, like next Tuesday, not at a place one could steer away from. Even the longest possible fall from the horizon is short: about 15 microseconds for each solar mass, which makes about a minute for Sagittarius A*. The tidal forces grow without limit on the way. Whether this picture holds all the way in is not known."],
    ],
    how: [
      "Tidal forces are ordinary physics: the Moon's raise the tides on Earth. They are also seen at work near black holes. When a star strays too close to a supermassive hole it is torn apart, and telescopes catch the flare. The inside is another matter: it is theory only, since no signal can come out to tell us.",
    ],
    status: {
      known: "Tidal stretching outside the horizon, and that it is gentle at the horizon of a very massive hole.",
      inferred: "That stars are torn apart as calculated: the observed flares fit the models.",
      unknown: "Everything about the inside, including whether a singularity really forms.",
    },
    quiz: [
      { q: "Where is the tidal stretch at the horizon greatest?", a: ["At a stellar-mass black hole", "At a supermassive black hole", "It is the same for all"], correct: 0, why: "At the horizon the stretch falls as the mass squared, so small holes are the violent ones." },
      { q: "What causes spaghettification?", a: ["The heat of the accretion disk", "The difference in gravity between the near and the far end of a body", "The speed of the fall"], correct: 1, why: "It is a tidal effect: the near end is pulled harder than the far end." },
      { q: "What do observations tell us about the inside of a black hole?", a: ["Its temperature", "Nothing: no signal can come out", "That it contains a wormhole"], correct: 1, why: "Everything said about the inside comes from theory." },
    ],
  },
  evidence: {
    nav: "The evidence",
    title: "How we find them: the evidence",
    lead: "Black holes cannot be seen directly, so the case for them rests on several independent kinds of observation that all point the same way.",
    blocks: [
      ["evidence"],
      ["h", "Weigh an unseen mass yourself"],
      ["p", "Kepler's third law ties the size and the period of an orbit to the mass at its centre. In astronomers' units it is strikingly simple: the mass in solar masses is a³/T², with the size a in astronomical units and the period T in years. The shape of the orbit, its eccentricity, does not matter."],
      ["f", "M = 4π² a³ / (G T²)"],
      ["fig", "orbit"],
    ],
    evidence: {
      xray: {
        title: "X-ray binaries",
        predicted: "Gas pulled from a companion star towards a black hole should form a disk hot enough to shine in X-rays, and the star's orbit should reveal an unseen partner too heavy to be a neutron star.",
        measured: "Cygnus X-1 was found by a rocket-borne detector in 1964 and tied to a blue supergiant star in 1971–72. The star swings around an invisible companion of about 21 solar masses, far above any neutron star, about 7,200 light-years from us.",
      },
      stars: {
        title: "Stars around Sagittarius A*",
        predicted: "If the Milky Way has a central black hole, stars close to it should follow Kepler orbits around a single dark point.",
        measured: "Two teams have followed stars at the centre of the Galaxy since the 1990s. The star S2 goes round once in 16 years and comes within about 120 AU. The orbits require about 4.3 million solar masses inside a region smaller than the solar system. Reinhard Genzel and Andrea Ghez shared half of the Nobel Prize in Physics 2020 for this; Roger Penrose received the other half for showing that black holes are a robust prediction of general relativity.",
      },
      waves: {
        title: "Gravitational waves",
        predicted: "Two black holes spiralling together should send out ripples in space-time with a rising \"chirp\" that ends as the new, single hole settles down.",
        measured: "On 14 September 2015 the two LIGO detectors recorded exactly such a signal, GW150914: holes of about 36 and 29 solar masses merged into one of about 62, some 1.3 billion light-years away. Energy equal to about 3 solar masses left as gravitational waves. The discovery was announced on 11 February 2016, and Rainer Weiss, Barry Barish and Kip Thorne received the Nobel Prize in Physics 2017. By 2025 the catalogue held more than 200 candidate signals.",
      },
      images: {
        title: "The shadow",
        predicted: "Hot gas around a black hole should appear as a bright ring around a dark \"shadow\" about 2.6 times as wide as the horizon, shaped by the photon sphere.",
        measured: "The Event Horizon Telescope, a network of radio telescopes across the Earth, published the first image of M87* in April 2019 and of Sagittarius A* in May 2022. Both show a ring of the predicted size. The images are not reproduced here: follow the sources to see them.",
      },
      quasars: {
        title: "Quasars and jets",
        predicted: "Matter falling towards a supermassive black hole can release far more energy per kilogram than nuclear fusion does: enough to outshine a whole galaxy from a region no bigger than the solar system.",
        measured: "In 1963 Maarten Schmidt found that the star-like radio source 3C 273 has a redshift of 0.158. It lies far outside the Milky Way and must therefore be enormously luminous. Very many such quasars are now known, and many galaxies, M87 among them, shoot out jets.",
      },
    },
    how: [
      "Each line of evidence could be questioned on its own; together they are hard to explain in any other way. Different methods give the same mass for Sagittarius A*, and the gravitational-wave signals match the shapes calculated from general relativity.",
    ],
    status: {
      known: "Dark, compact masses with the properties described here exist.",
      inferred: "That they have horizons rather than some exotic surface. Observations increasingly disfavour the alternatives.",
      unknown: "Whether general relativity is exactly right in the strongest gravity. The tests continue.",
    },
    quiz: [
      { q: "What did LIGO record on 14 September 2015?", a: ["A flash of X-rays", "Gravitational waves from two merging black holes", "A picture of a black hole"], correct: 1, why: "The signal GW150914 came from two black holes of about 36 and 29 solar masses merging." },
      { q: "What do you need to know about an orbit to find the mass at its centre with Kepler's third law?", a: ["Its period and its size", "The colour of the orbiting star", "Only its eccentricity"], correct: 0, why: "The mass follows from a³/T². The shape of the orbit does not enter." },
      { q: "Which black hole did the Event Horizon Telescope show first, in 2019?", a: ["Sagittarius A*", "Cygnus X-1", "M87*"], correct: 2, why: "M87* in April 2019; Sagittarius A* followed in May 2022." },
    ],
  },
  hawking: {
    nav: "Do they last forever?",
    title: "Do black holes last forever?",
    lead: "According to a calculation by Stephen Hawking in 1974, black holes are not completely black: quantum effects make them glow very faintly and, given unimaginable time, evaporate. This has never been observed.",
    blocks: [
      ["f", "T = ħc³ / (8π G M k_B)"],
      ["p", "The temperature is inversely proportional to the mass: the bigger the hole, the colder. A hole of one solar mass has a temperature of about 6 × 10⁻⁸ K, sixty billionths of a degree above absolute zero. That is far colder than the cosmic microwave background, the 2.7 K glow that fills all of space. Every black hole we know of therefore takes in more energy from that background than it radiates: today they grow, they do not shrink."],
      ["p", "If a hole could be left completely alone, the standard estimate of its lifetime is"],
      ["f", "t ≈ 5120π G²M³ / (ħc⁴)"],
      ["p", "which gives about 2 × 10⁶⁷ years for one solar mass. The universe is 13.8 billion years old, about 1.4 × 10¹⁰ years. Because of the M³, heavier holes last far longer still."],
      ["note", "The estimate assumes a non-rotating, uncharged hole that shines as a perfect black body with the area of its horizon, in light only, and that nothing falls in. More careful calculations, which include other particles and the way the hole's own gravity filters the radiation, change the numbers somewhat but not the picture."],
      ["fig", "hawking"],
      ["h", "The information paradox"],
      ["p", "Hawking radiation seems to depend only on the hole's mass, rotation and charge, not on what fell in. If a hole evaporates completely, the information about what made it appears to be lost, and quantum physics does not allow that. Whether and how the information gets out is an open problem. Most physicists now think that it does, but there is no agreed and tested answer."],
    ],
    how: [
      "We do not know it by observation. The prediction comes from combining quantum theory with general relativity, and several independent derivations give the same result, which is why it is widely trusted. Laboratory analogues, such as sound waves in very cold gases, show a similar effect, but they are not black holes. A direct detection would take a very small and hot black hole, for example a primordial one in its final burst, and none has been seen.",
    ],
    status: {
      known: "Nothing by direct observation.",
      inferred: "That black holes radiate as Hawking calculated: a firm theoretical prediction.",
      unknown: "What happens at the end of the evaporation, and what becomes of the information.",
    },
    quiz: [
      { q: "Has Hawking radiation from a black hole been observed?", a: ["Yes, in 1974", "Yes, by the Event Horizon Telescope", "No"], correct: 2, why: "It was predicted in 1974. For every known black hole it is far too faint to detect." },
      { q: "Which black hole is hotter?", a: ["The lighter one", "The heavier one", "They all have the same temperature"], correct: 0, why: "The temperature is inversely proportional to the mass." },
      { q: "Why are the known black holes not shrinking today?", a: ["They take in more from the cosmic background radiation than they give off", "Hawking radiation is impossible", "Their jets protect them"], correct: 0, why: "They are colder than the 2.7 K background, so the net flow of energy is inwards." },
    ],
  },
  myths: {
    nav: "Misconceptions",
    title: "Common misconceptions",
    lead: "Six things that are often said about black holes, and what the physics says. Open a statement to read the answer.",
    blocks: [["myths"]],
    myths: {
      suck: { claim: "\"Black holes suck everything in.\"", verdict: "No.", text: "At a distance a black hole pulls no harder than any other object of the same mass, and things can orbit it for billions of years, as the stars around Sagittarius A* do. Matter only falls in if it loses its orbital energy, for instance through friction in an accretion disk." },
      lhc: { claim: "\"The Large Hadron Collider could make a black hole that eats the Earth.\"", verdict: "No.", text: "In established physics the collider's energy is far too low to make any black hole. Even in speculative theories where it could, the hole would be microscopic and evaporate at once through Hawking radiation. And nature has already done the experiment: cosmic rays with higher energies have hit the Earth, the Sun and dense stars for billions of years, and they are still here. A safety review published in 2008 concluded that there is no danger." },
      future: { claim: "\"Falling in, you would see the whole future of the universe.\"", verdict: "No.", text: "Someone hovering just outside the horizon would see the outside world speeded up. But someone falling freely is racing away from the light that follows them in, and reaches the centre in a short, finite time. Only a limited stretch of the outside world's history catches up before that." },
      hole: { claim: "\"A black hole is a hole.\"", verdict: "Misleading.", text: "It is not an opening or a tunnel in space. It is a region with a ball-shaped boundary, the horizon, and a great deal of mass. From outside it would look like a dark ball, not a funnel: the familiar funnel drawings are a way to picture curved space, not what you would see." },
      nothing: { claim: "\"Nothing can ever come out of the region near a black hole.\"", verdict: "Wrong.", text: "Only what is inside the horizon is trapped. Just outside it, accretion disks shine brighter than whole galaxies, and jets carry matter away at close to the speed of light. That is how black holes are found at all." },
      wormholes: { claim: "\"White holes and wormholes have been observed.\"", verdict: "No.", text: "They are mathematical solutions of Einstein's equations: a white hole is a black hole run backwards in time, a wormhole a tunnel between two regions. Neither has been observed, and in the simplest solution the tunnel pinches off too quickly for anything to pass. Nothing suggests that real black holes, formed by collapse, contain either." },
    },
    how: [
      "The answers follow from the same physics as the rest of the page: far away the gravity is ordinary, the horizon is a one-way boundary, and everything we observe comes from outside it.",
    ],
    status: {
      known: "That things can orbit black holes safely, and that light and jets come from outside the horizon.",
      inferred: "That the collider poses no risk: an argument from theory and from the survival of stars and planets under cosmic rays.",
      unknown: "Whether white holes or wormholes can exist in nature at all.",
    },
    quiz: [
      { q: "Why can stars orbit a supermassive black hole for billions of years?", a: ["Because away from the horizon its gravity acts like that of any mass", "Because the black hole is switched off", "They cannot"], correct: 0, why: "An orbit around a black hole is as stable as one around a star, as long as it stays well outside a few r_s." },
      { q: "Have white holes or wormholes been observed?", a: ["Yes, both", "Only wormholes", "No: they are mathematical solutions only"], correct: 2, why: "They solve the equations, but nothing like them has been seen." },
    ],
  },
  history: {
    nav: "People and milestones",
    title: "People and milestones",
    lead: "The idea is older than Einstein, but it took two centuries, a new theory and new kinds of telescope to turn it into observed fact.",
    blocks: [
      ["milestones"],
      ["seealso", { link: "Black Hole vs Solar System", text: "is a simulation on this site of what a black hole would do to the solar system." }],
    ],
    milestones: {
      michell: "John Michell proposes \"dark stars\" whose gravity stops light from escaping, in a paper read to the Royal Society.",
      schwarzschild: "Karl Schwarzschild finds the first exact solution of Einstein's new equations. It contains the radius that now carries his name, though its meaning is not understood for decades.",
      chandrasekhar: "Subrahmanyan Chandrasekhar shows that white dwarf stars have a largest possible mass, about 1.4 solar masses with today's numbers: a heavier dead star must collapse further.",
      oppenheimer: "Robert Oppenheimer and George Volkoff find that neutron stars have a largest mass too. Oppenheimer and Hartland Snyder then calculate how a heavy star collapses without limit: the first modern description of a black hole forming.",
      kerr: "Roy Kerr solves Einstein's equations for a rotating black hole. The same year Maarten Schmidt identifies the first quasar, 3C 273.",
      cygnus: "A rocket flight in 1964 discovers the X-ray source Cygnus X-1. In 1971–72 it is tied to a star that orbits an unseen, heavy companion: the first widely accepted black hole.",
      penrose: "Roger Penrose proves that once a collapse has gone far enough, a singularity cannot be avoided in general relativity. Black holes are not an accident of perfect symmetry.",
      wheeler: "John Wheeler takes up the name \"black hole\" in a lecture and makes it stick. The term had already appeared in print in 1964.",
      hawking: "Stephen Hawking shows that quantum effects make black holes radiate.",
      sstars: "Teams led by Reinhard Genzel and Andrea Ghez begin to follow stars around the centre of the Milky Way. Over the following decades the orbits show that it holds a compact object of about four million solar masses; the two share half of the Nobel Prize in Physics 2020.",
      ligo: "LIGO records gravitational waves from two merging black holes, on 14 September.",
      eht: "The Event Horizon Telescope publishes the first images of the surroundings of a black hole: M87* in 2019 and Sagittarius A* in 2022.",
    },
    how: [
      "The years and names come from the original papers and from the Nobel Prize summaries listed among the sources.",
    ],
    status: {
      known: "What was published, and when.",
      inferred: "Who deserves credit for an idea is often less clear-cut than a list suggests: several of these steps were taken by more than one person.",
      unknown: "Which of today's open questions will be the next milestone.",
    },
    quiz: [
      { q: "Who proposed, in 1783, stars whose gravity would hold back light?", a: ["Albert Einstein", "John Michell", "Stephen Hawking"], correct: 1, why: "John Michell, in a paper read to the Royal Society in 1783." },
      { q: "What did Roy Kerr contribute in 1963?", a: ["The solution for a rotating black hole", "The first image of a black hole", "The detection of gravitational waves"], correct: 0, why: "The Kerr solution describes every rotating, uncharged black hole." },
      { q: "Which was the first widely accepted black hole?", a: ["M87*", "Cygnus X-1", "TON 618"], correct: 1, why: "Cygnus X-1, an X-ray source found in 1964 and tied to a star with an unseen heavy companion in 1971–72." },
    ],
  },
};
