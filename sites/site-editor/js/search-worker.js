// Runs project search in a worker so a slow regular expression can be stopped: the editor
// terminates the worker when it does not answer within its time limit.
import { searchFiles } from "./core/search.js";

self.addEventListener("message", (e) => {
  const { files, options } = e.data || {};
  try {
    self.postMessage({ ok: true, result: searchFiles(files || {}, options || {}) });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error && error.message ? error.message : error) });
  }
});
