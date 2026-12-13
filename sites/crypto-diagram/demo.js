// DOM for the toy blockchain and the toy miner. All hashing and validation
// logic lives in chain.js.
import {
  CHAIN_DIFFICULTY,
  createMiner,
  expectedAttempts,
  initialChain,
  meetsDifficulty,
  parseDifficulty,
  sanitizeData,
  validateChain,
} from "./chain.js";

const $ = (id) => document.getElementById(id);
const nf = new Intl.NumberFormat("en-GB");

function make(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

// ---------- Toy blockchain ----------

export function createChainDemo() {
  const container = $("chain");
  const summary = $("chain-summary");
  let blocks = initialChain();
  let results = [];
  let validation = 0;
  let mining = null; // index being mined
  const cards = [];

  function build() {
    container.replaceChildren();
    cards.length = 0;
    blocks.forEach((block, i) => {
      if (i > 0) {
        const link = make("div", { className: "link", "aria-hidden": "true", dataset: { index: String(i) } }, [make("span", { text: "prev hash" })]);
        container.append(link);
      }
      const area = make("textarea", { id: `block-data-${i}`, rows: "3", maxlength: "200", spellcheck: "false" });
      area.value = block.data;
      area.addEventListener("input", () => {
        const clean = sanitizeData(area.value);
        if (clean !== area.value) area.value = clean;
        blocks[i] = { ...blocks[i], data: clean };
        revalidate();
      });
      const mine = make("button", { type: "button", className: "mine-block", text: `Mine block #${i}` });
      mine.addEventListener("click", () => mineBlock(i));
      const nonce = make("dd", { className: "nonce" });
      const prev = make("dd", {}, [make("code", { className: "hash prev" })]);
      const hash = make("dd", {}, [make("code", { className: "hash own" })]);
      const status = make("p", { className: "block-status" });
      const card = make("article", { className: "block-card", dataset: { index: String(i) }, "aria-labelledby": `block-title-${i}` }, [
        make("h3", { id: `block-title-${i}`, text: i === 0 ? "Block #0 (genesis)" : `Block #${i}` }),
        make("label", { for: area.id, text: "Data" }),
        area,
        make("dl", {}, [
          make("div", {}, [make("dt", { text: "Nonce" }), nonce]),
          make("div", {}, [make("dt", { text: "Previous hash" }), prev]),
          make("div", {}, [make("dt", { text: "Hash" }), hash]),
        ]),
        status,
        mine,
      ]);
      container.append(card);
      cards.push({ card, area, nonce, prev: prev.firstChild, hash: hash.firstChild, status, mine });
    });
  }

  function paint() {
    let invalid = 0;
    results.forEach((r, i) => {
      const c = cards[i];
      const b = blocks[i];
      c.card.dataset.valid = String(r.valid);
      c.nonce.textContent = nf.format(b.nonce);
      c.prev.textContent = b.prevHash;
      c.hash.textContent = r.hash;
      c.prev.classList.toggle("bad", !r.link);
      c.hash.classList.toggle("bad", !r.pow);
      c.status.textContent = r.valid ? "Valid" : `Invalid: ${r.reason}`;
      c.mine.disabled = mining !== null;
      c.area.disabled = mining !== null;
      if (!r.valid) invalid += 1;
      const link = container.querySelector(`.link[data-index="${i}"]`);
      if (link) link.dataset.valid = String(r.link && results[i - 1]?.valid !== false);
    });
    summary.textContent = invalid === 0 ? "All blocks are valid: every hash starts with 000 and every link matches." : `${invalid} of ${results.length} blocks are invalid.`;
    container.dataset.invalid = String(invalid);
  }

  async function revalidate() {
    const run = ++validation;
    const next = await validateChain(blocks, { difficulty: CHAIN_DIFFICULTY });
    if (run !== validation) return; // a newer edit superseded this result
    results = next;
    paint();
  }

  async function mineBlock(i) {
    if (mining !== null) return;
    mining = i;
    const previous = i === 0 ? blocks[0].prevHash : results[i - 1]?.hash;
    const block = { ...blocks[i], prevHash: i === 0 ? "0".repeat(64) : previous };
    cards[i].status.textContent = "Mining…";
    paint();
    cards[i].status.textContent = "Mining…";
    const miner = createMiner({
      block,
      difficulty: CHAIN_DIFFICULTY,
      onProgress: (p) => {
        if (p.status === "running") cards[i].nonce.textContent = nf.format(p.nonce);
      },
    });
    const result = await miner.done;
    if (result.status === "found") blocks[i] = { ...block, nonce: result.nonce };
    mining = null;
    await revalidate();
    cards[i].mine.focus();
  }

  $("chain-reset").addEventListener("click", () => {
    if (mining !== null) return;
    blocks = initialChain();
    build();
    revalidate();
  });

  build();
  return revalidate();
}

// ---------- Toy miner ----------

export function createMinerDemo() {
  const section = $("mine-demo");
  const ui = {
    data: $("mine-data"),
    difficulty: $("difficulty"),
    difficultyValue: $("difficulty-value"),
    start: $("mine-start"),
    stop: $("mine-stop"),
    nonce: $("mine-nonce"),
    attempts: $("mine-attempts"),
    time: $("mine-time"),
    rate: $("mine-rate"),
    hash: $("mine-hash"),
    result: $("mine-result"),
  };
  let miner = null;

  function difficulty() {
    return parseDifficulty(ui.difficulty.value) ?? 3;
  }

  function describeDifficulty() {
    const d = difficulty();
    ui.difficultyValue.textContent = `${d} leading zero${d === 1 ? "" : "s"} (about ${nf.format(expectedAttempts(d))} tries on average)`;
  }

  function show(p) {
    ui.nonce.textContent = nf.format(p.nonce);
    ui.attempts.textContent = nf.format(p.attempts);
    ui.time.textContent = `${(p.elapsedMs / 1000).toFixed(1)} s`;
    ui.rate.textContent = p.elapsedMs > 0 ? `${nf.format(Math.round((p.attempts * 1000) / p.elapsedMs))} hashes/s` : "–";
    ui.hash.textContent = p.hash || "–";
  }

  function setRunning(on) {
    section.dataset.status = on ? "running" : section.dataset.status;
    ui.start.disabled = on;
    ui.stop.disabled = !on;
    ui.data.disabled = on;
    ui.difficulty.disabled = on;
  }

  async function start() {
    if (miner) return;
    const d = difficulty();
    const data = sanitizeData(ui.data.value);
    ui.data.value = data;
    const block = { index: 0, timestamp: 1767225600, prevHash: "0".repeat(64), data, nonce: 0 };
    ui.result.textContent = `Searching for a hash that starts with ${"0".repeat(d)}…`;
    setRunning(true);
    section.dataset.status = "running";
    miner = createMiner({ block, difficulty: d, onProgress: show });
    const final = await miner.done;
    miner = null;
    show(final);
    section.dataset.status = final.status;
    setRunning(false);
    if (final.status === "found" && meetsDifficulty(final.hash, d)) {
      ui.result.textContent = `Found nonce ${nf.format(final.nonce)} after ${nf.format(final.attempts)} hashes. Anyone can check it with a single hash.`;
      section.dataset.nonce = String(final.nonce);
      ui.start.focus();
    } else if (final.status === "stopped") {
      ui.result.textContent = `Stopped after ${nf.format(final.attempts)} hashes.`;
      ui.start.focus();
    } else {
      ui.result.textContent = "Every 32-bit nonce was tried without success. Change the data and try again.";
    }
  }

  ui.difficulty.addEventListener("input", describeDifficulty);
  ui.start.addEventListener("click", start);
  ui.stop.addEventListener("click", () => miner?.stop());
  describeDifficulty();
}
