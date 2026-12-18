import torch
from torch import nn

torch.manual_seed(0)

# XOR-like data: the label is 1 when the two coordinates have different signs.
X = torch.rand(300, 2) * 2 - 1
y = ((X[:, 0] > 0) != (X[:, 1] > 0)).float().unsqueeze(1)
X_train, y_train, X_val, y_val = X[:200], y[:200], X[200:], y[200:]

model = nn.Sequential(nn.Linear(2, 8), nn.Tanh(), nn.Linear(8, 8), nn.Tanh(), nn.Linear(8, 1))
loss_fn = nn.BCEWithLogitsLoss()           # sigmoid + cross-entropy in one stable step
optimiser = torch.optim.Adam(model.parameters(), lr=0.03)

for epoch in range(1, 301):
    model.train()
    optimiser.zero_grad()
    loss = loss_fn(model(X_train), y_train)
    loss.backward()
    optimiser.step()
    if epoch % 100 == 0:
        model.eval()
        with torch.no_grad():              # no gradients needed for evaluation
            val_logits = model(X_val)
            val_loss = loss_fn(val_logits, y_val)
            accuracy = ((val_logits > 0).float() == y_val).float().mean()
        print(f"epoch {epoch}: train {loss.item():.3f}, val {val_loss.item():.3f}, acc {accuracy.item():.2f}")
