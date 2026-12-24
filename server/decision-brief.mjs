import { z } from "zod/v4";
import { byId, findAdvice, lessonOf, attributionFor } from "./library.mjs";
import { decisionById, decisionCases, decisionContext, guidanceFor } from "./reviewed-decisions.mjs";

export const decisionInput = z.object({
  caseId: z
    .string()
    .max(80)
    .optional()
    .describe("Public example slug. Omit when asking a new question."),
  question: z
    .string()
    .trim()
    .min(3)
    .max(400)
    .optional()
    .describe(
      "A public-safe decision or retrieval question; keep private business details in the client.",
    ),
  constraint: z
    .string()
    .trim()
    .max(160)
    .optional()
    .describe("Only include context the caller wants to share with Founder Prism."),
});

const evidenceSchema = z.object({
  clipId: z.string(),
  title: z.string(),
  credits: z.array(z.string()),
  transcript: z.string(),
  at: z.number(),
  watchAt: z.string(),
  source: z.string(),
  review: z.string(),
  attribution: z.string(),
  why: z.string(),
  limit: z.string(),
});
export const briefSchema = z.object({
  id: z.string().nullable(),
  question: z.string(),
  constraint: z.string(),
  options: z.array(z.string()),
  coverage: z.enum(["reviewed", "related", "insufficient"]).describe("Reviewed applies only to an editorial example, never to the accuracy of a transcript or the fit to a user’s circumstances."),
  tradeoff: z.string(),
  unresolved: z.string(),
  nextStep: z.string(),
  evidence: z.array(evidenceSchema),
  runnerUp: z
    .object({ title: z.string(), reason: z.string(), url: z.string() })
    .nullable(),
  publicUrl: z.string().nullable(),
});

function citation(clip, at, transcript, base, why, limit) {
  return {
    clipId: clip.id,
    title: lessonOf(clip) || clip.title,
    credits: clip.people,
    transcript,
    at,
    watchAt: base + "/?clip=" + clip.id + "&t=" + at,
    source: clip.sources[0].url,
    review: clip.review,
    attribution: attributionFor(clip, transcript),
    why,
    limit,
  };
}

export function exampleBrief(item, base) {
  const rejected = byId.get(item.runnerUp.clipId);
  return {
    id: item.id,
    coverage: "reviewed",
    question: item.question,
    constraint: item.constraint,
    options: item.options,
    tradeoff: item.tradeoff,
    nextStep: item.nextStep,
    unresolved: item.unresolved,
    evidence: item.evidence.map((e) =>
      citation(byId.get(e.clipId), e.t, e.transcript, base, e.why, e.limit),
    ),
    runnerUp: {
      title: lessonOf(rejected) || rejected.title,
      reason: item.runnerUp.reason,
      url: base + "/?clip=" + rejected.id,
    },
    publicUrl: base + "/decisions/" + item.id,
  };
}

export async function decisionBrief(
  { caseId, question, constraint = "" },
  base,
) {
  // Assistants often fill in every field. A question of the user's own is what
  // matters, so a case ID sent beside it is ignored. An example with a new
  // constraint is asked as its own question under that constraint.
  if (!question && constraint) question = decisionById.get(caseId)?.question;
  if (!question) {
    const item = decisionById.get(caseId);
    return item ? exampleBrief(item, base) : {
      error:
        (caseId ? "Unknown decision example. " : "") +
        'Pass question (for example "Should I hire an operator or keep using contractors?") or one of these caseId values: ' +
        decisionCases.map((item) => item.id).join(", ") + ".",
    };
  }
  const input = decisionContext(question, constraint);
  if (input.item) {
    const brief = exampleBrief(input.item, base);
    if (!input.constraint) return brief;
    const guidance = guidanceFor(input.item, input.constraint);
    // These passages are analogies. Do not re-use the public experiment, its
    // share link or its verdict when the caller supplies a different situation.
    return {
      ...brief,
      id: null,
      publicUrl: null,
      question: input.question,
      constraint: input.constraint,
      coverage: "related",
      tradeoff: "Original example only · " + brief.constraint,
      unresolved: guidance.question,
      nextStep: guidance.test,
      runnerUp: null,
    };
  }
  const found = await findAdvice(
    { question: [question, constraint].filter(Boolean).join(" "), limit: 5 },
    base,
  );
  const evidence =
    found.match === "weak"
      ? []
      : (found.items ?? [])
          .filter(
            (it) => it.passage && ["strong", "related"].includes(it.relevance),
          )
          .slice(0, 3)
          .map((it) =>
            citation(
              byId.get(it.id),
              it.secondsIntoClip,
              it.passage,
              base,
              it.lesson,
              "Retrieved for similarity. Check the speaker, operating conditions and surrounding transcript before applying it.",
            ),
          );
  return {
    id: null,
    question,
    constraint,
    options: [],
    coverage: evidence.length ? "related" : "insufficient",
    evidence,
    publicUrl: null,
    runnerUp: null,
    tradeoff: "",
    unresolved: evidence.length
      ? "These passages have not been editorially compared for this specific choice. The fit of each analogy remains open."
      : "The archive did not return a passage strong enough to support this choice.",
    nextStep: evidence.length
      ? "Identify the assumption that would reverse your choice. Test it on one reversible instance before committing."
      : "Describe the tradeoff in other words or gather direct evidence from the people affected.",
  };
}
