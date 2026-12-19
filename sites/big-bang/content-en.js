// The story in English. content-sv.js has the same keys and the same block structure (checked by
// the unit tests). Blocks: { p } paragraph, { h } subheading, { ul } list, { note } callout.
// Which quiz option is correct is stored in story.js, not here. Numbers in running text are
// written by hand in the language's own style; the numbers in the demos come from the maths
// modules and from format.js.

export const CONTENT_EN = {
  sections: {
    what: {
      nav: "What it is",
      title: "What the Big Bang is – and is not",
      lead: "The Big Bang theory says that the universe we can see was once extremely hot and dense, and that it has been expanding and cooling ever since. It describes how the universe has changed, and it rests on measurements. It is not a story about an explosion.",
      body: [
        { p: "About 13.8 billion years ago, everything we can observe today was packed far closer together than now, at temperatures so high that not even atoms could exist. Since then space has expanded, and its contents have thinned out and cooled. Out of that cooling gas came the first atoms, and much later stars, galaxies and planets." },
        { h: "What the theory does not say" },
        {
          ul: [
            "It was not an explosion at a place. Nothing blew up into an empty room that was already there. Space itself expanded, everywhere at once.",
            "There is no centre and no edge. From every galaxy the others are seen to move away; none of them is in the middle. The theory does not say whether the universe as a whole is finite or infinite.",
            "It does not describe the very first instant. The known laws of physics can be followed back to a tiny fraction of a second after the expansion began, not to a time zero.",
            "It does not say what came before, if “before” even means anything, or why there is a universe at all. Science has no answer to those questions today.",
          ],
        },
        { p: "So “the Big Bang” is best read as the name of the hot, dense early stage, and of the theory about what happened next." },
      ],
      figure: {
        title: "Two pictures of the beginning",
        wrongLabel: "Not this",
        wrongText: "An explosion: matter flies out from one point into space that is already there. There is a centre and an edge.",
        rightLabel: "But this",
        rightText: "Expansion: space itself stretches. Every distance grows, and the view is the same from every point.",
        wrongAlt: "Drawing of fragments flying outwards from a single point, crossed out.",
        rightAlt: "Drawing of a grid of evenly spread dots with arrows between neighbours: every gap is growing.",
      },
      how: [
        { p: "Three independent kinds of measurement point to a hot, dense beginning. Galaxies recede from us at speeds that grow with distance. The whole sky glows faintly with microwave radiation left over from the hot stage. And the oldest gas contains hydrogen and helium in the proportions that a few minutes of nuclear reactions in a hot early universe would give. The sections below go through them one at a time." },
        { p: "The theory is also limited by what can be tested. Particle accelerators reach the energies that matter had about one millionth of a millionth of a second (10⁻¹² s) after the start. Earlier than that, the description rests on extrapolation and on ideas that have not been confirmed." },
      ],
      quiz: [
        {
          q: "What does the Big Bang theory describe?",
          options: ["An explosion at the centre of the universe", "How a hot, dense universe expanded and cooled", "How the universe was created out of nothing"],
          explain: "The theory describes the development from a hot, dense state. It has no centre, and it does not explain what, if anything, came before.",
        },
        {
          q: "Where did the Big Bang happen?",
          options: ["At a point that astronomers have located", "Everywhere: all of space was part of it", "At the edge of the observable universe"],
          explain: "The expansion happened in all of space at once. Every place in today's universe was once part of the hot, dense stage.",
        },
        {
          q: "Which question does the theory leave open?",
          options: ["Whether distant galaxies are receding", "Why the sky glows in microwaves", "What, if anything, came before the hot, dense stage"],
          explain: "The recession of the galaxies and the microwave background are measured and explained. What came before, if anything, is unknown.",
        },
      ],
    },

    timeline: {
      nav: "Timeline",
      title: "The first moments, and everything after",
      lead: "The universe changed fastest when it was youngest, so the story is best told on a logarithmic clock: every step to the right is ten times later.",
      body: [
        { p: "Move the slider from the first instants to today. For each time the page shows roughly how hot the universe was, how much energy a typical particle had, how large the region that we can see today was then, and what existed." },
        { note: "Times and temperatures before the first minutes are orders of magnitude, not precise values. The earliest stages (the Planck epoch, grand unification, inflation and the time just after it) are marked “not established”: they go beyond physics that has been tested." },
      ],
      how: [
        { p: "The later part of the timeline is observed directly. Looking far away is looking back in time, because light takes time to arrive: telescopes show galaxies as they were when the universe was a few hundred million years old, and the microwave background shows it at about 380,000 years." },
        { p: "Before that the universe was opaque, so the evidence is indirect. The amounts of the lightest elements record what happened during the first minutes. Earlier still, the description rests on particle physics that has been tested in accelerators, back to about 10⁻¹² seconds. For the time before that there are only hypotheses." },
        { p: "The numbers in the demo come from one model. Before 1,000 seconds it is the textbook relation between time and temperature in a universe filled with radiation. After that it is the standard model of cosmology, ΛCDM, with the values measured by the Planck satellite." },
      ],
      quiz: [
        {
          q: "Why is the timeline logarithmic?",
          options: ["Because time ran more slowly in the early universe", "Because the important changes came faster the younger the universe was", "Because nobody knows the real times"],
          explain: "More happened between 10⁻¹² s and 1 s than in many later millions of years. A logarithmic scale gives every factor of ten the same room.",
        },
        {
          q: "Which of these stages is marked “not established”?",
          options: ["Inflation", "The formation of the first atomic nuclei", "The release of the cosmic microwave background"],
          explain: "Inflation is a well-developed hypothesis with evidence in its favour, but its cause and details are not confirmed. The other two are backed by direct measurements.",
        },
        {
          q: "About how old was the universe when the cosmic microwave background was released?",
          options: ["3 minutes", "380,000 years", "1 billion years"],
          explain: "After about 380,000 years the gas had cooled to about 3,000 K, atoms formed and light could travel freely.",
        },
      ],
    },

    expansion: {
      nav: "Expansion",
      title: "Space itself is stretching",
      lead: "Distant galaxies are moving away from us, and the farther away they are, the faster they recede. The explanation that fits all the measurements is that the space between the galaxies is growing.",
      body: [
        { h: "The Hubble–Lemaître law" },
        { p: "For galaxies that are not too far away, the speed of recession is proportional to the distance: v = H₀ × d. The number H₀ is called the Hubble constant. Measurements today give about 67 to 73 km/s for every megaparsec of distance (one megaparsec is 3.26 million light-years)." },
        { p: "A law of this form has a remarkable property: it looks the same from every galaxy. Try it below. Choose any galaxy as home, and all the others still move straight away from it, at speeds proportional to their distances. There is no centre." },
        { h: "Redshift" },
        { p: "While light travels through expanding space, its waves are stretched along with it. If the universe has doubled in size while the light was on its way, the wavelength has doubled too. Astronomers write this as 1 + z = a(now) / a(then), where a is the scale factor (the relative size of the universe) and z is the redshift. The same stretching cools the background radiation: T = 2.725 K × (1 + z)." },
        { note: "The galaxies are not flying through space like fragments. They stay roughly where they are while the space between them grows. Gravity and other forces hold galaxies, the Solar System and atoms together, so those do not expand." },
      ],
      how: [
        { p: "The spectrum of a galaxy contains lines from known elements such as hydrogen. In distant galaxies the whole pattern is shifted towards longer wavelengths, and the size of the shift gives the redshift. Distances are measured separately, with stars and supernovae whose true brightness is known." },
        { p: "In 1927 Georges Lemaître derived the proportionality from Einstein's theory of gravity and estimated its size. In 1929 Edwin Hubble showed the relation in measurements of 24 galaxies. Hubble's value, about 500 km/s per megaparsec, was far too high because the distances were underestimated. Since 2018 the International Astronomical Union recommends the name Hubble–Lemaître law." },
      ],
      quiz: [
        {
          q: "One galaxy is twice as far away as another. According to the Hubble–Lemaître law, its recession speed is…",
          options: ["the same", "twice as high", "four times as high"],
          explain: "The speed is proportional to the distance: v = H₀ × d. Twice the distance gives twice the speed.",
        },
        {
          q: "Light arrives with redshift z = 1. How much has the universe expanded since the light set out?",
          options: ["Every distance has doubled", "Every distance has grown by 1%", "Not at all"],
          explain: "1 + z is the factor by which space has stretched. With z = 1 the factor is 2.",
        },
        {
          q: "What happens in the demo if you choose another home galaxy?",
          options: ["The other galaxies now move towards it", "Only the first home galaxy sees the others recede", "All the others still recede, faster the farther away they are"],
          explain: "The law looks the same from every galaxy. That is why the expansion has no centre.",
        },
      ],
    },

    evidence: {
      nav: "Evidence",
      title: "The evidence",
      lead: "The theory made predictions that could have failed. Here are four of them, each with what was expected and what was measured.",
      predictedLabel: "Predicted",
      measuredLabel: "Measured",
      parts: {
        recession: {
          title: "1. The galaxies recede",
          predicted: "If space expands evenly, the speed of recession must grow in proportion to the distance (Friedmann 1922, Lemaître 1927).",
          measured: "Hubble found the relation in 1929. Today it has been followed out to billions of light-years with supernovae, and the redshifts of millions of galaxies have been measured.",
        },
        cmb: {
          title: "2. The afterglow: the cosmic microwave background",
          predicted: "If the universe was once hot and dense, radiation from that time must still fill space, cooled by the expansion to a few kelvin. In 1948 Ralph Alpher and Robert Herman, who worked with George Gamow, estimated about 5 K.",
          measured: "Arno Penzias and Robert Wilson found the radiation by accident in 1964 (published in 1965): a faint hiss in a radio antenna, the same from every direction. The COBE satellite, launched in 1989, showed that its spectrum is an almost perfect black-body curve at 2.725 K – exactly the shape that light from a hot, dense gas should have.",
          body: [
            { p: "A black body is an object that absorbs all light that falls on it and glows only because of its temperature. The colour of the glow depends on the temperature alone. Wien's law says that the wavelength where the glow is strongest is 2.898 mm divided by the temperature in kelvin." },
            { p: "When the light was released the gas was about 3,000 K. The curve then peaked just beyond red light, in the near infrared (0.97 µm), with plenty of visible light as well. Since then every wavelength has been stretched about 1,100 times, and the peak is now at about 1.06 mm: microwaves. Move the slider and follow the peak." },
          ],
        },
        elements: {
          title: "3. The lightest elements",
          predicted: "During the first minutes the whole universe was hot enough for nuclear fusion, but only briefly. The calculations give about 75% hydrogen and 25% helium-4 by mass, with traces of deuterium, helium-3 and lithium-7, and almost nothing heavier. The exact amounts depend on one number only: how much ordinary matter there is per particle of light.",
          measured: "The oldest, least processed gas shows just this: about a quarter helium by mass, and about 25 deuterium nuclei per million hydrogen nuclei. That matches the amount of ordinary matter measured independently from the microwave background. Stars cannot explain so much helium everywhere, and they destroy deuterium rather than make it.",
          problem: "One mismatch remains. Old stars contain only about a third of the predicted lithium-7. Whether the cause lies in the stars, in the measurements or in unknown physics is not settled. It is known as the lithium problem.",
        },
        structure: {
          title: "4. The seeds of the galaxies",
          predicted: "Galaxies must have grown from small irregularities in the early gas. Models with dark matter predicted that the microwave background would show temperature variations of roughly one part in 100,000, with a particular pattern of sizes left by sound waves in the early plasma.",
          measured: "COBE found the variations in 1992, at the level of one part in 100,000. The WMAP and Planck satellites mapped them in detail. The pattern of spot sizes matches the predictions, and the same pattern is found, grown larger, in the way galaxies are spread through space today.",
        },
      },
      elementsFigure: {
        title: "The light elements after the first minutes",
        massCaption: "Share of the mass of ordinary matter",
        hydrogen: "Hydrogen",
        helium4: "Helium-4",
        traceCaption: "Traces: nuclei per hydrogen nucleus (rounded)",
        deuterium: "Deuterium",
        helium3: "Helium-3",
        lithium7: "Lithium-7",
        lithiumValue: "a few per ten billion",
        agrees: "prediction and measurement agree",
        disagrees: "measured: about a third of the prediction",
        columns: ["Nucleus", "Amount", "Prediction and measurement"],
      },
      cmbFigure: {
        title: "How even is the afterglow?",
        mean: "Temperature in every direction",
        variation: "Typical difference between directions",
        text: "To scale: if the temperature were a tower 100 km tall, the differences between directions would be about one metre.",
      },
      how: [
        { p: "Each of these could have come out differently. The background radiation could have had the wrong spectrum; helium could have been rare in old gas; the hot and cold spots could have been missing. Other explanations were tried. The steady-state theory, in which the universe has always looked the same, was a serious rival until the 1960s, but it could not account for the microwave background and the light elements." },
        { p: "What makes the theory convincing is that several independent measurements give the same numbers." },
      ],
      quiz: [
        {
          q: "What is the temperature of the cosmic microwave background today?",
          options: ["2.725 K", "273 K", "3,000 K"],
          explain: "2.725 K, less than three degrees above absolute zero. It was about 3,000 K when the light was released.",
        },
        {
          q: "Why is the background radiation in the microwave range today?",
          options: ["It was sent out as microwaves", "Its wavelengths have been stretched about 1,100 times by the expansion", "It has been slowed down by dust"],
          explain: "The light was released as visible and infrared light. The expansion of space has stretched it into microwaves.",
        },
        {
          q: "Which prediction does not match the measurements so far?",
          options: ["The amount of helium-4", "The amount of deuterium", "The amount of lithium-7"],
          explain: "Helium-4 and deuterium agree well. Old stars contain about a third of the predicted lithium-7: the lithium problem.",
        },
      ],
    },

    composition: {
      nav: "Contents",
      title: "What the universe is made of",
      lead: "Everything we can see – stars, planets, gas, people – is ordinary matter. It makes up only about a twentieth of the universe's energy content.",
      body: [
        { p: "The chart shows the shares measured by the Planck satellite (2018 results, combined with surveys of galaxies): about 5% ordinary matter, 26–27% dark matter and 68–69% dark energy. The exact figures shift by about a percentage point between analyses." },
        {
          ul: [
            "Ordinary matter is atoms: mostly hydrogen and helium gas, and most of it lies between the galaxies rather than in stars.",
            "Dark matter is a name for something that has gravity but neither emits nor absorbs light. It is inferred from how galaxies rotate, how clusters of galaxies hold together, how light is bent, and from the pattern in the microwave background. What it consists of is not known; no particle of dark matter has been detected.",
            "Dark energy is a name for whatever makes the expansion accelerate. In the standard model it is a constant energy of empty space (Einstein's cosmological constant, Λ). What it really is, and whether it is constant, is not known.",
          ],
        },
        { note: "“Dark” here means invisible and unknown. Both words are names for effects that have been measured, not for things that have been identified." },
      ],
      how: [
        { p: "The shares come mainly from the pattern of hot and cold spots in the microwave background: the sizes and strengths of the spots depend on how much ordinary matter, dark matter and dark energy there is. The amount of ordinary matter agrees with what the light elements give, and the amount of dark energy agrees with what distant supernovae give. Three methods give the same answer." },
      ],
      quiz: [
        {
          q: "About how much of the universe's energy content is ordinary matter?",
          options: ["5%", "27%", "68%"],
          explain: "About 5%. The rest is dark matter (26–27%) and dark energy (68–69%).",
        },
        {
          q: "What is dark matter, according to this page?",
          options: ["Black holes that have been photographed", "A name for something inferred from its gravity, not yet identified", "Ordinary gas that is too cold to see"],
          explain: "Dark matter is known through its gravity only. What it consists of is an open question.",
        },
      ],
    },

    age: {
      nav: "Age and size",
      title: "How old, and how big?",
      lead: "The universe is about 13.8 billion years old, and the part we can see reaches about 46 billion light-years in every direction. Both numbers come out of the same calculation.",
      body: [
        { h: "The age" },
        { p: "If you know how fast the universe expands today (the Hubble constant, H₀) and what it contains, Einstein's theory of gravity tells you how the expansion has gone and how long it has lasted. With the values from Planck the answer is 13.787 ± 0.020 billion years. The calculator below does the same kind of calculation in a simplified model." },
        { h: "Bigger than its age?" },
        { p: "Light from the most distant regions we can see has travelled for almost 13.8 billion years. But the regions it left have been carried away by the expansion while the light was on its way, and are now about 46 billion light-years from us. Nothing has moved through space faster than light: it is space that has grown. The universe as a whole is larger than the part we can see. How much larger is not known." },
        { h: "The Hubble tension" },
        { p: "There are two main ways to find H₀. One measures the early universe (the pattern in the microwave background) and calculates what H₀ must be today if the standard model is right: about 67 km/s per megaparsec. The other measures distances and speeds of galaxies directly, step by step outwards with pulsating stars and supernovae: about 73. Each has an uncertainty of about 1 or less, so the difference is larger than chance should allow. Either some measurement has an undiscovered error, or the standard model is missing something. It is an open question." },
      ],
      how: [
        { p: "The age can be checked against the oldest things that can be dated. The oldest star clusters in the Milky Way are estimated at roughly 12–13 billion years: close to the age of the universe, but not above it." },
        { p: "A universe containing only matter would be just 9–10 billion years old with today's rate of expansion, younger than its oldest stars. That mismatch was one of the early hints of dark energy. Try the “matter only” preset in the calculator." },
      ],
      quiz: [
        {
          q: "How can the observable universe have a radius of 46 billion light-years when it is 13.8 billion years old?",
          options: ["Light travelled faster in the past", "The regions the light came from have been carried farther away by the expansion since then", "The age must be wrong"],
          explain: "The light has travelled for 13.8 billion years, but space has gone on expanding, so its sources are now much farther away.",
        },
        {
          q: "What is the “Hubble tension”?",
          options: ["Two kinds of measurement give different values of the Hubble constant", "Space is stretched like a rubber band", "The Hubble telescope is out of alignment"],
          explain: "The early universe gives about 67 km/s per megaparsec, direct measurements nearby about 73. Nobody knows why yet.",
        },
        {
          q: "In the calculator, what happens to the age if you raise H₀ and leave the rest?",
          options: ["It gets higher", "It gets lower", "Nothing"],
          explain: "A faster expansion today means it took less time to reach the present size. The age is proportional to 1/H₀.",
        },
      ],
    },

    open: {
      nav: "Open questions",
      title: "Open questions",
      lead: "A good theory knows its limits. These are questions that the Big Bang theory raises but cannot yet answer.",
      items: {
        before: { title: "What came before – if anything?", text: "The theory describes the universe from a fraction of a second after the expansion began. Whether time itself began then, or whether something existed earlier, is unknown. There are hypotheses, such as a universe that bounces or one that is part of a “multiverse”, but none of them has been tested, and it is not clear that all of them can be." },
        inflation: { title: "Did inflation happen, and what caused it?", text: "Inflation explains several observed features of the universe, and the pattern in the microwave background agrees with its simplest versions. But the field that would drive it is unknown, and a predicted trace, a faint twist in the polarisation of the microwave background caused by gravitational waves, has not been found." },
        antimatter: { title: "Why is there more matter than antimatter?", text: "Energy turns into matter and antimatter in equal amounts, and the two destroy each other when they meet. Yet the universe today consists of matter: roughly one particle in a billion must have survived. The known differences between matter and antimatter are far too small to explain this." },
        dark: { title: "What are dark matter and dark energy?", text: "Together they make up about 95% of the energy content, and neither has been identified. Experiments are searching for particles of dark matter, and large surveys are measuring whether dark energy changes with time." },
        tension: { title: "Why do the measurements of the Hubble constant disagree?", text: "The early universe gives about 67 km/s per megaparsec, direct measurements nearby about 73. It may be a hidden error in a measurement, or a sign that the standard model is incomplete." },
        fate: { title: "How will it end?", text: "If dark energy stays constant, the expansion will go on for ever and the universe will become ever colder and emptier. If dark energy changes, other futures are possible. Nobody knows." },
        why: { title: "Why is there a universe at all?", text: "The theory does not try to answer this, and science has no answer to it today." },
      },
      figure: {
        title: "How sure are we?",
        columns: ["Status", "Examples"],
        rows: {
          measured: { label: "Measured directly", text: "The redshifts of the galaxies. The microwave background, its spectrum and its pattern. The amounts of the light elements. The ages of the oldest stars." },
          inferred: { label: "Calculated from measurements with the theory", text: "The age of 13.8 billion years. The existence of dark matter and dark energy (from their effects). What happened during the first minutes." },
          hypothesis: { label: "Hypotheses", text: "Inflation. Grand unification of the forces. What dark matter consists of. A multiverse." },
          unknown: { label: "Unknown", text: "What came before, if anything. Why there is more matter than antimatter. What dark energy is. The ultimate fate. Why there is a universe." },
        },
      },
      how: [
        { p: "By checking where the evidence stops. Every claim on this page is either tied to a measurement or marked as a hypothesis. Ideas such as the multiverse are discussed by serious researchers, but until they make predictions that can be tested they remain hypotheses, not results." },
      ],
      quiz: [
        {
          q: "What is the status of the multiverse idea?",
          options: ["A confirmed part of the theory", "A hypothesis that has not been tested", "It has been disproved"],
          explain: "It is a hypothesis. No measurement has confirmed it or ruled it out.",
        },
        {
          q: "What is known about what came before the Big Bang?",
          options: ["Nothing: it is an open question", "That an earlier universe collapsed", "That a black hole exploded"],
          explain: "The theory starts a fraction of a second after the expansion began. Whether there was a “before” is not known.",
        },
      ],
    },

    myths: {
      nav: "Misconceptions",
      title: "Common misconceptions",
      lead: "Six things that are often said about the Big Bang, and what the theory actually says. Open a statement to read the answer.",
      items: {
        explosion: { claim: "“It was an explosion.”", text: "No. An explosion throws matter outwards from a centre, into space that is already there. In the Big Bang it was space itself that expanded, everywhere at once, with no centre and nothing outside to expand into. The name was coined by Fred Hoyle in a radio talk in 1949. He preferred a different theory, but the name stuck." },
        into: { claim: "“The universe is expanding into something.”", text: "Not according to the theory. Expansion means that the distances between galaxies grow, and that needs no space outside the universe. If the universe is infinite, it has always been infinite, only denser. If it is finite, it can still be without an edge, in the way the surface of a ball has no edge." },
        place: { claim: "“The Big Bang happened at one place.”", text: "It happened everywhere. Every point of today's universe was part of the hot, dense early stage. That is why the afterglow comes from every direction in the sky, and why no telescope can be pointed at the place where it happened." },
        everything: { claim: "“The Big Bang theory explains the origin of everything.”", text: "It explains how the universe developed from an early hot, dense state: how the lightest elements, the background light and eventually the galaxies came about. It does not explain why that state existed or what preceded it. How life began is a different question, for chemistry and biology." },
        faster: { claim: "“Galaxies move through space faster than light.”", text: "Nothing moves through space faster than light. But the distance to a far-away galaxy can grow faster than the speed of light, because it is space that grows, and the speed limit applies to motion through space. With today's rate of expansion this is true of everything more than about 14 billion light-years away. We can still see many such galaxies, because their light set out long ago." },
        theory: { claim: "“It is just a theory.”", text: "In everyday speech a theory is a guess. In science it is an explanation that ties many observations together and has passed tests that could have proved it wrong. The Big Bang theory predicted the background radiation and the amounts of the light elements before they were measured. It is incomplete, and the open questions are listed above, but its core rests on several independent kinds of evidence." },
      },
      how: [
        { p: "Most of these misunderstandings come from the name and from pictures of an explosion seen from outside. No such outside view exists. A better picture is the stretching grid in the expansion demo, seen from inside by an observer who can stand anywhere." },
      ],
      quiz: [
        {
          q: "Why does the cosmic microwave background come from every direction?",
          options: ["Because the Earth is at the centre", "Because the hot early stage was everywhere", "Because it is reflected by dust"],
          explain: "All of space was filled with the hot gas, so its light reaches us from all sides, wherever we are.",
        },
        {
          q: "What does “theory” mean in “the Big Bang theory”?",
          options: ["A guess", "A well-tested explanation that ties many observations together", "A proven fact that can never change"],
          explain: "A scientific theory is an explanation that has passed many tests. It can still be improved or replaced if new measurements demand it.",
        },
      ],
    },

    people: {
      nav: "Milestones",
      title: "People and milestones",
      lead: "A century of ideas and measurements, in brief.",
      items: {
        friedmann: "Alexander Friedmann shows that Einstein's theory of gravity allows a universe that expands or contracts.",
        lemaitre: "Georges Lemaître derives an expanding universe from the theory and connects it with the redshifts of the galaxies: recession speed in proportion to distance.",
        hubble: "Edwin Hubble publishes measurements that show the relation between distance and speed for galaxies.",
        atom: "Lemaître proposes that the universe began in an extremely dense state, which he calls the “primeval atom”.",
        alpher: "Ralph Alpher and George Gamow describe how light elements could form in a hot early universe. Alpher and Robert Herman predict leftover radiation at about 5 K.",
        hoyle: "Fred Hoyle, a critic of the idea, uses the words “big bang” in a BBC radio talk. The name sticks.",
        penzias: "Arno Penzias and Robert Wilson publish their discovery of the cosmic microwave background, measured in 1964. They receive the Nobel Prize in 1978.",
        guth: "Alan Guth proposes inflation: a brief period of extremely fast expansion at the very beginning.",
        cobe: "The COBE satellite shows that the background radiation has an almost perfect black-body spectrum at 2.725 K, and finds tiny temperature variations in it. John Mather and George Smoot receive the Nobel Prize in 2006.",
        supernovae: "Two teams studying distant supernovae find that the expansion is accelerating. Saul Perlmutter, Brian Schmidt and Adam Riess receive the Nobel Prize in 2011.",
        wmap: "The WMAP satellite is launched and maps the variations over the whole sky. Its final results give an age of 13.77 billion years.",
        planck: "The European satellite Planck, launched in 2009, measures the background radiation more precisely still. The first results on cosmology come in 2013 and the final ones in 2018: 13.8 billion years.",
        iau: "The International Astronomical Union recommends the name Hubble–Lemaître law.",
        webb: "The James Webb Space Telescope is launched. It has since confirmed galaxies whose light set out less than 300 million years after the beginning.",
      },
      how: [
        { p: "The years are those of the original publications and of the space agencies' own accounts of their missions. They are listed among the sources." },
      ],
      quiz: [
        {
          q: "Who coined the name “Big Bang”?",
          options: ["Georges Lemaître", "Fred Hoyle", "Edwin Hubble"],
          explain: "Fred Hoyle used the words in a radio talk in 1949. He himself preferred the rival steady-state theory.",
        },
        {
          q: "What did Penzias and Wilson discover?",
          options: ["The expansion of the universe", "The cosmic microwave background", "Dark energy"],
          explain: "They found the faint microwave radiation that comes from every direction: the afterglow of the hot early universe.",
        },
      ],
    },
  },

  // The epochs of the timeline: name, when (orders of magnitude), what happens and what exists.
  epochs: {
    planck: { name: "The Planck epoch", when: "before about 10⁻⁴³ s", what: "The known laws of physics do not work here. Describing this time needs a theory that joins gravity with quantum physics, and no such theory has been tested. Nothing can be said with confidence.", exists: "Unknown." },
    gut: { name: "Grand unification (hypothesis)", when: "about 10⁻⁴³ to 10⁻³⁶ s", what: "Some theories suggest that the strong, weak and electromagnetic forces were a single force at these energies. There is no experimental evidence for it so far.", exists: "Unknown. Possibly one unified force besides gravity." },
    inflation: { name: "Inflation (hypothesis)", when: "perhaps about 10⁻³⁶ to 10⁻³² s", what: "A proposed burst of extremely fast expansion that stretched space by a factor of at least 10²⁶. It would explain why the universe looks so even, and where the first tiny irregularities came from. The pattern of those irregularities fits what inflation predicts, but what drove it, and exactly when it happened, is not known.", exists: "According to the hypothesis: a field that drives the expansion. When it decays, its energy becomes a hot gas of particles." },
    soup: { name: "A particle soup beyond the reach of experiments", when: "about 10⁻³² to 10⁻¹² s", what: "The universe is filled with an extremely hot gas of elementary particles. The energies are higher than any accelerator has reached, so the picture is an extrapolation of known physics. Somewhere here, or a little later, a slight excess of matter over antimatter must have arisen. How is not known.", exists: "Presumably quarks, electrons and their relatives, and the particles that carry the forces, all without mass. Possibly unknown particles as well." },
    quark: { name: "The quark epoch", when: "about 10⁻¹² to 10⁻⁵ s", what: "From about here on, the energies have been reproduced in particle accelerators. At about 10¹⁵ K the Higgs field settles and gives particles their mass, and the electromagnetic and the weak force go separate ways. Quarks and gluons move freely in a hot plasma.", exists: "A plasma of quarks and gluons, electrons, neutrinos and light, and nearly as much antimatter as matter." },
    hadron: { name: "Quarks become protons and neutrons", when: "about 10⁻⁵ s to 1 s", what: "At about 10¹² K the quarks are bound together, three by three, into protons and neutrons. Almost all matter and antimatter destroy each other. Roughly one particle of matter in a billion is left over, and everything we see is made of that remainder.", exists: "Protons, neutrons, electrons, positrons, neutrinos and light." },
    neutrino: { name: "The neutrinos go their own way", when: "about 1 s", what: "At about 10¹⁰ K the gas is thin enough for the neutrinos to stop colliding with other particles. They have travelled freely ever since and should still fill the universe. This neutrino background has not been detected directly, but its effect is seen in the amounts of the light elements and in the microwave background. Soon afterwards the electrons and positrons destroy each other.", exists: "Protons, neutrons, electrons, positrons, free neutrinos and light." },
    bbn: { name: "The first atomic nuclei (nucleosynthesis)", when: "about 10 s to 20 minutes", what: "At about 10⁹ K protons and neutrons fuse into nuclei: first deuterium, then helium-4, with traces of helium-3 and lithium-7. After about twenty minutes the gas is too thin and too cool for fusion. By then about a quarter of the ordinary matter, by mass, is helium.", exists: "Nuclei of hydrogen and helium, electrons, light, neutrinos and dark matter." },
    radiation: { name: "The radiation era goes on", when: "about 20 minutes to 50,000 years", what: "For a long time nothing dramatic happens. The universe is a glowing, opaque plasma in which light cannot travel far before it hits an electron. Most of the energy is in radiation rather than in matter. Sound waves travel through the plasma, and their imprint is seen in the microwave background today.", exists: "A plasma of nuclei and electrons, light, neutrinos and dark matter." },
    equality: { name: "Matter takes over", when: "about 50,000 years", what: "The energy of the radiation thins out faster than that of the matter. At a redshift of about 3,400 the two are equal, and from then on matter dominates. Dark matter can now begin to gather into clumps under its own gravity.", exists: "A plasma of nuclei and electrons, light, neutrinos and dark matter that starts to clump." },
    recombination: { name: "The first atoms: the light is released (recombination)", when: "about 380,000 years", what: "At about 3,000 K electrons and nuclei join into neutral atoms. The fog clears, and light can travel freely for the first time. That light still arrives from every direction, stretched about 1,100 times into microwaves: the cosmic microwave background.", exists: "Neutral hydrogen and helium gas, free light, neutrinos and dark matter." },
    darkAges: { name: "The dark ages", when: "from about 380,000 years to some hundred million years", what: "There are no stars yet. The gas is neutral and dark, and the only light is the fading afterglow. Gravity slowly pulls gas into the denser regions of dark matter.", exists: "Hydrogen and helium gas, dark matter and the cooling background light." },
    firstStars: { name: "The first stars and galaxies", when: "from roughly 100–200 million years (uncertain)", what: "The first stars light up in the densest clouds and gather into small galaxies. The James Webb Space Telescope has confirmed galaxies whose light set out less than 300 million years after the beginning. Exactly when the very first stars formed is not known.", exists: "The first stars and small galaxies, the first heavier elements (made in stars), gas and dark matter." },
    reionisation: { name: "Reionisation", when: "gradually, complete after about 1 billion years", what: "Ultraviolet light from the first stars and galaxies knocks the electrons off the hydrogen atoms between the galaxies again. Measurements by Planck put the middle of this change at a redshift of about 7 to 8, when the universe was roughly 700 million years old.", exists: "Galaxies, ionised gas between them and dark matter." },
    galaxies: { name: "Galaxies and clusters grow", when: "from about 1 billion years", what: "Galaxies merge and grow, and gather into groups, clusters and a web of filaments. Stars build heavier elements and spread them when they die. The formation of stars peaks after a few billion years and then slowly declines.", exists: "Galaxies, stars, planets, gas, dust, black holes and dark matter." },
    acceleration: { name: "The expansion starts to speed up", when: "about 7.6 billion years (according to the model)", what: "Matter has thinned out so much that dark energy, which does not thin out, begins to win. The expansion, which had been slowing down, starts to accelerate. This was discovered in 1998 from distant supernovae.", exists: "Galaxies, stars, planets, gas and dark matter, with dark energy now setting the pace." },
    solarSystem: { name: "The Sun and the planets form", when: "about 9.2 billion years (4.57 billion years ago)", what: "A cloud of gas and dust in the Milky Way, enriched with elements from earlier generations of stars, collapses and forms the Sun and its planets. The oldest solid grains in meteorites are 4.567 billion years old.", exists: "The same as before, and now also the Sun, the Earth and the other planets." },
    today: { name: "Today", when: "13.8 billion years", what: "The background radiation has cooled to 2.725 K. The part of the universe that we can see has a radius of about 46 billion light-years. The expansion continues, and it is accelerating.", exists: "Galaxies, stars, planets and, on at least one planet, people who ask how it all began." },
  },

  status: {
    open: { label: "Not established", text: "Goes beyond physics that has been tested. Hypothesis or extrapolation." },
    tested: { label: "Tested physics", text: "Rests on physics that has been tested in laboratories. Nothing from this time has been observed directly." },
    observed: { label: "Observed", text: "There are direct observations that show what happened." },
  },
};
