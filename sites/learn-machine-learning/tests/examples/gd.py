import numpy as np

x = np.array([-2.0, -1.0, 0.0, 1.0, 2.0])
y = np.array([-1.9, -0.4, 1.1, 2.3, 3.9])

w, b, rate = 0.0, 0.0, 0.1
for step in range(1, 201):
    error = w * x + b - y
    # Gradient of the mean squared error with respect to w and b.
    w -= rate * 2 * np.mean(error * x)
    b -= rate * 2 * np.mean(error)
    if step in (1, 10, 200):
        print(f"step {step:3d}: w = {w:.4f}, b = {b:.4f}, loss = {np.mean((w * x + b - y) ** 2):.4f}")

slope, intercept = np.polyfit(x, y, 1)  # the closed-form least-squares answer
print(f"closed form: w = {slope:.4f}, b = {intercept:.4f}")
