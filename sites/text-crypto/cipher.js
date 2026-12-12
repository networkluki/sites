// Passphrase-based text encryption with the Web Crypto API only:
// PBKDF2-HMAC-SHA-256 key derivation, then AES-256-GCM.
//
// The functions take the crypto object as a parameter, so Node's webcrypto
// (globalThis.crypto in Node 20+) can unit-test them.

import {
  CryptoTextError,
  DEFAULT_ITERATIONS,
  IV_BYTES,
  KEY_BITS,
  MAX_PASSPHRASE_LENGTH,
  MAX_PLAINTEXT_BYTES,
  SALT_BYTES,
  TAG_BYTES,
  buildHeader,
  checkIterations,
  encodeBase64url,
  parseMessage,
} from "./format.js";

const encoder = new TextEncoder();

// True when the object offers everything this module needs. Browsers expose
// crypto.subtle only in secure contexts (https:// or http://localhost).
export function hasWebCrypto(cryptoImpl) {
  const subtle = cryptoImpl?.subtle;
  return Boolean(
    subtle &&
      typeof subtle.importKey === "function" &&
      typeof subtle.deriveKey === "function" &&
      typeof subtle.encrypt === "function" &&
      typeof subtle.decrypt === "function" &&
      typeof cryptoImpl.getRandomValues === "function",
  );
}

function requireWebCrypto(cryptoImpl) {
  if (!hasWebCrypto(cryptoImpl)) {
    throw new CryptoTextError("unavailable", "The Web Crypto API is not available here.");
  }
  return cryptoImpl;
}

function isWellFormed(text) {
  return typeof text.isWellFormed === "function" ? text.isWellFormed() : true;
}

// Passphrases are normalised to Unicode NFC, so the same visible passphrase
// gives the same key on systems that compose accented letters differently.
export function preparePassphrase(passphrase) {
  if (typeof passphrase !== "string" || passphrase.length === 0) {
    throw new CryptoTextError("passphrase", "Enter a passphrase.");
  }
  if (passphrase.length > MAX_PASSPHRASE_LENGTH) {
    throw new CryptoTextError("passphrase", `The passphrase is longer than ${MAX_PASSPHRASE_LENGTH} characters.`);
  }
  if (!isWellFormed(passphrase)) throw new CryptoTextError("passphrase", "The passphrase contains invalid Unicode.");
  return passphrase.normalize("NFC");
}

async function deriveAesKey(subtle, passphrase, salt, iterations, usage) {
  const secret = encoder.encode(preparePassphrase(passphrase));
  try {
    const baseKey = await subtle.importKey("raw", secret, "PBKDF2", false, ["deriveKey"]);
    return await subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations },
      baseKey,
      { name: "AES-GCM", length: KEY_BITS },
      false, // not extractable
      [usage],
    );
  } finally {
    secret.fill(0); // best effort only: JavaScript strings cannot be wiped
  }
}

// Encrypt text. Every call draws a fresh random salt and IV.
// Empty text is refused: there is nothing worth protecting, and an empty
// message would only reveal that the sender typed nothing.
export async function encryptText(plaintext, passphrase, { crypto: cryptoImpl = globalThis.crypto, iterations = DEFAULT_ITERATIONS } = {}) {
  const c = requireWebCrypto(cryptoImpl);
  if (typeof plaintext !== "string") throw new CryptoTextError("plaintext", "The text to encrypt is missing.");
  if (plaintext.length === 0) throw new CryptoTextError("empty", "Nothing to encrypt: the text is empty.");
  if (!isWellFormed(plaintext)) throw new CryptoTextError("plaintext", "The text contains invalid Unicode.");
  checkIterations(iterations);
  preparePassphrase(passphrase); // validate before doing any work

  const data = encoder.encode(plaintext);
  try {
    if (data.length > MAX_PLAINTEXT_BYTES) {
      throw new CryptoTextError("too-large", `The text is larger than ${MAX_PLAINTEXT_BYTES.toLocaleString("en-US")} bytes.`);
    }
    const salt = c.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = c.getRandomValues(new Uint8Array(IV_BYTES));
    const header = buildHeader(iterations, salt, iv);
    const key = await deriveAesKey(c.subtle, passphrase, salt, iterations, "encrypt");
    const sealed = await c.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(header), tagLength: TAG_BYTES * 8 },
      key,
      data,
    );
    return `${header}.${encodeBase64url(new Uint8Array(sealed))}`;
  } finally {
    data.fill(0);
  }
}

// Decrypt a message produced by encryptText. Throws CryptoTextError with
// code "auth" for a wrong passphrase or any modification: AES-GCM checks the
// tag before releasing a single byte, so tampered input never yields text.
export async function decryptText(message, passphrase, { crypto: cryptoImpl = globalThis.crypto } = {}) {
  const c = requireWebCrypto(cryptoImpl);
  const parsed = parseMessage(message);
  const key = await deriveAesKey(c.subtle, passphrase, parsed.salt, parsed.iterations, "decrypt");
  let plain;
  try {
    plain = await c.subtle.decrypt(
      { name: "AES-GCM", iv: parsed.iv, additionalData: encoder.encode(parsed.header), tagLength: TAG_BYTES * 8 },
      key,
      parsed.ciphertext,
    );
  } catch (error) {
    if (error?.name === "OperationError") {
      throw new CryptoTextError(
        "auth",
        "Decryption failed: the passphrase is wrong, or the encrypted text was changed or damaged.",
      );
    }
    throw new CryptoTextError("failed", "Decryption failed because of an unexpected error.");
  }
  const bytes = new Uint8Array(plain);
  try {
    // fatal: refuse invalid UTF-8; ignoreBOM: keep a leading U+FEFF as typed.
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new CryptoTextError("utf8", "The decrypted data is not valid UTF-8 text.");
  } finally {
    bytes.fill(0);
  }
}
