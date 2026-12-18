import numpy as np
from scipy.stats import norm

# The share of a normal distribution within 1, 2 and 3 standard deviations.
for k in (1, 2, 3):
    print(f"within {k} sd: {norm.cdf(k) - norm.cdf(-k):.4f}")

rng = np.random.default_rng(seed=1)  # a seed makes the run repeatable

# A skewed population: waiting times with mean 1 (exponential distribution).
population = rng.exponential(scale=1.0, size=100_000)
print(f"population:   mean {population.mean():.2f}, sd {population.std():.2f}")

# 2 000 samples of 30 values each, and the mean of every sample.
means = rng.exponential(scale=1.0, size=(2_000, 30)).mean(axis=1)
print(f"sample means: mean {means.mean():.2f}, sd {means.std():.2f}")
print(f"theory:       sd of the mean = 1 / sqrt(30) = {1 / np.sqrt(30):.2f}")
