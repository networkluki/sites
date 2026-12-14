// Generated SVG illustrations for templates. Every image is original vector art bundled as
// a file in the project (assets/*.svg); nothing is hotlinked. Shapes are abstract, so no
// real brands or people are depicted.

const wrap = (w, h, title, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${title}">
<title>${title}</title>
${body}
</svg>
`;

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function heroArt(p, title = "Abstract shapes") {
  return wrap(800, 560, title, `<defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.a}"/><stop offset="1" stop-color="${p.b}"/></linearGradient></defs>
<rect width="800" height="560" rx="32" fill="${p.bg}"/>
<circle cx="560" cy="200" r="150" fill="url(#g1)" opacity=".9"/>
<rect x="120" y="260" width="300" height="200" rx="28" fill="${p.c}" opacity=".85"/>
<path d="M90 140 Q200 40 330 120 T560 100" stroke="${p.a}" stroke-width="14" fill="none" stroke-linecap="round"/>
<circle cx="250" cy="200" r="36" fill="${p.b}"/>
<rect x="470" y="380" width="200" height="22" rx="11" fill="${p.a}" opacity=".6"/>
<rect x="470" y="420" width="140" height="22" rx="11" fill="${p.a}" opacity=".35"/>`);
}

export function deviceArt(p, title = "App screen on a phone") {
  return wrap(420, 760, title, `<rect x="30" y="20" width="360" height="720" rx="56" fill="${p.ink}"/>
<rect x="52" y="44" width="316" height="672" rx="40" fill="${p.bg}"/>
<rect x="170" y="62" width="80" height="18" rx="9" fill="${p.ink}"/>
<rect x="80" y="120" width="260" height="150" rx="22" fill="url(#dg)"/>
<defs><linearGradient id="dg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.a}"/><stop offset="1" stop-color="${p.b}"/></linearGradient></defs>
<rect x="80" y="296" width="200" height="18" rx="9" fill="${p.c}"/>
<rect x="80" y="326" width="140" height="14" rx="7" fill="${p.c}" opacity=".6"/>
${[0, 1, 2].map((i) => `<rect x="80" y="${370 + i * 92}" width="260" height="72" rx="16" fill="${p.card}"/><circle cx="116" cy="${406 + i * 92}" r="20" fill="${i === 1 ? p.b : p.a}"/><rect x="150" y="${392 + i * 92}" width="150" height="12" rx="6" fill="${p.c}"/><rect x="150" y="${412 + i * 92}" width="100" height="10" rx="5" fill="${p.c}" opacity=".55"/>`).join("\n")}`);
}

export function landscapeArt(seed, p, title = "Illustrated landscape") {
  const r = rng(seed);
  const hills = [0, 1, 2].map((i) => {
    const y = 300 + i * 70;
    const pts = Array.from({ length: 7 }, (_, k) => `${k * 140},${y - r() * 90}`).join(" ");
    return `<polygon points="0,560 ${pts} 840,${y} 840,560" fill="${[p.c, p.b, p.a][i]}" opacity="${0.55 + i * 0.2}"/>`;
  }).join("\n");
  return wrap(840, 560, title, `<rect width="840" height="560" fill="${p.bg}"/>
<circle cx="${560 + r() * 140}" cy="${120 + r() * 60}" r="${50 + r() * 30}" fill="${p.sun}"/>
${hills}`);
}

export function foodArt(p, title = "Illustrated plate of food") {
  return wrap(640, 480, title, `<rect width="640" height="480" fill="${p.bg}"/>
<ellipse cx="320" cy="250" rx="220" ry="200" fill="${p.card}"/>
<ellipse cx="320" cy="250" rx="170" ry="150" fill="${p.c}" opacity=".35"/>
<circle cx="270" cy="220" r="60" fill="${p.a}"/>
<circle cx="370" cy="270" r="50" fill="${p.b}"/>
<circle cx="300" cy="310" r="28" fill="${p.sun}"/>
<path d="M240 170q30-40 70-10" stroke="${p.ink}" stroke-width="6" fill="none" stroke-linecap="round" opacity=".5"/>
<rect x="560" y="80" width="14" height="320" rx="7" fill="${p.ink}" opacity=".5"/>
<rect x="66" y="80" width="14" height="320" rx="7" fill="${p.ink}" opacity=".5"/>`);
}

export function houseArt(seed, p, title = "Illustrated house") {
  const r = rng(seed);
  const roof = 120 + r() * 40;
  return wrap(640, 420, title, `<rect width="640" height="420" fill="${p.bg}"/>
