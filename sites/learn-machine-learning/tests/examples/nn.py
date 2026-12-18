import numpy as np

X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=float)
y = np.array([[0], [1], [1], [0]], dtype=float)  # XOR

rng = np.random.default_rng(1)
W1, b1 = rng.normal(size=(2, 4)), np.zeros(4)  # 2 inputs -> 4 hidden neurons
W2, b2 = rng.normal(size=(4, 1)), np.zeros(1)  # 4 hidden -> 1 output

for epoch in range(1, 5001):
    h = np.tanh(X @ W1 + b1)                    # forward pass
    p = 1 / (1 + np.exp(-(h @ W2 + b2)))
    dz2 = (p - y) / len(X)                      # backward pass (log loss + sigmoid)
    dz1 = (dz2 @ W2.T) * (1 - h**2)
    W2 -= 0.5 * h.T @ dz2
    b2 -= 0.5 * dz2.sum(axis=0)
    W1 -= 0.5 * X.T @ dz1
    b1 -= 0.5 * dz1.sum(axis=0)
    if epoch in (1, 100, 1000, 5000):
        loss = -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))
        print(f"epoch {epoch:4d}: loss {loss:.4f}")

print("predictions:", p.round(2).ravel().tolist())
