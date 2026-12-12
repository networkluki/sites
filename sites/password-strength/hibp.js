// Have I Been Pwned "Pwned Passwords" range check with k-anonymity:
// only the first 5 hex characters of the password's SHA-1 hash are sent;
// the returned suffixes are compared locally. "Add-Padding: true" asks the
// service to pad the response with fake entries (count 0) so its size does
// not reveal how many real suffixes share the prefix.

export const RANGE_ENDPOINT = "https://api.pwnedpasswords.com/range/";
export const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_CHARS = 2_000_000;
const LINE_RE = /^([0-9A-F]{35}):([0-9]{1,12})$/;
const PREFIX_RE = /^[0-9A-F]{5}$/;

export class PwnedCheckError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "PwnedCheckError";
    this.code = code;
  }
}

export async function sha1Hex(text, subtle = globalThis.crypto?.subtle) {
  if (!subtle || typeof subtle.digest !== "function") {
    throw new PwnedCheckError("unavailable", "This browser cannot compute SHA-1 here (the Web Crypto API needs a secure https:// page).");
  }
  const digest = await subtle.digest("SHA-1", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

export function rangeUrl(prefix) {
  if (!PREFIX_RE.test(prefix)) throw new PwnedCheckError("prefix", "Invalid hash prefix.");
  return `${RANGE_ENDPOINT}${prefix}`;
}

// Parse "SUFFIX:COUNT" lines (CRLF or LF). Any malformed line rejects the
// whole response: better to report an error than a wrong "not found".
export function parseRangeResponse(text) {
  if (typeof text !== "string" || text.length > MAX_RESPONSE_CHARS) {
    throw new PwnedCheckError("response", "The breach-check service sent an unexpected response.");
  }
  const counts = new Map();
  for (const rawLine of text.split("\n")) {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (line === "") continue;
    const match = LINE_RE.exec(line.toUpperCase());
    if (!match) throw new PwnedCheckError("response", "The breach-check service sent an unexpected response.");
    const count = Number(match[2]);
    counts.set(match[1], Math.max(count, counts.get(match[1]) ?? 0));
  }
  if (counts.size === 0) throw new PwnedCheckError("response", "The breach-check service sent an empty response.");
  return counts;
}

// Returns { count, prefix }. count is 0 when the suffix is absent or only
// present as a padding entry.
export async function checkPwnedPassword(password, { fetchImpl = globalThis.fetch, subtle = globalThis.crypto?.subtle, timeoutMs = DEFAULT_TIMEOUT_MS, signal } = {}) {
  if (typeof password !== "string" || password === "") throw new PwnedCheckError("empty", "Type a password first.");
  const hash = await sha1Hex(password, subtle);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onAbort, { once: true });
  }

  try {
    if (controller.signal.aborted) throw new PwnedCheckError("aborted", "The breach check was cancelled.");
    let response;
    try {
      response = await fetchImpl(rangeUrl(prefix), {
        method: "GET",
        headers: { "Add-Padding": "true" },
        signal: controller.signal,
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        mode: "cors",
      });
    } catch (error) {
      if (timedOut) throw new PwnedCheckError("timeout", `The breach check timed out after ${Math.round(timeoutMs / 1000)} seconds. Try again later.`);
      if (controller.signal.aborted) throw new PwnedCheckError("aborted", "The breach check was cancelled.");
      throw new PwnedCheckError("network", "Could not reach the breach-check service (offline, blocked, or the service is down).");
    }
    if (response.status === 429) throw new PwnedCheckError("http", "The breach-check service is rate limiting requests. Try again in a moment.");
    if (!response.ok) throw new PwnedCheckError("http", `The breach-check service answered with HTTP ${response.status}. Try again later.`);
    let text;
    try {
      text = await response.text();
    } catch {
      if (timedOut) throw new PwnedCheckError("timeout", `The breach check timed out after ${Math.round(timeoutMs / 1000)} seconds. Try again later.`);
      throw new PwnedCheckError("network", "The connection to the breach-check service was interrupted.");
    }
    const counts = parseRangeResponse(text);
    return { count: counts.get(suffix) ?? 0, prefix };
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", onAbort);
  }
}