<rect x="0" y="330" width="640" height="90" fill="${p.c}" opacity=".6"/>
<polygon points="170,${roof + 70} 320,${roof - 30} 470,${roof + 70}" fill="${p.a}"/>
<rect x="195" y="${roof + 70}" width="250" height="${260 - roof}" fill="${p.card}"/>
<rect x="290" y="${roof + 140}" width="60" height="${190 - roof}" fill="${p.b}"/>
<rect x="215" y="${roof + 95}" width="50" height="44" fill="${p.sun}"/>
<rect x="375" y="${roof + 95}" width="50" height="44" fill="${p.sun}"/>
<circle cx="${520 + r() * 40}" cy="300" r="42" fill="${p.b}" opacity=".8"/>
<rect x="${515 + r() * 40}" y="320" width="10" height="40" fill="${p.ink}" opacity=".6"/>`);
}

export function portraitArt(hue, title = "Illustrated portrait placeholder") {
  return wrap(320, 320, title, `<rect width="320" height="320" rx="24" fill="hsl(${hue} 55% 86%)"/>
<circle cx="160" cy="128" r="58" fill="hsl(${hue} 35% 42%)"/>
<path d="M60 300c10-62 52-96 100-96s90 34 100 96z" fill="hsl(${hue} 35% 42%)"/>`);
}

export function chartArt(p, title = "Illustrated dashboard chart") {
  const bars = [120, 180, 150, 230, 200, 260, 240].map((h, i) => `<rect x="${70 + i * 70}" y="${330 - h}" width="40" height="${h}" rx="8" fill="${i % 2 ? p.a : p.b}"/>`).join("");
  return wrap(640, 400, title, `<rect width="640" height="400" rx="24" fill="${p.card}"/>
<rect x="40" y="36" width="160" height="16" rx="8" fill="${p.c}"/>
<path d="M60 330H600" stroke="${p.c}" stroke-width="2"/>
${bars}
<polyline points="90,180 160,150 230,170 300,110 370,130 440,80 510,95" stroke="${p.ink}" stroke-width="4" fill="none" stroke-linejoin="round" opacity=".55"/>`);
}

export function productArt(kind, p, title) {
  const shapes = {
    mug: `<rect x="200" y="140" width="200" height="220" rx="24" fill="${p.a}"/><path d="M400 190h40a50 50 0 0 1 0 100h-40" stroke="${p.a}" stroke-width="26" fill="none"/><rect x="200" y="140" width="200" height="40" rx="20" fill="${p.b}"/>`,
    bag: `<rect x="170" y="170" width="300" height="230" rx="20" fill="${p.a}"/><path d="M240 170v-30a80 80 0 0 1 160 0v30" stroke="${p.ink}" stroke-width="16" fill="none"/>`,
    lamp: `<path d="M240 120h160l50 140H190z" fill="${p.a}"/><rect x="312" y="260" width="16" height="120" fill="${p.ink}"/><rect x="240" y="380" width="160" height="22" rx="11" fill="${p.b}"/>`,
    plant: `<path d="M260 280h120l-16 120h-88z" fill="${p.b}"/><ellipse cx="320" cy="200" rx="40" ry="90" fill="${p.a}"/><ellipse cx="260" cy="230" rx="30" ry="70" fill="${p.a}" transform="rotate(-30 260 230)"/><ellipse cx="380" cy="230" rx="30" ry="70" fill="${p.a}" transform="rotate(30 380 230)"/>`,
    chair: `<rect x="230" y="120" width="180" height="170" rx="18" fill="${p.a}"/><rect x="210" y="270" width="220" height="50" rx="14" fill="${p.b}"/><rect x="230" y="320" width="16" height="90" fill="${p.ink}"/><rect x="394" y="320" width="16" height="90" fill="${p.ink}"/>`,
    clock: `<circle cx="320" cy="250" r="140" fill="${p.a}"/><circle cx="320" cy="250" r="112" fill="${p.card}"/><path d="M320 250V170M320 250l56 40" stroke="${p.ink}" stroke-width="12" stroke-linecap="round"/>`,
  };
  return wrap(640, 480, title || `Illustration of a ${kind}`, `<rect width="640" height="480" fill="${p.bg}"/><ellipse cx="320" cy="420" rx="190" ry="20" fill="${p.ink}" opacity=".12"/>${shapes[kind] || shapes.mug}`);
}

export function patternArt(seed, p, title = "Geometric pattern") {
  const r = rng(seed);
  let body = `<rect width="640" height="400" fill="${p.bg}"/>`;
  for (let y = 0; y < 5; y += 1) for (let x = 0; x < 8; x += 1) {
    const c = [p.a, p.b, p.c, p.sun][Math.floor(r() * 4)];
    const kind = Math.floor(r() * 3);
    const cx = 40 + x * 80;
    const cy = 40 + y * 80;
    if (kind === 0) body += `<circle cx="${cx}" cy="${cy}" r="28" fill="${c}"/>`;
    else if (kind === 1) body += `<rect x="${cx - 26}" y="${cy - 26}" width="52" height="52" rx="10" fill="${c}"/>`;
    else body += `<polygon points="${cx},${cy - 30} ${cx + 30},${cy + 26} ${cx - 30},${cy + 26}" fill="${c}"/>`;
  }
  return wrap(640, 400, title, body);
}

export function bookArt(p, title = "Illustrated open book") {
  return wrap(640, 400, title, `<rect width="640" height="400" rx="24" fill="${p.bg}"/>
