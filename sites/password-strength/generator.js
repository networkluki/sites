// Random password and passphrase generator. Uses crypto.getRandomValues with
// rejection sampling, so every character or word is equally likely (no
// modulo bias). Never uses Math.random. Pure module: the random source is a
// parameter so tests can control it.

export const CHARACTER_SETS = Object.freeze({
  lowercase: "abcdefghijklmnopqrstuvwxyz",
  uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  // ASCII punctuation without quotes, backtick and backslash, which some
  // systems handle badly.
  symbols: "!#$%&()*+,-./:;<=>?@[]^_{|}~",
});

export const PASSWORD_LIMITS = Object.freeze({ minLength: 8, maxLength: 128 });
export const PASSPHRASE_LIMITS = Object.freeze({ minWords: 4, maxWords: 12 });
export const SEPARATORS = Object.freeze({ hyphen: "-", space: " ", period: ".", underscore: "_" });

const TWO_POW_32 = 2 ** 32;
const MAX_ATTEMPTS = 1000;

// Uniform integer in [0, n). Values at or above the largest multiple of n
// that fits in 32 bits are rejected and drawn again.
export function randomBelow(n, random = globalThis.crypto) {
  if (!Number.isSafeInteger(n) || n < 1 || n > TWO_POW_32) throw new RangeError("n must be an integer from 1 to 2^32");
  if (!random || typeof random.getRandomValues !== "function") throw new Error("A cryptographic random source is required.");
  const limit = Math.floor(TWO_POW_32 / n) * n;
  const buffer = new Uint32Array(1);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    random.getRandomValues(buffer);
    if (buffer[0] < limit) return buffer[0] % n;
  }
  throw new Error("The random source keeps returning out-of-range values.");
}

function selectedSets(options) {
  return Object.keys(CHARACTER_SETS).filter((name) => options[name]);
}

export function validatePasswordOptions(options) {
  const { length } = options;
  if (!Number.isInteger(length) || length < PASSWORD_LIMITS.minLength || length > PASSWORD_LIMITS.maxLength) {
    return `Length must be a whole number from ${PASSWORD_LIMITS.minLength} to ${PASSWORD_LIMITS.maxLength}.`;
  }
  if (selectedSets(options).length === 0) return "Choose at least one kind of character.";
  return null;
}

// Every selected class appears at least once. Drawing uniformly from the
// union and retrying when a class is missing keeps every acceptable password
// equally likely.
export function generatePassword(options, random = globalThis.crypto) {
  const error = validatePasswordOptions(options);
  if (error) throw new RangeError(error);
  const sets = selectedSets(options).map((name) => CHARACTER_SETS[name]);
  const pool = sets.join("");
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    let password = "";
    for (let i = 0; i < options.length; i += 1) password += pool[randomBelow(pool.length, random)];
    if (sets.every((set) => Array.from(password).some((ch) => set.includes(ch)))) return password;
  }
  throw new Error("Could not generate a password with every selected kind of character.");
}

// Exact number of possible passwords (inclusion-exclusion over the classes
// that must appear), returned as bits of entropy.
export function passwordEntropyBits(options) {
  const sizes = selectedSets(options).map((name) => CHARACTER_SETS[name].length);
  const total = sizes.reduce((a, b) => a + b, 0);
  let count = 0n;
  const subsets = 1 << sizes.length;
  for (let mask = 0; mask < subsets; mask += 1) {
    let excluded = 0;
    let bits = 0;
    for (let k = 0; k < sizes.length; k += 1) {
      if (mask & (1 << k)) {
        excluded += sizes[k];
        bits += 1;
      }
    }
    const term = BigInt(total - excluded) ** BigInt(options.length);
    count += bits % 2 === 0 ? term : -term;
  }
  return log2BigInt(count);
}

function log2BigInt(value) {
  if (value <= 0n) return 0;
  const digits = value.toString(2).length;
  const shift = Math.max(0, digits - 53);
  return shift + Math.log2(Number(value >> BigInt(shift)));
}

export function validatePassphraseOptions(options, wordList) {
  const { words, separator } = options;
  if (!Array.isArray(wordList) || wordList.length < 2) return "The word list is not available.";
  if (!Number.isInteger(words) || words < PASSPHRASE_LIMITS.minWords || words > PASSPHRASE_LIMITS.maxWords) {
    return `Number of words must be a whole number from ${PASSPHRASE_LIMITS.minWords} to ${PASSPHRASE_LIMITS.maxWords}.`;
  }
  if (!Object.hasOwn(SEPARATORS, separator)) return "Choose a separator.";
  return null;
}

export function generatePassphrase(options, wordList, random = globalThis.crypto) {
  const error = validatePassphraseOptions(options, wordList);
  if (error) throw new RangeError(error);
  const chosen = [];
  for (let i = 0; i < options.words; i += 1) {
    const word = wordList[randomBelow(wordList.length, random)];
    chosen.push(options.capitalize ? word.charAt(0).toUpperCase() + word.slice(1) : word);
  }
  return chosen.join(SEPARATORS[options.separator]);
}

// Capitalising every word is deterministic, so it adds no entropy.
export function passphraseEntropyBits(options, wordList) {
  return options.words * Math.log2(wordList.length);
}
