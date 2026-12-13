// Pure email address validation for the demo signup form. No DOM access.
//
// Pragmatic rules, not a full RFC 5322 parser:
// - at most 254 characters in total (RFC 3696 erratum 1690) and at most 64
//   before the "@" (RFC 5321, section 4.5.3.1.1);
// - the part before "@" uses the characters the HTML standard allows for
//   <input type="email">, without leading, trailing or doubled dots;
// - the domain has at least two labels of letters, digits and hyphens, each at
//   most 63 characters, and ends in a letters-only (or punycode) top-level label.

export const MAX_LENGTH = 254;
export const MAX_LOCAL = 64;
const MAX_LABEL = 63;

const LOCAL_RE = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/;
const LABEL_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
const TLD_RE = /^(?:[A-Za-z]{2,63}|xn--[A-Za-z0-9-]{1,59})$/;

export const MESSAGES = Object.freeze({
  empty: "Enter your email address.",
  long: `That address is longer than ${MAX_LENGTH} characters.`,
  space: "Email addresses cannot contain spaces.",
  at: "Include one @ between the name and the domain, like name@example.com.",
  local: "Check the part before the @.",
  domain: "Check the part after the @, like example.com.",
});

function fail(code) {
  return { ok: false, code, error: MESSAGES[code] };
}

// Returns { ok: true, value } with the domain lower-cased, or { ok: false, code, error }.
export function validateEmail(input) {
  const text = typeof input === "string" ? input.trim() : "";
  if (!text) return fail("empty");
  if (text.length > MAX_LENGTH) return fail("long");
  if (/[\s\u0000-\u001f\u007f]/.test(text)) return fail("space");

  const at = text.indexOf("@");
  if (at === -1 || at !== text.lastIndexOf("@")) return fail("at");
  const local = text.slice(0, at);
  const domain = text.slice(at + 1);

  if (!local || local.length > MAX_LOCAL || !LOCAL_RE.test(local)) return fail("local");
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return fail("local");

  const labels = domain.split(".");
  if (labels.length < 2) return fail("domain");
  if (!labels.every((label) => label.length <= MAX_LABEL && LABEL_RE.test(label))) return fail("domain");
  if (!TLD_RE.test(labels[labels.length - 1])) return fail("domain");

  return { ok: true, value: `${local}@${domain.toLowerCase()}` };
}
