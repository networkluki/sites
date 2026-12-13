// A toy blockchain for teaching: SHA-256 (via Web Crypto) over a text form of
// each block, hash links between blocks and a tiny proof of work counted in
// leading zero hex digits. Not real Bitcoin: Bitcoin hashes an 80-byte binary
// header twice with SHA-256 against a vastly harder target.
//
// No DOM access. The hash function is injectable so tests can count calls.

export const GENESIS_PREV = "0".repeat(64);
export const CHAIN_DIFFICULTY = 3;
export const MIN_DIFFICULTY = 1;
export const MAX_DIFFICULTY = 5;
export const MAX_DATA = 200;
export const MAX_NONCE = 0xffffffff; // like Bitcoin's 32-bit nonce field

const HASH_RE = /^[0-9a-f]{64}$/;

/** SHA-256 of a UTF-8 string as lowercase hex. */
export async function sha256Hex(text, subtle = globalThis.crypto?.subtle) {
  if (!subtle) throw new Error("Web Crypto is not available");
  const bytes = new TextEncoder().encode(String(text));
  const digest = await subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Keep user-entered block data short and free of control characters (newlines are kept). */
export function sanitizeData(text) {
  if (typeof text !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return text.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").slice(0, MAX_DATA);
}

/** Canonical text that is hashed for a block. */
export function blockPayload({ index, timestamp, prevHash, nonce, data }) {
  return `${index}|${timestamp}|${prevHash}|${nonce}|${data}`;
}

export function hashBlock(block, hasher = sha256Hex) {
  return hasher(blockPayload(block));
}

export function isDifficulty(d) {
  return Number.isInteger(d) && d >= 0 && d <= 64;
}

/** True if the hash is 64 hex digits starting with `difficulty` zeros. */
export function meetsDifficulty(hash, difficulty) {
  if (typeof hash !== "string" || !HASH_RE.test(hash) || !isDifficulty(difficulty)) return false;
  return hash.startsWith("0".repeat(difficulty));
}

/** Average number of attempts to find a hash with d leading zero hex digits. */
export function expectedAttempts(d) {
  return isDifficulty(d) ? 16 ** d : Number.NaN;
}

export function parseDifficulty(value) {
  const n = typeof value === "number" ? value : /^\d+$/.test(String(value ?? "").trim()) ? Number(value) : Number.NaN;
  return Number.isInteger(n) && n >= MIN_DIFFICULTY && n <= MAX_DIFFICULTY ? n : null;
}

/**
 * Validate a chain. Every block is checked against its recomputed hash:
 * - pow:    the hash meets the difficulty,
 * - link:   prevHash equals the previous block's hash (zeros for the first block),
 * - parent: every earlier block is valid.
 * Returns one result per block with the hash and a reason when invalid.
 */
export async function validateChain(blocks, { difficulty = CHAIN_DIFFICULTY, hasher = sha256Hex } = {}) {
  const results = [];
  let previousHash = GENESIS_PREV;
  let parentValid = true;
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const hash = await hashBlock(block, hasher);
    const pow = meetsDifficulty(hash, difficulty);
    const link = block.prevHash === previousHash && block.index === i;
    const parent = parentValid;
    const valid = pow && link && parent;
    let reason = "";
    if (!link) reason = i === 0 ? "The first block must point to 64 zeros." : `Its previous-hash field does not match block #${i - 1}.`;
    else if (!pow) reason = `Its hash does not start with ${"0".repeat(difficulty)}: the proof of work is no longer valid.`;
    else if (!parent) reason = "It builds on an invalid block.";
    results.push({ index: i, hash, pow, link, parent, valid, reason });
    previousHash = hash;
    parentValid = valid;
  }
  return results;
}

/**
 * Search nonces from startNonce until the block hash meets the difficulty,
 * maxAttempts hashes have been tried, the time budget runs out or the nonce
 * range ends. Returns { found, nonce, hash, attempts, exhausted }.
 * When found is false, nonce is the next nonce to try.
 */
export async function mineRange(block, { difficulty, hasher = sha256Hex, startNonce = 0, maxAttempts = Infinity, timeBudgetMs = Infinity, now = () => performance.now() } = {}) {
  if (!isDifficulty(difficulty)) throw new Error("invalid difficulty");
  const started = now();
  let nonce = Math.max(0, Math.floor(startNonce));
  let attempts = 0;
  let hash = "";
  while (attempts < maxAttempts && nonce <= MAX_NONCE) {
    hash = await hashBlock({ ...block, nonce }, hasher);
    attempts += 1;
    if (meetsDifficulty(hash, difficulty)) return { found: true, nonce, hash, attempts, exhausted: false };
    nonce += 1;
    if (now() - started >= timeBudgetMs) break;
  }
  return { found: false, nonce, hash, attempts, exhausted: nonce > MAX_NONCE };
}

/** Yield to the event loop so the page can paint and handle input between chunks. */
export function nextTask() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Chunked miner: runs mineRange in short time slices and yields between them,
 * so mining never freezes the page. Calls onProgress after each chunk and
 * resolves with the final state: { status: "found" | "stopped" | "exhausted", ... }.
 */
export function createMiner({ block, difficulty, hasher = sha256Hex, chunkMs = 14, yieldFn = nextTask, now = () => performance.now(), onProgress = () => {} }) {
  let stopped = false;
  let attempts = 0;
  let nonce = 0;
  let lastHash = "";
  const started = now();
  const done = (async () => {
    for (;;) {
      if (stopped) return { status: "stopped", attempts, nonce, hash: lastHash, elapsedMs: now() - started };
      const result = await mineRange(block, { difficulty, hasher, startNonce: nonce, timeBudgetMs: chunkMs, now });
      attempts += result.attempts;
      lastHash = result.hash;
      if (result.found) {
        const final = { status: "found", attempts, nonce: result.nonce, hash: result.hash, elapsedMs: now() - started };
        onProgress(final);
        return final;
      }
      nonce = result.nonce;
      if (result.exhausted) return { status: "exhausted", attempts, nonce, hash: lastHash, elapsedMs: now() - started };
      onProgress({ status: "running", attempts, nonce, hash: lastHash, elapsedMs: now() - started });
      await yieldFn();
    }
  })();
  return {
    done,
    stop() {
      stopped = true;
    },
    get stopped() {
      return stopped;
    },
  };
}

/** The starting toy chain. Nonces were found in advance for CHAIN_DIFFICULTY (checked by the tests). */
export const INITIAL_BLOCKS = Object.freeze([
  { index: 0, timestamp: 1767225600, data: "Genesis: the first block of this toy chain", nonce: 0 },
  { index: 1, timestamp: 1767226200, data: "Alice pays Bob 0.5 coins", nonce: 0 },
  { index: 2, timestamp: 1767226800, data: "Bob pays Carol 0.2 coins", nonce: 0 },
  { index: 3, timestamp: 1767227400, data: "Carol pays Dan 0.1 coins", nonce: 0 },
]);

/** Build a valid chain from block contents, mining every nonce (used to precompute INITIAL_NONCES). */
export async function buildChain(contents, { difficulty = CHAIN_DIFFICULTY, hasher = sha256Hex } = {}) {
  const blocks = [];
  let prevHash = GENESIS_PREV;
  for (const c of contents) {
    const block = { index: blocks.length, timestamp: c.timestamp, data: c.data, prevHash, nonce: 0 };
    const result = await mineRange(block, { difficulty, hasher });
    if (!result.found) throw new Error("no nonce found");
    block.nonce = result.nonce;
    blocks.push(block);
    prevHash = result.hash;
  }
  return blocks;
}

/** Initial chain with precomputed nonces and links (no mining needed at page load). */
export function initialChain(nonces = INITIAL_NONCES, hashes = INITIAL_HASHES) {
  return INITIAL_BLOCKS.map((b, i) => ({ ...b, nonce: nonces[i], prevHash: i === 0 ? GENESIS_PREV : hashes[i - 1] }));
}

export const INITIAL_NONCES = Object.freeze([1948, 530, 10357, 1734]);
export const INITIAL_HASHES = Object.freeze([
  "000853a65ee4d56acffc8ba5d6a538879b937900cfc0e3863dd6bfb9be817c02",
  "000d927a8d0b8e69b0cba662cc9de0b8641883eaac27419f899b02361a10a775",
  "000d1f6a30a1e2f7d0595310ada930166524346335dff07a557ea973a45a81f4",
  "00099d3fd97a0e44e1ce90c47be3cf0f3230c156c7da80d592fbd44bfebaff14",
]);
