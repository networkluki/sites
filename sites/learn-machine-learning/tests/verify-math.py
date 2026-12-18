#!/usr/bin/env python3
"""Independent check of the page's maths with numpy and scikit-learn.

Not run in CI. It reads the preset data sets from the page's own modules (through
tests/dump-datasets.mjs, so Node.js is needed), computes every quantity the demos show with
numpy / scikit-learn, and stores the results in tests/fixtures.json. The unit tests
(tests/unit.spec.mjs) compare the JavaScript results with these reference values.

    python3 -m venv /path/to/venv && /path/to/venv/bin/pip install numpy scikit-learn
    /path/to/venv/bin/python sites/learn-machine-learning/tests/verify-math.py --write   # update
    /path/to/venv/bin/python sites/learn-machine-learning/tests/verify-math.py           # compare

Without --write the script recomputes everything and fails if fixtures.json differs by more than
1e-9 (relative or absolute) anywhere.
"""
import json
import math
import platform
import subprocess
import sys
from pathlib import Path

import numpy as np
import sklearn
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.linear_model import LinearRegression, LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    log_loss,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import KFold
from sklearn.neighbors import KNeighborsClassifier
from sklearn.preprocessing import MinMaxScaler, PolynomialFeatures, StandardScaler
from sklearn.tree import DecisionTreeClassifier

HERE = Path(__file__).resolve().parent
TARGET = HERE / "fixtures.json"


