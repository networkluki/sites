from sklearn.datasets import make_moons
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier

X, y = make_moons(n_samples=400, noise=0.3, random_state=0)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.5, random_state=0)

for k in (1, 5, 15, 51, 199):
    model = KNeighborsClassifier(n_neighbors=k).fit(X_train, y_train)
    train = model.score(X_train, y_train)
    test = model.score(X_test, y_test)
    print(f"k = {k:3d}: train accuracy {train:.3f}, test accuracy {test:.3f}")
