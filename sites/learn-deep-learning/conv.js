// 2D convolution as deep learning libraries define it (cross-correlation: the kernel is not
// flipped), pooling, and the output-size formula. Images are arrays of rows of numbers.
import { InputError, integer, matrix } from "./check.js?v=3b202b7b35";

export const MAX_IMAGE = 64;
export const MAX_KERNEL = 7;

/** Output size along one axis: floor((n + 2p - k) / s) + 1. */
export function outputSize(n, k, stride = 1, padding = 0) {
  integer(n, 1, 100_000, "n");
  integer(k, 1, 100_000, "k");
  integer(stride, 1, 100_000, "stride");
  integer(padding, 0, 100_000, "padding");
  if (n + 2 * padding < k) throw new InputError("kernel-too-large", `${n} + 2*${padding} < ${k}`);
  return Math.floor((n + 2 * padding - k) / stride) + 1;
}

function checkImage(image, name, max) {
  const [rows, cols] = matrix(image, name);
  if (rows > max || cols > max) throw new InputError("too-large", name);
  return [rows, cols];
}

/** Slides the kernel over the image (zero padding) and returns the feature map. */
export function conv2d(image, kernel, { stride = 1, padding = 0 } = {}) {
  const [h, w] = checkImage(image, "image", MAX_IMAGE);
  const [kh, kw] = checkImage(kernel, "kernel", MAX_KERNEL);
  const outH = outputSize(h, kh, stride, padding);
  const outW = outputSize(w, kw, stride, padding);
  const out = [];
  for (let i = 0; i < outH; i++) {
    const row = [];
    for (let j = 0; j < outW; j++) {
      let sum = 0;
      for (let a = 0; a < kh; a++) {
        const y = i * stride + a - padding;
        if (y < 0 || y >= h) continue; // zero padding contributes nothing
        for (let b = 0; b < kw; b++) {
          const x = j * stride + b - padding;
          if (x < 0 || x >= w) continue;
          sum += image[y][x] * kernel[a][b];
        }
      }
      row.push(sum);
    }
    out.push(row);
  }
  return out;
}

export const POOL_MODES = Object.freeze(["max", "avg"]);

/** Max or average pooling over size x size windows, no padding. stride defaults to size. */
export function pool2d(image, { size = 2, stride = size, mode = "max" } = {}) {
  const [h, w] = checkImage(image, "image", MAX_IMAGE);
  if (!POOL_MODES.includes(mode)) throw new InputError("unknown-pooling", String(mode));
  integer(size, 1, MAX_KERNEL, "size");
  const outH = outputSize(h, size, stride, 0);
  const outW = outputSize(w, size, stride, 0);
  const out = [];
  for (let i = 0; i < outH; i++) {
    const row = [];
    for (let j = 0; j < outW; j++) {
      let best = -Infinity;
      let sum = 0;
      for (let a = 0; a < size; a++) {
        for (let b = 0; b < size; b++) {
          const value = image[i * stride + a][j * stride + b];
          best = Math.max(best, value);
          sum += value;
        }
      }
      row.push(mode === "max" ? best : sum / (size * size));
    }
    out.push(row);
  }
  return out;
}

// A 12 x 12 greyscale picture (0 = black, 9 = white) drawn as digits: a bright square with a
// darker diagonal band, so that vertical, horizontal and diagonal edges all occur.
const PICTURE = [
  "000000000000",
  "011111111000",
  "019999997100",
  "019999975100",
  "019999759100",
  "019997599100",
  "019975999100",
  "019759999100",
  "017599999100",
  "001111111100",
  "000000000030",
  "000000000000",
];
export const IMAGE = Object.freeze(PICTURE.map((row) => Object.freeze([...row].map((c) => Number(c) / 9))));

export const KERNELS = Object.freeze({
  edgeV: Object.freeze([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]]), // Sobel: responds to vertical edges
  edgeH: Object.freeze([[-1, -2, -1], [0, 0, 0], [1, 2, 1]]), // Sobel: responds to horizontal edges
  outline: Object.freeze([[-1, -1, -1], [-1, 8, -1], [-1, -1, -1]]), // Laplacian-style edge detector
  blur: Object.freeze([[1 / 9, 1 / 9, 1 / 9], [1 / 9, 1 / 9, 1 / 9], [1 / 9, 1 / 9, 1 / 9]]),
  sharpen: Object.freeze([[0, -1, 0], [-1, 5, -1], [0, -1, 0]]),
  identity: Object.freeze([[0, 0, 0], [0, 1, 0], [0, 0, 0]]),
});
export const KERNEL_IDS = Object.freeze(Object.keys(KERNELS));
