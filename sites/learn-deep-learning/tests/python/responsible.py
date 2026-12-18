import numpy as np

# Invented labels and predictions for two groups, to show the calculation.
y_true = np.array([1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1])
y_pred = np.array([1, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1])
group = np.array(["a"] * 8 + ["b"] * 4)

print(f"overall accuracy: {(y_true == y_pred).mean():.2f}")
for g in ["a", "b"]:
    mask = group == g
    print(f"group {g}: n = {mask.sum()}, accuracy = {(y_true[mask] == y_pred[mask]).mean():.2f}")
