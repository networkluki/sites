import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { decryptText, encryptText, hasWebCrypto } from "../cipher.js";
import { caesar, parseShift, parseVigenereKey, rot13, vigenere } from "../classic.js";
import {
  DEFAULT_ITERATIONS,
  MAX_ITERATIONS,
  MAX_MESSAGE_LENGTH,
  MAX_PLAINTEXT_BYTES,
  MIN_ITERATIONS,
  decodeBase64url,
  encodeBase64url,
  parseMessage,
} from "../format.js";

const URL = "/sites/text-crypto/";
const FAST = { iterations: MIN_ITERATIONS }; // unit tests only; the page always uses 600,000
const MESSAGE_RE = /^v1\.600000\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22,}$/;

// --- independent reference implementation (Node's crypto module) ----------

function nodeEncrypt(plaintext, passphrase, { iterations = MIN_ITERATIONS, salt = randomBytes(16), iv = randomBytes(12) } = {}) {
  const header = `v1.${iterations}.${Buffer.from(salt).toString("base64url")}.${Buffer.from(iv).toString("base64url")}`;
  const key = pbkdf2Sync(Buffer.from(passphrase.normalize("NFC"), "utf8"), salt, iterations, 32, "sha256");
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(header, "ascii"));
  const body = Buffer.concat([cipher.update(Buffer.from(plaintext, "utf8")), cipher.final(), cipher.getAuthTag()]);
  return `${header}.${body.toString("base64url")}`;
}

function nodeDecrypt(message, passphrase) {
  const [version, iterations, salt, iv, body] = message.split(".");
  const header = [version, iterations, salt, iv].join(".");
  const key = pbkdf2Sync(Buffer.from(passphrase.normalize("NFC"), "utf8"), Buffer.from(salt, "base64url"), Number(iterations), 32, "sha256");
  const data = Buffer.from(body, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(header, "ascii"));
  decipher.setAuthTag(data.subarray(data.length - 16));
  return Buffer.concat([decipher.update(data.subarray(0, data.length - 16)), decipher.final()]).toString("utf8");
}

// Wraps Node's webcrypto and counts calls, to prove what was (not) done.
function spyCrypto({ fill } = {}) {
  const real = globalThis.crypto;
  const calls = { deriveKey: 0, getRandomValues: [] };
  return {
    calls,
    crypto: {
      getRandomValues(array) {
        calls.getRandomValues.push(array.length);
        if (fill) return fill(array, calls.getRandomValues.length);
        return real.getRandomValues(array);
      },
      subtle: {
        importKey: (...args) => real.subtle.importKey(...args),
        deriveKey: (...args) => {
          calls.deriveKey += 1;
          return real.subtle.deriveKey(...args);
        },
        encrypt: (...args) => real.subtle.encrypt(...args),
        decrypt: (...args) => real.subtle.decrypt(...args),
      },
    },
  };
}

async function expectCode(promise, code) {
  let error = null;
  try {
    await promise;
  } catch (caught) {
    error = caught;
  }
  expect(error, `expected error code ${code}`).not.toBeNull();
  expect(error.name).toBe("CryptoTextError");
  expect(error.code).toBe(code);
}

function replacePart(message, index, value) {
  const parts = message.split(".");
  parts[index] = value;
  return parts.join(".");
}

test.describe("format and base64url", () => {
  test("base64url matches Node for every length and rejects bad input", () => {
    for (let n = 0; n < 70; n += 1) {
      const bytes = new Uint8Array(randomBytes(n));
      const text = encodeBase64url(bytes);
      expect(text).toBe(Buffer.from(bytes).toString("base64url"));
      expect(Array.from(decodeBase64url(text))).toEqual(Array.from(bytes));
    }
    expect(() => decodeBase64url("AAA=")).toThrow(/alphabet/); // padding
    expect(() => decodeBase64url("AA+A")).toThrow(/alphabet/); // standard base64 character
    expect(() => decodeBase64url("AA A")).toThrow(/alphabet/);
    expect(() => decodeBase64url("AAAAA")).toThrow(/length/);
    expect(() => decodeBase64url("AB")).toThrow(/canonical/); // trailing bits set
    expect(() => decodeBase64url("AAB")).toThrow(/canonical/);
    expect(() => decodeBase64url("AAé")).toThrow(/alphabet/);
  });

  test("the documented limits are what the code enforces", () => {
    expect(DEFAULT_ITERATIONS).toBe(600_000);
    expect(MIN_ITERATIONS).toBe(100_000);
    expect(MAX_ITERATIONS).toBe(5_000_000);
    expect(MAX_PLAINTEXT_BYTES).toBe(1_000_000);
  });
});

