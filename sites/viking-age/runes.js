// The transliterator. It goes from sounds to runes (spell) and from runes to possible sounds (hear).
// Pure and linear in the length of the text: possible spellings are followed letter by letter, never
// listed all at once. The order of the options follows how often carvers used them in the word pairs
// of the Scandinavian Runic-text Database (see spelling.js and tests/verify-facts.py).
//
// Transliteration letters, as runologists write them: f u þ o r k h n i a s t b m l R, and e g y for
// the dotted runes that came into use from about the end of the 10th century.
export const MAX_TEXT = 60;

/** The sixteen runes of the younger futhark, in their order. sounds: what one rune can stand for. */
export const YOUNGER = Object.freeze([
  { id: "f", name: "fé", long: "ᚠ", short: "ᚠ", sounds: ["f", "v"] },
  { id: "u", name: "úrr", long: "ᚢ", short: "ᚢ", sounds: ["u", "o", "y", "ø", "v"] },
  { id: "þ", name: "þurs", long: "ᚦ", short: "ᚦ", sounds: ["þ", "ð"] },
  { id: "o", name: "áss", long: "ᚬ", short: "ᚭ", sounds: ["ã", "o"] },
  { id: "r", name: "reið", long: "ᚱ", short: "ᚱ", sounds: ["r"] },
  { id: "k", name: "kaun", long: "ᚴ", short: "ᚴ", sounds: ["k", "g", "nk", "ng"] },
  { id: "h", name: "hagall", long: "ᚼ", short: "ᚽ", sounds: ["h", "gh"] },
  { id: "n", name: "nauð", long: "ᚾ", short: "ᚿ", sounds: ["n"] },
  { id: "i", name: "íss", long: "ᛁ", short: "ᛁ", sounds: ["i", "e", "æ", "j", "æi"] },
  { id: "a", name: "ár", long: "ᛅ", short: "ᛆ", sounds: ["a", "æ", "e"] },
  { id: "s", name: "sól", long: "ᛋ", short: "ᛌ", sounds: ["s"] },
  { id: "t", name: "Týr", long: "ᛏ", short: "ᛐ", sounds: ["t", "d", "nt", "nd"] },
  { id: "b", name: "bjarkan", long: "ᛒ", short: "ᛓ", sounds: ["b", "p", "mb", "mp"] },
  { id: "m", name: "maðr", long: "ᛘ", short: "ᛙ", sounds: ["m"] },
  { id: "l", name: "lǫgr", long: "ᛚ", short: "ᛚ", sounds: ["l"] },
  { id: "R", name: "ýr", long: "ᛦ", short: "ᛧ", sounds: ["R", "r"] },
]);
export const RUNE_IDS = Object.freeze(YOUNGER.map((r) => r.id));
/** Dotted runes: a younger rune with a point. */
export const DOTTED = Object.freeze({ e: { of: "i", char: "ᛂ", sounds: ["e", "æ"] }, g: { of: "k", char: "ᚵ", sounds: ["g", "gh"] }, y: { of: "u", char: "ᚤ", sounds: ["y", "ø"] } });
/** The twenty-four runes of the elder futhark, with the letters of the usual transliteration. */
export const ELDER = Object.freeze([
  ["f", "ᚠ"], ["u", "ᚢ"], ["þ", "ᚦ"], ["a", "ᚨ"], ["r", "ᚱ"], ["k", "ᚲ"], ["g", "ᚷ"], ["w", "ᚹ"],
  ["h", "ᚺ"], ["n", "ᚾ"], ["i", "ᛁ"], ["j", "ᛃ"], ["ï", "ᛇ"], ["p", "ᛈ"], ["z", "ᛉ"], ["s", "ᛊ"],
  ["t", "ᛏ"], ["b", "ᛒ"], ["e", "ᛖ"], ["m", "ᛗ"], ["l", "ᛚ"], ["ŋ", "ᛜ"], ["d", "ᛞ"], ["o", "ᛟ"],
].map(([id, char]) => ({ id, char })));

