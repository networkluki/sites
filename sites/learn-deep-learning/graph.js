// A tiny computation graph with reverse-mode differentiation (backpropagation), and the worked
// example used in the backpropagation module: one neuron with a sigmoid and a squared error.
import { sigmoid } from "./activations.js?v=3b202b7b35";
import { InputError, finite } from "./check.js?v=3b202b7b35";

// Each operation: how to compute the value, and the local derivative with respect to each input.
const OPS = Object.freeze({
  mul: { arity: 2, f: (a, b) => a * b, d: (a, b) => [b, a] },
  add: { arity: 2, f: (a, b) => a + b, d: () => [1, 1] },
  sub: { arity: 2, f: (a, b) => a - b, d: () => [1, -1] },
  sigmoid: { arity: 1, f: (a) => sigmoid(a), d: (a) => [sigmoid(a) * (1 - sigmoid(a))] },
  square: { arity: 1, f: (a) => a * a, d: (a) => [2 * a] },
});

/** Inputs of the worked example: prediction p = sigmoid(w1*x1 + w2*x2 + b), loss L = (p - y)^2. */
export const EXAMPLE_INPUTS = Object.freeze({ x1: 2, w1: 0.5, x2: -1, w2: 1.5, b: 0.25, y: 1 });

/** The nodes in the order they are computed. Leaves have no op. */
export const EXAMPLE_NODES = Object.freeze([
  { id: "x1" }, { id: "w1" }, { id: "x2" }, { id: "w2" }, { id: "b" }, { id: "y" },
  { id: "u1", op: "mul", args: ["w1", "x1"] },
  { id: "u2", op: "mul", args: ["w2", "x2"] },
  { id: "s", op: "add", args: ["u1", "u2"] },
  { id: "z", op: "add", args: ["s", "b"] },
  { id: "p", op: "sigmoid", args: ["z"] },
  { id: "e", op: "sub", args: ["p", "y"] },
  { id: "L", op: "square", args: ["e"] },
].map((n) => Object.freeze({ ...n, args: Object.freeze(n.args ?? []) })));

function checkNodes(nodes) {
  if (!Array.isArray(nodes) || nodes.length === 0 || nodes.length > 100) throw new InputError("bad-graph");
  const seen = new Set();
  for (const node of nodes) {
    if (!node || typeof node.id !== "string" || seen.has(node.id)) throw new InputError("bad-graph", "node id");
    if (node.op !== undefined) {
      const op = Object.hasOwn(OPS, node.op) ? OPS[node.op] : null;
      // Arguments must already be defined, which also rules out cycles.
      if (!op || node.args.length !== op.arity || node.args.some((a) => !seen.has(a))) throw new InputError("bad-graph", node.id);
    }
    seen.add(node.id);
  }
}

/** Forward pass: the value of every node, as { id: value }. */
export function forward(nodes, inputs) {
  checkNodes(nodes);
  const values = {};
  for (const node of nodes) {
    if (node.op === undefined) {
      if (!Object.hasOwn(inputs ?? {}, node.id)) throw new InputError("missing-input", node.id);
      values[node.id] = finite(inputs[node.id], node.id);
    } else {
      values[node.id] = finite(OPS[node.op].f(...node.args.map((a) => values[a])), node.id);
    }
  }
  return values;
}

/**
 * Backward pass: d(last node)/d(node) for every node. Walks the nodes in reverse and hands each
 * node's gradient to its inputs, multiplied by the local derivative (the chain rule). A node
 * used in several places gets the sum of the contributions.
 */
export function backward(nodes, values) {
  checkNodes(nodes);
  const grads = Object.fromEntries(nodes.map((n) => [n.id, 0]));
  grads[nodes[nodes.length - 1].id] = 1;
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    if (node.op === undefined) continue;
    const local = OPS[node.op].d(...node.args.map((a) => finite(values[a], a)));
    node.args.forEach((arg, k) => {
      grads[arg] += grads[node.id] * local[k];
    });
  }
  return grads;
}

/**
 * The steps of the stepper: first every computed node in forward order, then every node in
 * reverse order with its gradient. Each step: { phase, id, value, grad }.
 */
export function exampleSteps(nodes = EXAMPLE_NODES, inputs = EXAMPLE_INPUTS) {
  const values = forward(nodes, inputs);
  const grads = backward(nodes, values);
  const steps = [];
  for (const node of nodes) if (node.op !== undefined) steps.push({ phase: "forward", id: node.id, value: values[node.id] });
  for (let i = nodes.length - 1; i >= 0; i--) steps.push({ phase: "backward", id: nodes[i].id, value: values[nodes[i].id], grad: grads[nodes[i].id] });
  return { values, grads, steps };
}