test.describe("encryption (Node webcrypto)", () => {
  test("round trips ASCII, Unicode, emoji, a BOM and line breaks", async () => {
    const samples = ["hello", "Grüße, 世界! 👩‍👩‍👧‍👦 🔐", "﻿starts with a BOM", "line 1\r\nline 2\n\ttab", "<b>not html</b>"];
    for (const text of samples) {
      const message = await encryptText(text, "correct horse battery staple", FAST);
      expect(await decryptText(message, "correct horse battery staple")).toBe(text);
    }
  });

  test("uses 600,000 iterations by default and interoperates with an independent implementation", async () => {
    const message = await encryptText("interop ✓", "pässword");
    expect(message).toMatch(MESSAGE_RE);
    expect(nodeDecrypt(message, "pässword")).toBe("interop ✓");
    const fromNode = nodeEncrypt("from node 🚀", "pässword", { iterations: 600_000 });
    expect(await decryptText(fromNode, "pässword")).toBe("from node 🚀");
  });

  test("known answer: fixed salt and IV give the same output as Node's crypto", async () => {
    const salt = Uint8Array.from({ length: 16 }, (_, i) => i);
    const iv = Uint8Array.from({ length: 12 }, (_, i) => 0xa0 + i);
    const { crypto, calls } = spyCrypto({ fill: (array, call) => { array.set(call === 1 ? salt : iv); return array; } });
    const message = await encryptText("known answer", "passphrase", { crypto, iterations: MIN_ITERATIONS });
    expect(calls.getRandomValues).toEqual([16, 12]);
    expect(message).toBe(nodeEncrypt("known answer", "passphrase", { salt, iv }));
  });

  test("empty text is refused for encryption, but an empty message still decrypts", async () => {
    await expectCode(encryptText("", "passphrase", FAST), "empty");
    const emptyMessage = nodeEncrypt("", "passphrase");
    expect(await decryptText(emptyMessage, "passphrase")).toBe("");
  });

  test("passphrases are validated and normalised to NFC", async () => {
    await expectCode(encryptText("x", "", FAST), "passphrase");
    await expectCode(encryptText("x", "a".repeat(1025), FAST), "passphrase");
    await expectCode(encryptText("x", "bad \uD800 surrogate", FAST), "passphrase");
    const composed = "café";
    const decomposed = "café";
    const message = await encryptText("normalised", composed, FAST);
    expect(await decryptText(message, decomposed)).toBe("normalised");
  });

  test("size limits: exactly the maximum works, one byte more is refused before any key is derived", async () => {
    const max = "a".repeat(MAX_PLAINTEXT_BYTES);
    const message = await encryptText(max, "passphrase", FAST);
    expect((await decryptText(message, "passphrase")).length).toBe(MAX_PLAINTEXT_BYTES);
    const spy = spyCrypto();
    await expectCode(encryptText(`${max}a`, "passphrase", { ...FAST, crypto: spy.crypto }), "too-large");
    await expectCode(encryptText("é".repeat(MAX_PLAINTEXT_BYTES / 2 + 1), "passphrase", { ...FAST, crypto: spy.crypto }), "too-large");
    expect(spy.calls.deriveKey).toBe(0);
    expect(spy.calls.getRandomValues).toEqual([]);
  });

  test("a wrong passphrase fails with an authentication error, never output", async () => {
    const message = await encryptText("secret", "right passphrase", FAST);
    await expectCode(decryptText(message, "wrong passphrase"), "auth");
    await expectCode(decryptText(message, "right passphrase "), "auth");
    await expectCode(decryptText(message, "Right passphrase"), "auth");
  });

  test("tampering with any byte of salt, IV, ciphertext or tag fails", async () => {
    const passphrase = "tamper test";
    const message = await encryptText("data", passphrase, FAST);
    const { salt, iv, ciphertext } = parseMessage(message);
    const fields = [
      { index: 2, bytes: salt },
      { index: 3, bytes: iv },
      { index: 4, bytes: ciphertext },
    ];
    let checked = 0;
    for (const { index, bytes } of fields) {
      for (let k = 0; k < bytes.length; k += 1) {
        for (const mask of [0x01, 0x80]) {
          const copy = Uint8Array.from(bytes);
          copy[k] ^= mask;
          await expectCode(decryptText(replacePart(message, index, encodeBase64url(copy)), passphrase), "auth");
          checked += 1;
        }
      }
    }
    expect(checked).toBe(2 * (16 + 12 + 4 + 16));
    // The header is authenticated too: a different (valid) iteration count fails.
    await expectCode(decryptText(replacePart(message, 1, String(MIN_ITERATIONS + 1)), passphrase), "auth");
    // Truncating the ciphertext or swapping in another message's tag fails.
    await expectCode(decryptText(replacePart(message, 4, encodeBase64url(ciphertext.slice(0, -1))), passphrase), "auth");
    const other = parseMessage(await encryptText("data", passphrase, FAST));
    const spliced = Uint8Array.from([...ciphertext.slice(0, -16), ...other.ciphertext.slice(-16)]);
    await expectCode(decryptText(replacePart(message, 4, encodeBase64url(spliced)), passphrase), "auth");
  });

  test("every encryption uses a fresh random salt and IV", async () => {
    const salts = new Set();
    const ivs = new Set();
    const bodies = new Set();
    for (let i = 0; i < 25; i += 1) {
      const message = await encryptText("same text", "same passphrase", FAST);
      const [, , salt, iv, body] = message.split(".");
      salts.add(salt);
      ivs.add(iv);
      bodies.add(body);
    }
    expect(salts.size).toBe(25);
    expect(ivs.size).toBe(25);
    expect(bodies.size).toBe(25);
  });

  test("malformed messages are rejected before any key derivation", async () => {
    const good = await encryptText("ok", "passphrase", FAST);
    const [, , salt, iv, body] = good.split(".");
    const cases = [
      ["", "empty"],
      ["   \n ", "empty"],
      ["hello world", "format"],
      [good.replace(/^v1/, "v2"), "version"],
      [good.replace(/^v1/, "V1"), "format"],
      [`v1.${MIN_ITERATIONS}.${salt}.${iv}`, "format"],
      [`${good}.extra`, "format"],
      [replacePart(good, 1, "0"), "iterations"],
      [replacePart(good, 1, "99999"), "iterations"],
      [replacePart(good, 1, String(MAX_ITERATIONS + 1)), "iterations"],
      [replacePart(good, 1, "999999999"), "iterations"],
      [replacePart(good, 1, "abc"), "iterations"],
      [replacePart(good, 1, ""), "iterations"],
      [replacePart(good, 1, "0600000"), "iterations"],
      [replacePart(good, 1, "-600000"), "iterations"],
      [replacePart(good, 1, "6e5"), "iterations"],
      [replacePart(good, 1, "600000.5"), "format"],
      [replacePart(good, 2, salt.slice(1)), "salt"],
      [replacePart(good, 2, `${salt}A`), "salt"],
      [replacePart(good, 2, `${salt.slice(0, -1)}+`), "base64"],
      [replacePart(good, 2, `${salt.slice(0, -1)}B`), "base64"], // non-canonical trailing bits
      [replacePart(good, 3, iv.slice(1)), "iv"],
      [replacePart(good, 3, `${iv}AAAA`), "iv"],
      [replacePart(good, 3, `${iv.slice(0, -1)}=`), "base64"],
      [replacePart(good, 4, body.slice(0, 10)), "ciphertext"],
      [replacePart(good, 4, `${body.slice(0, -1)}*`), "base64"],
      [replacePart(good, 4, `${body}=`), "base64"],
      [`${good}${"A".repeat(MAX_MESSAGE_LENGTH)}`, "too-large"],
    ];
    const spy = spyCrypto();
    for (const [input, code] of cases) {
      await expectCode(decryptText(input, "passphrase", { crypto: spy.crypto }), code);
    }
    await expectCode(decryptText(null, "passphrase", { crypto: spy.crypto }), "format");
    expect(spy.calls.deriveKey).toBe(0);
  });

  test("whitespace and line breaks in pasted messages are ignored", async () => {
    const message = await encryptText("wrapped", "passphrase", FAST);
    const wrapped = `  ${message.slice(0, 20)}\r\n${message.slice(20, 40)}\n\t${message.slice(40)}  `;
    expect(await decryptText(wrapped, "passphrase")).toBe("wrapped");
  });

  test("without Web Crypto the functions refuse instead of falling back", async () => {
    expect(hasWebCrypto(undefined)).toBe(false);
    expect(hasWebCrypto({ getRandomValues() {} })).toBe(false);
    expect(hasWebCrypto(globalThis.crypto)).toBe(true);
    await expectCode(encryptText("x", "y", { crypto: {} }), "unavailable");
    await expectCode(decryptText("v1.1.2.3.4", "y", { crypto: { getRandomValues() {} } }), "unavailable");
  });
});