def load():
    out = subprocess.run(["node", str(HERE / "dump-datasets.mjs")], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def line(d):
    x, y = np.array(d["x"]), np.array(d["y"])
    model = LinearRegression().fit(x.reshape(-1, 1), y)
    slope, intercept = float(model.coef_[0]), float(model.intercept_)
    pred = slope * x + intercept
    # Gradient descent replicated step by step with numpy.
    w = b = 0.0
    trail = []
    for _ in range(25):
        err = w * x + b - y
        w, b = w - 0.1 * 2 * np.mean(err * x), b - 0.1 * 2 * np.mean(err)
        trail.append(float(np.mean((w * x + b - y) ** 2)))
    hessian = 2 / len(x) * np.array([[np.sum(x * x), np.sum(x)], [np.sum(x), len(x)]])
    err0 = -y
    return {
        "slope": slope,
        "intercept": intercept,
        "polyfit": [float(v) for v in np.polyfit(x, y, 1)],
        "bestLoss": float(mean_squared_error(y, pred)),
        "startLoss": float(np.mean(y**2)),
        "gradientAtZero": [float(2 * np.mean(err0 * x)), float(2 * np.mean(err0))],
        "after25": {"w": float(w), "b": float(b), "losses": trail},
        "maxStableRate": float(2 / np.linalg.eigvalsh(hessian).max()),
        "metrics": {
            "mae": float(mean_absolute_error(y, pred)),
            "mse": float(mean_squared_error(y, pred)),
            "rmse": float(math.sqrt(mean_squared_error(y, pred))),
            "r2": float(r2_score(y, pred)),
        },
    }


def scaling(d):
    X, y, q = np.array(d["X"], dtype=float), np.array(d["y"]), np.array([d["query"]], dtype=float)
    out = {}
    for name, scaler in (("none", None), ("standard", StandardScaler()), ("minmax", MinMaxScaler())):
        Xs, qs = (X, q) if scaler is None else (scaler.fit_transform(X), scaler.transform(q))
        knn = KNeighborsClassifier(n_neighbors=3).fit(Xs, y)
        dist, idx = knn.kneighbors(qs)
        out[name] = {
            "query": qs[0].tolist(),
            "label": int(knn.predict(qs)[0]),
            "neighbours": idx[0].tolist(),
            "distances": dist[0].tolist(),
        }
    return out


def threshold(d):
    x, y = np.array(d["x"]), np.array(d["y"])
    values = np.unique(x)
    best = None
    for t in (values[:-1] + values[1:]) / 2:
        acc = float(np.mean((x > t).astype(int) == y))
        if best is None or acc > best[1]:
            best = (float(t), acc)
    return {"threshold": best[0], "accuracy": best[1]}


def logistic(d):
    X, y = np.array(d["X"]), np.array(d["y"])
    model = LogisticRegression(alpha=0, tol=1e-12, max_iter=100000).fit(X, y)
    p = model.predict_proba(X)[:, 1]
    # 100 gradient descent steps at rate 0.5 from zero weights, replicated with numpy.
    w, b = np.zeros(2), 0.0
    for _ in range(100):
        q = 1 / (1 + np.exp(-(X @ w + b)))
        w, b = w - 0.5 * X.T @ (q - y) / len(y), b - 0.5 * np.mean(q - y)
    q = 1 / (1 + np.exp(-(X @ w + b)))
    return {
        "optimum": {"w": model.coef_[0].tolist(), "b": float(model.intercept_[0]), "loss": float(log_loss(y, p))},
        "accuracyAtOptimum": float(accuracy_score(y, model.predict(X))),
        "gradientAtZero": {"w": (X.T @ (0.5 - y) / len(y)).tolist(), "b": float(np.mean(0.5 - y))},
        "lossAtZero": float(log_loss(y, np.full(len(y), 0.5))),
        "after100": {"w": w.tolist(), "b": float(b), "loss": float(log_loss(y, q))},
    }


def knn(d):
    X, y = np.array(d["X"]), np.array(d["y"])
    grid = [[round(-1.5 + 0.25 * i, 2), round(-1.25 + 0.25 * j, 2)] for i in range(17) for j in range(13)]
    out = {"grid": grid, "labels": {}, "votes": {}}
    for k in (1, 3, 4, 5, 15, 25):
        model = KNeighborsClassifier(n_neighbors=k).fit(X, y)
        out["labels"][str(k)] = model.predict(np.array(grid)).tolist()
        out["votes"][str(k)] = np.rint(model.predict_proba(np.array(grid))[:, 1] * k).astype(int).tolist()
    return out


def tree(train, test):
    X, y = np.array(train["X"]), np.array(train["y"])
    Xt, yt = np.array(test["X"]), np.array(test["y"])
    majority = int(np.sum(y == 1) > np.sum(y == 0))
    acc_train = [float(np.mean(y == majority))]
    acc_test = [float(np.mean(yt == majority))]
    leaves = [1]
    root = None
    for depth in range(1, 9):
        model = DecisionTreeClassifier(criterion="gini", max_depth=depth, random_state=0).fit(X, y)
        acc_train.append(float(model.score(X, y)))
        acc_test.append(float(model.score(Xt, yt)))
        leaves.append(int(model.get_n_leaves()))
        if depth == 1:
            t = model.tree_
            root = {
                "feature": int(t.feature[0]),
                "threshold": float(t.threshold[0]),
                "impurity": float(t.impurity[0]),
                "weightedChildImpurity": float(
                    (t.n_node_samples[1] * t.impurity[1] + t.n_node_samples[2] * t.impurity[2]) / t.n_node_samples[0]
                ),
            }
    # scikit-learn breaks ties between equally good splits by a random feature order, so deep
    # levels can differ between random_state values. Depths where 20 seeds agree are "stable":
    # there the page's tree must equal scikit-learn exactly. For every depth the page's tree
    # must also equal the plain numpy tree below, which uses the page's documented tie-breaking
    # (feature 0 before feature 1, then the lowest threshold).
    stable = [True]
    for depth in range(1, 9):
        seen = set()
        for seed in range(20):
            m = DecisionTreeClassifier(criterion="gini", max_depth=depth, random_state=seed).fit(X, y)
            seen.add((float(m.score(X, y)), float(m.score(Xt, yt)), int(m.get_n_leaves())))
        stable.append(len(seen) == 1)

    def gini_of(labels):
        p = np.mean(labels)
        return 1 - p * p - (1 - p) * (1 - p)

    def grow(idx, depth, limit):
        labels = y[idx]
        node = {"label": int(np.sum(labels == 1) > np.sum(labels == 0))}
        if depth >= limit or labels.min() == labels.max():
            return node
        best = None
        for feature in (0, 1):
            values = np.unique(X[idx, feature])
            for t in (values[:-1] + values[1:]) / 2:
                left = X[idx, feature] <= t
                score = (left.sum() * gini_of(labels[left]) + (~left).sum() * gini_of(labels[~left])) / len(idx)
                if best is None or score < best[0] - 1e-12:
                    best = (score, feature, float(t))
        if best is None:
            return node
        node.update(feature=best[1], threshold=best[2])
        node["left"] = grow(idx[X[idx, best[1]] <= best[2]], depth + 1, limit)
        node["right"] = grow(idx[X[idx, best[1]] > best[2]], depth + 1, limit)
        return node

    def predict(node, point):
        while "feature" in node:
            node = node["left"] if point[node["feature"]] <= node["threshold"] else node["right"]
        return node["label"]

    plain_train, plain_test = [], []
    for depth in range(0, 9):
        root_node = grow(np.arange(len(y)), 0, depth)
        plain_train.append(float(np.mean([predict(root_node, p) == v for p, v in zip(X, y)])))
        plain_test.append(float(np.mean([predict(root_node, p) == v for p, v in zip(Xt, yt)])))
    counts = [[5, 5], [9, 1], [10, 0], [3, 7], [1, 0], [72, 48]]
    impurities = []
    for a, c in counts:
        p = np.array([a, c]) / (a + c)
        nz = p[p > 0]
        impurities.append({"counts": [a, c], "gini": float(1 - np.sum(p**2)), "entropy": float(-np.sum(nz * np.log2(nz)) + 0.0)})
    return {
        "train": acc_train, "test": acc_test, "leaves": leaves, "stable": stable, "root": root,
        "plainTrain": plain_train, "plainTest": plain_test, "impurities": impurities,
    }


def scored(d):
    s, y = np.array(d["scores"]), np.array(d["labels"])
    fpr, tpr, thr = roc_curve(y, s, drop_intermediate=False)
    at = {}
    for t in (0.2, 0.35, 0.5, 0.62, 0.8, 1.0):
        pred = (s >= t).astype(int)
        tn, fp, fn, tp = confusion_matrix(y, pred, labels=[0, 1]).ravel()
        has_pos = bool(pred.sum() > 0)
        at[str(t)] = {
            "tp": int(tp), "fp": int(fp), "tn": int(tn), "fn": int(fn),
            "accuracy": float(accuracy_score(y, pred)),
            "precision": float(precision_score(y, pred)) if has_pos else None,
            "recall": float(recall_score(y, pred)),
            "f1": float(f1_score(y, pred)) if (tp + fp + fn) > 0 else None,
            "fpr": float(fp / (fp + tn)),
        }
    return {
        "fpr": fpr.tolist(),
        "tpr": tpr.tolist(),
        "thresholds": [None if not math.isfinite(v) else float(v) for v in thr],
        "auc": float(roc_auc_score(y, s)),
        "at": at,
    }


def kfold():
    out = []
    for n, k in ((10, 5), (10, 3), (23, 4), (7, 7), (120, 5)):
        folds = [test.tolist() for _, test in KFold(n_splits=k).split(np.arange(n))]
        out.append({"n": n, "k": k, "tests": folds})
    return out


def ridge(train, test, degree, lambdas):
    x, y = np.array(train["x"]), np.array(train["y"])
    xt, yt = np.array(test["x"]), np.array(test["y"])
    poly = PolynomialFeatures(degree, include_bias=False)
    X, Xt = poly.fit_transform(x.reshape(-1, 1)), poly.transform(xt.reshape(-1, 1))
    out = []
    for lam in lambdas:
        model = LinearRegression() if lam == 0 else Ridge(alpha=lam, solver="svd")
        model.fit(X, y)
        out.append({
            "lambda": lam,
            "coef": model.coef_.tolist(),
            "intercept": float(model.intercept_),
            "trainMse": float(mean_squared_error(y, model.predict(X))),
            "testMse": float(mean_squared_error(yt, model.predict(Xt))),
        })
    return out


def kmeans(d, starts):
    X = np.array(d["X"])
    start = np.array(starts["3"])
    model = KMeans(n_clusters=3, init=start, n_init=1, algorithm="lloyd", tol=0, max_iter=100).fit(X)
    # One assignment and one update by hand.
    dist = ((X[:, None, :] - start[None, :, :]) ** 2).sum(axis=2)
    labels = dist.argmin(axis=1)
    moved = np.array([X[labels == c].mean(axis=0) for c in range(3)])
    elbow = []
    for k in range(1, 9):
        m = KMeans(n_clusters=k, init=np.array(starts[str(k)]), n_init=1, algorithm="lloyd", tol=0, max_iter=100).fit(X)
        elbow.append(float(m.inertia_))
    return {
        "centroids": model.cluster_centers_.tolist(),
        "labels": model.labels_.tolist(),
        "inertia": float(model.inertia_),
        "firstLabels": labels.tolist(),
        "firstCentroids": moved.tolist(),
        "firstInertia": float(dist.min(axis=1).sum()),
        "elbow": elbow,
    }


def pca(d):
    base = np.array(d["X"])
    out = []
    for angle in (0, 30, 90, 135, -60):
        a = math.radians(angle)
        rot = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
        X = base @ rot.T
        model = PCA(n_components=2).fit(X)
        axis = model.components_[0]
        if axis[0] < 0 or (axis[0] == 0 and axis[1] < 0):
            axis = -axis
        out.append({
            "angle": angle,
            "axis": axis.tolist(),
            "values": model.explained_variance_.tolist(),
            "ratio": float(model.explained_variance_ratio_[0]),
            "mean": model.mean_.tolist(),
            "covariance": [float(v) for v in (np.cov(X.T)[0, 0], np.cov(X.T)[0, 1], np.cov(X.T)[1, 1])],
        })
    return out


def network(d, start):
    X, y = np.array(d["X"]), np.array(d["y"], dtype=float)
    hidden = len(start["w1"])
    flat = np.concatenate([np.array(start["w1"]).ravel(), start["b1"], start["w2"], [start["b2"]]])

    def loss(v):
        w1, b1 = v[: 2 * hidden].reshape(hidden, 2), v[2 * hidden: 3 * hidden]
        w2, b2 = v[3 * hidden: 4 * hidden], v[4 * hidden]
        p = 1 / (1 + np.exp(-(np.tanh(X @ w1.T + b1) @ w2 + b2)))
        return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))

    def numeric(v, h=1e-6):
        g = np.zeros_like(v)
        for i in range(len(v)):
            up, down = v.copy(), v.copy()
            up[i] += h
            down[i] -= h
            g[i] = (loss(up) - loss(down)) / (2 * h)
        return g

    def analytic(v):
        w1, b1 = v[: 2 * hidden].reshape(hidden, 2), v[2 * hidden: 3 * hidden]
        w2, b2 = v[3 * hidden: 4 * hidden], v[4 * hidden]
        h = np.tanh(X @ w1.T + b1)
        p = 1 / (1 + np.exp(-(h @ w2 + b2)))
        dz2 = (p - y) / len(y)
        dz1 = np.outer(dz2, w2) * (1 - h**2)
        return np.concatenate([(dz1.T @ X).ravel(), dz1.sum(axis=0), h.T @ dz2, [dz2.sum()]])

    v = flat.copy()
    losses = []
    for _ in range(50):
        v = v - 0.5 * analytic(v)
        losses.append(loss(v))
    return {
        "startLoss": loss(flat),
        "numericGradient": numeric(flat).tolist(),
        "analyticGradient": analytic(flat).tolist(),
        "lossesAfter50": losses,
        "paramsAfter50": v.tolist(),
    }


