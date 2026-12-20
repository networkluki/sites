// The two small models behind the "Why infrared?" demos. Pure.
// - Redshift: observed wavelength = emitted wavelength × (1 + z) (standard relation).
// - Dust: an ILLUSTRATIVE model only (not data): dust dims short wavelengths much more than long ones.

export const MIN_UM = 0.4;
export const MAX_UM = 28;

/** Slider 0–100 to a wavelength in microns on a logarithmic scale from 0.4 to 28. */
export function sliderToMicrons(v) {
  const x = Math.min(100, Math.max(0, Number(v) || 0)) / 100;
  return MIN_UM * (MAX_UM / MIN_UM) ** x;
}

/** Share of starlight getting through the illustrated cloud (0–1), rising with wavelength. */
export function dustTransmission(microns) {
  const w = Math.max(0.1, Number(microns) || 0.1);
  return Math.exp(-3 * (0.55 / w) ** 1.6);
}

export function redshifted(restMicrons, z) {
  const zz = Math.max(0, Number(z) || 0);
  return restMicrons * (1 + zz);
}

/** Text key for the band: visible below 0.7 µm, near-infrared below 5 µm, else mid-infrared. */
export function bandOf(microns) {
  if (microns < 0.7) return "bandVisible";
  if (microns < 5) return "bandNear";
  return "bandMid";
}
