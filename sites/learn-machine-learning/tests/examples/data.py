from sklearn.datasets import load_wine
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

X, y = load_wine(return_X_y=True)
# Split first. The test set is not looked at until the very end.
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.3, random_state=0, stratify=y)

plain = KNeighborsClassifier(n_neighbors=5).fit(X_train, y_train)
# The pipeline learns the mean and standard deviation from the training data only (no leakage).
scaled = make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=5)).fit(X_train, y_train)
print("k-NN without scaling:", round(plain.score(X_test, y_test), 3))
print("k-NN with scaling:   ", round(scaled.score(X_test, y_test), 3))

# One-hot encoding: one 0/1 column per category.
encoder = OneHotEncoder(sparse_output=False).fit([["red"], ["green"], ["blue"]])
print(encoder.categories_[0].tolist())
print(encoder.transform([["green"], ["red"]]).tolist())