<path d="M80 90c80-30 160-30 240 10v240c-80-40-160-40-240-10z" fill="${p.card}"/>
<path d="M560 90c-80-30-160-30-240 10v240c80-40 160-40 240-10z" fill="${p.card}"/>
${[0, 1, 2, 3, 4].map((i) => `<rect x="120" y="${140 + i * 34}" width="${150 - (i % 2) * 40}" height="10" rx="5" fill="${p.c}"/><rect x="360" y="${140 + i * 34}" width="${150 - ((i + 1) % 2) * 40}" height="10" rx="5" fill="${p.c}"/>`).join("")}
<path d="M320 100v240" stroke="${p.a}" stroke-width="6"/>`);
}

export function stageArt(p, title = "Illustrated conference stage") {
  return wrap(840, 480, title, `<rect width="840" height="480" fill="${p.ink}"/>
<path d="M120 0 L300 380 M720 0 L540 380" stroke="${p.sun}" stroke-width="60" opacity=".18"/>
<rect x="160" y="300" width="520" height="80" fill="${p.a}"/>
<rect x="0" y="380" width="840" height="100" fill="${p.b}" opacity=".7"/>
<rect x="390" y="190" width="60" height="110" rx="8" fill="${p.card}"/>
<circle cx="420" cy="170" r="22" fill="${p.card}"/>
${Array.from({ length: 14 }, (_, i) => `<circle cx="${40 + i * 58}" cy="${440 + (i % 2) * 10}" r="20" fill="${p.c}" opacity=".85"/>`).join("")}`);
}

export function heartArt(p, title = "Hands holding a heart") {
  return wrap(640, 440, title, `<rect width="640" height="440" rx="28" fill="${p.bg}"/>
<path d="M320 330s-130-80-130-170a70 70 0 0 1 130-36 70 70 0 0 1 130 36c0 90-130 170-130 170z" fill="${p.a}"/>
<path d="M100 360c60-10 120 10 170 40h-170z" fill="${p.b}"/>
<path d="M540 360c-60-10-120 10-170 40h170z" fill="${p.b}"/>`);
}

export function rocketArt(p, title = "Illustrated rocket") {
  return wrap(480, 480, title, `<rect width="480" height="480" rx="40" fill="${p.ink}"/>
${Array.from({ length: 22 }, (_, i) => `<circle cx="${(i * 97) % 470 + 5}" cy="${(i * 53) % 470 + 5}" r="${1 + (i % 3)}" fill="#fff" opacity=".7"/>`).join("")}
<path d="M240 80c60 50 70 140 40 220h-80c-30-80-20-170 40-220z" fill="${p.card}"/>
<circle cx="240" cy="190" r="24" fill="${p.a}"/>
<path d="M200 300l-40 50 50-10zM280 300l40 50-50-10z" fill="${p.b}"/>
<path d="M215 300h50l-25 80z" fill="${p.sun}"/>`);
}

export function logoMark(letter, color, bg = "none") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="Logo">
<title>Logo</title>
<rect width="64" height="64" rx="16" fill="${bg === "none" ? color : bg}"/>
<text x="32" y="43" text-anchor="middle" font-family="system-ui, sans-serif" font-size="32" font-weight="700" fill="${bg === "none" ? "#fff" : color}">${letter}</text>
</svg>
`;
}

export function storeBadge(label, p) {
  return wrap(200, 60, `${label} download badge placeholder`, `<rect width="200" height="60" rx="12" fill="${p.ink}"/>
<rect x="14" y="14" width="32" height="32" rx="8" fill="${p.a}"/>
<text x="60" y="27" font-family="system-ui, sans-serif" font-size="11" fill="#fff" opacity=".8">Get it on</text>
<text x="60" y="45" font-family="system-ui, sans-serif" font-size="17" font-weight="700" fill="#fff">${label}</text>`);
}