// Sounds (as in normalised Old Scandinavian) to runes. Each option: [transliteration, reason].
// The first option is the most common one. "" means that the sound was often left out.
const T = {
  æi: [["ai", "diph"], ["i", "diph"], ["ei", "dot"], ["e", "dot"], ["a", "diph"]],
  au: [["au", "diph"], ["u", "diph"], ["o", "late"], ["a", "diph"]],
  øy: [["au", "diph"], ["u", "diph"], ["au", "diph"], ["y", "dot"], ["o", "late"], ["ui", "diph"], ["ay", "dot"], ["i", "diph"]],
  ia: [["ia", "one"], ["a", "one"], ["i", "one"], ["ea", "dot"]],
  iæ: [["ia", "vowel"], ["i", "vowel"], ["e", "dot"], ["a", "vowel"]],
  io: [["iu", "vowel"], ["ia", "vowel"], ["io", "late"], ["u", "vowel"], ["iau", "vowel"], ["yu", "dot"], ["y", "dot"], ["i", "vowel"]],
  iu: [["iu", "one"], ["u", "vowel"], ["y", "dot"], ["i", "vowel"]],
  an: [["an", "one"], ["on", "nasal"], ["a", "nasalgone"], ["o", "nasalgone"], ["n", "gone"]],
  am: [["am", "one"], ["om", "nasal"]],
  æn: [["in", "vowel"], ["an", "vowel"], ["en", "dot"], ["on", "nasal"], ["i", "nasalgone"], ["a", "nasalgone"], ["e", "nasalgone"]],
  a: [["a", "one"], ["o", "nasal"], ["i", "vowel"]],
  æ: [["i", "vowel"], ["a", "vowel"], ["e", "dot"], ["ia", "vowel"], ["u", "vowel"]],
  e: [["i", "vowel"], ["e", "dot"], ["ai", "diph"], ["a", "vowel"]],
  i: [["i", "one"], ["e", "dot"]],
  o: [["u", "vowel"], ["o", "late"], ["a", "vowel"], ["au", "vowel"], ["y", "dot"]],
  u: [["u", "one"], ["o", "late"], ["y", "dot"]],
  y: [["u", "vowel"], ["y", "dot"], ["i", "vowel"], ["o", "late"]],
  ø: [["u", "vowel"], ["au", "vowel"], ["o", "late"], ["y", "dot"], ["i", "vowel"], ["a", "vowel"]],
  gh: [["k", "voice"], ["h", "late"], ["g", "dot"]],
  ng: [["k", "nasalgone"], ["nk", "voice"], ["g", "nasalgone"], ["ng", "dot"]],
  nk: [["k", "nasalgone"], ["nk", "one"]],
  nd: [["nt", "voice"], ["t", "nasalgone"], ["n", "gone"], ["nd", "dot"]],
  nt: [["nt", "one"], ["t", "nasalgone"]],
  mb: [["b", "nasalgone"], ["mb", "one"], ["m", "gone"]],
  mp: [["b", "nasalgone"], ["mb", "voice"]],
  hv: [["hu", "one"], ["u", "gone"]],
  h: [["h", "one"], ["", "gone"]],
  v: [["u", "voice"], ["", "gone"], ["f", "voice"]],
  g: [["k", "voice"], ["g", "dot"], ["", "gone"], ["h", "late"]],
  k: [["k", "one"], ["g", "dot"]],
  d: [["t", "voice"], ["d", "dot"], ["þ", "voice"]],
  t: [["t", "one"], ["þ", "voice"], ["d", "dot"]],
  p: [["b", "voice"], ["p", "dot"]],
  b: [["b", "one"]],
  f: [["f", "one"], ["b", "voice"]],
  þ: [["þ", "one"], ["t", "voice"]],
  ð: [["þ", "one"], ["t", "voice"], ["", "gone"]],
  s: [["s", "one"]],
  z: [["s", "one"], ["ts", "one"]],
  x: [["ks", "two"], ["hs", "two"]],
  m: [["m", "one"], ["n", "one"]],
  n: [["n", "one"], ["", "gone"]],
  l: [["l", "one"]],
  r: [["r", "one"], ["R", "end"]],
  R: [["R", "end"], ["r", "end"]],
};
const KEYS = Object.keys(T).sort((a, b) => b.length - a.length);
const VOWELS = "aæeiouyø";

