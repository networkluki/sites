import torch
from torch import nn
from torch.utils.data import DataLoader, TensorDataset, random_split

torch.manual_seed(0)
X = torch.randn(600, 4)
y = (X[:, 0] * X[:, 1] > 0).long()                      # two classes
train_set, val_set = random_split(TensorDataset(X, y), [480, 120])
train_loader = DataLoader(train_set, batch_size=32, shuffle=True)
val_loader = DataLoader(val_set, batch_size=120)

model = nn.Sequential(nn.Linear(4, 32), nn.ReLU(), nn.Linear(32, 2))
loss_fn = nn.CrossEntropyLoss()
optimiser = torch.optim.Adam(model.parameters(), lr=0.01)

for epoch in range(1, 6):
    model.train()
    for xb, yb in train_loader:                         # one mini-batch at a time
        optimiser.zero_grad()
        loss_fn(model(xb), yb).backward()
        optimiser.step()
    model.eval()
    with torch.no_grad():
        xb, yb = next(iter(val_loader))
        logits = model(xb)
        accuracy = (logits.argmax(dim=1) == yb).float().mean().item()
    print(f"epoch {epoch}: val loss {loss_fn(logits, yb).item():.3f}, val accuracy {accuracy:.2f}")
