import numpy as np
from sklearn.linear_model import Ridge
from sklearn.model_selection import GridSearchCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures

rng = np.random.default_rng(0)
x = np.sort(rng.uniform(-1, 1, 30))
y = np.sin(3 * x) + rng.normal(0, 0.25, 30)
X = x.reshape(-1, 1)

for alpha in (1e-6, 0.01, 1, 100):
    model = make_pipeline(PolynomialFeatures(9, include_bias=False), Ridge(alpha=alpha)).fit(X, y)
    largest = np.abs(model[-1].coef_).max()
    print(f"alpha = {alpha:<6g} largest |coefficient| = {largest:8.2f}")

# Grid search: try every value with 5-fold cross-validation and keep the best.
search = GridSearchCV(
    make_pipeline(PolynomialFeatures(9, include_bias=False), Ridge()),
    {"ridge__alpha": [1e-6, 1e-4, 0.01, 1, 100]},
    cv=5,
).fit(X, y)
print("best alpha:", search.best_params_["ridge__alpha"])
