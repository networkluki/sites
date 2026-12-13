// Text, sources and layout data for the diagram. Pure data plus small
// lookup helpers, so the content can be checked by unit tests.
//
// Every explanation was checked against the sources listed with it.

export const SOURCES = Object.freeze({
  whitepaper: {
    title: "Satoshi Nakamoto: Bitcoin: A Peer-to-Peer Electronic Cash System (2008)",
    url: "https://bitcoin.org/bitcoin.pdf",
  },
  devTransactions: {
    title: "Bitcoin developer guide: Transactions",
    url: "https://developer.bitcoin.org/devguide/transactions.html",
  },
  devTxReference: {
    title: "Bitcoin developer reference: Transactions (address hashing)",
    url: "https://developer.bitcoin.org/reference/transactions.html",
  },
  devBlockChain: {
    title: "Bitcoin developer guide: Block chain",
    url: "https://developer.bitcoin.org/devguide/block_chain.html",
  },
  devHeaders: {
    title: "Bitcoin developer reference: Block headers",
    url: "https://developer.bitcoin.org/reference/block_chain.html",
  },
  devP2P: {
    title: "Bitcoin developer guide: P2P network (memory pool)",
    url: "https://developer.bitcoin.org/devguide/p2p_network.html",
  },
  devPayments: {
    title: "Bitcoin developer guide: Payment processing (confirmations)",
    url: "https://developer.bitcoin.org/devguide/payment_processing.html",
  },
  bip340: {
    title: "BIP 340: Schnorr Signatures for secp256k1",
    url: "https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki",
  },
  ethPos: {
    title: "ethereum.org: Proof-of-stake (PoS)",
    url: "https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/",
  },
  ethPosVsPow: {
    title: "ethereum.org: Proof-of-stake vs proof-of-work",
    url: "https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/pos-vs-pow/",
  },
  fips180: {
    title: "NIST FIPS 180-4: Secure Hash Standard (SHA-256)",
    url: "https://doi.org/10.6028/NIST.FIPS.180-4",
  },
});

export const CONSENSUS = Object.freeze(["pow", "pos"]);

/**
 * Diagram nodes. `label` may differ per consensus mechanism; `text` is the
 * explanation shown when the node is selected.
 */
