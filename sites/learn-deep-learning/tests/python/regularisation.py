import torch
from torch import nn

torch.manual_seed(0)
drop = nn.Dropout(p=0.5)
x = torch.ones(8)

drop.train()                 # training mode: units are dropped, the rest scaled by 1 / (1 - p)
print(drop(x))
drop.eval()                  # evaluation mode: dropout does nothing
print(drop(x))

model = nn.Sequential(nn.Linear(2, 16), nn.ReLU(), nn.Dropout(0.3), nn.Linear(16, 1))
# Weight decay is an argument of the optimiser.
optimiser = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=0.01)
print(optimiser.defaults["weight_decay"])
