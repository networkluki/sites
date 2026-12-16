// The steps of the scale explorer, from one byte to all the data created in a year.
// basis: "exact" (by definition), "standard" (from a specification), "computed" (from the
// stated assumptions), "illustrative" (a typical size, not a measurement) or "fact"
// (from a sourced figure in facts.js).

export const SONG = Object.freeze({ seconds: 240, bitsPerSecond: 256_000 }); // 4 min at 256 kbit/s (assumption)
export const FILM = Object.freeze({ seconds: 7200, bitsPerSecond: 5_000_000 }); // 2 h at 5 Mbit/s (assumption)
export const bytesFor = ({ seconds, bitsPerSecond }) => (seconds * bitsPerSecond) / 8;

export const SCALE_STEPS = [
  { id: "byte", bytes: 1, basis: "exact" },
  { id: "sms", bytes: 140, basis: "standard", fact: "smsBytes" },
  { id: "page", bytes: 2000, basis: "computed" },
  { id: "photo", bytes: 3e6, basis: "illustrative" },
  { id: "song", bytes: bytesFor(SONG), basis: "computed" },
  { id: "film", bytes: bytesFor(FILM), basis: "computed" },
  { id: "bluray", bytes: 25e9, basis: "standard", fact: "blurayCapacity" },
  { id: "phone", bytes: 128e9, basis: "illustrative" },
  { id: "disk", bytes: 24e12, basis: "illustrative" },
  { id: "googleIndex", bytes: 100_000_000 * 1e9, basis: "fact", fact: "googleIndex" },
  { id: "ixDay", bytes: (79e18 / 365), basis: "fact", fact: "decix2025" },
  { id: "ixYear", bytes: 79e18, basis: "fact", fact: "decix2025" },
  { id: "mobileMonth", bytes: 229e18, basis: "fact", fact: "mobileTraffic" },
  { id: "datasphere", bytes: 218_433e18, basis: "fact", fact: "datasphere" },
];

export const STEP_IDS = SCALE_STEPS.map((s) => s.id);
export const stepIndex = (id) => STEP_IDS.indexOf(id);

/** Base-10 logarithm used to place a step on the 3D ladder. */
export const logBytes = (bytes) => Math.log10(bytes);

/** How many times bigger step b is than step a. */
export const ratioBetween = (a, b) => b.bytes / a.bytes;

/** Clamps a step index, used by keyboard navigation (Home/End/arrows). */
export function moveStep(index, delta, length = SCALE_STEPS.length) {
  if (delta === -Infinity) return 0;
  if (delta === Infinity) return length - 1;
  return Math.min(length - 1, Math.max(0, index + delta));
}
