# Evolution simulator

Creatures with three genes evolve through natural selection:

- **Speed:** limited by body size (at most 0.5 + 0.3 × size).
- **Size:** body size.
- **Sense range:** how far the creature can see.

## Rules

- **Energy:** every tick costs roughly kinetic energy (size³ × speed²) plus a cost for senses. Food gives energy.
- **Reproduction:** with more than 220 energy, a creature splits. The child inherits the genes with Gaussian mutations (rate set by a slider) and a slightly drifting colour.
- **Behaviour:** creatures steer towards the nearest food within their sense range, otherwise wander.
- **Predators (optional):** a creature at least 25 % bigger can eat a smaller one, and smaller ones flee.
- **Disaster:** kills 70 % at random, to show the bottleneck effect.

## Graphs and what they show

The graphs show population, food, and the average of each gene over time.

- Food scarcity favours thrifty, small bodies.
- Predation favours larger size and longer sense range.

Hover a creature to see its genes and generation. A spatial grid keeps neighbour searches fast at up to 40× speed.
