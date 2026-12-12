// DOM wiring for the text encryption page. All cryptography lives in
// cipher.js / format.js; this module never stores anything and makes no
// network requests.

import { decryptText, encryptText, hasWebCrypto } from "./cipher.js";
import { CryptoTextError, DEFAULT_ITERATIONS } from "./format.js";
import { caesar, parseShift, parseVigenereKey, rot13, vigenere } from "./classic.js";

const SHORT_PASSPHRASE = 12;
const COPY_STATUS_MS = 4000;

const $ = (id) => document.getElementById(id);

// --- secure context check -------------------------------------------------

const webCrypto = window.isSecureContext && hasWebCrypto(globalThis.crypto) ? globalThis.crypto : null;

if (!webCrypto) {
  $("insecure").hidden = false;
  $("insecure-reason").textContent = window.isSecureContext
    ? "This browser does not provide the Web Crypto API (crypto.subtle) that the tool needs."
    : "This page was opened from an address that the browser does not treat as secure (for example plain http:// on a network address), so the Web Crypto API (crypto.subtle) is not available.";
  $("enc-fields").disabled = true;
  $("dec-fields").disabled = true;
}

// --- tabs (WAI-ARIA tabs pattern with automatic activation) ----------------

const tabs = Array.from(document.querySelectorAll('[role="tab"]'));

function selectTab(tab, focus = false) {
  for (const t of tabs) {
    const selected = t === tab;
    t.setAttribute("aria-selected", String(selected));
    t.tabIndex = selected ? 0 : -1;
    $(t.getAttribute("aria-controls")).hidden = !selected;
  }
  if (focus) tab.focus();
}

for (const tab of tabs) {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    const index = tabs.indexOf(tab);
    let next = null;
    if (event.key === "ArrowRight") next = tabs[(index + 1) % tabs.length];
    else if (event.key === "ArrowLeft") next = tabs[(index - 1 + tabs.length) % tabs.length];
    else if (event.key === "Home") next = tabs[0];
    else if (event.key === "End") next = tabs[tabs.length - 1];
    if (next) {
      event.preventDefault();
      selectTab(next, true);
    }
  });
}

// --- shared helpers ---------------------------------------------------------

function showError(el, message) {
  el.textContent = message;
  el.hidden = !message;
}

function errorMessage(error) {
  if (error instanceof CryptoTextError) return error.message;
  return "Something went wrong. Nothing was encrypted or decrypted.";
}

function bindShowToggle(button, inputs) {
  button.addEventListener("click", () => {
    const show = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", String(show));
    for (const input of inputs) input.type = show ? "text" : "password";
  });
}

function resetShowToggle(button, inputs) {
  button.setAttribute("aria-pressed", "false");
  for (const input of inputs) input.type = "password";
}

const copyTimers = new WeakMap();

async function copyText(text, statusEl) {
  clearTimeout(copyTimers.get(statusEl));
  try {
    await navigator.clipboard.writeText(text);
    statusEl.textContent = "Copied to the clipboard.";
  } catch {
    statusEl.textContent = "Copying failed. Select the text and copy it manually.";
  }
  copyTimers.set(statusEl, setTimeout(() => { statusEl.textContent = ""; }, COPY_STATUS_MS));
}

function setBusy(fields, runButton, statusEl, busy, label) {
  fields.disabled = busy;
  fields.setAttribute("aria-busy", String(busy));
  runButton.classList.toggle("working", busy);
  statusEl.textContent = busy ? label : "";
}

// Code points, so an emoji counts as one character.
function charCount(text) {
  return Array.from(text).length;
}

// --- encrypt ---------------------------------------------------------------

const enc = {
  fields: $("enc-fields"),
  text: $("enc-text"),
  pass: $("enc-pass"),
  pass2: $("enc-pass2"),
  show: $("enc-show"),
  hint: $("enc-pass-hint"),
  match: $("enc-match"),
  run: $("enc-run"),
  clear: $("enc-clear"),
  status: $("enc-status"),
  error: $("enc-error"),
  out: $("enc-out"),
  copy: $("enc-copy"),
  copyStatus: $("enc-copy-status"),
};

bindShowToggle(enc.show, [enc.pass, enc.pass2]);

function updatePassphraseHints() {
  const length = charCount(enc.pass.value);
  if (length === 0) {
    enc.hint.textContent = "";
    enc.hint.classList.remove("warn");
  } else if (length < SHORT_PASSPHRASE) {
    enc.hint.textContent = `Short passphrase (${length} characters). Anyone who gets the encrypted text can try guesses offline without limit. Prefer 5 or more random words, or 16 or more random characters.`;
    enc.hint.classList.add("warn");
  } else {
    enc.hint.textContent = `${length} characters. Length only helps if the passphrase is not guessable: avoid quotes, names and reused passwords.`;
    enc.hint.classList.remove("warn");
  }
  const mismatch = enc.pass2.value !== "" && enc.pass2.value !== enc.pass.value;
  enc.match.textContent = mismatch ? "The passphrases do not match." : "";
  enc.match.classList.toggle("warn", mismatch);
}

function clearEncryptOutput() {
  enc.out.value = "";
  enc.copy.disabled = true;
}

enc.pass.addEventListener("input", () => { updatePassphraseHints(); clearEncryptOutput(); });
enc.pass2.addEventListener("input", updatePassphraseHints);
enc.text.addEventListener("input", () => { clearEncryptOutput(); showError(enc.error, ""); });

