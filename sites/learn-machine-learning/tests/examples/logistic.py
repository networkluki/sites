from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = load_breast_cancer(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0, stratify=y)

model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)).fit(X_train, y_train)
probabilities = model.predict_proba(X_test)  # one column per class; each row sums to 1
print("first three P(class 1):", probabilities[:3, 1].round(3).tolist())
print("predicted classes:     ", model.predict(X_test[:3]).tolist())
print("test accuracy:", round(model.score(X_test, y_test), 3))
print("test log loss:", round(log_loss(y_test, probabilities), 3))
