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

// Only a standalone decision can carry the editorial example's review status.
export function reviewedDecision(question) {
  const ask = normalize(question);
  if (!ask) return undefined;
  const exact = aliases.find(([phrase]) => phrase === ask);
  if (exact) return exact[1];
  const key = intent(ask);
  return aliases.find(([phrase]) => intent(phrase) === key)?.[1];
}

// Extract one known decision, never silently choose between two. Preserve
// punctuation, decimal numbers and all other sentences in their original order.
export function decisionContext(question, constraint = "") {
  const parts = question.split(/(?<=[.!?])\s+|\n+/u).map(s => s.trim()).filter(Boolean);
  const matches = parts.flatMap((part, index) => {
    const item = reviewedDecision(part);
    return item ? [{ item, index }] : [];
  });
  if (matches.length !== 1) return { question, constraint };
  const { item, index } = matches[0];
  const context = parts.filter((_, i) => i !== index).join(" ");
  return {
    item, question: parts[index],
    constraint: [...new Set([context, constraint].filter(Boolean))].join(" "),
  };
}

// The test is conditional editorial guidance, not a verdict. When context
// doesn't establish the relevant dimension, ask before prescribing a trial.
const signals = {
  "product-or-distribution": /\b(?:retention|return\w*|repeat|churn|traffic|visitors?|referrals?|invite\w*)\b/i,
  "first-customers": /\b(?:local|town|city|region|neighbou?rhood|in.person|stores?|shops?|offline)\b/i,
  "hire-an-operator": /\b(?:temporary|seasonal|spike|ends?|finishe[sd]|project|migration|short.term)\b/i,
  "bootstrap-or-raise": /\b(?:cash|upfront|up.front|tooling|prototype|capital|costs?|equipment)\b/i,
  "price-a-service": /\b(?:locked|fixed|contract\w*|renew\w*|existing|committed|agreements?)\b/i,
  "choose-a-niche": /\b(?:segments?|same|similar|delivery|acquisition|packages?)\b/i,
  "run-an-experiment": /\b(?:sold|promis\w*|committ\w*|contracts?|prepaid|paid|orders?)\b/i,
  "automate-a-workflow": /\b(?:required?|requires|requirement\w*|must|mandatory|depends?|promised|contract\w*)\b/i,
  "delegate-to-agents": /\b(?:confidential|private|local|sensitive|device|data|security|permissions?)\b/i,
  "ship-or-polish": /\b(?:checkout|payments?|charg\w+|loss|corrupt\w*|errors?|crash\w*|billing|bug|risk)\b/i,
};

export function guidanceFor(item, constraint) {
  const question = item.contextQuestion;
  if (signals[item.id]?.test(constraint)) return { question, test: item.contextTest };
  return {
    question,
    test: "Answer this question first. Check which alternatives are still feasible under your constraint before choosing a test.",
  };
}
