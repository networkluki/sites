import numpy as np

# The first data set in Anscombe's quartet.
x = np.array([10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5])
y = np.array([8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68])

r = np.corrcoef(x, y)[0, 1]
slope, intercept = np.polyfit(x, y, deg=1)  # least-squares line
residuals = y - (intercept + slope * x)

print(f"r = {r:.3f}")
print(f"line: y = {intercept:.2f} + {slope:.3f} * x")
print(f"R squared = {r ** 2:.3f}")
print(f"largest residual = {np.abs(residuals).max():.2f}")
print(f"prediction for x = 15: {intercept + slope * 15:.2f}")