export const NODES = Object.freeze([
  {
    id: "private-key",
    label: "Private key",
    sub: "secret 256-bit number",
    text:
      "Every wallet starts with a private key: 256 bits of random data that must stay secret. Whoever knows it can spend the coins it controls. Bitcoin's keys use the secp256k1 elliptic curve.",
    sources: ["devTransactions"],
  },
  {
    id: "public-key",
    label: "Public key",
    sub: "derived from the private key",
    text:
      "The public key is calculated from the private key on the secp256k1 curve. The calculation can be repeated at any time, so it never needs to be stored, but it only works in one direction: the public key can be shared without giving away the private key.",
    sources: ["devTransactions", "bip340"],
  },
  {
    id: "address",
    label: "Address",
    sub: "hash of the public key",
    text:
      "An address is a short, shareable code for receiving coins. For the classic pay-to-public-key-hash (P2PKH) type, the public key is hashed with SHA-256 and then RIPEMD-160, and the result is encoded in Base58 with a version number and a checksum that catches typos. Bob gives this address to Alice.",
    sources: ["devTransactions", "devTxReference"],
  },
  {
    id: "transaction",
    label: "Transaction",
    sub: "inputs → outputs + fee",
    text:
      "Alice's wallet builds a transaction. Its inputs point to earlier outputs she can spend (unspent transaction outputs, UTXOs); its outputs lock amounts to Bob's address and, usually, send the change back to Alice. Whatever input value is not assigned to an output is the transaction fee.",
    sources: ["devTransactions", "whitepaper"],
  },
  {
    id: "signature",
    label: "Digital signature",
    sub: "made with Alice's private key",
    text:
      "Alice signs the transaction with her private key (ECDSA, or Schnorr signatures for newer Taproot outputs). Anyone can verify the signature with her public key, and changing any signed part of the transaction makes the signature invalid, so it cannot be altered on its way through the network.",
    sources: ["devTransactions", "bip340"],
  },
  {
    id: "network",
    label: "Peer-to-peer network",
    sub: "nodes relay and check",
    text:
      "The signed transaction is broadcast to other nodes. There is no central server: every node checks the transaction on its own, for example that the signatures are valid and the coins are not already spent, before passing it on.",
    sources: ["devTransactions", "whitepaper"],
  },
  {
    id: "mempool",
    label: "Mempool",
    sub: "unconfirmed transactions",
    text:
      "Valid transactions that are not yet in a block wait in each node's memory pool (mempool). The mempool is not part of the blockchain: until a transaction is mined it has no permanent status. Fees are paid per byte of transaction data and rise when there is more demand for space in blocks.",
    sources: ["devP2P", "devTransactions"],
  },
  {
    id: "fees",
    label: "Fees & reward",
    sub: "inputs − outputs",
    text:
      "Fee = total inputs − total outputs. In Bitcoin the first transaction of each block (the coinbase) pays the block producer newly created coins plus all fees in the block, and each miner decides which minimum fee to accept. In Ethereum's proof of stake, the priority fee (tip) goes to the validator and the base fee is burned.",
    labels: { pos: "Fees & rewards" },
    sources: ["whitepaper", "devTransactions", "ethPos"],
  },
  {
    id: "miner",
    label: "Miner",
    labels: { pos: "Validator" },
    sub: "builds the next block",
    subs: { pos: "proposes the next block" },
    text:
      "A miner collects transactions from its mempool into a candidate block, adds the coinbase transaction that pays its reward, and then searches for a proof of work.",
    texts: {
      pos:
        "In proof of stake, one validator is chosen pseudo-randomly for each 12-second slot to propose a block. It bundles transactions into the block and broadcasts it; a committee of other validators checks it and votes for it (attestations).",
    },
    sources: ["whitepaper", "devBlockChain", "ethPos"],
  },
  {
    id: "block",
    label: "Block",
    sub: "header + transactions",
    text:
      "A block holds a header and a list of transactions. In Bitcoin only the 80-byte header is hashed (twice with SHA-256) for proof of work. The header commits to everything else: the previous block through its hash and all transactions through the Merkle root.",
    sources: ["devHeaders", "devBlockChain"],
  },
  {
    id: "prev-hash",
    parent: "block",
    label: "Previous block hash",
    text:
      "The double SHA-256 hash of the previous block's header. It links each block to the one before it: if an old block changed, its hash would change and no longer match the value stored in the next block.",
    sources: ["devHeaders", "devBlockChain"],
  },
  {
    id: "merkle-root",
    parent: "block",
    label: "Merkle root",
    text:
      "The transaction IDs are hashed in pairs, the results are paired and hashed again, and so on until a single hash is left: the Merkle root. Changing any transaction changes the Merkle root and so the header. It also lets light wallets check that a transaction is in a block with only a few hashes.",
    sources: ["devBlockChain", "devHeaders", "whitepaper"],
  },
  {
    id: "timestamp",
    parent: "block",
    label: "Timestamp",
    text:
      "Unix time when the miner started hashing the header, according to the miner. It must be later than the median time of the previous 11 blocks, and full nodes reject headers more than two hours in the future by their clock.",
    sources: ["devHeaders"],
  },
  {
    id: "target",
    parent: "block",
    label: "Difficulty target (nBits)",
    labels: { pos: "Difficulty target (PoW only)" },
    text:
      "An encoded threshold: the header hash must be less than or equal to it. Every 2,016 blocks the network compares how long they took with the ideal two weeks and adjusts the target, which keeps the average at about one block every 10 minutes.",
    texts: { pos: "Proof-of-stake chains such as Ethereum have no mining difficulty. The proposer for each slot is chosen by the protocol instead, and its block is accepted when it is valid and correctly signed." },
    sources: ["devBlockChain", "devHeaders", "ethPos"],
  },
  {
    id: "nonce",
    parent: "block",
    label: "Nonce",
    labels: { pos: "Nonce (PoW only)" },
    text:
      "A 32-bit number the miner changes to get a different header hash. If all values have been tried without success, the miner changes the time or the coinbase transaction (which changes the Merkle root) and starts again.",
    texts: { pos: "Without proof of work there is no nonce to search for; a validator does not need to compute hashes to win the right to propose." },
    sources: ["devHeaders", "ethPos"],
  },
  {
    id: "consensus",
    label: "Proof of work",
    labels: { pos: "Proof of stake" },
    sub: "hash below the target",
    subs: { pos: "stake, propose, attest" },
    text:
      "Miners hash the block header again and again with different nonces until the hash is at or below the target. Finding one takes a huge number of attempts, but anyone can check it with a single hash. Nodes follow the valid chain with the most accumulated proof of work.",
    texts: {
      pos:
        "Validators lock up (stake) coins as collateral — on Ethereum at least 32 ETH. Each slot, a pseudo-randomly chosen validator proposes a block and a committee attests to it. Proposing two blocks for one slot or casting contradictory votes can be punished by destroying part of the stake (slashing).",
    },
    sources: ["whitepaper", "devBlockChain", "ethPos", "ethPosVsPow"],
  },
  {
    id: "chain",
    label: "Blockchain",
    sub: "each block points to the previous one",
    text:
      "Each block stores the hash of the block before it, all the way back to the first (genesis) block. To change an old block, an attacker would have to redo its proof of work and that of every block after it, and then overtake the honest chain. Try it in the toy chain below.",
    texts: {
      pos:
        "Each block stores the hash of the block before it. In Ethereum's proof of stake, checkpoint blocks become finalised once validators holding two thirds of the staked ETH vote for them; reverting a finalised block would cost an attacker at least a third of all staked ETH.",
    },
    sources: ["whitepaper", "devBlockChain", "ethPos"],
  },
  {
    id: "confirmations",
    label: "Confirmations",
    sub: "blocks on top of yours",
    text:
      "A transaction has one confirmation when it is in a block, and one more for every block added after it. Each extra block makes replacing it harder. Bitcoin's developer guide advises waiting for at least six confirmations (about an hour) for high-value payments, while noting that the number is somewhat arbitrary.",
    texts: {
      pos:
        "Every new block adds a confirmation, but Ethereum's proof of stake also has finality: once a checkpoint is finalised, its blocks cannot be reverted without a large amount of staked ETH being destroyed.",
    },
    sources: ["devPayments", "ethPos"],
  },
  {
    id: "received",
    label: "Bob's wallet",
    sub: "sees the payment",
    text:
      "Bob's wallet watches the chain for outputs locked to his address and shows them as a spendable balance. To spend them later, he signs a new transaction with his own private key, and the cycle starts again.",
    sources: ["devTransactions"],
  },
]);

