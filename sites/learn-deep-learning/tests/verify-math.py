#!/usr/bin/env python3
"""Independent reference values for the page's maths, computed with NumPy and PyTorch.

The page's own JavaScript (activations.js, loss.js, graph.js, mlp.js, optim.js, conv.js,
attention.js, sampling.js) is never used here. Every value below comes from torch (float64,
autograd, torch.optim, torch.nn.functional) for inputs that are either random (fixed seed) or the
page's built-in numbers, read from tests/export-inputs.mjs. The unit tests compare the JavaScript
against tests/fixtures.json.

    python tests/verify-math.py           recompute and compare with tests/fixtures.json
    python tests/verify-math.py --write   recompute and rewrite tests/fixtures.json

Needs numpy, torch and node. Not part of CI.
"""
import json
import math
import pathlib
import subprocess
import sys

import numpy as np
import torch
import torch.nn.functional as F

HERE = pathlib.Path(__file__).resolve().parent
TARGET = HERE / "fixtures.json"
torch.set_default_dtype(torch.float64)
rng = np.random.default_rng(20261218)


def T(value, grad=False):
    return torch.tensor(value, dtype=torch.float64, requires_grad=grad)


def L(tensor):
    return tensor.detach().tolist()


def built_ins():
    out = subprocess.run(["node", str(HERE / "export-inputs.mjs")], capture_output=True, text=True, check=True, timeout=60)
    return json.loads(out.stdout)


# --- Activations ------------------------------------------------------------------------------

ACTIVATIONS = {
    "sigmoid": torch.sigmoid,
    "tanh": torch.tanh,
    "relu": F.relu,
    "leaky": lambda x: F.leaky_relu(x, 0.01),
    "gelu": F.gelu,  # the exact form, x * Phi(x)
}


def activations():
    xs = [-30.0, -6.0, -2.5, -1.0, -0.1, 0.0, 0.1, 1.0, 2.5, 6.0, 30.0] + rng.uniform(-5, 5, 20).tolist()
    out = {"x": xs, "erf": L(torch.erf(T(xs)))}
    for name, fn in ACTIVATIONS.items():
        x = T(xs, grad=True)
        y = fn(x)
        y.sum().backward()
        out[name] = {"f": L(y), "df": L(x.grad)}
    return out


# --- Softmax and losses -----------------------------------------------------------------------

def losses(builtin):
    cases = []
    vectors = [builtin["lossLogits"], builtin["nextLogits"], [1000.0, 1001.0, 1002.0], [-1000.0, 0.0, 1000.0], [0.0, 0.0], [5.0]]
    vectors += [rng.normal(0, 3, n).tolist() for n in (2, 3, 5, 8)]
    for logits in vectors:
        for temperature in (1.0, 0.5, 2.0, 0.1):
            z = T(logits) / temperature
            cases.append({
                "logits": logits,
                "temperature": temperature,
                "softmax": L(F.softmax(z, dim=0)),
                "logSoftmax": L(F.log_softmax(z, dim=0)),
                "crossEntropy": [F.cross_entropy(z.unsqueeze(0), torch.tensor([k])).item() for k in range(len(logits))],
            })
    mse = []
    for n in (1, 2, 6):
        a, b = rng.normal(0, 2, n).tolist(), rng.normal(0, 2, n).tolist()
        mse.append({"predictions": a, "targets": b, "mse": F.mse_loss(T(a), T(b)).item()})
    bce = []
    for z in [-800.0, -30.0, -2.0, 0.0, 0.3, 2.0, 30.0, 800.0] + rng.normal(0, 3, 6).tolist():
        for y in (0, 1):
            bce.append({"z": z, "y": y, "loss": F.binary_cross_entropy_with_logits(T(z), T(float(y))).item()})
    return {"softmax": cases, "mse": mse, "bce": bce}


# --- The worked backpropagation example -------------------------------------------------------

def graph_case(values):
    leaves = {k: T(float(v), grad=True) for k, v in values.items()}
    u1 = leaves["w1"] * leaves["x1"]
    u2 = leaves["w2"] * leaves["x2"]
    s = u1 + u2
    z = s + leaves["b"]
    p = torch.sigmoid(z)
    e = p - leaves["y"]
    loss = e ** 2
    inner = {"u1": u1, "u2": u2, "s": s, "z": z, "p": p, "e": e, "L": loss}
    for node in inner.values():
        node.retain_grad()
    loss.backward()
    nodes = {**leaves, **inner}
    return {
        "inputs": values,
        "values": {k: v.item() for k, v in nodes.items()},
        "grads": {k: v.grad.item() for k, v in nodes.items()},
    }


