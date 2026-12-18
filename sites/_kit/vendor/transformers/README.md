# transformers.js 3.8.1

`transformers.min.js` is the browser build of [@huggingface/transformers](https://github.com/huggingface/transformers.js) 3.8.1 (Apache-2.0), copied unchanged from npm. It bundles onnxruntime-web (MIT).

The WebAssembly runtime (`ort-wasm-simd-threaded.jsep.wasm`, about 21 MB) is not stored here. The library loads it from `cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/`. Models are downloaded from huggingface.co the first time a page needs them and are then kept in the browser cache.

Used by `../../ai-worker.js` (all model work runs in that Web Worker).
