// Things to try. The test gets { source, result, machine, optimise, from } where from is the example that was chosen.
const ended = (m) => m?.over === "done";
export const GOALS = Object.freeze([
  { id: "run", test: ({ machine }) => ended(machine) && machine.steps > 0 },
  { id: "order", test: ({ machine, result, from }) => from === "sum" && ended(machine) && machine.out[0] === "20" && result.tokens.some((t) => t.text === "*") && result.tokens.some((t) => t.text === "(") },
  { id: "fix", test: ({ machine, from }) => from === "wrong" && ended(machine) && machine.out[0] === "60" },
  { id: "small", test: ({ result, optimise }) => optimise && Boolean(result.code) && result.plain.bytes.length >= 40 && result.code.bytes.length <= result.plain.bytes.length / 2 },
  { id: "late", test: ({ machine }) => ["zero", "deep", "lines"].includes(machine?.over) },
]);