// Letters of today to the sounds above. Only what one letter can tell: nobody can hear a modern name
// the way a carver in the 11th century would have.
const LETTER = {
  á: "a", à: "a", â: "a", ã: "a", é: "e", è: "e", ê: "e", ë: "e", í: "i", ì: "i", î: "i", ï: "i", ó: "o", ò: "o", ô: "o", õ: "o",
  ú: "u", ù: "u", û: "u", ü: "y", ý: "y", ÿ: "y", å: "a", ä: "æ", ö: "ø", œ: "ø", ǫ: "o", ñ: "n", ç: "s", ß: "s", š: "s", ž: "s",
  c: "k", q: "k", w: "v", j: "i", ł: "l", đ: "d", ć: "k", č: "k", ń: "n", ś: "s", ź: "s", ż: "s", ř: "r", ě: "e", ů: "u", ą: "a", ę: "e",
};
const PAIRS = [["th", "þ"], ["ck", "k"], ["ph", "f"], ["ch", "k"], ["sch", "s"], ["ei", "æi"], ["ai", "æi"], ["ej", "æi"], ["aj", "æi"], ["ey", "øy"], ["öj", "øy"], ["øj", "øy"], ["öy", "øy"], ["äi", "æi"], ["jä", "iæ"], ["ja", "ia"], ["jo", "io"], ["jö", "io"], ["jø", "io"], ["ju", "iu"], ["qu", "kv"]].sort((a, b) => b[0].length - a[0].length);

/**
 * A word in today's letters to sounds: { sounds, notes }. notes: { from, to } for every letter that
 * was replaced. final: an r that ends a word of more than one syllable is written R (the old ending).
 */
export function toSounds(word) {
  const text = String(word).normalize("NFC").toLowerCase();
  let sounds = "";
  const notes = [];
  for (let i = 0; i < text.length; ) {
    const pair = PAIRS.find(([p]) => text.startsWith(p, i));
    const from = pair ? pair[0] : text[i];
    let to = pair ? pair[1] : (LETTER[from] ?? from);
    if (from === "c" && "eiyäö".includes(text[i + 1] ?? "-")) to = "s";
    if (from !== to && !notes.some((n) => n.from === from && n.to === to)) notes.push({ from, to });
    sounds += to;
    i += from.length;
  }
  return { sounds, notes };
}

/** Splits sounds into units and gives the options of each: [{ text, options: [{ runes, why }] }]. */
export function units(sounds) {
  const out = [];
  for (let i = 0; i < sounds.length; ) {
    const key = KEYS.find((k) => sounds.startsWith(k, i));
    if (!key) {
      i += 1; // not a sound we know: left out (clean() has already said so)
      continue;
    }
    let text = key;
    const before = sounds[i - 1];
    i += key.length;
    // A double consonant is written once.
    const last = key[key.length - 1];
    if (!VOWELS.includes(last)) while (sounds[i] === last) (text += last), (i += 1);
    const seen = new Set();
    const options = T[key].filter(([r]) => !seen.has(r) && seen.add(r)).map(([runes, why]) => ({ runes, why }));
    // "a" is written with ᚬ only next to n or m; the table for "an" and "am" has that already.
    out.push({ text, options: key === "a" ? options.filter((o) => o.runes !== "o" || near(sounds, i)) : lateV(key, options, before), doubled: text.length > key.length });
  }
  return out;
}
// Between vowels and at the end of a word today's v is often an old f, and ᚠ was used for it.
const lateV = (key, options, before) => (key === "v" && before && VOWELS.includes(before) ? [{ runes: "f", why: "fv" }, ...options.filter((o) => o.runes !== "f")] : options);
const near = (sounds, i) => /[nmsh]/.test(sounds[i] ?? "") || /[nm]/.test(sounds[i - 2] ?? "") || sounds.length === 1;

/** The most common way to write it, by the order of the options. */
export const firstGuess = (list) => squeeze(list.map((u) => u.options[0].runes).join(""));
/** Two equal runes in a row were written once. */
export const squeeze = (runes) => runes.replace(/([^aiuo])\1+/g, "$1");
/** How many different spellings the options give; stops counting at a million. */
export const ways = (list) => Math.min(1e6, list.reduce((n, u) => Math.min(1e6, n * u.options.length), 1));

/** True when the options can give exactly this transliteration. Linear: it follows sets of places. */
export function canSpell(list, runes) {
  const target = squeeze(runes);
  let places = new Set([0]);
  for (const unit of list) {
    const next = new Set();
    for (const place of places) {
      for (const { runes: r } of unit.options) {
        if (target.startsWith(r, place)) next.add(place + r.length);
        // A rune that ends one unit and starts the next is written once.
        if (r && place > 0 && r[0] === target[place - 1] && !"aiuo".includes(r[0]) && target.startsWith(r.slice(1), place)) next.add(place + r.length - 1);
      }
    }
    places = next;
    if (!places.size) return false;
  }
  return places.has(target.length);
}

