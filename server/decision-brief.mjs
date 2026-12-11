import { z } from "zod/v4";
import { byId, findAdvice, lessonOf } from "./library.mjs";
import { decisionById, reviewedDecision } from "./reviewed-decisions.mjs";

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
    .describe("Only a constraint the caller wants used for retrieval."),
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
  why: z.string(),
  limit: z.string(),
});
export const briefSchema = z.object({
  id: z.string().nullable(),
  question: z.string(),
  constraint: z.string(),
  options: z.array(z.string()),
  coverage: z.enum(["reviewed", "related", "insufficient"]),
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
  if (caseId && (question || constraint))
    return {
      error:
        "Use a public case ID alone, or send a question and optional constraint.",
    };
  const example = caseId
    ? decisionById.get(caseId)
    : question && reviewedDecision(question);
  if (example) {
    const brief = exampleBrief(example, base);
    if (!constraint || constraint === brief.constraint) return brief;
    const found = await findAdvice(
      {
        question: question + " " + constraint,
        excludeIds: [
          ...brief.evidence.map((e) => e.clipId),
          example.runnerUp.clipId,
        ],
        limit: 3,
      },
      base,
    );
    const extra = found.items?.find(
      (it) => it.passage && it.relevance === "strong",
    );
    return {
      ...brief,
      id: null,
      publicUrl: null,
      question,
      constraint,
      coverage: "related",
      evidence: extra
        ? [
            ...brief.evidence,
            citation(
              byId.get(extra.id),
              extra.secondsIntoClip,
              extra.passage,
              base,
              extra.lesson,
              "Retrieved using your additional constraint. Its applicability has not been reviewed.",
            ),
          ]
        : brief.evidence,
      tradeoff:
        "In the reviewed example, the operating constraint was: " +
        brief.constraint,
      unresolved:
        "The passages were selected for the original example. Check whether the new constraint changes which option is feasible. " +
        brief.unresolved,
      runnerUp: null,
    };
  }
  if (caseId || !question)
    return {
      error: caseId
        ? "Unknown decision example."
        : "Provide a question or a public case ID.",
    };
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
