/* Rita en siffra worker: trains a 784-H-10 network (ReLU, softmax, cross-entropy, Adam) on MNIST digits sent from the page. */
"use strict";
self.onmessage = e => {
  const { X, y, nTrain, nTest, H, epochs } = e.data, D = 784, K = 10, B = 64, lr = 0.002;
  let seed = 12345; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const W1 = new Float32Array(D * H).map(() => gauss() * Math.sqrt(2 / D)), b1 = new Float32Array(H), W2 = new Float32Array(H * K).map(() => gauss() * Math.sqrt(2 / H)), b2 = new Float32Array(K);
  const P = [W1, b1, W2, b2], M = P.map(p => new Float32Array(p.length)), V = P.map(p => new Float32Array(p.length)), G = P.map(p => new Float32Array(p.length));
  const h = new Float32Array(H), z = new Float32Array(K), dh = new Float32Array(H);
  function forward(off) {
    for (let j = 0; j < H; j++) { let s = b1[j]; for (let i = 0; i < D; i++) { const x = X[off + i]; if (x) s += x * W1[i * H + j]; } h[j] = s > 0 ? s : 0; }
    let mx = -Infinity; for (let k = 0; k < K; k++) { let s = b2[k]; for (let j = 0; j < H; j++) s += h[j] * W2[j * K + k]; z[k] = s; if (s > mx) mx = s; }
    let sum = 0; for (let k = 0; k < K; k++) { z[k] = Math.exp(z[k] - mx); sum += z[k]; } for (let k = 0; k < K; k++) z[k] /= sum;
  }
  function accuracy() { let ok = 0; for (let n = nTrain; n < nTrain + nTest; n++) { forward(n * D); let best = 0; for (let k = 1; k < K; k++) if (z[k] > z[best]) best = k; if (best === y[n]) ok++; } return ok / nTest; }
  let step = 0; const order = Array.from({ length: nTrain }, (_, i) => i);
  self.postMessage({ type: "epoch", epoch: 0, acc: accuracy(), loss: null, W1 });
  for (let ep = 1; ep <= epochs; ep++) {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    let lossSum = 0;
    for (let s = 0; s < nTrain; s += B) {
      G.forEach(g => g.fill(0)); const bs = Math.min(B, nTrain - s);
      for (let q = 0; q < bs; q++) {
        const n = order[s + q], off = n * D; forward(off); lossSum += -Math.log(z[y[n]] + 1e-9);
        z[y[n]] -= 1; // dL/dz for softmax + cross-entropy
        dh.fill(0);
        for (let j = 0; j < H; j++) { if (h[j] <= 0) continue; for (let k = 0; k < K; k++) { G[2][j * K + k] += h[j] * z[k]; dh[j] += z[k] * W2[j * K + k]; } }
        for (let k = 0; k < K; k++) G[3][k] += z[k];
        for (let j = 0; j < H; j++) { if (h[j] <= 0) continue; const d = dh[j]; G[1][j] += d; for (let i = 0; i < D; i++) { const x = X[off + i]; if (x) G[0][i * H + j] += x * d; } }
      }
      step++; const c1 = 1 - 0.9 ** step, c2 = 1 - 0.999 ** step;
      for (let p = 0; p < 4; p++) { const pp = P[p], g = G[p], m = M[p], v = V[p]; for (let i = 0; i < pp.length; i++) { const gi = g[i] / bs; m[i] = 0.9 * m[i] + 0.1 * gi; v[i] = 0.999 * v[i] + 0.001 * gi * gi; pp[i] -= lr * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8); } }
      if ((s / B) % 15 === 0) self.postMessage({ type: "progress", epoch: ep, done: (s + bs) / nTrain });
    }
    self.postMessage({ type: "epoch", epoch: ep, acc: accuracy(), loss: lossSum / nTrain, W1 });
  }
  self.postMessage({ type: "done", W1, b1, W2, b2, H });
};