test.describe("classic ciphers", () => {
  test("Caesar known vectors", () => {
    expect(caesar("HELLO", 3)).toBe("KHOOR");
    expect(caesar("The quick brown fox jumps over the lazy dog.", 3)).toBe("Wkh txlfn eurzq ira mxpsv ryhu wkh odcb grj.");
    expect(caesar("Wkh txlfn eurzq ira mxpsv ryhu wkh odcb grj.", 3, "decrypt")).toBe("The quick brown fox jumps over the lazy dog.");
    expect(caesar("abc xyz ABC XYZ", 25)).toBe("zab wxy ZAB WXY");
    expect(caesar("123 é ß ! 😀", 7)).toBe("123 é ß ! 😀");
    expect(parseShift("3")).toEqual({ ok: true, shift: 3 });
    for (const bad of ["0", "26", "3.5", "x", "", "-3"]) expect(parseShift(bad).ok).toBe(false);
  });

  test("ROT13 known vectors and self-inverse", () => {
    expect(rot13("Why did the chicken cross the road?")).toBe("Jul qvq gur puvpxra pebff gur ebnq?");
    expect(rot13("Hello, World!")).toBe("Uryyb, Jbeyq!");
    const text = "Any Text 123, with ünïcode";
    expect(rot13(rot13(text))).toBe(text);
  });

  test("Vigenère known vectors", () => {
    expect(vigenere("ATTACKATDAWN", "LEMON")).toBe("LXFOPVEFRNHR");
    expect(vigenere("LXFOPVEFRNHR", "lemon", "decrypt")).toBe("ATTACKATDAWN");
    // The key only advances on letters; case and punctuation are kept.
    expect(vigenere("Attack at dawn!", "LEMON")).toBe("Lxfopv ef rnhr!");
    expect(vigenere("Lxfopv ef rnhr!", "le mon", "decrypt")).toBe("Attack at dawn!");
    expect(vigenere("abc", "A")).toBe("abc");
    for (const bad of ["", "   ", "abc1", "ключ", "a-b"]) expect(parseVigenereKey(bad).ok).toBe(false);
    expect(() => vigenere("x", "1")).toThrow();
  });
});