export const EDGES = Object.freeze([
  { id: "e-keys", from: "private-key", to: "public-key", label: "derive" },
  { id: "e-address", from: "public-key", to: "address", label: "hash" },
  { id: "e-pay", from: "address", to: "transaction", label: "pay to" },
  { id: "e-sign", from: "transaction", to: "signature", label: "sign" },
  { id: "e-broadcast", from: "signature", to: "network", label: "broadcast" },
  { id: "e-relay", from: "network", to: "mempool", label: "relay" },
  { id: "e-reward", from: "fees", to: "miner", label: "reward" },
  { id: "e-select", from: "mempool", to: "block", label: "select" },
  { id: "e-build", from: "miner", to: "block", label: "build" },
  { id: "e-seal", from: "block", to: "consensus", label: "seal", labels: { pos: "attest" } },
  { id: "e-append", from: "consensus", to: "chain", label: "append" },
  { id: "e-confirm", from: "chain", to: "confirmations", label: "count" },
  { id: "e-receive", from: "confirmations", to: "received", label: "settle" },
]);

/** Step-by-step walk through the diagram. */
export const STEPS = Object.freeze([
  {
    title: "Keys",
    nodes: ["private-key", "public-key"],
    edges: ["e-keys"],
    text: "Bob's wallet creates a random private key and derives the matching public key from it. The private key never leaves the wallet.",
  },
  {
    title: "Address",
    nodes: ["public-key", "address"],
    edges: ["e-address"],
    text: "Hashing the public key gives a short address. Bob shares the address with Alice so she can pay him.",
  },
  {
    title: "Create a transaction",
    nodes: ["address", "transaction"],
    edges: ["e-pay"],
    text: "Alice's wallet spends some of her unspent outputs and creates a new output locked to Bob's address. Any value she leaves unassigned becomes the fee.",
  },
  {
    title: "Sign",
    nodes: ["transaction", "signature"],
    edges: ["e-sign"],
    text: "Alice signs with her private key. The signature proves she may spend the inputs and protects the transaction from changes.",
  },
  {
    title: "Broadcast",
    nodes: ["signature", "network"],
    edges: ["e-broadcast"],
    text: "The signed transaction goes out to the peer-to-peer network. Each node checks it independently before relaying it.",
  },
  {
    title: "Mempool",
    nodes: ["network", "mempool"],
    edges: ["e-relay"],
    text: "Valid transactions wait in the mempool of each node until they are included in a block.",
  },
  {
    title: "Fees",
    nodes: ["fees", "miner"],
    edges: ["e-reward"],
    text: "The fee is the difference between inputs and outputs. It goes to the miner who adds the transaction to a block, and each miner decides which minimum fee it accepts; when demand for block space rises, so do fees.",
    texts: { pos: "The fee is the difference between inputs and outputs. On Ethereum the tip goes to the validator who includes the transaction and the base fee is burned." },
  },
  {
    title: "Build a block",
    nodes: ["mempool", "miner", "block", "prev-hash", "merkle-root", "timestamp", "target", "nonce"],
    edges: ["e-select", "e-build"],
    text: "The miner packs selected transactions into a block. The header records the previous block's hash, the Merkle root of the transactions, a timestamp, the difficulty target and a nonce.",
    texts: { pos: "The validator chosen for this slot packs selected transactions into a block that refers to the previous block by its hash." },
  },
  {
    title: "Proof of work",
    titles: { pos: "Proof of stake" },
    nodes: ["block", "nonce", "target", "consensus"],
    edges: ["e-seal"],
    text: "The miner tries nonce after nonce until the header hash is below the target. The winner broadcasts the block and every node checks the proof with one hash. Try the toy mining demo below.",
    texts: { pos: "A committee of validators checks the proposed block and attests to it. Validators who cheat can lose part of their stake." },
  },
  {
    title: "Add to the chain",
    nodes: ["consensus", "chain"],
    edges: ["e-append"],
    text: "Nodes add the valid block to their copy of the chain and start working on the next one on top of it.",
  },
  {
    title: "Confirmations",
    nodes: ["chain", "confirmations", "received"],
    edges: ["e-confirm", "e-receive"],
    text: "Each new block on top adds a confirmation. Bob's wallet shows the payment, and the more confirmations it has, the harder it is to reverse.",
  },
  {
    title: "Why history is hard to change",
    nodes: ["chain", "block", "prev-hash"],
    edges: [],
    text: "Changing an old block changes its hash, so the next block's previous-hash field no longer matches and every later block becomes invalid. Edit a block in the toy chain below to see it.",
    texts: { pos: "Changing an old block changes its hash and breaks every later link. Once a block is finalised, reverting it would also destroy a large amount of staked ETH." },
  },
]);