def graph(builtin):
    cases = [graph_case(builtin["graph"])]
    for _ in range(5):
        cases.append(graph_case({k: float(v) for k, v in zip(["x1", "w1", "x2", "w2", "b", "y"], rng.normal(0, 1.5, 6))}))
    return cases


# --- MLP: loss and gradients by autograd ------------------------------------------------------

def flatten(ws, bs):
    out = []
    for w, b in zip(ws, bs):
        out += w.reshape(-1).tolist() + b.tolist()
    return out


def mlp_case(sizes, activation, n, weight_decay=0.0, dropout=0.0):
    ws = [T(rng.normal(0, 0.8, (sizes[i + 1], sizes[i])), grad=True) for i in range(len(sizes) - 1)]
    bs = [T(rng.normal(0, 0.5, sizes[i + 1]), grad=True) for i in range(len(sizes) - 1)]
    X = rng.uniform(-1, 1, (n, 2))
    y = rng.integers(0, 2, n)
    masks = None
    if dropout > 0:
        masks = [[(rng.uniform(0, 1, width) >= dropout).astype(float).tolist() for width in sizes[1:-1]] for _ in range(n)]
    a = T(X)
    fn = ACTIVATIONS[activation]
    for layer, (w, b) in enumerate(zip(ws, bs)):
        z = a @ w.T + b
        if layer == len(ws) - 1:
            break
        a = fn(z)
        if masks is not None:
            a = a * T([m[layer] for m in masks]) / (1 - dropout)
    logits = z[:, 0]
    loss = F.binary_cross_entropy_with_logits(logits, T(y.astype(float)))
    penalty = 0.5 * weight_decay * sum((w ** 2).sum() for w in ws)
    (loss + penalty).backward()
    return {
        "sizes": sizes,
        "activation": activation,
        "W": [L(w) for w in ws],
        "b": [L(b) for b in bs],
        "X": X.tolist(),
        "y": y.tolist(),
        "weightDecay": weight_decay,
        "dropout": dropout,
        "masks": masks,
        "logits": L(logits),
        "loss": loss.item(),
        "penalty": penalty.item() if torch.is_tensor(penalty) else 0.0,
        "grads": flatten([w.grad for w in ws], [b.grad for b in bs]),
        "params": flatten(ws, bs),
    }


def mlp():
    cases = []
    for activation in ACTIVATIONS:
        cases.append(mlp_case([2, 3, 1], activation, 5))
        cases.append(mlp_case([2, 5, 4, 1], activation, 7, weight_decay=0.01))
        cases.append(mlp_case([2, 6, 6, 1], activation, 6, dropout=0.4))
    cases.append(mlp_case([2, 16, 16, 16, 16, 1], "tanh", 9, weight_decay=0.003, dropout=0.2))
    return cases


def dropout():
    cases = []
    torch.manual_seed(5)
    for p in (0.2, 0.5, 0.8):
        x = T(rng.uniform(0.5, 2, 12))
        out = F.dropout(x, p=p, training=True)
        cases.append({"x": L(x), "p": p, "mask": [0 if v == 0 else 1 for v in L(out)], "out": L(out), "eval": L(F.dropout(x, p=p, training=False))})
    return cases


# --- Optimisers: three steps of torch.optim from the same state ------------------------------

