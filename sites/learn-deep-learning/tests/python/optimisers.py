import torch


def loss_fn(p):
    # A long narrow valley: shallow along x, steep along y.
    return 0.5 * (p[0] ** 2 + 20 * p[1] ** 2)


def run(make_optimiser, steps=100):
    p = torch.tensor([-4.0, 1.5], requires_grad=True)
    optimiser = make_optimiser([p])
    for _ in range(steps):
        optimiser.zero_grad()      # clear the old gradients
        loss = loss_fn(p)
        loss.backward()            # compute new gradients
        optimiser.step()           # update the parameters
    return loss_fn(p).item()


print(f"SGD      {run(lambda ps: torch.optim.SGD(ps, lr=0.05)):.6f}")
print(f"Momentum {run(lambda ps: torch.optim.SGD(ps, lr=0.05, momentum=0.9)):.6f}")
print(f"RMSProp  {run(lambda ps: torch.optim.RMSprop(ps, lr=0.05, alpha=0.9)):.6f}")
print(f"Adam     {run(lambda ps: torch.optim.Adam(ps, lr=0.05)):.6f}")
