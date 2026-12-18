import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_squared_error
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures

# 40 noisy points around a sine curve.
rng = np.random.default_rng(seed=3)
X = rng.uniform(0, 1, size=(40, 1))  # one feature
y = np.sin(2 * np.pi * X[:, 0]) + rng.normal(0, 0.3, size=40)  # the label

# Hold back half of the data. The model never sees it while it learns.
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.5, random_state=0)

for degree in (1, 3, 9):
    model = make_pipeline(PolynomialFeatures(degree), LinearRegression())
    model.fit(X_train, y_train)
    train_error = mean_squared_error(y_train, model.predict(X_train))
    test_error = mean_squared_error(y_test, model.predict(X_test))
    print(f"degree {degree}: training error {train_error:.2f}, test error {test_error:.2f}")
