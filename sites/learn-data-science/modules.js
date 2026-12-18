// The structure of the course, independent of language: which modules exist, in which order, which
// demo and code examples each has, and which quiz option is correct. The text is in content-*.js.

const module = (id, demo, examples, answers) => Object.freeze({ id, demo, examples: Object.freeze(examples), answers: Object.freeze(answers) });

// answers: for every quiz question [index of the correct option, number of options].
export const MODULES = Object.freeze([
  module("intro", null, ["intro"], [[1, 4], [0, 3], [2, 3]]),
  module("data", null, ["data"], [[2, 4], [1, 3], [2, 4]]),
  module("stats", "stats", ["stats"], [[1, 3], [1, 3], [1, 4]]),
  module("charts", "axis", ["viz"], [[1, 3], [0, 3], [2, 4]]),
  module("probability", "clt", ["prob"], [[1, 3], [1, 3], [2, 3], [0, 4]]),
  module("regression", "regression", ["regression"], [[1, 3], [1, 3], [1, 4], [0, 3]]),
  module("ml", "overfit", ["ml"], [[0, 3], [1, 3], [1, 3]]),
  module("classification", "threshold", ["classify"], [[1, 3], [2, 3], [0, 3], [1, 4]]),
  module("clustering", "kmeans", ["cluster"], [[1, 3], [0, 3], [1, 2]]),
  module("practice", null, ["pandas-session", "queries"], [[0, 3], [1, 3], [1, 2]]),
  module("next", null, ["next"], [[1, 3], [0, 3]]),
]);

export const MODULE_IDS = Object.freeze(MODULES.map((m) => m.id));
export const EXTRA_VIEWS = Object.freeze(["glossary", "progress"]);
export const VIEW_IDS = Object.freeze([...MODULE_IDS, ...EXTRA_VIEWS]);
export const DEMO_IDS = Object.freeze(MODULES.map((m) => m.demo).filter(Boolean));
export const getModule = (id) => MODULES.find((m) => m.id === id) ?? null;

/** Every quiz question as { id: "stats.0", module, index, answer, options }. */
export const QUESTIONS = Object.freeze(
  MODULES.flatMap((m) => m.answers.map(([answer, options], index) => Object.freeze({ id: `${m.id}.${index}`, module: m.id, index, answer, options }))),
);

export const ROADMAP_IDS = Object.freeze(["math", "python", "pandas", "sql", "viz", "stats", "ml", "project"]);

// The only links that leave the page: official documentation, opened in the same tab.
export const LINKS = Object.freeze([
  Object.freeze({ id: "python", url: "https://docs.python.org/3/tutorial/" }),
  Object.freeze({ id: "pandas", url: "https://pandas.pydata.org/docs/getting_started/" }),
  Object.freeze({ id: "numpy", url: "https://numpy.org/doc/stable/user/absolute_beginners.html" }),
  Object.freeze({ id: "sklearn", url: "https://scikit-learn.org/stable/getting_started.html" }),
  Object.freeze({ id: "matplotlib", url: "https://matplotlib.org/stable/tutorials/" }),
  Object.freeze({ id: "jupyter", url: "https://jupyter.org/" }),
  Object.freeze({ id: "kaggle", url: "https://www.kaggle.com/learn" }),
]);
export const LINK_HOSTS = Object.freeze(["docs.python.org", "pandas.pydata.org", "numpy.org", "scikit-learn.org", "matplotlib.org", "jupyter.org", "www.kaggle.com"]);
