// "Build your own": what a choice of parts means for privacy, hardware and the order of work.
export const FIRST = { ears: "local", brain: "local", voice: "local", hands: "home" };

/** Turns the chosen parts into keys for the texts. */
export function plan({ ears, brain, voice, hands }) {
  const leaves = Object.entries({ ears, brain, voice }).filter(([, v]) => v === "cloud").map(([k]) => k);
  return {
    leaves,
    offline: leaves.length === 0,
    needs: [brain === "local" ? "strong" : "small", ears === "local" && "ears", leaves.length > 0 && "key", hands === "home" && "hands"].filter(Boolean),
    steps: ["text", brain, "read", hands === "home" && "hands", (ears !== "text" || voice !== "text") && "voice", "ask", "net"].filter(Boolean),
  };
}
