import statistics

import numpy as np

# Monthly pay in thousand kronor for nine people; one earns far more.
pay = [28, 30, 31, 32, 33, 35, 36, 38, 120]

print(f"mean:   {np.mean(pay):.2f}")
print(f"median: {np.median(pay):.2f}")
print(f"sample standard deviation (n - 1):   {np.std(pay, ddof=1):.2f}")
print(f"population standard deviation (n):   {np.std(pay, ddof=0):.2f}")

q1, q3 = np.percentile(pay, [25, 75])
print(f"quartiles: Q1 = {q1:.1f}, Q3 = {q3:.1f}, IQR = {q3 - q1:.1f}")

print("modes:", statistics.multimode([19, 21, 21, 22, 23, 23]))
