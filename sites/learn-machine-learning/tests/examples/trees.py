from sklearn.datasets import make_moons
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

X, y = make_moons(n_samples=400, noise=0.3, random_state=0)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.5, random_state=0)

for depth in (1, 2, 4, 8, None):
    tree = DecisionTreeClassifier(max_depth=depth, random_state=0).fit(X_train, y_train)
    train, test = tree.score(X_train, y_train), tree.score(X_test, y_test)
    print(f"depth {depth!s:>4}: train {train:.3f}, test {test:.3f}")

forest = RandomForestClassifier(n_estimators=200, random_state=0).fit(X_train, y_train)
boosted = GradientBoostingClassifier(random_state=0).fit(X_train, y_train)
print(f"random forest:     test {forest.score(X_test, y_test):.3f}")
print(f"gradient boosting: test {boosted.score(X_test, y_test):.3f}")