def optimisers():
    start = rng.normal(0, 1, 5).tolist()
    grads = [rng.normal(0, 2, 5).tolist() for _ in range(3)]
    makers = {
        "sgd": (lambda p: torch.optim.SGD([p], lr=0.1), {"lr": 0.1}),
        "momentum": (lambda p: torch.optim.SGD([p], lr=0.1, momentum=0.9), {"lr": 0.1, "momentum": 0.9}),
        "rmsprop": (lambda p: torch.optim.RMSprop([p], lr=0.01, alpha=0.9, eps=1e-8), {"lr": 0.01, "decay": 0.9}),
        "rmsprop99": (lambda p: torch.optim.RMSprop([p], lr=0.01, alpha=0.99, eps=1e-8), {"lr": 0.01, "decay": 0.99}),
        "adam": (lambda p: torch.optim.Adam([p], lr=0.01, betas=(0.9, 0.999), eps=1e-8), {"lr": 0.01}),
        "adamBetas": (lambda p: torch.optim.Adam([p], lr=0.3, betas=(0.8, 0.95), eps=1e-8), {"lr": 0.3, "beta1": 0.8, "beta2": 0.95}),
    }
    out = {"start": start, "grads": grads, "runs": {}}
    for name, (make, options) in makers.items():
        p = T(start, grad=True)
        optimiser = make(p)
        after = []
        for g in grads:
            optimiser.zero_grad()
            p.grad = T(g)
            optimiser.step()
            after.append(L(p))
        rule = {"rmsprop99": "rmsprop", "adamBetas": "adam"}.get(name, name)
        out["runs"][name] = {"optimiser": rule, "options": options, "after": after}
    # Cosine schedule against torch's CosineAnnealingLR.
    p = T([0.0], grad=True)
    optimiser = torch.optim.SGD([p], lr=0.2)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimiser, T_max=20)
    cosine = []
    for _ in range(21):
        cosine.append(optimiser.param_groups[0]["lr"])
        optimiser.step()
        scheduler.step()
    out["cosine"] = {"base": 0.2, "total": 20, "lr": cosine}
    # Gradients of the two race surfaces, by autograd.
    surfaces = {"valley": lambda x, y: 0.5 * (x ** 2 + 20 * y ** 2), "banana": lambda x, y: (1 - x) ** 2 + 10 * (y - x ** 2) ** 2}
    out["surfaces"] = []
    for name, fn in surfaces.items():
        for point in rng.uniform(-2, 2, (4, 2)).tolist():
            xy = T(point, grad=True)
            value = fn(xy[0], xy[1])
            value.backward()
            out["surfaces"].append({"surface": name, "point": point, "f": value.item(), "grad": L(xy.grad)})
    return out


# --- Convolution and pooling ------------------------------------------------------------------

def conv(builtin):
    cases = []
    image = builtin["image"]

    def add(name, img, kernel, stride, padding):
        out = F.conv2d(T(img)[None, None], T(kernel)[None, None], stride=stride, padding=padding)[0, 0]
        cases.append({"name": name, "image": img, "kernel": kernel, "stride": stride, "padding": padding, "out": L(out)})

    for name, kernel in builtin["kernels"].items():
        for stride in (1, 2):
            for padding in (0, 1):
                add(name, image, kernel, stride, padding)
    add("random 5x7, 3x3", rng.normal(0, 1, (5, 7)).tolist(), rng.normal(0, 1, (3, 3)).tolist(), 1, 0)
    add("random 6x6, 2x2, stride 3", rng.normal(0, 1, (6, 6)).tolist(), rng.normal(0, 1, (2, 2)).tolist(), 3, 0)
    add("random 4x9, 3x2, padding 2", rng.normal(0, 1, (4, 9)).tolist(), rng.normal(0, 1, (3, 2)).tolist(), 2, 2)
    add("random 7x7, 5x5, padding 1", rng.normal(0, 1, (7, 7)).tolist(), rng.normal(0, 1, (5, 5)).tolist(), 1, 1)
    pools = []
    for img in (image, rng.normal(0, 1, (7, 9)).tolist()):
        for size, stride in ((2, 2), (3, 3), (2, 1), (3, 2)):
            t = T(img)[None, None]
            pools.append({"image": img, "size": size, "stride": stride, "max": L(F.max_pool2d(t, size, stride)[0, 0]), "avg": L(F.avg_pool2d(t, size, stride)[0, 0])})
    sizes = []
    for n in (1, 5, 7, 12, 28, 32):
        for k in (1, 2, 3, 5, 7):
            for s in (1, 2, 3):
                for p in (0, 1, 2, 3):
                    if n + 2 * p < k or p > k // 2:  # torch requires padding <= half the kernel
                        continue
                    sizes.append([n, k, s, p, F.conv2d(torch.zeros(1, 1, n, n), torch.zeros(1, 1, k, k), stride=s, padding=p).shape[-1]])
    return {"conv": cases, "pool": pools, "sizes": sizes}


# --- Attention --------------------------------------------------------------------------------

