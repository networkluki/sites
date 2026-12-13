// Pure prompt-builder logic: a Universal Creation starter, pipeline stages and
// optional constraints are assembled into one structured prompt. No DOM access.

import { PIPELINE } from "./library-data.js";
import { fillTemplate, valueOf } from "./template.js";

// Short guidance for each pipeline stage (the stage names are the user's).
export const STAGE_HINTS = Object.freeze({
  Idea: "state the core idea, the problem it solves and who it is for",
  Research: "review existing solutions, prior work, constraints and open questions",
  Design: "outline the architecture, the main components and the user experience",
  Engineering: "work out the technical details, materials, algorithms and interfaces",
  Prototype: "build a minimal working version that tests the riskiest assumptions",
  Implementation: "develop the complete solution step by step",
  Verification: "test and validate that it works as intended, and say how you checked",
  Optimization: "improve performance, cost, reliability and ease of use",
});

export const TONES = Object.freeze(["neutral", "formal", "friendly", "technical", "persuasive"]);
export const LENGTHS = Object.freeze(["short", "medium", "long"]);
export const CONSTRAINT_MAX = 120;

function line(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, CONSTRAINT_MAX) : "";
}

// input: { starter: catalogue item, values, stages: [stage names], audience, platform, tone, length }
// Returns { text, blanks } where blanks counts unfilled placeholders in the starter.
export function buildPrompt({ starter, values = {}, stages = [], audience = "", platform = "", tone = "", length = "" }) {
  if (!starter || !Array.isArray(starter.parts)) throw new TypeError("A starter snippet is required.");
  const goal = fillTemplate(starter.parts, values).trim();
  const blanks = starter.parts.filter((p) => p.type === "slot" && !line(valueOf(values, p.name))).length;
  const chosen = PIPELINE.filter((stage) => stages.includes(stage));
  const sections = [/[.!?:]$/.test(goal) ? goal : `${goal}.`];

  if (chosen.length) {
    sections.push(
      [`Work through these stages in order (${chosen.join(" → ")}):`, ...chosen.map((stage, i) => `${i + 1}. ${stage}: ${STAGE_HINTS[stage]}.`)].join("\n"),
    );
  }

  const constraints = [];
  if (line(audience)) constraints.push(`- Audience: ${line(audience)}`);
  if (line(platform)) constraints.push(`- Platform: ${line(platform)}`);
  if (TONES.includes(tone)) constraints.push(`- Tone: ${tone}`);
  if (LENGTHS.includes(length)) constraints.push(`- Length: ${length}`);
  if (constraints.length) sections.push(["Constraints:", ...constraints].join("\n"));

  return { text: sections.join("\n\n"), blanks };
}
