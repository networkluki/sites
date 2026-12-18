import math

import torch
import torch.nn.functional as F

torch.set_printoptions(precision=3, sci_mode=False)
# One small vector per token: "the", "cat", "sat", "down".
X = torch.tensor([[0.2, 0.1, 0.0], [1.0, 0.2, 0.5], [0.3, 1.0, 0.4], [0.1, 0.9, -0.3]])

scores = X @ X.T / math.sqrt(X.shape[1])   # scaled dot products
weights = F.softmax(scores, dim=1)         # each row sums to 1
print(weights)
print(weights.sum(dim=1))
print(weights @ X)                         # each output is a weighted mix of all tokens

# PyTorch's built-in function gives the same output.
print(torch.allclose(weights @ X, F.scaled_dot_product_attention(X, X, X)))
