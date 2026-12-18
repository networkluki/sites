import torch

x = torch.tensor([[1.0, 2.0], [3.0, 4.0]])   # a 2 x 2 tensor
print(x.shape)
print(x @ x)                                 # matrix product
print(x.mean().item())
