import { expect, test } from "@playwright/test";
import {
  CHAIN_DIFFICULTY,
  GENESIS_PREV,
  INITIAL_HASHES,
  MAX_DATA,
  blockPayload,
  buildChain,
  createMiner,
  expectedAttempts,
  hashBlock,
  initialChain,
  meetsDifficulty,
  mineRange,
  parseDifficulty,
  sanitizeData,
  sha256Hex,
  validateChain,
} from "../chain.js";
import {
  COMPARISON,
  COMPARISON_SOURCES,
  EDGES,
  HEADER_FIELDS,
  LAYOUTS,
  NODES,
  SOURCES,
  STEPS,
  edgePath,
  headerFieldRects,
  pick,
  rectsOverlap,
} from "../content.js";

const URL = "/sites/crypto-diagram/";

// ---------------- Toy chain ----------------

test.describe("toy blockchain logic", () => {
  test("SHA-256 matches the FIPS 180 test vectors", async () => {
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(await sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    await expect(sha256Hex("x", null)).rejects.toThrow(/Web Crypto/);
  });

  test("the payload covers every field, so changing any field changes the hash", async () => {
    const block = { index: 1, timestamp: 10, prevHash: GENESIS_PREV, nonce: 7, data: "hello" };
    expect(blockPayload(block)).toBe(`1|10|${GENESIS_PREV}|7|hello`);
    const base = await hashBlock(block);
    for (const change of [{ index: 2 }, { timestamp: 11 }, { prevHash: "1".repeat(64) }, { nonce: 8 }, { data: "hello!" }]) {
      expect(await hashBlock({ ...block, ...change }), JSON.stringify(change)).not.toBe(base);
    }
  });

  test("difficulty checks need real hex hashes with enough leading zeros", () => {
    const h = "000" + "a".repeat(61);
    expect(meetsDifficulty(h, 3)).toBe(true);
    expect(meetsDifficulty(h, 4)).toBe(false);
    expect(meetsDifficulty(h, 0)).toBe(true);
    for (const bad of ["000", "000" + "g".repeat(61), "000" + "A".repeat(61), null, 42]) expect(meetsDifficulty(bad, 1)).toBe(false);
    for (const d of [-1, 1.5, 65, Number.NaN, "3"]) expect(meetsDifficulty(h, d)).toBe(false);
    expect(expectedAttempts(3)).toBe(4096);
    expect(parseDifficulty("4")).toBe(4);
    for (const bad of ["0", "6", "2.5", "", "abc", "<b>", null]) expect(parseDifficulty(bad)).toBeNull();
  });

  test("the initial chain is valid and its precomputed nonces are correct", async () => {
    const chain = initialChain();
    const results = await validateChain(chain);
    expect(results.map((r) => r.valid)).toEqual([true, true, true, true]);
    expect(results.map((r) => r.hash)).toEqual([...INITIAL_HASHES]);
    expect(chain[0].prevHash).toBe(GENESIS_PREV);
    for (let i = 1; i < chain.length; i += 1) expect(chain[i].prevHash).toBe(results[i - 1].hash);
    // Rebuilding from scratch finds the same nonces.
    const rebuilt = await buildChain(chain.map(({ timestamp, data }) => ({ timestamp, data })));
    expect(rebuilt.map((b) => b.nonce)).toEqual(chain.map((b) => b.nonce));
  });

  test("tampering with a block invalidates it and every later block", async () => {
    const chain = initialChain();
    chain[1] = { ...chain[1], data: "Alice pays Bob 500 coins" };
    const results = await validateChain(chain);
    expect(results.map((r) => r.valid)).toEqual([true, false, false, false]);
    expect(results[1].pow).toBe(false);
    expect(results[1].reason).toMatch(/proof of work/);
    expect(results[2].link).toBe(false);
    expect(results[2].reason).toMatch(/does not match block #1/);
    expect(results[3].link).toBe(true);
    expect(results[3].parent).toBe(false);
    expect(results[3].reason).toMatch(/invalid block/);
  });

  test("re-mining one block repairs it, but later links stay broken until they are mined too", async () => {
    const chain = initialChain();
    chain[1] = { ...chain[1], data: "Alice pays Bob 500 coins" };
    const found = await mineRange(chain[1], { difficulty: CHAIN_DIFFICULTY });
    chain[1] = { ...chain[1], nonce: found.nonce };
    let results = await validateChain(chain);
    expect(results.map((r) => r.valid)).toEqual([true, true, false, false]);
    for (let i = 2; i < chain.length; i += 1) {
      chain[i] = { ...chain[i], prevHash: results[i - 1].hash };
      chain[i] = { ...chain[i], nonce: (await mineRange(chain[i], { difficulty: CHAIN_DIFFICULTY })).nonce };
      results = await validateChain(chain);
    }
    expect(results.every((r) => r.valid)).toBe(true);
  });

  test("structural problems are detected", async () => {
    const chain = initialChain();
    const wrongGenesis = [{ ...chain[0], prevHash: "f".repeat(64) }, ...chain.slice(1)];
    expect((await validateChain(wrongGenesis))[0].reason).toMatch(/64 zeros/);
    const swapped = [chain[0], chain[2], chain[1], chain[3]];
    expect((await validateChain(swapped)).map((r) => r.valid)).toEqual([true, false, false, false]);
    // A harder difficulty makes the existing proofs of work insufficient.
    const harder = await validateChain(chain, { difficulty: 6 });
    expect(harder[0].pow).toBe(false);
  });

  test("mining finds a nonce at low difficulty and respects limits", async () => {
    const block = { index: 0, timestamp: 1, prevHash: GENESIS_PREV, data: "test", nonce: 0 };
    const result = await mineRange(block, { difficulty: 2 });
    expect(result.found).toBe(true);
    expect(meetsDifficulty(result.hash, 2)).toBe(true);
    expect(await hashBlock({ ...block, nonce: result.nonce })).toBe(result.hash);
    const limited = await mineRange(block, { difficulty: 64, maxAttempts: 25 });
    expect(limited).toMatchObject({ found: false, attempts: 25, nonce: 25 });
    await expect(mineRange(block, { difficulty: -1 })).rejects.toThrow();
    // A fake hash function shows the search order.
    const fake = async (text) => (text.includes("|5|") ? "0".repeat(64) : "f".repeat(64));
    expect((await mineRange(block, { difficulty: 4, hasher: fake })).nonce).toBe(5);
  });

  test("the chunked miner yields between slices and can be stopped", async () => {
    let clock = 0;
    let yields = 0;
    const slow = async (text) => {
      clock += 5; // every hash "takes" 5 ms
      return text.includes("|40|") ? "0".repeat(64) : "f".repeat(64);
    };
    const progress = [];
    const miner = createMiner({
      block: { index: 0, timestamp: 1, prevHash: GENESIS_PREV, data: "x", nonce: 0 },
      difficulty: 1,
      hasher: slow,
      chunkMs: 20,
      now: () => clock,
      yieldFn: async () => {
        yields += 1;
      },
      onProgress: (p) => progress.push(p.status),
    });
    const final = await miner.done;
    expect(final).toMatchObject({ status: "found", nonce: 40, attempts: 41 });
    expect(yields).toBeGreaterThanOrEqual(9); // 4 hashes per 20 ms slice
    expect(progress.at(-1)).toBe("found");

    const endless = createMiner({
      block: { index: 0, timestamp: 1, prevHash: GENESIS_PREV, data: "x", nonce: 0 },
      difficulty: 64,
      hasher: async () => "f".repeat(64),
      chunkMs: 1,
      yieldFn: async () => {
        await new Promise((r) => setTimeout(r, 0));
      },
    });
    setTimeout(() => endless.stop(), 30);
    const stopped = await endless.done;
    expect(stopped.status).toBe("stopped");
    expect(stopped.attempts).toBeGreaterThan(0);
  });

  test("block data from the user is limited and cleaned", () => {
    expect(sanitizeData("a\r\nb\u0000c\u0007")).toBe("a\nbc");
    expect(sanitizeData("x".repeat(500))).toHaveLength(MAX_DATA);
    expect(sanitizeData(null)).toBe("");
    expect(sanitizeData("<img src=x onerror=alert(1)>")).toBe("<img src=x onerror=alert(1)>"); // kept as text, never parsed
  });
});

// ---------------- Content integrity ----------------

test.describe("diagram content", () => {
  const nodeIds = new Set(NODES.map((n) => n.id));
  const edgeIds = new Set(EDGES.map((e) => e.id));

  test("every node has text and known sources; every edge and step refers to real nodes", () => {
    for (const node of NODES) {
      expect(node.label.length, node.id).toBeGreaterThan(2);
      expect(node.text.length, node.id).toBeGreaterThan(60);
      expect(node.sources.length, node.id).toBeGreaterThan(0);
      for (const s of node.sources) expect(SOURCES[s], `${node.id} -> ${s}`).toBeTruthy();
      if (node.parent) expect(nodeIds.has(node.parent)).toBe(true);
    }
    for (const s of COMPARISON_SOURCES) expect(SOURCES[s]).toBeTruthy();
    for (const source of Object.values(SOURCES)) expect(source.url).toMatch(/^https:\/\//);
    for (const edge of EDGES) {
      expect(nodeIds.has(edge.from), edge.id).toBe(true);
      expect(nodeIds.has(edge.to), edge.id).toBe(true);
    }
    expect(STEPS.length).toBe(12);
    for (const step of STEPS) {
      for (const id of step.nodes) expect(nodeIds.has(id), `${step.title}: ${id}`).toBe(true);
      for (const id of step.edges) expect(edgeIds.has(id), `${step.title}: ${id}`).toBe(true);
    }
  });

  test("proof of stake has its own wording where it differs", () => {
    const consensus = NODES.find((n) => n.id === "consensus");
    expect(pick(consensus, "label", "pow")).toBe("Proof of work");
    expect(pick(consensus, "label", "pos")).toBe("Proof of stake");
    expect(pick(consensus, "text", "pos")).toMatch(/32 ETH/);
    expect(pick(NODES.find((n) => n.id === "miner"), "label", "pos")).toBe("Validator");
    expect(pick(STEPS[8], "title", "pos")).toBe("Proof of stake");
    expect(pick({ label: "x" }, "label", "pos")).toBe("x");
    for (const row of COMPARISON) {
      expect(row.pow.length).toBeGreaterThan(3);
      expect(row.pos.length).toBeGreaterThan(3);
    }
  });

  test("no price talk or financial advice", () => {
    const all = JSON.stringify({ NODES, STEPS, COMPARISON, EDGES }).toLowerCase();
    for (const word of ["price", "invest", "profit", "buy ", "sell ", "returns", "financial advice", "moon", "$"]) {
      expect(all.includes(word), word).toBe(false);
    }
  });

  test("layouts place every top-level node inside the view without overlaps", () => {
    for (const [name, layout] of Object.entries(LAYOUTS)) {
      const [, , vw, vh] = layout.viewBox;
      const rects = Object.entries(layout.nodes);
      for (const node of NODES.filter((n) => !n.parent)) expect(layout.nodes[node.id], `${name}: ${node.id}`).toBeTruthy();
      for (const [id, [x, y, w, h]] of rects) {
        expect(x >= 0 && y >= 0 && x + w <= vw && y + h <= vh, `${name}: ${id}`).toBe(true);
      }
      for (let i = 0; i < rects.length; i += 1) {
        for (let j = i + 1; j < rects.length; j += 1) expect(rectsOverlap(rects[i][1], rects[j][1]), `${name}: ${rects[i][0]} / ${rects[j][0]}`).toBe(false);
      }
      const fields = headerFieldRects(layout.nodes.block);
      expect(Object.keys(fields)).toEqual([...HEADER_FIELDS]);
      for (const r of Object.values(fields)) {
        const [bx, by, bw, bh] = layout.nodes.block;
        expect(r[0] >= bx && r[1] >= by && r[0] + r[2] <= bx + bw && r[1] + r[3] <= by + bh).toBe(true);
      }
    }
  });

  test("edge paths connect neighbouring boxes", () => {
    expect(edgePath([0, 0, 10, 50], [40, 0, 10, 50]).d).toBe("M 10 25 L 40 25");
    expect(edgePath([0, 0, 50, 10], [0, 40, 50, 10]).d).toBe("M 25 10 L 25 40");
    expect(edgePath([40, 0, 10, 50], [0, 0, 10, 50]).d).toBe("M 40 25 L 10 25");
    expect(edgePath([0, 0, 20, 20], [100, 100, 20, 20]).axis).toBe("elbow");
  });
});

// ---------------- Browser tests ----------------

function watchConsole(page) {
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function open(page) {
  await page.goto(URL);
  await expect(page.locator("body")).toHaveAttribute("data-ready", "true");
}

const card = (page, i) => page.locator(`.block-card[data-index="${i}"]`);

test.describe("page", () => {
  test("renders the diagram as accessible inline SVG without console errors", async ({ page }) => {
    const problems = watchConsole(page);
    await open(page);
    await expect(page.getByRole("heading", { level: 1, name: "How cryptocurrency works" })).toBeVisible();
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
    const svg = page.locator("svg#diagram");
    await expect(svg).toHaveAttribute("data-layout", "wide");
    await expect(svg.locator("title")).toHaveText(/how a cryptocurrency payment works/i);
    await expect(svg.locator(".node[role=button]")).toHaveCount(NODES.length);
    await expect(svg.locator(".edge")).toHaveCount(EDGES.length);
    await expect(page.locator("#sources-list li")).toHaveCount(Object.keys(SOURCES).length);
    expect(problems).toEqual([]);
  });

  test("step mode walks through the diagram with highlighted paths", async ({ page }) => {
    await open(page);
    const prev = page.getByRole("button", { name: "Previous", exact: true });
    await expect(prev).toBeDisabled();
    await page.getByRole("button", { name: "Start step by step" }).click();
    await expect(page.locator("#step-count")).toHaveText("Step 1 of 12");
    await expect(page.locator("#step-title")).toHaveText("Keys");
    await expect(page.locator("svg#diagram")).toHaveClass(/stepping/);
    await expect(page.locator('.node[data-id="private-key"]')).toHaveClass(/active/);
    await expect(page.locator('.node[data-id="mempool"]')).not.toHaveClass(/active/);
    await expect(page.locator('.edge[data-id="e-keys"]')).toHaveClass(/active/);
    for (let i = 0; i < 4; i += 1) await page.getByRole("button", { name: "Next step" }).click();
    await expect(page.locator("#step-count")).toHaveText("Step 5 of 12");
    await expect(page.locator("#step-title")).toHaveText("Broadcast");
    await expect(page.locator('.edge[data-id="e-broadcast"]')).toHaveClass(/active/);
    await expect(page.locator('.node[data-id="network"]')).toHaveClass(/active/);
    await prev.click();
    await expect(page.locator("#step-title")).toHaveText("Sign");
    for (let i = 0; i < 20; i += 1) {
      const next = page.getByRole("button", { name: "Next step" });
      if (await next.isDisabled()) break;
      await next.click();
    }
    await expect(page.locator("#step-count")).toHaveText("Step 12 of 12");
    await expect(page.getByRole("button", { name: "Next step" })).toBeDisabled();
    await page.getByRole("button", { name: "Show all" }).click();
    await expect(page.locator("#step-count")).toHaveText("Overview");
    await expect(page.locator("svg#diagram")).not.toHaveClass(/stepping/);
  });

  test("selecting a node or header field shows its explanation and sources", async ({ page }) => {
    await open(page);
    await page.locator('.node[data-id="mempool"]').click();
    await expect(page.locator("#info-title")).toHaveText("Mempool");
    await expect(page.locator("#info-text")).toContainText("memory pool");
    await expect(page.locator("#info-sources a").first()).toHaveAttribute("href", /^https:\/\/developer\.bitcoin\.org\//);
    await expect(page.locator('.node[data-id="mempool"]')).toHaveAttribute("aria-pressed", "true");
    // Keyboard: focus a header field and press Enter.
    await page.locator('.node[data-id="merkle-root"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#info-title")).toHaveText("Merkle root");
    await page.locator('.node[data-id="nonce"]').focus();
    await page.keyboard.press(" ");
    await expect(page.locator("#info-title")).toHaveText("Nonce");
    await expect(page.locator('.node[data-id="mempool"]')).toHaveAttribute("aria-pressed", "false");
  });

  test("the proof-of-work / proof-of-stake switch changes labels, text and the comparison", async ({ page }) => {
    await open(page);
    const consensusNode = page.locator('.node[data-id="consensus"]');
    await expect(consensusNode).toContainText("Proof of work");
    await expect(page.locator('.node[data-id="miner"]')).toContainText("Miner");
    await expect(page.locator('#compare-table thead th[data-col="pow"]')).toHaveClass(/current/);
    await consensusNode.click();
    await expect(page.locator("#info-text")).toContainText("nonces");

    await page.getByRole("radio", { name: /Proof of stake/ }).check();
    await expect(page.locator("body")).toHaveAttribute("data-consensus", "pos");
    await expect(page.locator('.node[data-id="consensus"]')).toContainText("Proof of stake");
    await expect(page.locator('.node[data-id="miner"]')).toContainText("Validator");
    await expect(page.locator('.node[data-id="nonce"]')).toHaveClass(/unused/);
    await expect(page.locator("#info-title")).toHaveText("Proof of stake");
    await expect(page.locator("#info-text")).toContainText("32 ETH");
    await expect(page.locator('#compare-table thead th[data-col="pos"]')).toHaveClass(/current/);
    await expect(page.locator('#compare-table thead th[data-col="pow"]')).not.toHaveClass(/current/);
    for (let i = 0; i < 9; i += 1) await page.locator("#step-next").click();
    await expect(page.locator("#step-title")).toHaveText("Proof of stake");
    await page.getByRole("radio", { name: /Proof of work/ }).check();
    await expect(page.locator("#step-title")).toHaveText("Proof of work");
  });

  test("editing a block invalidates it and every later block; mining repairs them", async ({ page }) => {
    const problems = watchConsole(page);
    await open(page);
    await expect(page.locator("#chain-summary")).toContainText("All blocks are valid");
    for (let i = 0; i < 4; i += 1) await expect(card(page, i)).toHaveAttribute("data-valid", "true");
    await page.locator("#block-data-1").fill("Alice pays Bob 500 coins");
    await expect(card(page, 1)).toHaveAttribute("data-valid", "false");
    await expect(card(page, 1).locator(".block-status")).toContainText("proof of work");
    await expect(card(page, 2)).toHaveAttribute("data-valid", "false");
    await expect(card(page, 2).locator(".block-status")).toContainText("does not match block #1");
    await expect(card(page, 3)).toHaveAttribute("data-valid", "false");
    await expect(card(page, 0)).toHaveAttribute("data-valid", "true");
    await expect(page.locator('.link[data-index="2"]')).toHaveAttribute("data-valid", "false");
    await expect(page.locator("#chain-summary")).toHaveText("3 of 4 blocks are invalid.");

    await page.getByRole("button", { name: "Mine block #1" }).click();
    await expect(card(page, 1)).toHaveAttribute("data-valid", "true", { timeout: 20_000 });
    await expect(card(page, 1).locator(".hash.own")).toHaveText(/^000/);
    await expect(card(page, 2)).toHaveAttribute("data-valid", "false");
    await page.getByRole("button", { name: "Mine block #2" }).click();
    await expect(card(page, 2)).toHaveAttribute("data-valid", "true", { timeout: 20_000 });
    await page.getByRole("button", { name: "Mine block #3" }).click();
    await expect(page.locator("#chain-summary")).toContainText("All blocks are valid", { timeout: 20_000 });

    await page.getByRole("button", { name: "Reset the chain" }).click();
    await expect(page.locator("#block-data-1")).toHaveValue("Alice pays Bob 0.5 coins");
    expect(problems).toEqual([]);
  });

  test("block data is treated as text, never as HTML", async ({ page }) => {
    await open(page);
    await page.locator("#block-data-0").fill('<img src=x onerror="document.body.dataset.pwned=1">');
    await expect(card(page, 0)).toHaveAttribute("data-valid", "false");
    await expect(page.locator(".block-card img")).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveAttribute("data-pwned", "1");
  });

  test("toy mining finds a nonce at low difficulty and can be stopped", async ({ page }) => {
    await open(page);
    const section = page.locator("#mine-demo");
    const slider = page.getByRole("slider", { name: "Difficulty" });
    await slider.fill("2");
    await expect(page.locator("#difficulty-value")).toHaveText("2 leading zeros (about 256 tries on average)");
    await page.getByRole("button", { name: "Start mining" }).click();
    await expect(section).toHaveAttribute("data-status", "found", { timeout: 20_000 });
    await expect(page.locator("#mine-hash")).toHaveText(/^00[0-9a-f]{62}$/);
    await expect(page.locator("#mine-result")).toContainText("Found nonce");
    // The found nonce really produces that hash.
    const nonce = Number(await section.getAttribute("data-nonce"));
    const data = await page.locator("#mine-data").inputValue();
    const expected = await hashBlock({ index: 0, timestamp: 1767225600, prevHash: GENESIS_PREV, data, nonce });
    await expect(page.locator("#mine-hash")).toHaveText(expected);

    await slider.fill("5");
    await page.getByRole("button", { name: "Start mining" }).click();
    await expect(section).toHaveAttribute("data-status", "running");
    await expect(page.getByRole("button", { name: "Stop" })).toBeEnabled();
    // The page stays responsive while mining: the comparison table can still be used.
    await page.getByRole("radio", { name: /Proof of stake/ }).check();
    await expect(page.locator("body")).toHaveAttribute("data-consensus", "pos");
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(section).toHaveAttribute("data-status", /stopped|found/);
    await expect(page.getByRole("button", { name: "Start mining" })).toBeEnabled();
  });
});

for (const [width, height] of [
  [360, 740],
  [320, 640],
]) {
  test.describe(`narrow phone ${width} px`, () => {
    test.use({ viewport: { width, height } });
    test("uses the tall diagram and never scrolls sideways", async ({ page }) => {
      const problems = watchConsole(page);
      await open(page);
      await expect(page.locator("svg#diagram")).toHaveAttribute("data-layout", "tall");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      for (const selector of [".back", "svg#diagram", "#step-next", "#step-reset", ".consensus", "#compare-table", ".block-card >> nth=3", "#mine-start", "#sources-list"]) {
        const box = await page.locator(selector).boundingBox();
        expect(box, selector).not.toBeNull();
        expect(box.x, selector).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, selector).toBeLessThanOrEqual(width + 0.5);
      }
      await page.locator('.node[data-id="signature"]').click();
      await expect(page.locator("#info-title")).toHaveText("Digital signature");
      expect(problems).toEqual([]);
    });
  });
}