def worked(w):
    def run(w1, b1, w2, b2):
        h = math.tanh(w1 * w["x"] + b1)
        p = 1 / (1 + math.exp(-(w2 * h + b2)))
        return h, p, -(w["y"] * math.log(p) + (1 - w["y"]) * math.log(1 - p))

    h, p, loss = run(w["w1"], w["b1"], w["w2"], w["b2"])
    eps = 1e-6
    names = ["w1", "b1", "w2", "b2"]
    grads = {}
    for name in names:
        up = {**w, name: w[name] + eps}
        down = {**w, name: w[name] - eps}
        grads["d" + name] = (run(*(up[n] for n in names))[2] - run(*(down[n] for n in names))[2]) / (2 * eps)
    return {"h": h, "p": p, "loss": loss, **grads}


def build():
    src = load()
    d = src["data"]
    return {
        "versions": {"python": platform.python_version(), "numpy": np.__version__, "scikit-learn": sklearn.__version__},
        "line": line(d["line"]),
        "scaling": scaling(d["scaling"]),
        "threshold": threshold(d["threshold"]),
        "logistic": logistic(d["blobs"]),
        "knn": knn(d["moons"]),
        "tree": tree(d["treeTrain"], d["treeTest"]),
        "scored": scored(d["scored"]),
        "kfold": kfold(),
        "ridge": ridge(d["waveTrain"], d["waveTest"], src["defaults"]["ridgeDegree"], src["defaults"]["ridgeLambdas"]),
        "kmeans": kmeans(d["clusters"], src["kmeansStarts"]),
        "pca": pca(d["cloud"]),
        "network": {name: network(d[name], src["network"][name]) for name in ("xor", "circles")},
        "worked": worked(src["worked"]),
    }


