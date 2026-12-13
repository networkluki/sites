// Inline SVG artwork for creatures and vessels. All strings are constants from
// this file (never user input), so building them with innerHTML is safe.
// Creature drawings face left, except those in FACES_RIGHT; CSS mirrors a drawing
// when it swims the other way. Parts marked class="glow" are bioluminescent: they stay
// visible in lights-off mode.

export const FACES_RIGHT = new Set(["turtle", "seapig"]);

const svg = (viewBox, body, cls = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" class="${cls}" aria-hidden="true" focusable="false">${body}</svg>`;

export const CREATURE_ART = {
  fish: (c = "#f4b942") =>
    svg("0 0 40 20", `<path d="M4 10 Q14 1 28 6 L38 1 L35 10 L38 19 L28 14 Q14 19 4 10Z" fill="${c}"/><circle cx="10" cy="9" r="1.6" fill="#0b1d2a"/>`),

  lanternfish: () =>
    svg("0 0 40 18", `<path d="M3 9 Q13 1 27 5 L37 1 L34 9 L37 17 L27 13 Q13 17 3 9Z" fill="#3c5a78"/><circle cx="9" cy="8" r="2" fill="#cfe9ff"/><g fill="#7ef9ff" class="glow"><circle cx="14" cy="12" r="1"/><circle cx="18" cy="12.6" r="1"/><circle cx="22" cy="12.4" r="1"/><circle cx="26" cy="11.6" r="1"/></g>`),

  shark: (c = "#7d8fa3") =>
    svg("0 0 160 60", `<path d="M4 34 Q30 18 70 20 L84 2 L92 21 Q122 23 140 28 L156 10 L150 32 L158 52 L138 38 Q110 46 70 44 Q30 44 4 34Z" fill="${c}"/><path d="M8 35 Q40 44 96 42 Q72 50 40 46 Q18 42 8 35Z" fill="#e6edf2"/><path d="M62 42 L74 56 L80 43Z" fill="${c}"/><circle cx="24" cy="30" r="2.2" fill="#0b1d2a"/><g stroke="#55667a" stroke-width="1.4"><path d="M38 28 v9"/><path d="M42 28 v9"/><path d="M46 28 v9"/></g>`),

  hammerhead: () =>
    svg("0 0 160 60", `<path d="M14 30 Q40 20 74 22 L86 6 L92 23 Q122 25 140 29 L156 12 L150 32 L158 50 L138 37 Q110 44 74 42 Q40 40 14 32Z" fill="#8a9aa8"/><rect x="2" y="22" width="10" height="18" rx="4" fill="#8a9aa8"/><circle cx="5" cy="24" r="1.6" fill="#0b1d2a"/><circle cx="5" cy="38" r="1.6" fill="#0b1d2a"/>`),

  greenland: () =>
    svg("0 0 160 60", `<path d="M4 32 Q30 20 70 21 L80 12 L88 22 Q120 24 140 30 L154 18 L150 34 L156 48 L138 38 Q110 44 70 43 Q30 42 4 32Z" fill="#4b5560"/><circle cx="20" cy="29" r="2" fill="#a8c5d6"/>`),

  whale: () =>
    svg("0 0 260 90", `<path d="M6 30 Q8 12 40 12 L120 14 Q190 20 228 40 L252 22 L246 46 L256 70 L226 54 Q180 70 110 66 L40 62 Q6 60 6 30Z" fill="#4a5866"/><path d="M14 54 Q60 66 120 64 Q60 72 24 64Z" fill="#6c7b88"/><circle cx="34" cy="40" r="2.5" fill="#0b1d2a"/><path d="M96 62 L112 82 L120 63Z" fill="#4a5866"/>`),

  jellyfish: () =>
    svg("0 0 40 60", `<path d="M4 20 Q4 2 20 2 Q36 2 36 20 Q30 24 20 22 Q10 24 4 20Z" fill="rgba(186,140,255,0.75)" class="glow"/><g stroke="rgba(214,190,255,0.7)" stroke-width="1.5" fill="none"><path d="M10 22 Q6 36 12 52"/><path d="M17 23 Q14 40 18 58"/><path d="M24 23 Q27 40 22 56"/><path d="M31 21 Q35 34 29 50"/></g>`),

  squid: () =>
    svg("0 0 200 60", `<path d="M200 30 L176 14 L120 18 Q80 22 70 30 Q80 38 120 42 L176 46Z" fill="#b5523b"/><g stroke="#b5523b" stroke-width="3" fill="none" stroke-linecap="round"><path d="M72 28 Q40 18 6 10"/><path d="M72 30 Q40 30 2 30"/><path d="M72 32 Q40 42 6 52"/><path d="M72 29 Q46 24 20 22"/><path d="M72 31 Q46 36 20 40"/></g><circle cx="88" cy="28" r="4" fill="#f5d77a"/><circle cx="88" cy="28" r="2" fill="#0b1d2a"/>`),

  angler: () =>
    svg("0 0 80 60", `<path d="M10 34 Q12 12 40 12 Q62 14 66 30 L78 22 L76 36 L78 50 L66 40 Q60 54 38 54 Q14 54 10 34Z" fill="#2a1f2b"/><path d="M10 34 L30 40 L10 44Z" fill="#0b0b10"/><g fill="#e8e3d0"><path d="M12 35 l2 4 l2 -4"/><path d="M17 37 l2 4 l2 -4"/><path d="M22 38 l2 4 l2 -4"/></g><path d="M30 13 Q24 0 10 4" stroke="#3a2c3c" stroke-width="2" fill="none"/><circle cx="10" cy="5" r="4" fill="#b8ffef" class="glow"/><circle cx="34" cy="26" r="2.5" fill="#d6f5ff"/>`),

  eel: () =>
    svg("0 0 140 40", `<path d="M4 20 Q10 2 34 6 L40 20 L34 34 Q10 38 4 20Z" fill="#1b1d24"/><path d="M38 16 Q80 10 110 18 Q126 22 138 20 Q126 26 110 24 Q80 28 38 24Z" fill="#1b1d24"/><circle cx="136" cy="20" r="2.2" fill="#ff5c7a" class="glow"/><circle cx="30" cy="12" r="1.6" fill="#9fd8ff"/>`),

  dumbo: () =>
    svg("0 0 60 50", `<path d="M14 22 Q14 4 30 4 Q46 4 46 22 Q46 30 40 34 L44 46 L36 38 L30 46 L24 38 L16 46 L20 34 Q14 30 14 22Z" fill="#f2a07b"/><ellipse cx="10" cy="16" rx="7" ry="4" fill="#f5b597"/><ellipse cx="50" cy="16" rx="7" ry="4" fill="#f5b597"/><circle cx="25" cy="22" r="2" fill="#1b1d24"/><circle cx="35" cy="22" r="2" fill="#1b1d24"/>`),

  snailfish: () =>
    svg("0 0 60 24", `<path d="M4 12 Q6 2 20 3 Q40 5 58 12 Q40 19 20 21 Q6 22 4 12Z" fill="rgba(245,214,222,0.85)"/><circle cx="12" cy="10" r="1.8" fill="#3a2a30"/>`),

  amphipod: () =>
    svg("0 0 30 14", `<path d="M2 8 Q6 2 16 2 Q26 2 28 8 Q22 12 14 12 Q6 12 2 8Z" fill="#e9e1c8"/><g stroke="#e9e1c8" stroke-width="1"><path d="M8 11 l-2 3"/><path d="M13 12 l-1 2"/><path d="M18 12 l1 2"/><path d="M23 11 l2 3"/></g>`),

  vampire: () =>
    svg("0 0 70 56", `<path d="M14 26 Q14 6 34 6 Q52 8 56 26 Q50 30 46 32 L58 50 L44 38 L38 52 L32 38 L22 50 L26 36 Q14 34 14 26Z" fill="#7a1f2b"/><path d="M24 30 Q36 40 50 30 Q44 36 36 37 Q28 36 24 30Z" fill="#4a0f18"/><ellipse cx="22" cy="10" rx="7" ry="4" fill="#9a3040"/><ellipse cx="48" cy="10" rx="7" ry="4" fill="#9a3040"/><circle cx="28" cy="20" r="3.2" fill="#6fd3ff" class="glow"/><circle cx="42" cy="20" r="3.2" fill="#6fd3ff" class="glow"/><path d="M30 44 Q20 54 6 52 M40 44 Q50 54 66 54" stroke="#c4626e" stroke-width="1.2" fill="none"/>`),

  barreleye: () =>
    svg("0 0 70 34", `<path d="M10 20 Q14 8 36 9 Q54 10 60 18 L68 12 L66 20 L68 28 L60 23 Q52 30 34 30 Q14 30 10 20Z" fill="#4c4f5c"/><path d="M8 18 Q10 2 30 4 Q36 6 36 14 Q30 20 16 20Z" fill="rgba(200,240,255,0.28)" stroke="rgba(220,250,255,0.7)" stroke-width="1"/><rect x="18" y="7" width="5" height="9" rx="2.5" fill="#7cf29a" class="glow"/><rect x="26" y="7" width="5" height="9" rx="2.5" fill="#7cf29a" class="glow"/><path d="M34 26 L44 33 L46 26Z M40 10 L48 3 L52 11Z" fill="#6a6e7c"/>`),

  seapig: () =>
    svg("0 0 64 40", `<path d="M6 22 Q8 8 30 8 Q54 8 58 22 Q56 30 30 30 Q8 30 6 22Z" fill="#e7b7c4"/><g stroke="#e7b7c4" stroke-width="3" stroke-linecap="round"><path d="M14 28 v8"/><path d="M24 30 v8"/><path d="M36 30 v8"/><path d="M48 28 v8"/></g><g stroke="#f1cfd8" stroke-width="2" stroke-linecap="round" fill="none"><path d="M22 9 Q20 0 14 2"/><path d="M32 8 Q32 0 38 1"/></g><g fill="#c98fa0"><circle cx="54" cy="20" r="1.6"/><circle cx="56" cy="24" r="1.4"/></g>`),

  vent: () =>
    svg("0 0 120 120", `<g class="smoke" fill="rgba(30,30,36,0.75)"><ellipse cx="62" cy="30" rx="12" ry="9"/><ellipse cx="56" cy="16" rx="15" ry="10"/><ellipse cx="66" cy="4" rx="18" ry="8"/></g><path d="M48 118 L52 70 L56 40 L68 40 L70 70 L76 118Z" fill="#3b3433"/><path d="M54 60 L70 62 M52 84 L72 86 M50 104 L74 104" stroke="#5a4c48" stroke-width="2"/><ellipse cx="62" cy="40" rx="7" ry="3" fill="#ff8a3d" class="glow"/><g class="worms"><g stroke="#efe9df" stroke-width="4" stroke-linecap="round"><path d="M18 118 Q16 96 22 80"/><path d="M28 118 Q30 94 26 74"/><path d="M38 118 Q36 100 40 86"/><path d="M86 118 Q88 98 84 82"/><path d="M96 118 Q94 92 100 78"/><path d="M106 118 Q108 100 104 88"/></g><g fill="#e2332f"><ellipse cx="22" cy="78" rx="4" ry="6"/><ellipse cx="26" cy="72" rx="4" ry="6"/><ellipse cx="40" cy="84" rx="4" ry="6"/><ellipse cx="84" cy="80" rx="4" ry="6"/><ellipse cx="100" cy="76" rx="4" ry="6"/><ellipse cx="104" cy="86" rx="4" ry="6"/></g></g>`),

  whalefall: () =>
    svg("0 0 200 70", `<path d="M0 70 Q40 52 100 56 Q160 50 200 70Z" fill="#2a2f36"/><path d="M20 50 Q22 38 40 38 L60 40" stroke="#ddd5c4" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M58 44 L176 44" stroke="#ddd5c4" stroke-width="4" stroke-linecap="round"/><g stroke="#ddd5c4" stroke-width="3" stroke-linecap="round" fill="none"><path d="M70 44 Q66 30 76 22"/><path d="M84 44 Q80 28 90 20"/><path d="M98 44 Q94 28 104 20"/><path d="M112 44 Q108 30 118 22"/><path d="M126 44 Q122 32 130 26"/><path d="M140 44 Q138 36 144 30"/></g><path d="M176 44 L194 34 M176 44 L194 54" stroke="#ddd5c4" stroke-width="3" stroke-linecap="round"/><g fill="#e2332f"><circle cx="72" cy="40" r="1.6"/><circle cx="88" cy="41" r="1.6"/><circle cx="104" cy="40" r="1.6"/><circle cx="120" cy="41" r="1.6"/></g>`),

  atolla: () =>
    svg("0 0 48 56", `<path d="M24 22 Q28 36 22 46 Q18 52 24 56" stroke="#7a1a2c" stroke-width="1.2" fill="none"/><g stroke="#7a1a2c" stroke-width="1" fill="none"><path d="M9 21 Q6 28 9 34"/><path d="M17 23 Q15 29 17 33"/><path d="M31 23 Q33 29 31 33"/><path d="M39 21 Q42 28 39 34"/></g><path d="M4 18 Q6 4 24 4 Q42 4 44 18 L40 21 L36 18.5 L32 22 L28 19 L24 22.5 L20 19 L16 22 L12 18.5 L8 21Z" fill="#6e1426"/><path d="M12 12 Q24 5 36 12" stroke="#a3283d" stroke-width="2" fill="none"/><ellipse cx="24" cy="12" rx="7" ry="3" fill="#8c1f35"/><g class="glow" fill="#5ab8ff"><circle cx="7" cy="19" r="1.5"/><circle cx="13" cy="20.5" r="1.5"/><circle cx="19" cy="21.5" r="1.5"/><circle cx="29" cy="21.5" r="1.5"/><circle cx="35" cy="20.5" r="1.5"/><circle cx="41" cy="19" r="1.5"/></g>`),

  loosejaw: () =>
    svg("0 0 90 34", `<path d="M20 15 Q40 9 64 13 L76 7 L74 16 L80 25 L66 20 Q42 24 22 21Z" fill="#17141d"/><path d="M60 13 L54 9 L50 13Z M52 22 L46 27 L44 21Z" fill="#221e2a"/><path d="M22 15 L4 9 L7 12.5 L20 17Z" fill="#221e2a"/><path d="M22 20 L3 27 L6 23.5 L20 19Z" fill="#221e2a"/><path d="M8 12 l1 2 M12 14 l1 2 M7 24 l1 -2 M11 22.5 l1 -2" stroke="#d9d4c8" stroke-width="0.8"/><circle cx="24" cy="15" r="2.1" fill="#a9bdd0"/><ellipse cx="25.5" cy="19.6" rx="3.4" ry="1.7" fill="#ff3030" class="glow"/><circle cx="30" cy="15.4" r="1.1" fill="#7fd8ff" class="glow"/>`),

  turtle: () =>
    svg("0 0 70 40", `<ellipse cx="34" cy="20" rx="22" ry="13" fill="#4f7a3a"/><path d="M20 14 L48 14 M18 20 L50 20 M22 26 L46 26" stroke="#3b5d2b" stroke-width="1.5"/><ellipse cx="62" cy="20" rx="7" ry="5" fill="#7aa35a"/><circle cx="65" cy="18" r="1.2" fill="#0b1d2a"/><path d="M44 8 L56 0 L50 12Z M44 32 L56 40 L50 28Z M18 10 L10 4 L14 14Z M18 30 L10 36 L14 26Z" fill="#7aa35a"/>`),
};

export const VESSEL_ART = {
  diver: () =>
    svg("0 0 140 44", `<rect x="40" y="6" width="44" height="10" rx="5" fill="#d9a03f"/><path d="M30 22 Q34 14 50 16 L96 18 Q106 20 106 24 Q106 28 96 30 L50 32 Q34 32 30 22Z" fill="#1d2b3a"/><circle cx="114" cy="22" r="8" fill="#1d2b3a"/><rect x="112" y="17" width="9" height="7" rx="2" fill="#8fd3ff"/><path d="M30 24 L4 14 L8 22 L4 32Z" fill="#f2c94c"/><path d="M96 22 l10 -12" stroke="#1d2b3a" stroke-width="4" stroke-linecap="round"/>`, "vessel-art"),

  military: () =>
    svg("0 0 240 60", `<path d="M10 34 Q10 24 40 24 L200 24 Q232 26 236 34 Q232 42 200 44 L40 44 Q10 44 10 34Z" fill="#1e2329"/><path d="M120 24 L126 6 L150 6 L156 24Z" fill="#1e2329"/><path d="M4 34 L14 26 L14 42Z M2 30 h12 M2 38 h12" stroke="#1e2329" stroke-width="3" fill="#1e2329"/><rect x="136" y="0" width="3" height="8" fill="#1e2329"/>`, "vessel-art"),

  titan: () =>
    svg("0 0 170 64", `<g class="hull"><rect x="30" y="14" width="104" height="36" rx="6" fill="#e9edf1"/><path d="M134 14 Q160 14 160 32 Q160 50 134 50Z" fill="#c9d3dc"/><circle cx="150" cy="32" r="9" fill="#8fd3ff" stroke="#9aa7b4" stroke-width="2"/><path d="M30 14 Q14 14 14 32 Q14 50 30 50Z" fill="#c9d3dc"/><rect x="40" y="50" width="84" height="6" rx="2" fill="#5a6672"/><g fill="#38424c"><rect x="4" y="18" width="10" height="10" rx="2"/><rect x="4" y="36" width="10" height="10" rx="2"/></g></g><g class="cracks" stroke="#222" stroke-width="1.6" fill="none"><path d="M60 14 l6 9 l-4 6 l7 8"/><path d="M98 50 l-5 -8 l6 -6 l-3 -9"/><path d="M118 14 l-4 7 l5 5"/></g>`, "vessel-art"),

  alvin: () =>
    svg("0 0 150 80", `<path d="M20 44 Q20 24 60 22 L110 22 Q140 26 140 46 Q140 62 110 64 L50 64 Q20 62 20 44Z" fill="#f2f4f6"/><path d="M62 22 L70 6 L104 6 L110 22Z" fill="#d6463b"/><circle cx="30" cy="48" r="6" fill="#8fd3ff" stroke="#9aa7b4" stroke-width="2"/><rect x="14" y="56" width="20" height="4" rx="2" fill="#5a6672"/><g fill="#38424c"><rect x="136" y="34" width="10" height="8" rx="2"/><rect x="136" y="50" width="10" height="8" rx="2"/></g>`, "vessel-art"),

  limiting: () =>
    svg("0 0 120 100", `<rect x="22" y="8" width="76" height="56" rx="10" fill="#f2f4f6"/><rect x="22" y="26" width="76" height="10" fill="#e8742a"/><circle cx="60" cy="74" r="20" fill="#9aa7b4"/><circle cx="60" cy="74" r="15" fill="#c7d0d8"/><circle cx="52" cy="72" r="4" fill="#8fd3ff"/><circle cx="68" cy="72" r="4" fill="#8fd3ff"/><g fill="#38424c"><rect x="10" y="40" width="12" height="9" rx="2"/><rect x="98" y="40" width="12" height="9" rx="2"/></g>`, "vessel-art"),
};

export function debrisArt() {
  const pieces = [
    "M0 0 L14 2 L10 12 Z",
    "M0 0 L10 0 L12 8 L2 10 Z",
    "M0 4 L8 0 L16 6 L6 10 Z",
    "M0 0 L6 2 L4 8 Z",
    "M0 0 L18 3 L16 7 L2 5 Z",
  ];
  const parts = Array.from({ length: 14 }, (_, i) => {
    const d = pieces[i % pieces.length];
    const colour = i % 3 === 0 ? "#c9d3dc" : i % 3 === 1 ? "#e9edf1" : "#5a6672";
    return `<path class="piece p${i}" d="${d}" fill="${colour}"/>`;
  }).join("");
  return svg("-60 -40 120 80", parts, "debris-art");
}
