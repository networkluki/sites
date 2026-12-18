import torch

x = torch.tensor([2.0, -1.0])    # two inputs
w = torch.tensor([0.5, 1.5])     # one weight per input
b = torch.tensor(0.25)           # bias

z = w @ x + b                    # weighted sum plus bias
a = torch.sigmoid(z)             # activation
print(f"z = {z.item():.4f}, a = {a.item():.4f}")

# A layer is many neurons at once: 3 neurons, each with 2 weights and a bias.
layer = torch.nn.Linear(in_features=2, out_features=3)
batch = torch.zeros(4, 2)        # 4 examples with 2 features each
print(layer.weight.shape, layer.bias.shape)
print(layer(batch).shape)
