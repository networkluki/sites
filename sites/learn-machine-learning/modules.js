// The course outline: ids, order and everything about a module that is not text.

/** The twelve course modules, in order. */
export const MODULES = Object.freeze(["intro", "data", "gd", "logistic", "knn", "trees", "eval", "regularisation", "nn", "unsupervised", "beyond", "next"]);
/** Every page the navigation can show. */
export const PAGES = Object.freeze([...MODULES, "glossary", "progress"]);

/** Modules with an interactive demo, and modules with a Python example. */
export const WITH_DEMO = Object.freeze(["intro", "data", "gd", "logistic", "knn", "trees", "eval", "regularisation", "nn", "unsupervised"]);
export const WITH_EXAMPLE = Object.freeze(["intro", "data", "gd", "logistic", "knn", "trees", "eval", "regularisation", "nn", "unsupervised"]);

/** Quiz key: for every module, [index of the right option, number of options] per question. */
export const QUIZ = Object.freeze({
  intro: [[1, 3], [2, 3], [0, 3]],
  data: [[2, 3], [1, 3], [0, 3]],
  gd: [[1, 3], [0, 3], [2, 3]],
  logistic: [[0, 3], [2, 3], [1, 3]],
  knn: [[2, 3], [0, 3], [1, 3]],
  trees: [[1, 3], [0, 3], [2, 3]],
  eval: [[2, 3], [1, 3], [0, 3], [1, 3]],
  regularisation: [[0, 3], [2, 3], [1, 3]],
  nn: [[1, 3], [2, 3], [0, 3]],
  unsupervised: [[0, 3], [1, 3], [2, 3]],
  beyond: [[2, 3], [0, 3]],
  next: [[1, 3], [0, 3]],
});

/** Roadmap checklist items (texts are in the content files under next.roadmap). */
export const CHECKLIST = Object.freeze(["python", "numpy", "maths", "data", "sklearn", "evaluate", "project", "trees", "deep", "share"]);

/** Official documentation linked from the last module. Opened in the same tab. */
export const LINKS = Object.freeze([
  Object.freeze({ id: "sklearn", url: "https://scikit-learn.org/stable/" }),
  Object.freeze({ id: "numpy", url: "https://numpy.org/doc/stable/" }),
  Object.freeze({ id: "pytorch", url: "https://pytorch.org/tutorials/" }),
  Object.freeze({ id: "tensorflow", url: "https://www.tensorflow.org/learn" }),
  Object.freeze({ id: "kaggle", url: "https://www.kaggle.com/learn" }),
  Object.freeze({ id: "python", url: "https://docs.python.org/3/tutorial/" }),
]);
