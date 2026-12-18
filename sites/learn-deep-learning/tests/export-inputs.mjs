// Prints the page's built-in numbers as JSON, so that tests/verify-math.py computes its reference
// values from exactly the inputs the page uses. Run by verify-math.py; not a test.
import { IMAGE, KERNELS } from "../conv.js";
import { ATTENTION_VECTORS, LOSS_LOGITS, NEXT_LOGITS } from "../demodata.js";
import { EXAMPLE_INPUTS } from "../graph.js";

export const builtIns = () => ({
  graph: { ...EXAMPLE_INPUTS },
  image: IMAGE.map((row) => [...row]),
  kernels: Object.fromEntries(Object.entries(KERNELS).map(([id, k]) => [id, k.map((row) => [...row])])),
  attention: ATTENTION_VECTORS.map((row) => [...row]),
  nextLogits: [...NEXT_LOGITS],
  lossLogits: [...LOSS_LOGITS],
});

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  process.stdout.write(JSON.stringify(builtIns()));
}
