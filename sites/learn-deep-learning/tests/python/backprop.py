import torch

x1, x2, y = torch.tensor(2.0), torch.tensor(-1.0), torch.tensor(1.0)
w1 = torch.tensor(0.5, requires_grad=True)
w2 = torch.tensor(1.5, requires_grad=True)
b = torch.tensor(0.25, requires_grad=True)

p = torch.sigmoid(w1 * x1 + w2 * x2 + b)   # forward pass
loss = (p - y) ** 2
loss.backward()                            # backward pass

print(f"p = {p.item():.4f}, loss = {loss.item():.4f}")
print(f"dL/dw1 = {w1.grad.item():.4f}")
print(f"dL/dw2 = {w2.grad.item():.4f}")
print(f"dL/db  = {b.grad.item():.4f}")