def attention(builtin):
    cases = []

    def add(Q, K, V):
        q, k, v = T(Q), T(K), T(V)
        scores = q @ k.T / math.sqrt(q.shape[1])
        weights = F.softmax(scores, dim=1)
        cases.append({"Q": Q, "K": K, "V": V, "scores": L(scores), "weights": L(weights), "output": L(F.scaled_dot_product_attention(q, k, v))})

    X = builtin["attention"]
    add(X, X, X)
    for n, m, d, dv in ((1, 1, 1, 1), (2, 5, 4, 3), (6, 3, 2, 7), (8, 8, 8, 8)):
        add(rng.normal(0, 1.5, (n, d)).tolist(), rng.normal(0, 1.5, (m, d)).tolist(), rng.normal(0, 1, (m, dv)).tolist())
    return cases


# --- Sampling ---------------------------------------------------------------------------------

def sampling(builtin):
    cases = []
    for logits in (builtin["nextLogits"], rng.normal(0, 2, 6).tolist(), [0.5, 0.5, 0.5, 0.1]):
        for temperature in (1.0, 0.5, 2.0, 0.1):
            for k in sorted({1, 2, 3, len(logits)}):
                top = torch.topk(T(logits), k)  # ties are avoided in the inputs except the last, see below
                probs = torch.zeros(len(logits), dtype=torch.float64)
                if logits == [0.5, 0.5, 0.5, 0.1]:
                    # Ties: the page keeps the earlier tokens. Spell that rule out instead of relying on topk.
                    keep = sorted(range(len(logits)), key=lambda i: (-logits[i], i))[:k]
                    probs[keep] = F.softmax(T([logits[i] for i in keep]) / temperature, dim=0)
                else:
                    probs[top.indices] = F.softmax(top.values / temperature, dim=0)
                cases.append({"logits": logits, "temperature": temperature, "topK": k, "probabilities": L(probs)})
    return cases


def build():
    builtin = built_ins()
    return {
        "about": "Reference values from tests/verify-math.py. Do not edit by hand.",
        "versions": {"python": sys.version.split()[0], "numpy": np.__version__, "torch": torch.__version__.split("+")[0]},
        "builtIns": builtin,
        "activations": activations(),
        "losses": losses(builtin),
        "graph": graph(builtin),
        "mlp": mlp(),
        "dropout": dropout(),
        "optimisers": optimisers(),
        "conv": conv(builtin),
        "attention": attention(builtin),
        "sampling": sampling(builtin),
    }


def count(value):
    if isinstance(value, bool):
        return 0
    if isinstance(value, (int, float)):
        return 1
    if isinstance(value, dict):
        return sum(count(v) for v in value.values())
    if isinstance(value, list):
        return sum(count(v) for v in value)
    return 0


def differences(a, b, path="", out=None):
    out = [] if out is None else out
    if isinstance(a, dict) and isinstance(b, dict):
        for key in sorted(set(a) | set(b)):
            if key not in a or key not in b:
                out.append(f"{path}/{key}: only on one side")
            else:
                differences(a[key], b[key], f"{path}/{key}", out)
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            out.append(f"{path}: length {len(a)} != {len(b)}")
        else:
            for i, (x, y) in enumerate(zip(a, b)):
                differences(x, y, f"{path}[{i}]", out)
    elif isinstance(a, float) or isinstance(b, float):
        if not (isinstance(a, (int, float)) and isinstance(b, (int, float)) and abs(a - b) <= 1e-12 * max(1.0, abs(a), abs(b))):
            out.append(f"{path}: {a} != {b}")
    elif a != b:
        out.append(f"{path}: {a!r} != {b!r}")
    return out


def main():
    fresh = build()
    if "--write" in sys.argv[1:]:
        TARGET.write_text(json.dumps(fresh, separators=(",", ":")) + "\n", encoding="utf-8")
        print(f"wrote {TARGET.name}: {count(fresh)} numbers, {fresh['versions']}")
        return
    stored = json.loads(TARGET.read_text(encoding="utf-8"))
    found = differences(stored, fresh)
    if found:
        raise SystemExit("fixtures.json differs from a fresh computation:\n" + "\n".join(found[:20]))
    print(f"fixtures.json matches a fresh computation: {count(fresh)} numbers, {fresh['versions']}")


if __name__ == "__main__":
    main()
