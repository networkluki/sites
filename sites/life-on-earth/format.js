// Numbers and ages as text in Swedish and English. Pure.
const formats = new Map();
export function num(value, lang, decimals = 0, least = 0) {
  const key = `${lang}${decimals}${least}`;
  if (!formats.has(key)) formats.set(key, new Intl.NumberFormat(lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: decimals, minimumFractionDigits: Math.min(least, decimals) }));
  return formats.get(key).format(value);
}
/** Rounded to a number of significant digits. */
export const significant = (value, digits) => (value === 0 ? 0 : Number(value.toPrecision(digits)));

const WORDS = {
  sv: { billion: ["miljard år", "miljarder år"], million: ["miljon år", "miljoner år"], year: ["år", "år"], today: "i dag", ago: (t) => `för ${t} sedan`, short: { billion: "md", million: "milj.", year: "år" } },
  en: { billion: ["billion years", "billion years"], million: ["million years", "million years"], year: ["year", "years"], today: "today", ago: (t) => `${t} ago`, short: { billion: "bn", million: "M", year: "yr" } },
};

function split(ma, exact) {
  if (ma >= 1000) return { value: ma / 1000, decimals: exact ? 3 : 2, unit: "billion" };
  if (ma >= 1) return { value: ma, decimals: exact ? 3 : ma >= 100 ? 0 : ma >= 10 ? 1 : 2, unit: "million" };
  return { value: exact ? Math.round(ma * 1e6) : significant(Math.round(ma * 1e6), 3), decimals: 0, unit: "year" };
}
/** "66 million years". With `exact`, up to three decimals. */
export function age(ma, lang, exact = false) {
  const { value, decimals, unit } = split(ma, exact);
  const text = num(value, lang, decimals);
  return `${text} ${WORDS[lang][unit][text === "1" ? 0 : 1]}`;
}
/** "66 million years ago", or "today". */
export const ago = (ma, lang, exact = false) => (ma === 0 ? WORDS[lang].today : WORDS[lang].ago(age(ma, lang, exact)));
/** "571–541 million years": older first, as on the timeline. */
export function ageRange(older, younger, lang) {
  if (older === younger) return age(older, lang, true);
  const a = split(older, true);
  const b = split(younger, true);
  if (younger === 0) return `${age(older, lang, true)} – ${WORDS[lang].today}`;
  if (a.unit === b.unit) return `${num(a.value, lang, a.decimals)}–${age(younger, lang, true)}`;
  return `${age(older, lang, true)} – ${age(younger, lang, true)}`;
}
/** A stretch of time in words: "252–201 million years ago", "66 million years ago to today". */
export function span(from, to, lang) {
  const [a, b] = [significant(from, 4), significant(to, 4)];
  if (to === 0) return lang === "sv" ? `${age(a, lang, true)} sedan till i dag` : `${age(a, lang, true)} ago to today`;
  return `${ageRange(a, b, lang)} ${lang === "sv" ? "sedan" : "ago"}`;
}
/** A short label for the axis: "500 M", "10,000 yr". */
export function tick(ma, lang) {
  const words = WORDS[lang].short;
  if (ma === 0) return lang === "sv" ? "nu" : "now";
  if (ma >= 1) return `${num(ma, lang, 3)} ${words.million}`;
  return `${num(Math.round(ma * 1e6), lang)} ${words.year}`;
}

const pad = (n) => String(n).padStart(2, "0");
export const clock = ({ h, m, s }) => `${pad(h)}:${pad(m)}:${pad(s)}`;

/** Seconds as "6 h 24 min", "20 min 56 s" or "0.23 s". */
export function duration(seconds, lang) {
  if (seconds < 60) return `${num(seconds, lang, seconds < 1 ? 3 : seconds < 10 ? 1 : 0)} s`;
  const whole = Math.round(seconds);
  if (whole < 3600) return `${Math.floor(whole / 60)} min ${whole % 60} s`;
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
/** Metres as "52.5 m", "7.3 cm" or "0.05 mm". */
export function length(metres, lang) {
  if (metres >= 1) return `${num(metres, lang, metres >= 10 ? 1 : 2)} m`;
  if (metres >= 0.01) return `${num(metres * 100, lang, 1)} cm`;
  return `${num(metres * 1000, lang, metres >= 0.001 ? 1 : 3)} mm`;
}
export function mass(kilos, lang) {
  if (kilos >= 1000) return `${num(kilos / 1000, lang, 1)} ${lang === "sv" ? "ton" : "tonnes"}`;
  return `${num(kilos, lang, kilos < 10 ? 1 : 0)} kg`;
}
/** A range [low, high] with one formatter; the same number twice is written once. */
export function range([low, high], write, lang) {
  if (low === null) return `${lang === "sv" ? "upp till" : "up to"} ${write(high, lang)}`;
  if (high === null) return `${lang === "sv" ? "mer än" : "more than"} ${write(low, lang)}`;
  const [a, b] = [write(low, lang), write(high, lang)];
  if (a === b) return a;
  if (!a.includes(" ")) return `${a}–${b}`; // plain numbers (thousands are set apart with another kind of space)
  const unit = a.slice(a.lastIndexOf(" "));
  return b.endsWith(unit) ? `${a.slice(0, -unit.length)}–${b}` : `${a} – ${b}`;
}
