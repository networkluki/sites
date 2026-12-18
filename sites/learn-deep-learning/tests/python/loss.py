import torch
import torch.nn.functional as F

torch.set_printoptions(precision=4, sci_mode=False)
logits = torch.tensor([[2.0, 1.0, -1.0]])   # one example, three classes
target = torch.tensor([0])                  # the true class

probs = F.softmax(logits, dim=1)
print(probs)
# cross_entropy takes logits and applies log-softmax itself.
print(f"{F.cross_entropy(logits, target).item():.4f}")
print(f"{-torch.log(probs[0, 0]).item():.4f}")   # the same number by hand

# Mean squared error for regression.
print(f"{F.mse_loss(torch.tensor([2.5, 0.0]), torch.tensor([3.0, -0.5])).item():.4f}")
