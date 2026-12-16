// A step-by-step model of a DNS lookup with caching. Pure data and functions.

export const DNS_NODES = ["browser", "stub", "recursive", "root", "tld", "authoritative"];

/** Example TTLs in seconds (each zone chooses its own; these are illustrative values). */
export const EXAMPLE_TTL = Object.freeze({ answer: 3600, tldReferral: 172_800 });

/** The example name and a documentation address (RFC 5737), not a real server. */
export const EXAMPLE = Object.freeze({ name: "www.example.com", address: "192.0.2.10" });

const STEP = (id, from, to, kind) => ({ id, from, to, kind });

const ALL = {
  type: STEP("type", "browser", "browser", "local"),
  stub: STEP("stub", "browser", "stub", "query"),
  toRecursive: STEP("toRecursive", "stub", "recursive", "query"),
  toRoot: STEP("toRoot", "recursive", "root", "query"),
  rootReferral: STEP("rootReferral", "root", "recursive", "referral"),
  toTld: STEP("toTld", "recursive", "tld", "query"),
  tldReferral: STEP("tldReferral", "tld", "recursive", "referral"),
  toAuth: STEP("toAuth", "recursive", "authoritative", "query"),
  authAnswer: STEP("authAnswer", "authoritative", "recursive", "answer"),
  cacheHit: STEP("cacheHit", "recursive", "recursive", "cache"),
  tldCached: STEP("tldCached", "recursive", "recursive", "cache"),
  answer: STEP("answer", "recursive", "stub", "answer"),
  connect: STEP("connect", "browser", "browser", "local"),
};

export const SCENARIOS = ["cold", "warm", "expired"];

/** The steps of one lookup. cold: nothing cached; warm: answer cached; expired: only the .com referral cached. */
export function dnsSteps(scenario) {
  const head = [ALL.type, ALL.stub, ALL.toRecursive];
  const tail = [ALL.answer, ALL.connect];
  if (scenario === "warm") return [...head, ALL.cacheHit, ...tail];
  if (scenario === "expired") return [...head, ALL.tldCached, ALL.toTld, ALL.tldReferral, ALL.toAuth, ALL.authAnswer, ...tail];
  return [...head, ALL.toRoot, ALL.rootReferral, ALL.toTld, ALL.tldReferral, ALL.toAuth, ALL.authAnswer, ...tail];
}

/** Which scenario applies after `elapsedSeconds` since the first lookup (null: never looked up). */
export function scenarioAfter(elapsedSeconds, ttl = EXAMPLE_TTL) {
  if (elapsedSeconds === null || !Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) return "cold";
  if (elapsedSeconds < ttl.answer) return "warm";
  if (elapsedSeconds < ttl.tldReferral) return "expired";
  return "cold";
}

/** Seconds left on a cached record, never below zero. */
export const ttlRemaining = (ttl, elapsed) => Math.max(0, ttl - Math.max(0, elapsed));

/** Number of messages that leave the recursive resolver in a scenario. */
export const upstreamQueries = (scenario) => dnsSteps(scenario).filter((s) => s.from === "recursive" && s.kind === "query").length;
