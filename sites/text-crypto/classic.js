// Classic ciphers for learning: Caesar, ROT13 and Vigenère.
// They are broken and offer no protection. Only the 26 basic Latin letters
// are changed (case is kept); everything else passes through unchanged.

const A_UPPER = 65;
const A_LOWER = 97;

function shiftChar(code, shift) {
  if (code >= A_UPPER && code < A_UPPER + 26) return String.fromCharCode(((code - A_UPPER + shift) % 26) + A_UPPER);
  if (code >= A_LOWER && code < A_LOWER + 26) return String.fromCharCode(((code - A_LOWER + shift) % 26) + A_LOWER);
  return null;
}

function isLetterCode(code) {
  return (code >= A_UPPER && code < A_UPPER + 26) || (code >= A_LOWER && code < A_LOWER + 26);
}

function mod26(n) {
  return ((n % 26) + 26) % 26;
}

export function parseShift(value) {
  const text = String(value).trim();
  if (!/^-?[0-9]{1,3}$/.test(text)) return { ok: false, error: "The shift must be a whole number from 1 to 25." };
  const shift = Number(text);
  if (shift < 1 || shift > 25) return { ok: false, error: "The shift must be a whole number from 1 to 25." };
  return { ok: true, shift };
}

export function caesar(text, shift, direction = "encrypt") {
  if (!Number.isInteger(shift)) throw new RangeError("shift must be an integer");
  const s = mod26(direction === "decrypt" ? -shift : shift);
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const shifted = shiftChar(text.charCodeAt(i), s);
    out += shifted ?? text[i];
  }
  return out;
}

// ROT13 is Caesar with shift 13; applying it twice gives back the input.
export function rot13(text) {
  return caesar(text, 13);
}

// Key: letters A-Z (any case); spaces are ignored. A=0 (no shift) ... Z=25.
export function parseVigenereKey(key) {
  const compact = String(key).replace(/\s+/g, "");
  if (!compact) return { ok: false, error: "Enter a key made of letters A to Z." };
  if (compact.length > 200) return { ok: false, error: "The key is longer than 200 letters." };
  if (!/^[A-Za-z]+$/.test(compact)) return { ok: false, error: "The key may only contain the letters A to Z." };
  return { ok: true, shifts: Array.from(compact.toUpperCase(), (ch) => ch.charCodeAt(0) - A_UPPER) };
}

// The key position advances only on letters, as in the usual textbook form.
export function vigenere(text, key, direction = "encrypt") {
  const parsed = parseVigenereKey(key);
  if (!parsed.ok) throw new RangeError(parsed.error);
  const { shifts } = parsed;
  let k = 0;
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (!isLetterCode(code)) {
      out += text[i];
      continue;
    }
    const s = mod26(direction === "decrypt" ? -shifts[k % shifts.length] : shifts[k % shifts.length]);
    out += shiftChar(code, s);
    k += 1;
  }
  return out;
}
