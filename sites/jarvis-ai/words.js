// Reading what a person wrote: tidy text, numbers, lengths of time, dates and sums. No guessing here.
const NUMBERS = {
  sv: { en: 1, ett: 1, två: 2, tre: 3, fyra: 4, fem: 5, sex: 6, sju: 7, åtta: 8, nio: 9, tio: 10, elva: 11, tolv: 12, femton: 15, tjugo: 20, trettio: 30, fyrtio: 40, femtio: 50, hundra: 100 },
  en: { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50 },
};
const words = (list) => new RegExp(`(?<!\\p{L})(${Object.keys(list).join("|")})(?!\\p{L})`, "gu");
export const digits = (text, lang) => text.replace(words(NUMBERS[lang]), (w) => NUMBERS[lang][w]);

/** Lower case, single spaces, and without the name, politeness and closing punctuation. */
export function tidy(raw) {
  const text = raw.normalize("NFC").toLowerCase().replace(/[’´`]/g, "'").replace(/\s+/g, " ").trim().replace(/[\s.!?,]+$/u, "");
  const rest = text
    .replace(/^(?:(?:hej|hey|hallå|okej|ok|hi|hello)[ ,]+)?jarvis(?:[ ,:]+|$)/u, "")
    .replace(/^(?:snälla|please|kan du|skulle du kunna|jag vill att du|can you|could you|would you)[ ,]+/u, "")
    .replace(/[ ,]+(?:snälla|tack|please|jarvis)$/u, "");
  return rest || (text.includes("jarvis") ? "jarvis" : "");
}

/** The same words with the capitals that the person used. */
export function asWritten(text, raw = "") {
  const at = raw.toLowerCase().indexOf(text);
  return at < 0 ? text : raw.slice(at, at + text.length);
}

/** The length of time in a text, in seconds, or null. */
export function duration(raw, lang) {
  let text = raw.toLowerCase();
  const swap = lang === "sv"
    ? [["(?:en|1) och en halv timme", "90 min"], ["(?:en )?halvtimme|(?:en )?halv timme", "30 min"], ["tre kvart", "45 min"], ["(?:en )?kvart", "15 min"]]
    : [["(?:an|one) hour and a half|one and a half hours", "90 min"], ["half an hour|a half hour", "30 min"], ["(?:a )?quarter of an hour", "15 min"]];
  for (const [from, to] of swap) text = text.replace(new RegExp(`(?<!\\p{L})(?:${from})(?!\\p{L})`, "gu"), to);
  let sum = 0;
  let found = false;
  for (const [, n, unit] of digits(text, lang).matchAll(/(\d+(?:[.,]\d+)?)\s*(tim(?:me|mar)?|h(?:ours?)?|min(?:ut(?:er)?|utes?)?|m|sek(?:und(?:er)?)?|sec(?:onds?)?|s)(?!\p{L})/gu)) {
    sum += Number(n.replace(",", ".")) * (/^[th]/.test(unit) ? 3600 : unit[0] === "m" ? 60 : 1);
    found = true;
  }
  return found ? Math.round(sum) : null;
}

const MONTHS = { sv: ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"], en: ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"] };
const midsummer = (y) => { // the Friday between 19 and 25 June
  const day = new Date(Date.UTC(y, 5, 19)).getUTCDay();
  return [6, 19 + ((5 - day + 7) % 7)];
};
const DAYS = {
  sv: { julafton: [12, 24], juldagen: [12, 25], jul: [12, 24], nyårsafton: [12, 31], nyår: [12, 31], midsommarafton: midsummer, midsommar: midsummer, halloween: [10, 31], lucia: [12, 13], nationaldagen: [6, 6], valborg: [4, 30], "alla hjärtans dag": [2, 14] },
  en: { "christmas eve": [12, 24], "christmas day": [12, 25], christmas: [12, 25], "new year's eve": [12, 31], "new years eve": [12, 31], "new year": [1, 1], midsummer, halloween: [10, 31], "valentine's day": [2, 14] },
};
const dayNumber = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;
const real = (y, m, d) => {
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCMonth() === m - 1 && x.getUTCDate() === d;
};
/** Days from today to a named day or a date: { days, y, m, d }, or null. Without a year the next one is meant. */
export function daysUntil(raw, lang, now) {
  const today = dayNumber(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const text = raw.trim();
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const [y, m, d] = iso.slice(1).map(Number);
    return real(y, m, d) ? { days: dayNumber(y, m, d) - today, y, m, d } : null;
  }
  let day = DAYS[lang][text];
  if (!day) {
    const m = text.match(/^(?:den )?(\d{1,2})(?::?[ae]|st|nd|rd|th)? (?:of )?(\p{L}+)$/u) ?? text.match(/^(\p{L}+) (\d{1,2})(?:st|nd|rd|th)?$/u)?.map((x, i, a) => a[[0, 2, 1][i]]);
    const month = m ? MONTHS[lang].indexOf(m[2]) + 1 : 0;
    if (!month) return null;
    day = [month, Number(m[1])];
  }
  for (let y = now.getFullYear(); y < now.getFullYear() + 9; y += 1) {
    const [m, d] = typeof day === "function" ? day(y) : day;
    if (real(y, m, d) && dayNumber(y, m, d) >= today) return { days: dayNumber(y, m, d) - today, y, m, d };
  }
  return null;
}
/** The week number that Sweden uses (ISO 8601). */
export function week(now) {
  const day = dayNumber(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const thursday = day + 3 - ((new Date(day * 864e5).getUTCDay() + 6) % 7);
  return Math.floor((thursday - dayNumber(new Date(thursday * 864e5).getUTCFullYear(), 1, 1)) / 7) + 1;
}

/** How alike two texts are, from 0 to 1: the share of three-letter pieces that they have in common. */
export function alike(a, b) {
  const pieces = (x) => {
    const s = `  ${x} `;
    return new Set(Array.from({ length: s.length - 2 }, (_, i) => s.slice(i, i + 3)));
  };
  const [p, q] = [pieces(a), pieces(b)];
  const both = [...p].filter((x) => q.has(x)).length;
  return (2 * both) / (p.size + q.size);
}