/** Comparison of the two consensus mechanisms (shown under the toggle). */
export const COMPARISON = Object.freeze([
  {
    aspect: "Who adds blocks",
    pow: "Miners, who compete by computing hashes.",
    pos: "Validators, who have locked up (staked) coins.",
  },
  {
    aspect: "How the next block is chosen",
    pow: "The first miner to find a header hash below the target wins; more hashing power means more chances (\"one-CPU-one-vote\").",
    pos: "One validator is chosen pseudo-randomly for each 12-second slot; a committee attests to its block.",
  },
  {
    aspect: "What an attack costs",
    pow: "Controlling more than half of all hashing power: hardware and electricity.",
    pos: "A large share of all staked coins, which can be destroyed (slashed). On Ethereum, more than a third of the stake can delay finality.",
  },
  {
    aspect: "Energy use",
    pow: "High: security comes from computation.",
    pos: "Low: ethereum.org reports that the switch cut Ethereum's energy use by about 99.98%.",
  },
  {
    aspect: "When a payment is final",
    pow: "Probabilistic: each new block makes reversal less likely.",
    pos: "Checkpoints are finalised when two thirds of the stake vote for them.",
  },
  {
    aspect: "Example",
    pow: "Bitcoin",
    pos: "Ethereum (since 2022)",
  },
]);

export const COMPARISON_SOURCES = Object.freeze(["whitepaper", "devBlockChain", "ethPos", "ethPosVsPow"]);

