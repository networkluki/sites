# Satellite tracker

Satellites on a 3D globe, computed in the browser from current orbital elements.

## How it works

- **Data:** orbital elements as OMM JSON from CelesTrak, one group at a time (space stations, bright satellites, Starlink, GPS, Galileo, weather satellites, launches in the last 30 days). Each group is cached with the Cache API for two hours, as CelesTrak asks of clients.
- **Positions:** SGP4 via satellite.js 6.0.2 (`vendor/`, MIT licence) in a Web Worker (`worker.js`). This keeps all 11,000+ Starlink satellites smooth, updated every 2 seconds. Positions are turned into Earth-fixed coordinates and drawn as points with three.js (the shared copy in `_kit/vendor`). Land outlines come from `_kit/land.js` (Natural Earth).
- **Selected satellite:** shows altitude, speed, inclination, period and position, with the next orbit drawn.
- **Passes:** for a chosen place, the next passes above 10° over three days, at 20-second steps. A pass is marked visible when the Sun is more than 6° below the observer's horizon and the satellite is outside Earth's shadow (a cylinder shadow model with `sunPos`).
- **Security:** a CSP limits network calls to celestrak.org.
