from sklearn.datasets import load_iris
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier, export_text

iris = load_iris()
X_train, X_test, y_train, y_test = train_test_split(
    iris.data, iris.target, test_size=0.3, random_state=0, stratify=iris.target
)

# Nobody writes the rules by hand: the model finds them in the training data.
model = DecisionTreeClassifier(max_depth=2, random_state=0).fit(X_train, y_train)
print(export_text(model, feature_names=iris.feature_names))
print("test accuracy:", round(model.score(X_test, y_test), 3))
