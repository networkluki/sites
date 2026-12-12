// Pure helpers for the encrypted-message text format. No DOM and no crypto,
// so everything here can be unit-tested in Node.
//
// Format (version 1), five fields separated by ".":
//
//   v1.<iterations>.<salt>.<iv>.<ciphertext>
//
//   v1          format version
//   iterations  PBKDF2-HMAC-SHA-256 iteration count, decimal, no leading zeros
//   salt        16 random bytes, base64url without padding (22 characters)
//   iv          12 random bytes (the AES-GCM nonce), base64url (16 characters)
//   ciphertext  AES-256-GCM output: the encrypted UTF-8 text followed by the
//               16-byte authentication tag, base64url
//
// The header "v1.<iterations>.<salt>.<iv>" is passed to AES-GCM as additional
// authenticated data, so changing any field makes decryption fail.

export const FORMAT_VERSION = "v1";
export const SALT_BYTES = 16;
export const IV_BYTES = 12;
export const TAG_BYTES = 16;
export const KEY_BITS = 256;

// OWASP Password Storage Cheat Sheet: "PBKDF2-HMAC-SHA256: 600,000 iterations".
export const DEFAULT_ITERATIONS = 600_000;
// Accepted when decrypting. The upper bound stops a crafted message from
// making the browser derive a key for minutes.
export const MIN_ITERATIONS = 100_000;
export const MAX_ITERATIONS = 5_000_000;

export const MAX_PLAINTEXT_BYTES = 1_000_000;
export const MAX_PASSPHRASE_LENGTH = 1024;
const MAX_CIPHERTEXT_BYTES = MAX_PLAINTEXT_BYTES + TAG_BYTES;

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const LOOKUP = new Int8Array(128).fill(-1);
for (let i = 0; i < ALPHABET.length; i += 1) LOOKUP[ALPHABET.charCodeAt(i)] = i;

const ITERATIONS_RE = /^[1-9][0-9]{0,7}$/;
const VERSION_LIKE_RE = /^v[0-9]{1,4}$/;
const WHITESPACE_RE = /[\t\n\r ]+/g;

export function base64urlLength(byteLength) {
  return Math.ceil((byteLength * 4) / 3);
}

// Longest message (without whitespace) that decryption accepts.
export const MAX_MESSAGE_LENGTH =
  FORMAT_VERSION.length + 1 + String(MAX_ITERATIONS).length + 1 +
  base64urlLength(SALT_BYTES) + 1 + base64urlLength(IV_BYTES) + 1 +
  base64urlLength(MAX_CIPHERTEXT_BYTES);

export class CryptoTextError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "CryptoTextError";
    this.code = code;
  }
}

export function encodeBase64url(bytes) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError("expected a Uint8Array");
  const parts = [];
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    parts.push(ALPHABET[(n >> 18) & 63], ALPHABET[(n >> 12) & 63], ALPHABET[(n >> 6) & 63], ALPHABET[n & 63]);
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i] << 16;
    parts.push(ALPHABET[(n >> 18) & 63], ALPHABET[(n >> 12) & 63]);
  } else if (rest === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    parts.push(ALPHABET[(n >> 18) & 63], ALPHABET[(n >> 12) & 63], ALPHABET[(n >> 6) & 63]);
  }
  return parts.join("");
}

// Strict decoder: only the base64url alphabet, no padding, no whitespace, and
// canonical encodings only (unused trailing bits must be zero), so every byte
// string has exactly one accepted text form.
export function decodeBase64url(text, field = "data") {
  if (typeof text !== "string") throw new CryptoTextError("base64", `The ${field} is not text.`);
  const len = text.length;
  if (len % 4 === 1) throw new CryptoTextError("base64", `The ${field} has an impossible base64url length.`);
  const out = new Uint8Array(Math.floor((len * 3) / 4));
  let o = 0;
  let buffer = 0;
  let bits = 0;
  for (let k = 0; k < len; k += 1) {
    const code = text.charCodeAt(k);
    const value = code < 128 ? LOOKUP[code] : -1;
    if (value < 0) throw new CryptoTextError("base64", `The ${field} contains a character outside the base64url alphabet.`);
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o] = (buffer >> bits) & 0xff;
      o += 1;
    }
    buffer &= (1 << bits) - 1;
  }
  if (buffer !== 0) throw new CryptoTextError("base64", `The ${field} is not canonical base64url.`);
  return out;
}

