// The course outline: module ids in order, which demos and Python example each module has, the
// roadmap steps and the outside links. Text lives in content-en.js and content-sv.js.

export const MODULES = Object.freeze([
  { id: "intro", demos: [] },
  { id: "neuron", demos: ["neuron"] },
  { id: "activations", demos: ["activations"] },
  { id: "loss", demos: ["loss"] },
  { id: "backprop", demos: ["backprop"] },
  { id: "optimisers", demos: ["race"] },
  { id: "training", demos: ["train"] },
  { id: "regularisation", demos: ["reg"] },
  { id: "cnn", demos: ["conv", "outsize"] },
  { id: "sequences", demos: ["attention"] },
  { id: "transformers", demos: ["sampling"] },
  { id: "generative", demos: [] },
  { id: "responsible", demos: [] },
  { id: "next", demos: [] },
].map((m) => Object.freeze({ ...m, demos: Object.freeze(m.demos) })));

export const MODULE_IDS = Object.freeze(MODULES.map((m) => m.id));
export const EXTRA_VIEWS = Object.freeze(["glossary", "progress"]);
export const VIEW_IDS = Object.freeze([...MODULE_IDS, ...EXTRA_VIEWS]);
export const DEMO_IDS = Object.freeze(MODULES.flatMap((m) => m.demos));

export const ROADMAP_IDS = Object.freeze(["python", "numpy", "maths", "tensors", "mlp", "curves", "regularise", "cnn", "pretrained", "attention", "evaluate", "project"]);

// Official documentation only. Opened in the same tab with rel="noopener"; the page itself
// never requests them.
export const LINKS = Object.freeze([
  { id: "pytorch", name: "PyTorch tutorials", url: "https://pytorch.org/tutorials/" },
  { id: "tensorflow", name: "TensorFlow tutorials", url: "https://www.tensorflow.org/tutorials" },
  { id: "keras", name: "Keras guides", url: "https://keras.io/guides/" },
  { id: "numpy", name: "NumPy documentation", url: "https://numpy.org/doc/stable/" },
  { id: "kaggle", name: "Kaggle Learn", url: "https://www.kaggle.com/learn" },
  { id: "python", name: "The Python tutorial", url: "https://docs.python.org/3/tutorial/" },
].map(Object.freeze));
export const LINK_HOSTS = Object.freeze(["pytorch.org", "www.tensorflow.org", "keras.io", "numpy.org", "www.kaggle.com", "docs.python.org"]);