def count(value):
    if isinstance(value, dict):
        return sum(count(v) for v in value.values())
    if isinstance(value, list):
        return sum(count(v) for v in value)
    return 1


def differences(a, b, path=""):
    if isinstance(a, dict) and isinstance(b, dict):
        out = []
        for key in sorted(set(a) | set(b)):
            out += differences(a.get(key), b.get(key), f"{path}.{key}") if key in a and key in b else [f"{path}.{key} missing"]
        return out
    if isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return [f"{path} length {len(a)} != {len(b)}"]
        return [x for i, (u, v) in enumerate(zip(a, b)) for x in differences(u, v, f"{path}[{i}]")]
    if isinstance(a, float) or isinstance(b, float):
        if a is None or b is None or not math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9):
            return [f"{path}: {a} != {b}"]
        return []
    return [] if a == b else [f"{path}: {a} != {b}"]


def main() -> int:
    data = build()
    if "--write" in sys.argv[1:]:
        TARGET.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
        print(f"wrote {TARGET.name}: {count(data) - 3} reference values, versions {data['versions']}")
        return 0
    stored = json.loads(TARGET.read_text(encoding="utf-8"))
    diffs = differences(stored, data)
    for d in diffs[:20]:
        print("DIFF", d)
    if diffs:
        return 1
    print(f"ok: {count(data) - 3} reference values recomputed and equal to fixtures.json {data['versions']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
