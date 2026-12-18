// Input checks shared by the maths modules. Everything fails closed: invalid input throws an
// InputError with a short code that the page turns into a message (never NaN on screen).

export const MAX_POINTS = 300;

export class InputError extends Error {
  constructor(code) {
    super(code);
    this.name = "InputError";
    this.code = code;
  }
}

export const fail = (code) => {
  throw new InputError(code);
};

/** A non-empty array of finite numbers, at most MAX_POINTS long. */
export function checkVector(v) {
  if (!Array.isArray(v) || v.length === 0) fail("empty");
  if (v.length > MAX_POINTS) fail("too-many");
  for (const x of v) if (typeof x !== "number" || !Number.isFinite(x)) fail("not-finite");
  return v;
}

/** A non-empty array of rows, each a `dim`-long array of finite numbers. */
export function checkPoints(X, dim = 2) {
  if (!Array.isArray(X) || X.length === 0) fail("empty");
  if (X.length > MAX_POINTS) fail("too-many");
  for (const row of X) {
    if (!Array.isArray(row) || row.length !== dim) fail("bad-shape");
    for (const x of row) if (typeof x !== "number" || !Number.isFinite(x)) fail("not-finite");
  }
  return X;
}

/** Labels 0 or 1, one per row. */
export function checkLabels(y, n) {
  if (!Array.isArray(y) || y.length === 0) fail("empty");
  if (y.length !== n) fail("bad-shape");
  for (const v of y) if (v !== 0 && v !== 1) fail("bad-labels");
  return y;
}

export function checkFinite(value, code = "not-finite") {
  if (typeof value !== "number" || !Number.isFinite(value)) fail(code);
  return value;
}

export function checkInt(value, min, max, code) {
  if (!Number.isInteger(value) || value < min || value > max) fail(code);
  return value;
}
