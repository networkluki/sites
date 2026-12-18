import torch
import torch.nn.functional as F

torch.set_printoptions(precision=4, sci_mode=False)
x = torch.tensor([-2.0, -0.5, 0.0, 0.5, 2.0])
print("sigmoid", torch.sigmoid(x))
print("tanh   ", torch.tanh(x))
print("relu   ", F.relu(x))
print("leaky  ", F.leaky_relu(x, negative_slope=0.01))
print("gelu   ", F.gelu(x))

# The derivative of the sigmoid is largest at 0 and almost gone at 10: saturation.
t = torch.tensor([0.0, 10.0], requires_grad=True)
torch.sigmoid(t).sum().backward()
print("sigmoid'", t.grad)