/** Diagram layouts. Rectangles are [x, y, width, height] in viewBox units. */
export const LAYOUTS = Object.freeze({
  wide: {
    viewBox: [0, 0, 1060, 620],
    nodes: {
      "private-key": [30, 40, 200, 64],
      "public-key": [290, 40, 200, 64],
      address: [550, 40, 200, 64],
      transaction: [810, 40, 220, 64],
      signature: [810, 170, 220, 64],
      network: [550, 170, 200, 64],
      mempool: [290, 170, 200, 64],
      fees: [30, 170, 200, 64],
      miner: [30, 300, 200, 64],
      block: [290, 290, 440, 168],
      consensus: [810, 300, 220, 80],
      chain: [490, 506, 540, 88],
      confirmations: [260, 518, 180, 64],
      received: [30, 518, 180, 64],
    },
  },
  tall: {
    viewBox: [0, 0, 360, 1504],
    nodes: {
      "private-key": [20, 20, 290, 60],
      "public-key": [20, 116, 290, 60],
      address: [20, 212, 290, 60],
      transaction: [20, 308, 290, 60],
      signature: [20, 404, 290, 60],
      network: [20, 500, 290, 60],
      mempool: [20, 596, 290, 60],
      fees: [20, 692, 290, 60],
      miner: [20, 788, 290, 60],
      block: [20, 884, 290, 176],
      consensus: [20, 1096, 290, 64],
      chain: [20, 1196, 290, 96],
      confirmations: [20, 1328, 290, 60],
      received: [20, 1424, 290, 60],
    },
  },
});

export const HEADER_FIELDS = Object.freeze(["prev-hash", "merkle-root", "timestamp", "target", "nonce"]);

export function nodeById(id) {
  return NODES.find((n) => n.id === id) ?? null;
}

/** Text for a node, step or edge under the chosen consensus mechanism. */
export function pick(item, key, consensus) {
  const plural = { label: "labels", text: "texts", sub: "subs", title: "titles" }[key];
  return item?.[plural]?.[consensus] ?? item?.[key] ?? "";
}

/** Rectangles of the header field rows inside the block node. */
export function headerFieldRects(blockRect) {
  const [x, y, w, h] = blockRect;
  const top = y + 46;
  const rowH = (h - 56) / HEADER_FIELDS.length;
  return Object.fromEntries(HEADER_FIELDS.map((id, i) => [id, [x + 12, top + i * rowH, w - 24, rowH - 4]]));
}

/**
 * Path for an edge between two rectangles: straight when they line up
 * horizontally or vertically, otherwise an elbow around the right-hand side.
 * Returns { d, labelX, labelY } in viewBox units.
 */
export function edgePath(a, b) {
  const [ax, ay, aw, ah] = a;
  const [bx, by, bw, bh] = b;
  const overlapX = Math.min(ax + aw, bx + bw) - Math.max(ax, bx);
  const overlapY = Math.min(ay + ah, by + bh) - Math.max(ay, by);
  if (overlapY > 10) {
    const y = Math.max(ay, by) + overlapY / 2;
    const [x1, x2] = bx >= ax + aw ? [ax + aw, bx] : [ax, bx + bw];
    return { d: `M ${x1} ${y} L ${x2} ${y}`, labelX: (x1 + x2) / 2, labelY: y - 7, axis: "h" };
  }
  if (overlapX > 10) {
    const x = Math.max(ax, bx) + overlapX / 2;
    const [y1, y2] = by >= ay + ah ? [ay + ah, by] : [ay, by + bh];
    return { d: `M ${x} ${y1} L ${x} ${y2}`, labelX: x + 8, labelY: (y1 + y2) / 2 + 4, axis: "v" };
  }
  // Elbow: leave from the bottom of a, then go across and down into the top of b.
  const x1 = ax + aw / 2;
  const y1 = ay + ah;
  const x2 = bx + bw / 2;
  const y2 = by;
  const midY = (y1 + y2) / 2;
  return { d: `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`, labelX: (x1 + x2) / 2, labelY: midY - 6, axis: "elbow" };
}

/** Side route for edges that skip nodes in the tall layout: out to the right margin and back. */
export function sidePath(a, b, margin) {
  const [ax, ay, aw, ah] = a;
  const [bx, by, bw, bh] = b;
  const y1 = ay + ah / 2;
  const y2 = by + bh / 2;
  return { d: `M ${ax + aw} ${y1} L ${margin} ${y1} L ${margin} ${y2} L ${bx + bw} ${y2}`, labelX: margin - 4, labelY: (y1 + y2) / 2, axis: "side" };
}

export function rectsOverlap(a, b) {
  return a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
}