// --- browser tests ------------------------------------------------------------

async function trackProblems(page) {
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function encryptInPage(page, text, passphrase) {
  await page.getByLabel("Text to encrypt").fill(text);
  await page.getByLabel("Passphrase", { exact: true }).first().fill(passphrase);
  await page.getByLabel("Confirm passphrase").fill(passphrase);
  await page.getByRole("button", { name: "Encrypt", exact: true }).click();
  await expect(page.locator("#enc-out")).toHaveValue(MESSAGE_RE);
  return page.locator("#enc-out").inputValue();
}

async function decryptInPage(page, message, passphrase) {
  await page.getByRole("tab", { name: "Decrypt" }).click();
  await page.locator("#dec-text").fill(message);
  await page.locator("#dec-pass").fill(passphrase);
  await page.getByRole("button", { name: "Decrypt", exact: true }).click();
}

test.describe("page", () => {
  test("encrypts and decrypts Unicode text, with copy buttons", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const problems = await trackProblems(page);
    await page.goto(URL);
    const text = "Meet at 7 🌉 — ünïcödé\nsecond line";
    const message = await encryptInPage(page, text, "a long enough passphrase");
    expect(nodeDecrypt(message, "a long enough passphrase")).toBe(text);

    await page.getByRole("button", { name: "Copy encrypted text" }).click();
    await expect(page.locator("#enc-copy-status")).toHaveText("Copied to the clipboard.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(message);

    await decryptInPage(page, message, "a long enough passphrase");
    await expect(page.locator("#dec-out")).toHaveValue(text);
    await expect(page.locator("#dec-status")).toHaveText("Decrypted and verified: the text was not changed.");
    await page.getByRole("button", { name: "Copy decrypted text" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
    expect(problems).toEqual([]);
  });

  test("decrypts messages made by an independent implementation, and shows HTML as text", async ({ page }) => {
    await page.goto(URL);
    const payload = '<img src=x onerror="window.__pwned=1"><b>bold?</b>';
    await decryptInPage(page, nodeEncrypt(payload, "passphrase", { iterations: 600_000 }), "passphrase");
    await expect(page.locator("#dec-out")).toHaveValue(payload);
    expect(await page.locator("main img, main b").count()).toBe(0);
    expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  });

  test("validates encryption input: empty text, missing passphrase, mismatch, short warning", async ({ page }) => {
    await page.goto(URL);
    const run = page.getByRole("button", { name: "Encrypt", exact: true });
    await run.click();
    await expect(page.locator("#enc-error")).toHaveText("Nothing to encrypt: type or paste some text first.");

    await page.getByLabel("Text to encrypt").fill("text");
    await run.click();
    await expect(page.locator("#enc-error")).toHaveText("Enter a passphrase.");

    await page.locator("#enc-pass").fill("short");
    await expect(page.locator("#enc-pass-hint")).toContainText("Short passphrase (5 characters)");
    await expect(page.locator("#enc-pass-hint")).toHaveClass(/warn/);
    await page.locator("#enc-pass2").fill("shorter");
    await expect(page.locator("#enc-match")).toHaveText("The passphrases do not match.");
    await run.click();
    await expect(page.locator("#enc-error")).toContainText("do not match");
    await expect(page.locator("#enc-out")).toHaveValue("");

    await page.locator("#enc-pass").fill("🔑🔑🔑🔑🔑🔑🔑🔑🔑🔑🔑🔑");
    await expect(page.locator("#enc-pass-hint")).toContainText("12 characters");
    await expect(page.locator("#enc-pass-hint")).not.toHaveClass(/warn/);
  });

  test("show/hide toggles the passphrase fields and clear empties everything", async ({ page }) => {
    await page.goto(URL);
    const toggle = page.locator("#enc-show");
    await expect(page.locator("#enc-pass")).toHaveAttribute("type", "password");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#enc-pass")).toHaveAttribute("type", "text");
    await expect(page.locator("#enc-pass2")).toHaveAttribute("type", "text");
    await toggle.click();
    await expect(page.locator("#enc-pass")).toHaveAttribute("type", "password");

    await encryptInPage(page, "clear me", "passphrase to clear");
    await toggle.click();
    await page.getByRole("button", { name: "Clear" }).first().click();
    for (const id of ["#enc-text", "#enc-pass", "#enc-pass2", "#enc-out"]) await expect(page.locator(id)).toHaveValue("");
    await expect(page.locator("#enc-pass")).toHaveAttribute("type", "password");
    await expect(page.locator("#enc-copy")).toBeDisabled();
  });

  test("wrong passphrase, tampering and malformed input show errors and no output", async ({ page }) => {
    await page.goto(URL);
    const message = await encryptInPage(page, "the secret", "correct passphrase");

    await decryptInPage(page, message, "wrong passphrase");
    await expect(page.locator("#dec-error")).toHaveText("Decryption failed: the passphrase is wrong, or the encrypted text was changed or damaged.");
    await expect(page.locator("#dec-out")).toHaveValue("");

    const parts = message.split(".");
    const body = Buffer.from(parts[4], "base64url");
    body[0] ^= 1;
    parts[4] = body.toString("base64url");
    await page.locator("#dec-text").fill(parts.join("."));
    await page.locator("#dec-pass").fill("correct passphrase");
    await page.getByRole("button", { name: "Decrypt", exact: true }).click();
    await expect(page.locator("#dec-error")).toContainText("Decryption failed");
    await expect(page.locator("#dec-out")).toHaveValue("");

    await page.locator("#dec-text").fill(message.replace(/^v1/, "v9"));
    await page.getByRole("button", { name: "Decrypt", exact: true }).click();
    await expect(page.locator("#dec-error")).toHaveText('Unsupported format version "v9". This page reads v1 only.');

    await page.locator("#dec-text").fill(message.replace(".600000.", ".50000000."));
    await page.getByRole("button", { name: "Decrypt", exact: true }).click();
    await expect(page.locator("#dec-error")).toContainText("iteration count must be a whole number from 100,000 to 5,000,000");

    await page.locator("#dec-text").fill(message);
    await page.locator("#dec-pass").fill("");
    await page.getByRole("button", { name: "Decrypt", exact: true }).click();
    await expect(page.locator("#dec-error")).toHaveText("Enter the passphrase.");
  });

  test("shows a working state while the key is derived", async ({ page }) => {
    await page.addInitScript(() => {
      const original = SubtleCrypto.prototype.deriveKey;
      window.__release = null;
      SubtleCrypto.prototype.deriveKey = function deriveKey(...args) {
        return new Promise((resolve) => { window.__release = resolve; }).then(() => original.apply(this, args));
      };
    });
    await page.goto(URL);
    await page.getByLabel("Text to encrypt").fill("slow");
    await page.locator("#enc-pass").fill("passphrase");
    await page.locator("#enc-pass2").fill("passphrase");
    await page.getByRole("button", { name: "Encrypt", exact: true }).click();
    await expect(page.locator("#enc-status")).toHaveText("Deriving the key (600,000 PBKDF2 iterations) and encrypting…");
    await expect(page.locator("#enc-run")).toHaveClass(/working/);
    await expect(page.locator("#enc-run")).toBeDisabled();
    await expect(page.locator("#enc-fields")).toHaveAttribute("aria-busy", "true");
    await page.waitForFunction(() => typeof window.__release === "function");
    await page.evaluate(() => window.__release());
    await expect(page.locator("#enc-out")).toHaveValue(MESSAGE_RE);
    await expect(page.locator("#enc-run")).toBeEnabled();
    await expect(page.locator("#enc-run")).not.toHaveClass(/working/);
  });

  test("without crypto.subtle the tool explains and disables itself", async ({ page }) => {
    const problems = await trackProblems(page);
    await page.addInitScript(() => {
      Object.defineProperty(Crypto.prototype, "subtle", { get() { return undefined; }, configurable: true });
    });
    await page.goto(URL);
    await expect(page.locator("#insecure")).toBeVisible();
    await expect(page.locator("#insecure")).toContainText("Encryption is turned off on this page");
    await expect(page.locator("#enc-run")).toBeDisabled();
    await expect(page.locator("#enc-text")).toBeDisabled();
    await page.getByRole("tab", { name: "Decrypt" }).click();
    await expect(page.locator("#dec-run")).toBeDisabled();
    // The classic ciphers still work.
    await page.getByRole("tab", { name: "Classic ciphers (not secure)" }).click();
    await page.getByLabel("Input").fill("HELLO");
    await expect(page.locator("#cl-out")).toHaveValue("KHOOR");
    expect(problems).toEqual([]);
  });

  test("nothing is written to storage or cookies, and no network requests are made", async ({ page }) => {
    await page.addInitScript(() => {
      window.__writes = [];
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function patched(key, value) {
        window.__writes.push(key);
        return setItem.call(this, key, value);
      };
      const open = indexedDB.open.bind(indexedDB);
      indexedDB.open = (...args) => {
        window.__writes.push(`indexedDB:${args[0]}`);
        return open(...args);
      };
    });
    const requests = [];
    page.on("request", (request) => requests.push(request.url()));
    await page.goto(URL);
    await page.waitForLoadState("networkidle");
    const loaded = requests.length;
    const message = await encryptInPage(page, "do not store me", "do not store this passphrase");
    await decryptInPage(page, message, "do not store this passphrase");
    await expect(page.locator("#dec-out")).toHaveValue("do not store me");
    const state = await page.evaluate(async () => ({
      writes: window.__writes,
      local: localStorage.length,
      session: sessionStorage.length,
      cookie: document.cookie,
      databases: (await indexedDB.databases()).length,
    }));
    expect(state).toEqual({ writes: [], local: 0, session: 0, cookie: "", databases: 0 });
    expect(requests.length).toBe(loaded);
    for (const url of requests) expect(new globalThis.URL(url).pathname.startsWith("/sites/text-crypto/")).toBe(true);
  });

  test("tabs work with the keyboard", async ({ page }) => {
    await page.goto(URL);
    const encryptTab = page.getByRole("tab", { name: "Encrypt" });
    await encryptTab.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Decrypt" })).toBeFocused();
    await expect(page.getByRole("tab", { name: "Decrypt" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#panel-decrypt")).toBeVisible();
    await expect(page.locator("#panel-encrypt")).toBeHidden();
    await page.keyboard.press("End");
    await expect(page.getByRole("tab", { name: "Classic ciphers (not secure)" })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowRight");
    await expect(encryptTab).toHaveAttribute("aria-selected", "true");
    await expect(encryptTab).toHaveAttribute("tabindex", "0");
  });

  test("classic ciphers tab: Caesar, ROT13, Vigenère and validation", async ({ page }) => {
    await page.goto(URL);
    await page.getByRole("tab", { name: "Classic ciphers (not secure)" }).click();
    await expect(page.locator("#panel-classic")).toContainText("Not secure: for learning only.");
    await expect(page.locator("#cl-out")).toHaveValue("Dwwdfn dw gdzq");

    await page.getByLabel("Input").fill("KHOOR");
    await page.getByRole("radio", { name: "Decrypt" }).check();
    await expect(page.locator("#cl-out")).toHaveValue("HELLO");
    await page.getByLabel("Shift (1–25)").fill("30");
    await expect(page.locator("#cl-error")).toHaveText("The shift must be a whole number from 1 to 25.");
    await expect(page.locator("#cl-out")).toHaveValue("");

    await page.getByRole("combobox", { name: "Cipher" }).selectOption("rot13");
    await expect(page.locator("#cl-direction")).toBeHidden();
    await page.getByLabel("Input").fill("Hello, World!");
    await expect(page.locator("#cl-out")).toHaveValue("Uryyb, Jbeyq!");

    await page.getByRole("combobox", { name: "Cipher" }).selectOption("vigenere");
    await page.getByRole("radio", { name: "Encrypt" }).check();
    await page.getByLabel("Input").fill("ATTACKATDAWN");
    await expect(page.locator("#cl-out")).toHaveValue("LXFOPVEFRNHR");
    await page.getByLabel("Key (letters A–Z)").fill("LEM0N");
    await expect(page.locator("#cl-error")).toHaveText("The key may only contain the letters A to Z.");
  });
});