export function checkIterations(value) {
  if (!Number.isSafeInteger(value) || value < MIN_ITERATIONS || value > MAX_ITERATIONS) {
    throw new CryptoTextError(
      "iterations",
      `The iteration count must be a whole number from ${MIN_ITERATIONS.toLocaleString("en-US")} to ${MAX_ITERATIONS.toLocaleString("en-US")}.`,
    );
  }
  return value;
}

export function buildHeader(iterations, salt, iv) {
  checkIterations(iterations);
  if (!(salt instanceof Uint8Array) || salt.length !== SALT_BYTES) throw new CryptoTextError("salt", `The salt must be ${SALT_BYTES} bytes.`);
  if (!(iv instanceof Uint8Array) || iv.length !== IV_BYTES) throw new CryptoTextError("iv", `The IV must be ${IV_BYTES} bytes.`);
  return `${FORMAT_VERSION}.${iterations}.${encodeBase64url(salt)}.${encodeBase64url(iv)}`;
}

export function formatMessage({ iterations, salt, iv, ciphertext }) {
  if (!(ciphertext instanceof Uint8Array) || ciphertext.length < TAG_BYTES || ciphertext.length > MAX_CIPHERTEXT_BYTES) {
    throw new CryptoTextError("ciphertext", "The ciphertext has an invalid length.");
  }
  return `${buildHeader(iterations, salt, iv)}.${encodeBase64url(ciphertext)}`;
}

// Parse and validate an encrypted message. Spaces, tabs and line breaks are
// ignored (they are not part of the alphabet, and mail clients add them).
// Returns { iterations, salt, iv, ciphertext, header } or throws CryptoTextError.
export function parseMessage(input) {
  if (typeof input !== "string") throw new CryptoTextError("format", "The encrypted text is missing.");
  // Cap the work done before stripping whitespace.
  if (input.length > MAX_MESSAGE_LENGTH * 2) throw new CryptoTextError("too-large", "The encrypted text is too long.");
  const text = input.replace(WHITESPACE_RE, "");
  if (!text) throw new CryptoTextError("empty", "Paste an encrypted message first.");
  if (text.length > MAX_MESSAGE_LENGTH) throw new CryptoTextError("too-large", "The encrypted text is too long.");

  const parts = text.split(".");
  if (parts[0] !== FORMAT_VERSION) {
    if (VERSION_LIKE_RE.test(parts[0]) && parts.length > 1) {
      throw new CryptoTextError("version", `Unsupported format version "${parts[0]}". This page reads ${FORMAT_VERSION} only.`);
    }
    throw new CryptoTextError("format", `This is not an encrypted message from this tool (it should start with "${FORMAT_VERSION}.").`);
  }
  if (parts.length !== 5) {
    throw new CryptoTextError("format", "The encrypted text should have five parts separated by dots. Was it copied completely?");
  }
  const [, iterText, saltText, ivText, ctText] = parts;

  if (!ITERATIONS_RE.test(iterText)) {
    checkIterations(Number.NaN); // throws the iteration error
  }
  const iterations = checkIterations(Number(iterText));

  if (saltText.length !== base64urlLength(SALT_BYTES)) throw new CryptoTextError("salt", `The salt must be ${SALT_BYTES} bytes.`);
  const salt = decodeBase64url(saltText, "salt");

  if (ivText.length !== base64urlLength(IV_BYTES)) throw new CryptoTextError("iv", `The IV must be ${IV_BYTES} bytes.`);
  const iv = decodeBase64url(ivText, "IV");

  if (ctText.length < base64urlLength(TAG_BYTES)) {
    throw new CryptoTextError("ciphertext", "The ciphertext is too short to contain an authentication tag. Was it copied completely?");
  }
  const ciphertext = decodeBase64url(ctText, "ciphertext");
  if (ciphertext.length < TAG_BYTES || ciphertext.length > MAX_CIPHERTEXT_BYTES) {
    throw new CryptoTextError("ciphertext", "The ciphertext has an invalid length.");
  }

  return { iterations, salt, iv, ciphertext, header: `${FORMAT_VERSION}.${iterText}.${saltText}.${ivText}` };
}
