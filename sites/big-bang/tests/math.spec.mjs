// Unit tests of the maths (no browser): every function against the independent reference values
// in fixtures.json, which tests/verify-math.py computes with NumPy, SciPy and Astropy.
// Tolerances (relative): 1e-12 for closed formulas, 1e-8 for integrals and their inverses.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import * as bb from "../blackbody.js";
import * as k from "../constants.js";
import * as cosmo from "../cosmology.js";
import { GALAXIES, GALAXY_COUNT, FIELD, MIN_SEPARATION, makeField, recession, seededRandom } from "../galaxies.js";
import { COMPOSITION, ELEMENTS, EPOCHS, epochAt, getEpoch } from "../story.js";
import * as thermal from "../thermal.js";

const fx = JSON.parse(readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"));
const CLOSED = fx.tolerance.closed_form;
const INTEGRAL = fx.tolerance.integral;

/** Relative closeness, with a clear message. */
function close(actual, expected, tolerance, label = "") {
  expect(Number.isFinite(actual), `${label}: ${actual} is not finite`).toBe(true);
  const error = expected === 0 ? Math.abs(actual) : Math.abs(actual / expected - 1);
  expect(error, `${label}: got ${actual}, expected ${expected}`).toBeLessThanOrEqual(tolerance);
}

const BAD_NUMBERS = [0, -1, NaN, Infinity, -Infinity, "3", null, undefined];

test.describe("constants", () => {
  test("SI and astronomical constants match astropy.constants and scipy.constants", () => {
    const c = fx.constants;
    expect(k.PLANCK_H).toBe(c.planck_h);
    expect(k.LIGHT_SPEED).toBe(c.light_speed);
    expect(k.BOLTZMANN_K).toBe(c.boltzmann_k);
    expect(k.ELEMENTARY_CHARGE).toBe(c.elementary_charge);
    expect(k.GRAVITATION_G).toBe(c.gravitation_g);
    expect(k.ASTRONOMICAL_UNIT).toBe(c.astronomical_unit);
    expect(k.JULIAN_YEAR).toBe(c.julian_year);
    close(k.STEFAN_BOLTZMANN, c.stefan_boltzmann, CLOSED, "sigma");
    close(k.WIEN_B, c.wien_b, CLOSED, "Wien b");
    close(k.WIEN_NU, c.wien_nu, CLOSED, "Wien nu");
    close(k.PARSEC, c.parsec, CLOSED, "parsec");
    close(k.LIGHT_YEAR, c.light_year, CLOSED, "light-year");
    close(k.KM_PER_MPC, c.km_per_mpc, CLOSED, "km per Mpc");
    close(k.MPC_IN_MLY, c.mpc_in_mly, CLOSED, "Mpc in Mly");
    close(k.ZETA_3, c.zeta_3, CLOSED, "zeta(3)");
  });

  test("the published values: Wien's constant, the megaparsec and the light-year", () => {
    close(k.WIEN_B, 2.897771955e-3, 1e-9, "CODATA 2018 b");
    close(k.MEGAPARSEC, 3.0856775814913673e22, 1e-15, "Mpc in m");
    expect(k.LIGHT_YEAR).toBe(9_460_730_472_580_800);
    close(k.MPC_IN_MLY, 3.26156, 1e-5, "Mpc in million light-years");
  });

  test("the Wien numbers solve their equations", () => {
    close(5 * (1 - Math.exp(-k.WIEN_X)), k.WIEN_X, 1e-14, "x = 5(1 - e^-x)");
    close(3 * (1 - Math.exp(-k.WIEN_Y)), k.WIEN_Y, 1e-14, "y = 3(1 - e^-y)");
  });

  test("unit conversions", () => {
    close(k.hubbleTimeGyr(100), fx.constants.hubble_time_gyr_h100, CLOSED, "Hubble time");
    close(k.hubbleDistanceMpc(100), fx.constants.hubble_distance_mpc_h100, CLOSED, "Hubble distance");
    close(k.hubbleToSI(67.66) * k.KM_PER_MPC, 67.66, CLOSED, "H0 to SI and back");
    close(k.mpcToGly(1000), 3.2615637771674337, CLOSED, "Gpc in Gly");
    close(k.kelvinToEv(11604.518121550082), 1, 1e-12, "1 eV in kelvin");
  });
});

test.describe("black body", () => {
  for (const row of fx.blackbody) {
    test(`Planck's law and Wien's law at ${row.temperature} K`, () => {
      const T = row.temperature;
      close(bb.wienPeakWavelength(T), row.peak_wavelength, CLOSED, "peak wavelength");
      close(bb.wienPeakWavelength(T), row.peak_wavelength_numeric, 1e-7, "peak found by maximising the curve");
      close(bb.wienPeakFrequency(T), row.peak_frequency, CLOSED, "peak frequency");
      close(bb.peakRadiance(T), row.peak_radiance, 1e-11, "peak radiance");
      close(bb.radiantExitance(T), row.exitance, CLOSED, "exitance");
      close(bb.photonDensity(T), row.photon_density, CLOSED, "photon density");
      for (const sample of row.samples) {
        close(bb.planckLambda(sample.wavelength, T), sample.radiance, 1e-11, `B_lambda at ${sample.wavelength}`);
        close(bb.relativeRadiance(sample.wavelength, T), sample.relative, 1e-11, `relative at ${sample.wavelength}`);
        close(bb.planckNu(k.LIGHT_SPEED / sample.wavelength, T), sample.radiance_nu, 1e-11, `B_nu at ${sample.wavelength}`);
      }
    });
  }

  test("the peaks the page quotes: 1.06 mm at 2.725 K and 0.97 µm at 3000 K", () => {
    close(bb.wienPeakWavelength(2.725), 1.0634e-3, 1e-4, "2.725 K");
    close(bb.wienPeakWavelength(3000), 0.9659e-6, 1e-4, "3000 K");
    expect(bb.bandOf(bb.wienPeakWavelength(2.725))).toBe("microwave");
    expect(bb.bandOf(bb.wienPeakWavelength(3000))).toBe("infrared");
    expect(bb.bandOf(bb.wienPeakWavelength(5772))).toBe("visible");
    close(bb.photonDensity(2.7255) / 1e6, 410.7, 1e-3, "photons per cm3 (PDG: 410.7)");
    close(bb.wienPeakFrequency(2.725), 160.2e9, 1e-3, "160.2 GHz");
  });

  test("the curve peaks at Wien's wavelength and nowhere else", () => {
    for (const T of [1, 2.725, 300, 3000, 10_000]) {
      const peak = bb.wienPeakWavelength(T);
      expect(bb.relativeRadiance(peak, T)).toBeCloseTo(1, 12);
      for (const factor of [0.5, 0.9, 0.99, 1.01, 1.1, 2]) expect(bb.relativeRadiance(peak * factor, T)).toBeLessThan(1);
      // The curve depends on wavelength × temperature only.
      close(bb.relativeRadiance(peak * 3, T), bb.relativeRadiance(bb.wienPeakWavelength(500) * 3, 500), 1e-12, "same shape");
    }
  });

  test("the extremes give 0 or a finite number, never NaN", () => {
    expect(bb.planckLambda(1e-9, 1)).toBe(0);
    expect(bb.relativeRadiance(1e-7, 1)).toBe(0);
    expect(bb.relativeRadiance(100, 10_000)).toBeGreaterThan(0);
    expect(Number.isFinite(bb.planckLambda(1e6, 1e4))).toBe(true);
    for (const w of bb.logSpace(1e-7, 100, 50)) {
      for (const T of [1, 2.725, 3000, 10_000]) expect(Number.isFinite(bb.relativeRadiance(w, T))).toBe(true);
    }
  });

  test("invalid input is refused", () => {
    for (const bad of BAD_NUMBERS) {
      expect(() => bb.planckLambda(bad, 300), `wavelength ${bad}`).toThrow(RangeError);
      expect(() => bb.planckLambda(1e-6, bad), `temperature ${bad}`).toThrow(RangeError);
      expect(() => bb.planckNu(bad, 300)).toThrow(RangeError);
      expect(() => bb.wienPeakWavelength(bad)).toThrow(RangeError);
      expect(() => bb.wienPeakFrequency(bad)).toThrow(RangeError);
      expect(() => bb.relativeRadiance(1e-6, bad)).toThrow(RangeError);
      expect(() => bb.radiantExitance(bad)).toThrow(RangeError);
      expect(() => bb.photonDensity(bad)).toThrow(RangeError);
      expect(() => bb.bandOf(bad)).toThrow(RangeError);
    }
    expect(() => bb.logSpace(1, 1, 5)).toThrow(RangeError);
    expect(() => bb.logSpace(1, 10, 1)).toThrow(RangeError);
  });

  test("bands and the logarithmic grid", () => {
    expect(bb.bandOf(5e-12)).toBe("gamma");
    expect(bb.bandOf(1e-9)).toBe("xray");
    expect(bb.bandOf(1.21567e-7)).toBe("uv");
    expect(bb.bandOf(3.8e-7)).toBe("visible");
    expect(bb.bandOf(6.5628e-7)).toBe("visible");
    expect(bb.bandOf(7.5e-7)).toBe("infrared");
    expect(bb.bandOf(1e-3)).toBe("microwave");
    expect(bb.bandOf(1)).toBe("radio");
    const grid = bb.logSpace(1e-7, 100, 10);
    expect(grid).toHaveLength(10);
    close(grid[0], 1e-7, 1e-12);
    close(grid[9], 100, 1e-12);
    close(grid[1] / grid[0], 10, 1e-12);
  });
});

test.describe("redshift", () => {
  test("1 + z = a(now) / a(then), stretched wavelengths and T = T0 (1 + z)", () => {
    for (const row of fx.redshift) {
      close(cosmo.scaleFactor(row.z), row.scale, CLOSED, `a at z = ${row.z}`);
      close(cosmo.temperatureAt(row.z), row.temperature, CLOSED, `T at z = ${row.z}`);
      close(cosmo.stretchedWavelength(121.567, row.z), row.lyman_alpha_nm, CLOSED, `Lyman alpha at z = ${row.z}`);
      if (row.z > 0) close(cosmo.redshiftOf(row.scale), row.z, 1e-9, "inverse");
      close(cosmo.redshiftFromWavelengths(row.lyman_alpha_nm, 121.567), row.z, 1e-9, "z from wavelengths");
    }
    expect(cosmo.scaleFactor(1)).toBe(0.5);
    expect(cosmo.scaleFactor(0)).toBe(1);
    expect(cosmo.stretchedWavelength(500, 1)).toBe(1000);
    expect(cosmo.temperatureAt(1, 2.725)).toBe(5.45);
    expect(cosmo.temperatureAt(0)).toBe(2.7255);
    // Light released at about 3000 K is seen at 2.725 K: z is about 1100.
    close(cosmo.temperatureAt(1100, 2.725), 3000, 1e-3);
  });

  test("invalid input is refused", () => {
    for (const bad of [-0.1, NaN, Infinity, "1", null]) {
      expect(() => cosmo.scaleFactor(bad), `z ${bad}`).toThrow(RangeError);
      expect(() => cosmo.temperatureAt(bad)).toThrow(RangeError);
      expect(() => cosmo.stretchedWavelength(500, bad)).toThrow(RangeError);
    }
    for (const bad of BAD_NUMBERS) {
      expect(() => cosmo.stretchedWavelength(bad, 1)).toThrow(RangeError);
      expect(() => cosmo.redshiftOf(bad)).toThrow(RangeError);
      // undefined means "use today's 2.7255 K", so it is the one value that is not refused here.
      if (bad !== undefined) expect(() => cosmo.temperatureAt(1, bad)).toThrow(RangeError);
      expect(() => cosmo.redshiftFromWavelengths(bad, 100)).toThrow(RangeError);
    }
    expect(() => cosmo.redshiftOf(1.5)).toThrow(RangeError);
    expect(() => cosmo.redshiftFromWavelengths(100, 200)).toThrow(RangeError);
  });
});

test.describe("numerical integration", () => {
  test("known integrals to the requested tolerance", () => {
    close(cosmo.integrate((x) => x * x, 0, 1), 1 / 3, 1e-12, "x^2");
    close(cosmo.integrate(Math.sin, 0, Math.PI), 2, 1e-10, "sin");
    close(cosmo.integrate(Math.exp, -3, 2), Math.exp(2) - Math.exp(-3), 1e-10, "exp");
    close(cosmo.integrate((x) => 1 / (1 + x * x), 0, 50), Math.atan(50), 1e-10, "arctan");
    // A sharp peak needs the adaptive splitting.
    close(cosmo.integrate((x) => 1 / (1e-6 + x * x), -1, 1), 2 * Math.atan(1000) * 1000, 1e-9, "narrow peak");
    expect(cosmo.integrate(Math.sin, 2, 2)).toBe(0);
    close(cosmo.integrate((x) => x, 1, 0), -0.5, 1e-12, "reversed limits");
  });

  test("fails closed instead of returning a doubtful number", () => {
    expect(() => cosmo.integrate(() => NaN, 0, 1)).toThrow(RangeError);
    expect(() => cosmo.integrate((x) => 1 / x, 0, 1)).toThrow(RangeError);
    expect(() => cosmo.integrate(Math.sin, 0, Infinity)).toThrow(RangeError);
    expect(() => cosmo.integrate(Math.sin, 0, 1, 0)).toThrow(RangeError);
    expect(() => cosmo.integrate(Math.sin, NaN, 1)).toThrow(RangeError);
  });
});

test.describe("flat ΛCDM", () => {
  test("radiation density from the 2.7255 K background and 3.046 neutrino species", () => {
    for (const row of fx.cases.filter((c) => c.radiation)) {
      const omega = cosmo.radiationOmega(row.h0);
      close(omega.gamma, row.omega_gamma, 1e-10, "photons");
      close(omega.nu, row.omega_nu, 1e-10, "neutrinos");
      close(omega.total, row.omega_r, 1e-10, "total");
    }
    // Ω_γ h² = 2.47e-5 is the textbook value.
    close(cosmo.radiationOmega(100).gamma, 2.473e-5, 2e-3, "Omega_gamma h^2");
    expect(cosmo.radiationOmega(70, 0).total).toBe(0);
    for (const bad of [0, -70, NaN, Infinity, 5000, "70"]) expect(() => cosmo.radiationOmega(bad)).toThrow(RangeError);
    expect(() => cosmo.radiationOmega(70, -1)).toThrow(RangeError);
  });

  test("a model is validated and flat: Ωm + Ωr + ΩΛ = 1", () => {
    for (const row of fx.cases) {
      const model = cosmo.makeModel({ h0: row.h0, omegaM: row.omega_m, radiation: row.radiation });
      close(model.omegaL, row.omega_l, 1e-10, "omega lambda");
      expect(model.omegaM + model.omegaR + model.omegaL).toBeCloseTo(1, 14);
      expect(Object.isFrozen(model)).toBe(true);
      expect(cosmo.expansionRate(model, 1)).toBeCloseTo(1, 14);
    }
    for (const bad of [49.99, 90.01, 0, -70, NaN, Infinity, "70", null, undefined]) expect(() => cosmo.makeModel({ h0: bad, omegaM: 0.3 }), `h0 ${bad}`).toThrow(RangeError);
    for (const bad of [0.0499, 1.0001, 0, -0.3, NaN, Infinity, "0.3", null, undefined]) expect(() => cosmo.makeModel({ h0: 70, omegaM: bad }), `omegaM ${bad}`).toThrow(RangeError);
    expect(() => cosmo.makeModel()).toThrow(RangeError);
    // Matter alone already closes the universe: with radiation on top the sum would exceed 1.
    expect(() => cosmo.makeModel({ h0: 70, omegaM: 1, radiation: true })).toThrow(RangeError);
    expect(cosmo.makeModel({ h0: 70, omegaM: 1, radiation: false }).omegaL).toBe(0);
  });

  test(`age, lookback time and distance for ${fx.cases.length} models at 12 redshifts`, () => {
    let compared = 0;
    for (const row of fx.cases) {
      const model = cosmo.makeModel({ h0: row.h0, omegaM: row.omega_m, radiation: row.radiation });
      const label = `H0 ${row.h0}, Ωm ${row.omega_m}, radiation ${row.radiation}`;
      close(cosmo.age(model), row.age_gyr, INTEGRAL, `age, ${label}`);
      close(cosmo.age(model), row.age_gyr_astropy, 1e-7, `age against Astropy, ${label}`);
      close(cosmo.particleHorizon(model), row.horizon_mpc, INTEGRAL, `horizon, ${label}`);
      for (const point of row.points) {
        close(cosmo.ageAtRedshift(model, point.z), point.age_gyr, INTEGRAL, `age at z = ${point.z}, ${label}`);
        close(cosmo.lookbackTime(model, point.z), point.lookback_gyr, INTEGRAL, `lookback at z = ${point.z}, ${label}`);
        close(cosmo.comovingDistance(model, point.z), point.comoving_mpc, INTEGRAL, `distance at z = ${point.z}, ${label}`);
        compared += 3;
      }
    }
    expect(compared).toBeGreaterThan(3000);
  });

  test("the presets: Planck 2018 gives 13.786 billion years, close to the published 13.787", () => {
    for (const preset of cosmo.PRESETS) {
      const row = fx.presets[preset.id];
      expect([preset.h0, preset.omegaM, preset.radiation]).toEqual([row.h0, row.omega_m, row.radiation]);
      close(cosmo.age(cosmo.makeModel(preset)), row.age_gyr, INTEGRAL, preset.id);
    }
    const planck = cosmo.age(cosmo.REFERENCE);
    expect(planck).toBeCloseTo(13.7859, 4);
    expect(Math.abs(planck - 13.787)).toBeLessThan(0.0015);
    // Astropy's own Planck18 (one neutrino species with mass) gives the published figure.
    expect(fx.library.planck18.age_gyr).toBeCloseTo(13.787, 3);
    expect(cosmo.REFERENCE.h0).toBe(fx.library.planck18.H0);
    expect(cosmo.PRESETS[1].h0).toBe(fx.library.wmap9.H0);
    expect(cosmo.PRESETS[1].omegaM).toBeCloseTo(fx.library.wmap9.Om0, 4);
    expect(cosmo.age(cosmo.makeModel(cosmo.getPreset("wmap9")))).toBeCloseTo(13.77, 2);
    // Matter only: exactly two thirds of the Hubble time.
    close(cosmo.age(cosmo.makeModel(cosmo.getPreset("matterOnly"))), (2 / 3) * k.hubbleTimeGyr(70), 1e-12, "2/(3 H0)");
    expect(cosmo.getPreset("nope")).toBeNull();
  });

  test("matter and a cosmological constant: the closed formula", () => {
    for (const [h0, omegaM] of [[67.66, 0.3111], [70, 0.3], [50, 0.05], [90, 0.95]]) {
      const model = cosmo.makeModel({ h0, omegaM, radiation: false });
      const exact = ((2 / (3 * Math.sqrt(model.omegaL))) * Math.asinh(Math.sqrt(model.omegaL / omegaM))) * k.hubbleTimeGyr(h0);
      close(cosmo.age(model), exact, 1e-10, `asinh formula, ${h0}, ${omegaM}`);
    }
  });

  test("the age scales as 1/H0, and more matter gives a younger universe", () => {
    const a = cosmo.age(cosmo.makeModel({ h0: 60, omegaM: 0.3, radiation: false }));
    const b = cosmo.age(cosmo.makeModel({ h0: 80, omegaM: 0.3, radiation: false }));
    close(a / b, 80 / 60, 1e-10, "1/H0");
    let last = Infinity;
    for (const omegaM of [0.1, 0.3, 0.5, 0.9]) {
      const value = cosmo.age(cosmo.makeModel({ h0: 70, omegaM }));
      expect(value).toBeLessThan(last);
      last = value;
    }
    // Radiation makes the universe a little younger, never older.
    expect(cosmo.age(cosmo.makeModel({ h0: 67.66, omegaM: 0.3111, radiation: true }))).toBeLessThan(cosmo.age(cosmo.makeModel({ h0: 67.66, omegaM: 0.3111, radiation: false })));
  });

  test("the scale factor at a given time is the inverse of the age", () => {
    for (const row of fx.inverse) close(cosmo.scaleFactorAtAge(cosmo.REFERENCE, row.t_gyr), row.scale, INTEGRAL, `a at ${row.t_gyr} Gyr`);
    for (const a of [1e-9, 1e-4, 0.01, 0.5, 1, 1.7]) close(cosmo.scaleFactorAtAge(cosmo.REFERENCE, cosmo.ageAt(cosmo.REFERENCE, a)), a, 1e-9, `round trip at a = ${a}`);
    for (const bad of [0, -1, NaN, Infinity, 1e6, "1"]) expect(() => cosmo.scaleFactorAtAge(cosmo.REFERENCE, bad), `t ${bad}`).toThrow(RangeError);
  });

  test("special moments of the reference model", () => {
    const s = fx.special;
    const model = cosmo.REFERENCE;
    close(cosmo.equalityRedshift(model), s.equality_redshift, 1e-9, "equality");
    close(cosmo.ageAtRedshift(model, cosmo.equalityRedshift(model)) * 1e9, s.equality_age_years, INTEGRAL, "age at equality");
    close(cosmo.accelerationRedshift(model), s.acceleration_redshift, 1e-10, "acceleration");
    close(cosmo.ageAtRedshift(model, cosmo.accelerationRedshift(model)), s.acceleration_age_gyr, INTEGRAL, "age at acceleration");
    close(cosmo.toGly(k.hubbleDistanceMpc(model.h0)), s.hubble_distance_gly, CLOSED, "Hubble distance");
    close(cosmo.toGly(cosmo.particleHorizon(model)), s.horizon_gly, INTEGRAL, "horizon");
    close(cosmo.ageAtRedshift(model, 14.44) * 1000, s.age_z_14_44_myr, INTEGRAL, "z = 14.44");
    close(cosmo.ageAtRedshift(model, 1089.8) * 1e9, s.age_z_1089_8_years, INTEGRAL, "z = 1089.8");
    // What the text says: about 46 billion light-years, about 14 billion light-years, less than
    // 300 million years at z = 14.44, about 700 million years at z = 7.7, equality near z = 3400.
    expect(s.horizon_gly).toBeGreaterThan(45.5);
    expect(s.horizon_gly).toBeLessThan(46.5);
    expect(Math.round(s.hubble_distance_gly)).toBe(14);
    expect(s.age_z_14_44_myr).toBeLessThan(300);
    expect(Math.round(s.age_z_7_7_myr / 100)).toBe(7);
    expect(Math.round(s.equality_redshift / 100)).toBe(34);
    expect(() => cosmo.equalityRedshift(cosmo.makeModel({ h0: 70, omegaM: 0.3, radiation: false }))).toThrow(RangeError);
    expect(() => cosmo.accelerationRedshift(cosmo.makeModel({ h0: 70, omegaM: 0.9, radiation: false }))).toThrow(RangeError);
  });

  test("the Hubble parameter: H(a) = H0 E(a)", () => {
    const model = cosmo.REFERENCE;
    expect(cosmo.hubbleAt(model, 1)).toBeCloseTo(67.66, 12);
    close(cosmo.hubbleAt(model, 0.5), 67.66 * Math.sqrt(model.omegaR * 16 + model.omegaM * 8 + model.omegaL), 1e-13);
    // Without the ΩΛ term the rate at a = 2 would be much lower.
    close(cosmo.hubbleAt(model, 2), 67.66 * Math.sqrt(model.omegaR / 16 + model.omegaM / 8 + model.omegaL), 1e-13);
    for (const bad of BAD_NUMBERS) expect(() => cosmo.expansionRate(model, bad)).toThrow(RangeError);
    expect(() => cosmo.expansionRate(null, 1)).toThrow(RangeError);
    expect(() => cosmo.expansionRate({ h0: 70, omegaM: 0.3, omegaR: 0, omegaL: NaN }, 1)).toThrow(RangeError);
  });

  test("summarise gives every number the calculator shows, all finite", () => {
    for (const preset of cosmo.PRESETS) {
      for (const z of [0, 0.5, 1, 1100, 10_000]) {
        const values = cosmo.summarise(cosmo.makeModel(preset), z);
        for (const [key, value] of Object.entries(values)) expect(Number.isFinite(value), `${preset.id} z ${z} ${key}`).toBe(true);
        close(values.ageAtZ + values.lookback, values.age, 1e-12, "age + lookback");
        close(values.distanceThen, values.distanceNow / (1 + z), 1e-12, "distance then");
      }
    }
    const planck = cosmo.summarise(cosmo.REFERENCE, 1);
    close(planck.lookback, fx.presets.planck2018.points.find((p) => p.z === 1).lookback_gyr, INTEGRAL, "lookback z = 1");
    for (const bad of [-1, 10_001, NaN, Infinity, "1"]) expect(() => cosmo.summarise(cosmo.REFERENCE, bad)).toThrow(RangeError);
    for (const bad of [-1, 101, NaN]) expect(() => cosmo.timeBetween(cosmo.REFERENCE, 0, bad)).toThrow(RangeError);
    expect(() => cosmo.timeBetween(cosmo.REFERENCE, 0.5, 0.2)).toThrow(RangeError);
  });

  test("typed input: digits with a point or a comma, nothing else", () => {
    expect(cosmo.parseDecimal("67.66")).toEqual({ ok: true, value: 67.66 });
    expect(cosmo.parseDecimal(" 67,66 ")).toEqual({ ok: true, value: 67.66 });
    expect(cosmo.parseDecimal("70")).toEqual({ ok: true, value: 70 });
    expect(cosmo.parseDecimal("")).toEqual({ ok: false, code: "empty" });
    expect(cosmo.parseDecimal("   ")).toEqual({ ok: false, code: "empty" });
    expect(cosmo.parseDecimal(null)).toEqual({ ok: false, code: "empty" });
    for (const bad of ["abc", "1e3", "-1", "+1", "1.2.3", "1,2,3", ".5", "5.", "0x10", "Infinity", "NaN", "1 000", "67.1234567", "1234567", "<img src=x onerror=alert(1)>", "٣"]) {
      expect(cosmo.parseDecimal(bad), bad).toEqual({ ok: false, code: "format" });
    }
  });

  test("the calculator's fields are validated together", () => {
    const good = cosmo.validateInputs({ h0: "67,66", omegaM: "0.3111", z: "2", radiation: true });
    expect(good).toEqual({ ok: true, values: { h0: 67.66, omegaM: 0.3111, z: 2 }, errors: {} });
    expect(cosmo.validateInputs({ h0: "49", omegaM: "0.3", z: "1" }).errors).toEqual({ h0: "range" });
    expect(cosmo.validateInputs({ h0: "91", omegaM: "1.2", z: "10001" }).errors).toEqual({ h0: "range", omegaM: "range", z: "range" });
    expect(cosmo.validateInputs({ h0: "", omegaM: "x", z: "-1" }).errors).toEqual({ h0: "empty", omegaM: "format", z: "format" });
    expect(cosmo.validateInputs({ h0: "70", omegaM: "1", z: "0", radiation: true }).errors).toEqual({ omegaM: "sum" });
    expect(cosmo.validateInputs({ h0: "70", omegaM: "1", z: "0", radiation: false }).ok).toBe(true);
    expect(cosmo.validateInputs().ok).toBe(false);
    expect(cosmo.validateInputs({ h0: "50", omegaM: "0.05", z: "10000" }).ok).toBe(true);
  });
});

test.describe("the timeline", () => {
  test("temperature, energy and size against the independent values", () => {
    for (const row of fx.timeline) {
      const state = thermal.stateAt(row.log_seconds);
      const tolerance = row.log_seconds >= thermal.MODEL_LOG_TIME ? INTEGRAL : 1e-10;
      close(state.temperature, row.temperature, tolerance, `T at 10^${row.log_seconds} s`);
      close(state.energy, row.energy_ev, tolerance, `kT at 10^${row.log_seconds} s`);
      close(state.scale, row.scale, tolerance, `a at 10^${row.log_seconds} s`);
      close(state.radius, row.radius_m, INTEGRAL, `radius at 10^${row.log_seconds} s`);
      close(state.redshift, 1 / row.scale - 1, 1e-6, "redshift");
      expect(state.precision).toBe(row.log_seconds >= thermal.MODEL_LOG_TIME ? "two" : "order");
      expect(state.established).toBe(true);
    }
  });

  test("recombination (380,000 years) and today", () => {
    const rec = thermal.stateAt(fx.recombination.log_seconds);
    close(rec.temperature, fx.recombination.temperature, INTEGRAL, "T");
    close(rec.energy, fx.recombination.energy_ev, INTEGRAL, "kT");
    close(rec.scale, fx.recombination.scale, INTEGRAL, "a");
    close(rec.radius, fx.recombination.radius_m, INTEGRAL, "radius");
    expect(Math.round(rec.temperature / 100)).toBe(29);
    expect(Math.round(rec.redshift / 100)).toBe(11);
    const today = thermal.stateAt(thermal.maxLogTime());
    expect(today.scale).toBe(1);
    expect(today.temperature).toBe(2.7255);
    expect(today.redshift).toBe(0);
    close(today.seconds, fx.today.seconds, INTEGRAL, "age in seconds");
    close(today.energy, fx.today.energy_ev, CLOSED, "kT today");
    close(today.radius, fx.today.radius_m, INTEGRAL, "radius today");
    // Later than today is today.
    expect(thermal.stateAt(18)).toEqual(today);
    expect(thermal.stateAt(30).scale).toBe(1);
  });

  test("the two regimes meet at 1000 s, and the universe only cools and grows", () => {
    const below = thermal.stateAt(thermal.MODEL_LOG_TIME - 1e-9);
    const above = thermal.stateAt(thermal.MODEL_LOG_TIME);
    close(below.temperature, above.temperature, 2e-5, "temperature across the join");
    close(below.scale, above.scale, 2e-5, "scale across the join");
    let last = thermal.stateAt(thermal.ESTABLISHED_LOG_TIME);
    for (let x = thermal.ESTABLISHED_LOG_TIME + 0.25; x <= thermal.maxLogTime(); x += 0.25) {
      const state = thermal.stateAt(x);
      expect(state.temperature, `cooler at ${x}`).toBeLessThan(last.temperature);
      expect(state.scale, `larger at ${x}`).toBeGreaterThan(last.scale);
      last = state;
    }
  });

  test("before 10⁻³² s nothing is established: no numbers at all", () => {
    for (const x of [-44, -43, -36, -33, -32.01]) {
      const state = thermal.stateAt(x);
      expect(state.established).toBe(false);
      expect(state.precision).toBe("none");
      expect([state.temperature, state.energy, state.scale, state.redshift, state.radius]).toEqual([null, null, null, null, null]);
      expect(state.seconds).toBeCloseTo(10 ** x, 50);
    }
    expect(thermal.stateAt(-32).established).toBe(true);
    for (const bad of [-44.01, -100, NaN, Infinity, "3", null]) expect(() => thermal.stateAt(bad), `time ${bad}`).toThrow(RangeError);
  });

  test("the radiation-era formula and the particle count", () => {
    // t = 2.42 s / sqrt(g*) at k T = 1 MeV (the textbook coefficient).
    const kelvinPerMev = (1e6 * k.EV) / k.BOLTZMANN_K;
    close((thermal.radiationEraTemperature(1, 1) / kelvinPerMev) ** 2, 2.42, 5e-3, "2.42");
    close(thermal.radiationEraTemperature(4, 10.75), thermal.radiationEraTemperature(1, 10.75) / 2, 1e-12, "T falls as 1/sqrt(t)");
    close(thermal.radiationEraTemperature(1, 16), thermal.radiationEraTemperature(1, 1) / 2, 1e-12, "T falls as g*^(-1/4)");
    expect(thermal.degreesOfFreedom(-20)).toEqual({ energy: 106.75, entropy: 106.75 });
    expect(thermal.degreesOfFreedom(-11)).toEqual({ energy: 106.75, entropy: 106.75 });
    expect(thermal.degreesOfFreedom(-5)).toEqual({ energy: 61.75, entropy: 61.75 });
    expect(thermal.degreesOfFreedom(-2)).toEqual({ energy: 10.75, entropy: 10.75 });
    expect(thermal.degreesOfFreedom(-8).energy).toBeCloseTo(84.25, 10);
    expect(thermal.degreesOfFreedom(5)).toEqual({ energy: thermal.G_ENERGY_TODAY, entropy: thermal.G_ENTROPY_TODAY });
    close(thermal.G_ENERGY_TODAY, 3.3835, 1e-4, "g* today");
    close(thermal.G_ENTROPY_TODAY, 3.9384, 1e-4, "g*s today");
    for (const bad of BAD_NUMBERS) {
      expect(() => thermal.radiationEraTemperature(bad, 10)).toThrow(RangeError);
      expect(() => thermal.radiationEraTemperature(1, bad)).toThrow(RangeError);
    }
    expect(() => thermal.degreesOfFreedom(NaN)).toThrow(RangeError);
  });

  test("the epochs are in order and agree with the model where they are computed", () => {
    for (let i = 0; i < EPOCHS.length; i += 1) {
      const e = EPOCHS[i];
      expect(["open", "tested", "observed"]).toContain(e.status);
      expect(e.at, e.id).toBeGreaterThanOrEqual(e.from);
      if (i > 0) expect(e.from, e.id).toBeGreaterThan(EPOCHS[i - 1].from);
      if (i < EPOCHS.length - 1) expect(e.at, e.id).toBeLessThan(EPOCHS[i + 1].from);
      expect(epochAt(Math.min(e.at, thermal.maxLogTime())).id).toBe(e.id);
    }
    expect(EPOCHS[0].from).toBe(thermal.MIN_LOG_TIME);
    expect(EPOCHS.at(-1).from).toBeLessThanOrEqual(thermal.maxLogTime());
    // Everything before 10⁻¹² s is marked as not established; nothing after it is.
    for (const e of EPOCHS) expect(e.status === "open", e.id).toBe(e.from < -12);
    expect(EPOCHS.filter((e) => e.status === "open").map((e) => e.id)).toEqual(["planck", "gut", "inflation", "soup"]);
    const seconds = (id) => 10 ** getEpoch(id).at;
    close(seconds("equality") / k.JULIAN_YEAR, fx.special.equality_age_years, 0.02, "matter-radiation equality");
    close(seconds("acceleration") / k.GIGAYEAR, fx.special.acceleration_age_gyr, 0.02, "start of the acceleration");
    close(seconds("solarSystem") / k.GIGAYEAR, 13.787 - 4.567, 0.01, "the Solar System");
    close(seconds("reionisation") / k.GIGAYEAR / 1e-3, fx.special.age_z_7_7_myr, 0.02, "reionisation at z = 7.7");
    expect(epochAt(-50).id).toBe("planck");
    expect(epochAt(99).id).toBe("today");
    expect(() => epochAt(NaN)).toThrow(RangeError);
    expect(getEpoch("nope")).toBeNull();
  });

  test("the composition chart and the element chart add up and match Planck 2018", () => {
    expect(COMPOSITION.reduce((sum, part) => sum + part.share, 0)).toBeCloseTo(100, 9);
    for (const part of COMPOSITION) expect(Math.abs(part.share - fx.composition[part.id]), part.id).toBeLessThan(0.06);
    expect(ELEMENTS.mass.reduce((sum, part) => sum + part.share, 0)).toBe(100);
    // The model's own ΩΛ and Ωm agree with the shares shown.
    expect(Math.abs(cosmo.REFERENCE.omegaL * 100 - 68.9)).toBeLessThan(0.06);
    expect(Math.abs(cosmo.REFERENCE.omegaM * 100 - (4.9 + 26.1 + 0.1))).toBeLessThan(0.06);
  });
});

test.describe("galaxies", () => {
  test("the field is the same every time, inside its box and not crowded", () => {
    expect(GALAXIES).toHaveLength(GALAXY_COUNT);
    expect(makeField()).toEqual(GALAXIES);
    expect(makeField(GALAXY_COUNT, 12)).not.toEqual(GALAXIES);
    expect(GALAXIES.map((g) => g.id).join("")).toBe("ABCDEFGHIJKLMN");
    for (const [i, g] of GALAXIES.entries()) {
      expect(Number.isInteger(g.x) && Number.isInteger(g.y)).toBe(true);
      expect(Math.abs(g.x)).toBeLessThanOrEqual(FIELD.halfWidth);
      expect(Math.abs(g.y)).toBeLessThanOrEqual(FIELD.halfHeight);
      for (const other of GALAXIES.slice(i + 1)) expect(Math.hypot(g.x - other.x, g.y - other.y)).toBeGreaterThanOrEqual(MIN_SEPARATION);
    }
    const a = seededRandom(7);
    const b = seededRandom(7);
    const values = Array.from({ length: 5 }, () => a());
    expect(Array.from({ length: 5 }, () => b())).toEqual(values);
    for (const v of values) expect(v >= 0 && v < 1).toBe(true);
    expect(() => seededRandom(1.5)).toThrow(RangeError);
    expect(() => makeField(1)).toThrow(RangeError);
    expect(() => makeField(27)).toThrow(RangeError);
    expect(() => makeField(14, 1.5)).toThrow(RangeError);
  });

  test("from every home galaxy the others recede with speed proportional to distance", () => {
    for (const scale of [0.25, 1, 2]) {
      const hubble = cosmo.hubbleAt(cosmo.REFERENCE, scale);
      for (let home = 0; home < GALAXIES.length; home += 1) {
        const rows = recession(GALAXIES, home, scale, hubble);
        expect(rows).toHaveLength(GALAXIES.length - 1);
        for (const row of rows) {
          close(row.speed / row.distance, hubble, 1e-13, `v/d from ${GALAXIES[home].id} to ${row.id}`);
          close(Math.hypot(row.ux, row.uy), 1, 1e-13, "unit direction");
          // Straight away from home: the velocity points along the line from home to the galaxy.
          close(row.ux * row.distance, row.dx, 1e-12, "direction x");
          expect(row.distance).toBeCloseTo(scale * Math.hypot(GALAXIES[row.index].x - GALAXIES[home].x, GALAXIES[row.index].y - GALAXIES[home].y), 9);
        }
      }
    }
    // The distance from A to B is the distance from B to A, and so is the speed: no centre.
    const fromA = recession(GALAXIES, 0, 1, 70).find((r) => r.index === 1);
    const fromB = recession(GALAXIES, 1, 1, 70).find((r) => r.index === 0);
    expect(fromA.distance).toBe(fromB.distance);
    expect(fromA.speed).toBe(fromB.speed);
    expect(fromA.ux).toBeCloseTo(-fromB.ux, 14);
    // Twice the scale factor: twice the distance.
    close(recession(GALAXIES, 3, 2, 70)[0].distance, 2 * recession(GALAXIES, 3, 1, 70)[0].distance, 1e-14);
  });

  test("invalid input is refused", () => {
    expect(() => recession([], 0, 1, 70)).toThrow(RangeError);
    expect(() => recession(GALAXIES, -1, 1, 70)).toThrow(RangeError);
    expect(() => recession(GALAXIES, GALAXIES.length, 1, 70)).toThrow(RangeError);
    expect(() => recession(GALAXIES, 0.5, 1, 70)).toThrow(RangeError);
    for (const bad of BAD_NUMBERS) {
      expect(() => recession(GALAXIES, 0, bad, 70)).toThrow(RangeError);
      expect(() => recession(GALAXIES, 0, 1, bad)).toThrow(RangeError);
    }
  });
});
