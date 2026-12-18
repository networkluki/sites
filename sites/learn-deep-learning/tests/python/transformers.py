import torch
import torch.nn.functional as F

torch.set_printoptions(precision=3, sci_mode=False)
tokens = ["mat", "sofa", "floor", "roof", "bed", "chair", "moon", "piano"]
# Made-up scores for the next token, for illustration only (not from a real model).
logits = torch.tensor([3.2, 2.6, 2.3, 1.4, 1.2, 0.9, -0.5, -1.0])

print(F.softmax(logits, dim=0))            # temperature 1
print(F.softmax(logits / 0.5, dim=0))      # lower temperature: sharper
print(F.softmax(logits / 2.0, dim=0))      # higher temperature: flatter

# Top-k: keep the k most likely tokens and renormalise.
top = torch.topk(logits, k=3)
probs = F.softmax(top.values, dim=0)
print([tokens[i] for i in top.indices], probs)

torch.manual_seed(0)
picks = top.indices[torch.multinomial(probs, num_samples=10, replacement=True)]
print(" ".join(tokens[i] for i in picks))