enc.run.addEventListener("click", async () => {
  if (!webCrypto) return;
  showError(enc.error, "");
  clearEncryptOutput();
  if (enc.text.value === "") {
    showError(enc.error, "Nothing to encrypt: type or paste some text first.");
    enc.text.focus();
    return;
  }
  if (enc.pass.value === "") {
    showError(enc.error, "Enter a passphrase.");
    enc.pass.focus();
    return;
  }
  if (enc.pass.value !== enc.pass2.value) {
    showError(enc.error, "The passphrases do not match. Type the same passphrase in both fields.");
    enc.pass2.focus();
    return;
  }
  setBusy(enc.fields, enc.run, enc.status, true, `Deriving the key (${DEFAULT_ITERATIONS.toLocaleString("en-US")} PBKDF2 iterations) and encrypting…`);
  try {
    const message = await encryptText(enc.text.value, enc.pass.value, { crypto: webCrypto });
    enc.out.value = message;
    enc.copy.disabled = false;
    setBusy(enc.fields, enc.run, enc.status, false);
    enc.status.textContent = "Encrypted. Share the passphrase through a different channel than the text.";
    enc.out.focus();
    enc.out.select();
  } catch (error) {
    setBusy(enc.fields, enc.run, enc.status, false);
    showError(enc.error, errorMessage(error));
    enc.run.focus();
  }
});

enc.copy.addEventListener("click", () => copyText(enc.out.value, enc.copyStatus));

enc.clear.addEventListener("click", () => {
  enc.text.value = "";
  enc.pass.value = "";
  enc.pass2.value = "";
  resetShowToggle(enc.show, [enc.pass, enc.pass2]);
  clearEncryptOutput();
  updatePassphraseHints();
  showError(enc.error, "");
  enc.status.textContent = "Cleared.";
  enc.text.focus();
});

// --- decrypt ---------------------------------------------------------------

const dec = {
  fields: $("dec-fields"),
  text: $("dec-text"),
  pass: $("dec-pass"),
  show: $("dec-show"),
  run: $("dec-run"),
  clear: $("dec-clear"),
  status: $("dec-status"),
  error: $("dec-error"),
  out: $("dec-out"),
  copy: $("dec-copy"),
  copyStatus: $("dec-copy-status"),
};

bindShowToggle(dec.show, [dec.pass]);

function clearDecryptOutput() {
  dec.out.value = "";
  dec.copy.disabled = true;
}

dec.text.addEventListener("input", () => { clearDecryptOutput(); showError(dec.error, ""); });
dec.pass.addEventListener("input", () => { clearDecryptOutput(); showError(dec.error, ""); });

dec.run.addEventListener("click", async () => {
  if (!webCrypto) return;
  showError(dec.error, "");
  clearDecryptOutput();
  if (dec.pass.value === "") {
    showError(dec.error, "Enter the passphrase.");
    dec.pass.focus();
    return;
  }
  setBusy(dec.fields, dec.run, dec.status, true, "Deriving the key and decrypting…");
  try {
    const plaintext = await decryptText(dec.text.value, dec.pass.value, { crypto: webCrypto });
    dec.out.value = plaintext; // a textarea value is always text, never HTML
    dec.copy.disabled = plaintext === "";
    setBusy(dec.fields, dec.run, dec.status, false);
    dec.status.textContent = plaintext === "" ? "Decrypted: the message is empty." : "Decrypted and verified: the text was not changed.";
    dec.out.focus();
  } catch (error) {
    setBusy(dec.fields, dec.run, dec.status, false);
    showError(dec.error, errorMessage(error));
    dec.run.focus();
  }
});

dec.copy.addEventListener("click", () => copyText(dec.out.value, dec.copyStatus));

dec.clear.addEventListener("click", () => {
  dec.text.value = "";
  dec.pass.value = "";
  resetShowToggle(dec.show, [dec.pass]);
  clearDecryptOutput();
  showError(dec.error, "");
  dec.status.textContent = "Cleared.";
  dec.text.focus();
});

// --- classic ciphers -------------------------------------------------------

const cl = {
  cipher: $("cl-cipher"),
  shiftField: $("cl-shift-field"),
  shift: $("cl-shift"),
  keyField: $("cl-key-field"),
  key: $("cl-key"),
  direction: $("cl-direction"),
  input: $("cl-in"),
  error: $("cl-error"),
  out: $("cl-out"),
  copy: $("cl-copy"),
  copyStatus: $("cl-copy-status"),
};

function classicDirection() {
  const checked = document.querySelector('input[name="cl-mode"]:checked');
  return checked && checked.value === "decrypt" ? "decrypt" : "encrypt";
}

function updateClassic() {
  const cipher = cl.cipher.value;
  cl.shiftField.hidden = cipher !== "caesar";
  cl.keyField.hidden = cipher !== "vigenere";
  cl.direction.hidden = cipher === "rot13"; // ROT13 is its own inverse
  const text = cl.input.value;
  let result = "";
  let error = "";
  if (cipher === "caesar") {
    const parsed = parseShift(cl.shift.value);
    if (parsed.ok) result = caesar(text, parsed.shift, classicDirection());
    else error = parsed.error;
  } else if (cipher === "rot13") {
    result = rot13(text);
  } else {
    const parsed = parseVigenereKey(cl.key.value);
    if (parsed.ok) result = vigenere(text, cl.key.value, classicDirection());
    else error = parsed.error;
  }
  showError(cl.error, error);
  cl.out.value = result;
}

for (const el of [cl.cipher, cl.shift, cl.key, cl.input]) el.addEventListener("input", updateClassic);
cl.cipher.addEventListener("change", updateClassic);
for (const radio of document.querySelectorAll('input[name="cl-mode"]')) radio.addEventListener("change", updateClassic);
cl.copy.addEventListener("click", () => copyText(cl.out.value, cl.copyStatus));

updateClassic();
updatePassphraseHints();