/** Do the rules allow this spelling of a word in regular spelling (names with a capital letter)? */
export function spellable(normal, runes) {
  const sounds = [...normal].map((c, i) => (c === "R" && i > 0 ? "R" : c.toLowerCase())).join("");
  return canSpell(units(sounds), runes.replace(/[^a-zþR]/g, ""));
}

/** Text from the reader, cleaned: { words, dropped }. Only letters that can be handled are kept. */
export function clean(text) {
  const raw = String(text ?? "").normalize("NFC").slice(0, MAX_TEXT);
  const words = [];
  const dropped = [];
  for (const part of raw.split(/[\s·:.,;!?×'"’()+/|–-]+/)) {
    let word = "";
    for (const ch of part) {
      if (/[a-zåäöæøþðáàâãéèêëíìîïóòôõúùûüýÿœǫñçßšžłđćčńśźżřěůąę]/i.test(ch) && ch.length === 1) word += ch;
      else if (!dropped.includes(ch)) dropped.push(ch);
    }
    if (word) words.push(word);
  }
  return { words, dropped };
}

/** The whole way from a word of today to runes. */
export function spell(word) {
  const { sounds, notes } = toSounds(word);
  // An r at the end of a longer word is usually the old ending, written with ᛦ.
  const syllables = (sounds.match(/[aæeiouyø]+/g) ?? []).length;
  const ending = /[^r]r$/.test(sounds) && (syllables > 1 || /[^aæeiouyør]r$/.test(sounds));
  const final = ending ? `${sounds.slice(0, -1)}R` : sounds;
  const list = units(final);
  return { word, sounds: final, notes, ending, units: list, guess: firstGuess(list), ways: ways(list) };
}

/** Transliteration letters or rune characters to rune ids; what is neither is dropped. */
const BY_CHAR = new Map();
for (const r of YOUNGER) for (const c of [r.long, r.short]) BY_CHAR.set(c, r.id);
for (const [id, d] of Object.entries(DOTTED)) BY_CHAR.set(d.char, id);
for (const [c, id] of [["ᛅ", "a"], ["ᛆ", "a"], ["᛬", " "], ["᛫", " "], ["ᚮ", "o"], ["ᚯ", "o"], ["ᛍ", "s"], ["ᛑ", "t"], ["ᛔ", "b"]]) BY_CHAR.set(c, id);
const SAME = { d: "t", p: "b", v: "u", w: "u", j: "i", ð: "þ", c: "k", å: "o", ä: "a", æ: "a", ö: "u", ø: "u" };
export function parseRunes(text) {
  const out = [];
  const changed = [];
  for (const ch of String(text ?? "").normalize("NFC").slice(0, MAX_TEXT)) {
    let id = BY_CHAR.get(ch) ?? (/[\s:·×'+]/.test(ch) ? " " : ch === "R" ? "R" : ch.toLowerCase());
    if (SAME[id]) {
      if (!changed.some((c) => c.from === ch)) changed.push({ from: ch, to: SAME[id] });
      id = SAME[id];
    }
    if (id === " " ? out.length && out[out.length - 1] !== " " : RUNE_IDS.includes(id) || Object.hasOwn(DOTTED, id)) out.push(id);
  }
  while (out[out.length - 1] === " ") out.pop();
  return { runes: out.join(""), changed };
}
export const soundsOf = (id) => (Object.hasOwn(DOTTED, id) ? DOTTED[id].sounds : YOUNGER.find((r) => r.id === id).sounds);
/** What one word in runes can stand for: { runes, parts: [{ id, sounds }], ways }. */
export function hear(runes) {
  const parts = [...runes].map((id) => ({ id, sounds: soundsOf(id) }));
  return { runes, parts, ways: Math.min(1e6, parts.reduce((n, p) => Math.min(1e6, n * p.sounds.length), 1)) };
}
/** Words of the list (see lexicon.js) that could have been written like this. */
export const matches = (runes, lexicon) => lexicon.filter((entry) => canSpell(entry.units, runes));

/** Rune characters for a transliteration. style: "long" or "short". */
export function toChars(translit, style = "long") {
  return [...translit].map((id) => (id === " " ? "᛫" : Object.hasOwn(DOTTED, id) ? DOTTED[id].char : (YOUNGER.find((r) => r.id === id)?.[style === "short" ? "short" : "long"] ?? ""))).join("");
}
