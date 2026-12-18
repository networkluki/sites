import numpy as np
from sklearn.cluster import KMeans

# Height (cm) and weight (kg) of nine made-up animals; no labels.
points = np.array([
    [20, 4], [22, 5], [25, 4],
    [60, 25], [65, 30], [62, 27],
    [150, 400], [160, 450], [155, 420],
])

model = KMeans(n_clusters=3, n_init=10, random_state=0).fit(points)

print("cluster of each point:", model.labels_.tolist())
print("centroids, lightest first:")
for height, weight in sorted(model.cluster_centers_.tolist(), key=lambda c: c[1]):
    print(f"  height {height:.1f} cm, weight {weight:.1f} kg")
print(f"sum of squared distances: {model.inertia_:.1f}")
