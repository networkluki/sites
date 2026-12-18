from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import cross_val_score, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = load_breast_cancer(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0, stratify=y)
model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))

# 5-fold cross-validation on the training data only.
scores = cross_val_score(model, X_train, y_train, cv=5)
print("fold accuracies:", scores.round(3).tolist(), "mean:", round(scores.mean(), 3))

model.fit(X_train, y_train)
predicted = model.predict(X_test)
print(confusion_matrix(y_test, predicted))  # rows: true class, columns: predicted class
print("precision:", round(precision_score(y_test, predicted), 3))
print("recall:   ", round(recall_score(y_test, predicted), 3))
print("F1:       ", round(f1_score(y_test, predicted), 3))
print("ROC AUC:  ", round(roc_auc_score(y_test, model.predict_proba(X_test)[:, 1]), 3))
