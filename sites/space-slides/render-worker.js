// Module worker: renders pictures off the main thread.
import { renderScene, validateRequest } from "./render.js";

self.addEventListener("message", (event) => {
  const msg = event.data;
  const id = msg && Number.isInteger(msg.id) ? msg.id : -1;
  const error = msg && typeof msg === "object" ? validateRequest(msg.kind, msg.seed, msg.width, msg.height) : "bad message";
  if (id < 0 || error) {
    self.postMessage({ id, ok: false, error: error || "bad id" });
    return;
  }
  try {
    const started = performance.now();
    const data = renderScene(msg.kind, msg.seed, msg.width, msg.height);
    const ms = performance.now() - started;
    self.postMessage({ id, ok: true, width: msg.width, height: msg.height, ms, buffer: data.buffer }, [data.buffer]);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message ? err.message : err) });
  }
});
