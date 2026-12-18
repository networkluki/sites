from sklearn.cluster import KMeans
from sklearn.datasets import load_iris, make_blobs
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler

X, _ = make_blobs(n_samples=300, centers=3, cluster_std=1.0, random_state=0)
for k in range(1, 7):
    model = KMeans(n_clusters=k, n_init=10, random_state=0).fit(X)
    print(f"k = {k}: inertia {model.inertia_:8.1f}")  # look for the elbow

# PCA: how much of the variance do the first two directions keep?
iris = StandardScaler().fit_transform(load_iris().data)
pca = PCA(n_components=2).fit(iris)
print("explained variance ratio:", pca.explained_variance_ratio_.round(3).tolist())
