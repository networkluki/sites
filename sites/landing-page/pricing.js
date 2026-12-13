// Pure pricing maths for the Tidelark landing page. No DOM access, so Node can
// unit-test it. All money is handled in integer cents to avoid float drift.
// Tidelark and its prices are fictional.

export const CURRENCY = "USD";
export const YEARLY_DISCOUNT_PCT = 20;
export const CYCLES = Object.freeze(["monthly", "yearly"]);

export const PLANS = Object.freeze([
  Object.freeze({ id: "free", name: "Free", monthlyCents: 0, perSeat: false }),
  Object.freeze({ id: "plus", name: "Plus", monthlyCents: 700, perSeat: false }),
  Object.freeze({ id: "team", name: "Team", monthlyCents: 1200, perSeat: true, minSeats: 2, maxSeats: 100 }),
]);

export function getPlan(id) {
  const plan = PLANS.find((p) => p.id === id);
  if (!plan) throw new RangeError(`Unknown plan ${JSON.stringify(id)}`);
  return plan;
}

function assertCents(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${label} must be a non-negative whole number of cents`);
}

// Price for a whole year when billed yearly, before multiplying by seats.
export function yearlyTotalCents(monthlyCents, discountPct = YEARLY_DISCOUNT_PCT) {
  assertCents(monthlyCents, "monthlyCents");
  if (!Number.isInteger(discountPct) || discountPct < 0 || discountPct > 100) {
    throw new RangeError("discountPct must be a whole number from 0 to 100");
  }
  // Exact integer maths first, a single rounding step at the end.
  return Math.round((monthlyCents * 12 * (100 - discountPct)) / 100);
}

// Validate a seat count typed by a visitor. Returns { ok, value } or { ok: false, error }.
export function parseSeats(raw, plan = getPlan("team")) {
  const min = plan.minSeats ?? 1;
  const max = plan.maxSeats ?? 1;
  const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!/^\d{1,4}$/.test(text)) return { ok: false, error: `Enter a whole number of seats from ${min} to ${max}.` };
  const value = Number(text);
  if (value < min || value > max) return { ok: false, error: `Choose between ${min} and ${max} seats.` };
  return { ok: true, value };
}

// Everything a pricing card shows, derived from the plan's monthly price.
export function priceFor(planOrId, cycle, seats = 1) {
  const plan = typeof planOrId === "string" ? getPlan(planOrId) : planOrId;
  if (!CYCLES.includes(cycle)) throw new RangeError(`Unknown billing cycle ${JSON.stringify(cycle)}`);
  const seatCount = plan.perSeat ? seats : 1;
  if (!Number.isSafeInteger(seatCount) || seatCount < 1) throw new RangeError("seats must be a positive whole number");
  if (plan.perSeat && (seatCount < (plan.minSeats ?? 1) || seatCount > (plan.maxSeats ?? Infinity))) {
    throw new RangeError("seats out of range for this plan");
  }

  const monthly = plan.monthlyCents;
  const yearly = yearlyTotalCents(monthly);
  const isYearly = cycle === "yearly";
  // Per-seat price per month as shown in large type.
  const perMonthCents = isYearly ? Math.round(yearly / 12) : monthly;
  // Amount charged each billing period for all seats.
  const billedCents = (isYearly ? yearly : monthly) * seatCount;
  const savingsCents = isYearly ? (monthly * 12 - yearly) * seatCount : 0;
  return {
    plan: plan.id,
    cycle,
    seats: seatCount,
    perMonthCents,
    totalPerMonthCents: perMonthCents * seatCount,
    billedCents,
    savingsCents,
  };
}

// "$7" for whole amounts, "$5.60" otherwise.
export function formatCents(cents, locale = "en-US") {
  assertCents(cents, "cents");
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: CURRENCY,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100);
}

// Short sentence under the price, e.g. "Billed $67.20 once a year. You save $16.80."
export function billingNote(price) {
  if (price.billedCents === 0) return "Free forever. No card needed.";
  const seats = price.seats > 1 ? ` for ${price.seats} seats` : "";
  if (price.cycle === "monthly") return `Billed ${formatCents(price.billedCents)} every month${seats}.`;
  return `Billed ${formatCents(price.billedCents)} once a year${seats}. You save ${formatCents(price.savingsCents)}.`;
}
