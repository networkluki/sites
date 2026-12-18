// Input checks shared by the pure maths modules. Everything that reaches the maths is untrusted
// (sliders, typed numbers, the URL hash), so each function validates its arguments and throws an
// InputError instead of returning NaN. The page catches the error and shows a message.

export class InputError extends Error {
  /** code: a short stable id used for the translated message; detail: for developers. */
  constructor(code, detail = "") {
    super(detail ? `${code}: ${detail}` : code);
    this.name = "InputError";
    this.code = code;
  }
}

export function finite(x, name = "value") {
  if (typeof x !== "number" || !Number.isFinite(x)) throw new InputError("not-finite", name);
  return x;
}

export function inRange(x, min, max, name = "value") {
  finite(x, name);
  if (x < min || x > max) throw new InputError("out-of-range", `${name} must be in [${min}, ${max}]`);
  return x;
}

export function integer(x, min, max, name = "value") {
  if (!Number.isInteger(x)) throw new InputError("not-integer", name);
  return inRange(x, min, max, name);
}

/** A non-empty array of finite numbers (optionally of an exact length). */
export function vector(v, name = "vector", length = null) {
  if (!Array.isArray(v) || v.length === 0) throw new InputError("bad-shape", `${name} must be a non-empty array`);
  if (length !== null && v.length !== length) throw new InputError("bad-shape", `${name} must have length ${length}`);
  for (const x of v) finite(x, name);
  return v;
}

/** A non-empty rectangular array of finite numbers. Returns [rows, cols]. */
export function matrix(m, name = "matrix") {
  if (!Array.isArray(m) || m.length === 0 || !Array.isArray(m[0]) || m[0].length === 0) {
    throw new InputError("bad-shape", `${name} must be a non-empty 2D array`);
  }
  const cols = m[0].length;
  for (const row of m) vector(row, name, cols);
  return [m.length, cols];
}
