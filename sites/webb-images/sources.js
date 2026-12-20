// The sources behind every fact on the page outside the image records (each image links to its own
// ESA/Webb page). All were read on the date in images.js (UPDATED). Pure data.
const source = (id, title, publisher, url) => Object.freeze({ id, title, publisher, url });
const esa = (path) => `https://esawebb.org/${path}`;

export const SOURCES = Object.freeze([
  source("factsheet", "Fact Sheet", "ESA/Webb", esa("about/general/fact-sheet/")),
  source("orbit", "Orbit", "ESA/Webb", esa("about/general/orbit/")),
  source("mirrors", "Webb's Mirrors", "ESA/Webb", esa("about/general/mirrors/")),
  source("processing", "Image Processing", "ESA/Webb", esa("about/general/image-processing/")),
  source("nircam", "NIRCam — the Near-InfraRed Camera", "ESA/Webb", esa("about/instruments/nircam/")),
  source("miri", "MIRI — the Mid-InfraRed Instrument", "ESA/Webb", esa("about/instruments/miri/")),
  source("nirspec", "NIRSpec — the Near-InfraRed Spectrograph", "ESA/Webb", esa("about/instruments/nirspec/")),
  source("niriss", "NIRISS — the Near-InfraRed Imager and Slitless Spectrograph", "ESA/Webb", esa("about/instruments/niriss/")),
  source("copyright", "Usage of ESA/Webb Images, Videos and Web Texts", "ESA/Webb", esa("copyright/")),
  source("ccby", "Attribution 4.0 International (CC BY 4.0)", "Creative Commons", "https://creativecommons.org/licenses/by/4.0/"),
]);

export const SOURCE_IDS = Object.freeze(SOURCES.map((s) => s.id));
const BY_ID = new Map(SOURCES.map((s) => [s.id, s]));
export const getSource = (id) => BY_ID.get(id) ?? null;

/** Only plain https links are ever put on the page. */
export function isSafeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
