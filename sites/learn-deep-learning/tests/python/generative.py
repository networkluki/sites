import torch
from torch import nn

torch.manual_seed(0)
# Data that really has 2 degrees of freedom, embedded in 8 dimensions.
data = torch.randn(256, 2) @ torch.randn(2, 8)

encoder = nn.Linear(8, 2)                  # compress 8 numbers to a 2-number code
decoder = nn.Linear(2, 8)                  # rebuild the 8 numbers from the code
optimiser = torch.optim.Adam([*encoder.parameters(), *decoder.parameters()], lr=0.01)

for step in range(1001):
    code = encoder(data)
    loss = nn.functional.mse_loss(decoder(code), data)   # reconstruction error
    if step % 500 == 0:
        print(f"step {step}: reconstruction loss {loss.item():.4f}")
    optimiser.zero_grad()
    loss.backward()
    optimiser.step()

print(code.shape)
