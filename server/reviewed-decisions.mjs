import cases from "./data/decision-cases.json" with { type: "json" };

export const decisionCases = cases;
export const decisionById = new Map(cases.map((item) => [item.id, item]));

const normalize = (text) =>
  text
    .toLowerCase()
    .replace(/[-’']/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
// Match paraphrases that retain the same substantive words. Extra subjects and negation remain significant.
const intent = (text) =>
  normalize(text)
    .replace(/\b(?:one )?hundred\b/g, "100")
    .replace(/\b(?:acquire|attract|find|land)\b/g, "get")
    .replace(/\b(?:customers?|clients?)\b/g, "customer")
    .replace(
      /\b(?:how|what|whether|do|does|can|could|should|would|i|my|our|we|the|a|an|to|paying)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
const aliases = cases.flatMap((item) =>
  [item.question, ...item.aliases].map((phrase) => [normalize(phrase), item]),
);

// Accept a known question, including one preceded by a separate sentence of context.
// A different question about the same subject should still use ordinary retrieval.
export function reviewedDecision(question) {
  const clauses = question
    .split(/[.!?\n]+/)
    .map(normalize)
    .filter(Boolean);
  const ask = clauses.at(-1);
  if (!ask) return undefined;
  const exact = aliases.find(([phrase]) => phrase === ask);
  if (exact) return exact[1];
  const key = intent(ask);
  return aliases.find(([phrase]) => intent(phrase) === key)?.[1];
}
