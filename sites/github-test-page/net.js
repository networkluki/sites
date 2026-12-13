// Network helpers with a timeout and a size limit. fetch and the timers are
// injected, so Node tests can run them without a network or real time.

import { LIMITS, parseManifestText } from "./manifest.js";

export const MANIFEST_TIMEOUT_MS = 8000;

/** Thrown for failures a visitor should read: timeouts, HTTP errors, oversize bodies. */
export class FetchError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = "FetchError";
    this.kind = kind; // "timeout" | "network" | "http" | "size" | "aborted"
  }
}

const defaultTimers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id),
};

/**
 * GET `url` and read the body as text.
 * Resolves to { status, contentType, text } for any HTTP status;
 * rejects with a FetchError on timeout, network failure, abort or a body
 * larger than `maxBytes`.
 */
export async function fetchText(url, {
  fetchImpl = globalThis.fetch,
  timeoutMs = 10_000,
  maxBytes = LIMITS.bytes,
  accept = "*/*",
  signal,
  timers = defaultTimers,
} = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = timers.setTimeout(() => {
    timedOut = true;
    controller.abort(new FetchError("timeout", `timed out after ${timeoutMs} ms`));
  }, timeoutMs);
  const onAbort = () => controller.abort(signal.reason);
  if (signal?.aborted) onAbort();
  else signal?.addEventListener("abort", onAbort, { once: true });

  const failure = (error) => {
    if (timedOut) return new FetchError("timeout", `timed out after ${timeoutMs} ms`);
    if (signal?.aborted) return new FetchError("aborted", "cancelled");
    if (error instanceof FetchError) return error;
    return new FetchError("network", "could not reach the server");
  };

  try {
    if (controller.signal.aborted) throw failure(controller.signal.reason);
    let response;
    try {
      response = await fetchImpl(url, {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
        credentials: "same-origin",
        redirect: "follow",
        headers: { Accept: accept },
      });
    } catch (error) {
      throw failure(error);
    }
    const length = Number(response.headers.get("content-length"));
    if (Number.isFinite(length) && length > maxBytes) throw new FetchError("size", `the response is larger than ${maxBytes} bytes`);
    let text;
    try {
      text = await response.text();
    } catch (error) {
      throw failure(error);
    }
    if (controller.signal.aborted) throw failure(controller.signal.reason);
    if (text.length > maxBytes) throw new FetchError("size", `the response is larger than ${maxBytes} bytes`);
    return { status: response.status, contentType: response.headers.get("content-type") || "", text };
  } finally {
    timers.clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/**
 * Fetch and validate the manifest. Never rejects: resolves to the result of
 * parseManifestText() or { ok: false, error } with a sentence for the visitor.
 */
export async function loadManifest(url, options = {}) {
  const timeoutMs = options.timeoutMs ?? MANIFEST_TIMEOUT_MS;
  let response;
  try {
    response = await fetchText(url, { ...options, timeoutMs, accept: "application/json" });
  } catch (error) {
    if (error instanceof FetchError && error.kind === "timeout") return { ok: false, error: `The request timed out after ${timeoutMs / 1000} s.` };
    if (error instanceof FetchError && error.kind === "size") return { ok: false, error: "The manifest is too large." };
    if (error instanceof FetchError && error.kind === "aborted") return { ok: false, error: "The request was cancelled." };
    return { ok: false, error: "Could not reach the server." };
  }
  if (response.status !== 200) return { ok: false, error: `The server answered HTTP ${response.status}.` };
  const result = parseManifestText(response.text);
  if (!result.ok) return { ok: false, error: `The manifest is invalid: ${result.error}.` };
  return result;
}
