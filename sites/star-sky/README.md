# Night sky now

An all-sky chart for a place and time, computed in the browser.

The chart is a stereographic projection with the zenith in the centre, north up and east to the left, as when you hold a sky chart above your head.

## Data and maths

- **Stars:** 4,100 stars brighter than magnitude 5.8 from the Yale Bright Star Catalogue (5th ed., public domain), coloured by temperature. `sky.js` is generated from the catalogue.
- **Constellations:** lines and label points from d3-celestial by Olaf Frohn (BSD 3-clause, see `LICENSE-d3-celestial.txt`), with Swedish names added.
- **Planets:** JPL "approximate positions of the planets" (Keplerian elements, 1800–2050), converted to RA/Dec and then to altitude and azimuth with local sidereal time.
- **Moon:** a simplified lunar theory (Schlyter, main perturbation terms; about ±1°), with phase and a waxing/waning icon.
- **Sky colour:** follows the Sun's altitude: day, civil, nautical and astronomical twilight, night.

## Features

- Pick a place or use your location.
- Pick a time, or shift it with a ±12 h slider or a time-lapse.
- Hover a star for details.
- Search for a planet, the Moon, a constellation or a named star.
- A list of planets and the Moon with direction and altitude.
