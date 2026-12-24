// Ranked retrieval over the archive. Agents ask in plain language ("how do I
// hire my first engineers"), so search ranks with BM25 instead of requiring
// every word: words are folded and stemmed, founder vocabulary is expanded
// with related terms, and the lesson headline and topics written for each clip
// count alongside the transcript.

export const fold = (text) =>
  text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

const STOP = new Set(
  "a about above after again against all am an and any are aren as at be because been before being below between both but by can cannot could did do does doing don down during each few for from further get gets getting go going got had has have having he her here hers herself him himself his how i if in into is isn it its itself just let lets like me might more most much must my myself no nor not now of off on once only or other ought our ours ourselves out over own really same she should so some such than that thats the their theirs them themselves then there these they this those through to too under until up us very was we were what whats when where which while who whom why will with would you your yours yourself yourselves yeah okay oh um uh".split(
    " ",
  ),
);
// Words that describe the request rather than its subject.
const META = new Set(
  "advice tip tips lesson lessons insight insights thought thoughts talk talks talking say says said anyone someone something thing things way ways clip clips video videos quote quotes tell want wants need needs guy guys".split(
    " ",
  ),
);

// Light English stemmer: enough to join hire/hires/hired/hiring and
// price/pricing without merging unrelated words.
export function stem(word) {
  let w = word.replace(/'s$|’s$/, "");
  if (w.length <= 3) return w;
  if (w.endsWith("ies") && w.length > 4) w = w.slice(0, -3) + "y";
  else if (w.endsWith("sses")) w = w.slice(0, -2);
  else if (w.endsWith("s") && !/(ss|us|is|ous)$/.test(w)) w = w.slice(0, -1);
  for (const suffix of ["ingly", "edly", "ing", "ed"]) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 3 && !w.endsWith("e" + suffix)) {
      w = w.slice(0, -suffix.length);
      if (/([^aeiouslz])\1$/.test(w)) w = w.slice(0, -1);
      break;
    }
  }
  if (w.endsWith("ied")) w = w.slice(0, -3) + "y";
  for (const suffix of ["ation", "ition", "ness", "ment", "ity"]) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 4) {
      w = w.slice(0, -suffix.length);
      break;
    }
  }
  if (w.endsWith("e") && w.length > 3) w = w.slice(0, -1);
  if (w.endsWith("y") && w.length > 3) w = w.slice(0, -1) + "i";
  return w;
}

const words = (text) =>
  fold(text)
    .replace(/\bco[-\s]?(founder|founded|found|ceo)/g, "co$1")
    .match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];
export const tokens = (text) =>
  words(text)
    .filter((w) => !STOP.has(w))
    .map(stem);

// Related vocabulary, written as plain words and stemmed below. A query term
// on the left also searches the words on the right at reduced weight.
const RELATED = {
  hire: "hiring recruit recruiting talent team employee candidate interview",
  recruit: "hire talent candidate",
  fire: "firing let go terminate underperform dismiss",
  firing: "fire let go terminate underperform",
  team: "hire employee people culture",
  fundraise: "fundraising raise raising investor investors vc venture capital funding round valuation pitch",
  fundraising: "raise investor investors vc venture capital funding round valuation pitch",
  raise: "fundraising investor funding round valuation",
  funding: "raise investor vc capital",
  investor: "vc venture capital raise funding angel",
  vc: "venture capital investor fund",
  pitch: "investor deck fundraising",
  fail: "failure failed mistake setback lose rejection quit",
  failure: "fail failed mistake setback lose rejection",
  mistake: "fail failure regret wrong",
  setback: "failure fail adversity hard",
  rejection: "rejected fail failure no",
  compete: "competition competitor incumbent rival moat",
  competition: "compete competitor incumbent rival moat",
  competitor: "compete competition incumbent rival",
  incumbent: "competitor giant big compete",
  price: "pricing charge margin cost",
  pricing: "price charge margin",
  sell: "sales selling customer deal close outbound",
  sales: "sell selling customer deal revenue outbound close pipeline",
  b2b: "enterprise sales outbound cold customer deal",
  market: "marketing customer distribution",
  marketing: "brand distribution growth audience advertising organic word",
  budget: "bootstrap lean scrappy free organic cheap",
  growth: "grow growing scale distribution",
  grow: "growth scale",
  scale: "scaling growth grow",
  churn: "retention retain cancel",
  retention: "churn retain",
  product: "build design customer feature",
  pmf: "product market fit",
  culture: "values team standard",
  lead: "leader leadership manage manager",
  leader: "leadership lead manage",
  leadership: "leader lead manage culture",
  manage: "manager management lead",
  morale: "motivation team energy culture",
  motivation: "motivate drive discipline",
  burnout: "tired rest stress exhausted balance quit recover",
  stress: "pressure anxiety burnout",
  focus: "priority priorities distraction discipline",
  habit: "routine discipline morning",
  decision: "decide judgment choice call",
  cofounder: "partner cofounded cofounding",
  customer: "user users client customers",
  user: "customer users",
  ai: "artificial intelligence model models agent agents llm gpt automation",
  agent: "agents ai",
  money: "wealth rich cash revenue profit",
  wealth: "rich money net worth",
  equity: "ownership shares stock",
  quit: "leave job start",
  start: "starting begin launch",
  launch: "launching ship release",
  ship: "launch release",
  idea: "ideas opportunity problem",
  risk: "risky bet gamble",
  luck: "lucky chance",
  timing: "wave early late market inflection moment",
  persistence: "persist grit perseverance keep going",
  grit: "persistence resilience perseverance",
  resilience: "resilient grit persistence setback",
  happiness: "happy happier joy meaning",
  purpose: "meaning mission why",
  mission: "purpose vision",
  vision: "mission future",
  moat: "defensibility advantage competition",
  strategy: "strategic plan advantage",
};
const related = new Map();
for (const [key, list] of Object.entries(RELATED)) {
  const head = stem(fold(key));
  const set = related.get(head) ?? new Set();
  for (const w of tokens(list)) if (w !== head) set.add(w);
  related.set(head, set);
}
// Stemmed vocabulary related to a stemmed term.
export const relatedTerms = (term) => [...(related.get(term) ?? [])];
// Short forms that stay meaningful.
const ALIAS = {
  pmf: ["product", "market", "fit"],
  gtm: ["go", "market"],
  vcs: ["vc"],
  llm: ["ai"],
  llms: ["ai"],
  b2b: ["b2b", "enterprise", "sales"],
};

// Word pairs that change meaning together.
const CONCEPTS = [
  [["sell", "compani"], "exit acquisition acquire acquired buyer"],
  [["sell", "busi"], "exit acquisition acquire acquired buyer"],
  [["product", "market", "fit"], "pmf traction retention"],
  [["first", "hir"], "early employee"],
  [["first", "custom"], "early users launch"],
  [["work", "life", "balanc"], "family burnout rest"],
  [["no", "budget"], "bootstrap free organic word mouth scrappy"],
  [["zero", "budget"], "bootstrap free organic word mouth scrappy"],
  [["let", "go"], "fire firing terminate"],
  [["sales", "team"], "sell selling outbound b2b enterprise"],
];

// Words that point a question at one of the 13 library topics.
const TOPIC_HINTS = {
  ideas: "idea ideas start starting quit begin opportunity side project",
  product: "product products build design feature customer users quality craft pmf",
  growth: "growth grow sales sell marketing brand distribution pricing price customer acquisition",
  hiring: "hire hiring recruit recruiting talent team employee interview candidate cofounder",
  leadership: "lead leader leadership manage manager culture morale team values delegate",
  fundraising: "fundraise fundraising raise investor investors vc venture capital funding valuation pitch angel",
  strategy: "strategy compete competition competitor incumbent moat market timing advantage",
  resilience: "fail failure setback rejection resilience grit persistence quit hard tough adversity",
  mindset: "mindset focus habit habits discipline routine productivity learn learning think thinking",
  ai: "ai agent agents model models llm artificial intelligence gpt automation",
  wealth: "money wealth rich invest investing net worth leverage equity",
  life: "life happiness happy purpose meaning family balance health regret",
  stories: "story origin began beginning started early first",
};
const topicHint = new Map();
for (const [topic, list] of Object.entries(TOPIC_HINTS))
  for (const w of tokens(list)) {
    const set = topicHint.get(w) ?? new Set();
    set.add(topic);
    topicHint.set(w, set);
  }

// Parse a question into weighted terms and an exact phrase for bonus scoring.
export function parseQuery(query) {
  const raw = words(query);
  let base = raw.filter((w) => !STOP.has(w) && !META.has(w));
  if (!base.length) base = raw.filter((w) => !STOP.has(w));
  if (!base.length) base = raw;
  const terms = new Map();
  const add = (term, weight) =>
    terms.set(term, Math.max(terms.get(term) ?? 0, weight));
  for (const w of base) {
    for (const part of ALIAS[w] ?? [w]) add(stem(part), 1);
  }
  // Raising prices is a pricing decision, unless funding is explicitly mentioned.
  const pricing = /\brais(?:e|ing|ed)\b.{0,32}\b(?:pric(?:e|es|ing)|rates?|fees?)\b/i.test(query)
    && !/\b(?:round|investors?|funding|capital|valuation)\b/i.test(query);
  if (pricing) terms.delete(stem("raise"));
  for (const term of [...terms.keys()])
    for (const extra of related.get(term) ?? []) add(extra, 0.45);
  for (const [need, extra] of CONCEPTS)
    if (need.every((t) => terms.get(t) === 1))
      for (const t of tokens(extra)) add(t, 0.7);
  return {
    terms,
    pricing,
    core: [...terms].filter(([, w]) => w === 1).map(([t]) => t),
    phrase: fold(query.trim()).replace(/\s+/g, " "),
  };
}

// The topics a question points to. Rare words carry the intent, so each
// word's vote is weighted by its inverse document frequency.
export function inferTopics(terms, idf) {
  const votes = new Map();
  for (const [term, weight] of terms)
    if (weight === 1)
      for (const topic of topicHint.get(term) ?? [])
      votes.set(topic, (votes.get(topic) ?? 0) + weight * idf(term));
  const ranked = [...votes].sort((a, b) => b[1] - a[1]);
  return ranked
    .filter(([, score]) => score >= ranked[0][1] * 0.7)
    .map(([topic]) => topic)
    .slice(0, 2);
}

// BM25 index over weighted fields. Each document is { fields: [[text, weight]] }.
export function createIndex(docs, { k1 = 1.2, b = 0.72 } = {}) {
  const postings = new Map();
  const lengths = new Float64Array(docs.length);
  docs.forEach((doc, i) => {
    const counts = new Map();
    let length = 0;
    for (const [text, weight] of doc.fields) {
      const list = tokens(text);
      length += list.length * Math.min(weight, 1);
      for (const t of list) counts.set(t, (counts.get(t) ?? 0) + weight);
    }
    lengths[i] = length || 1;
    for (const [t, tf] of counts) {
      let list = postings.get(t);
      if (!list) postings.set(t, (list = []));
      list.push(i, tf);
    }
  });
  const average = lengths.reduce((n, l) => n + l, 0) / (docs.length || 1);
  const N = docs.length;
  return {
    size: N,
    // How many documents contain the term.
    df(term) {
      return (postings.get(term)?.length ?? 0) / 2;
    },
    idf(term) {
      const df = (postings.get(term)?.length ?? 0) / 2;
      return Math.log(1 + (N - df + 0.5) / (df + 0.5));
    },
    // Returns Map(docIndex -> { score, matched: Set(term) }).
    score(terms, allow) {
      const out = new Map();
      for (const [term, weight] of terms) {
        const list = postings.get(term);
        if (!list) continue;
        const df = list.length / 2;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        for (let j = 0; j < list.length; j += 2) {
          const i = list[j];
          if (allow && !allow(i)) continue;
          const tf = list[j + 1];
          const s =
            (weight * idf * tf * (k1 + 1)) /
            (tf + k1 * (1 - b + (b * lengths[i]) / average));
          const hit = out.get(i);
          if (hit) {
            hit.score += s;
            if (weight === 1) hit.matched.add(term);
          } else out.set(i, { score: s, matched: new Set(weight === 1 ? [term] : []) });
        }
      }
      return out;
    },
  };
}

// Reward documents that cover more of the question's core words, counting
// rare words more than common ones.
export function coverage(matched, core, idf) {
  if (core.length < 2) return 1;
  let have = 0;
  let all = 0;
  for (const term of core) {
    const w = idf(term);
    all += w;
    if (matched.has(term)) have += w;
  }
  return 0.5 + 0.5 * (have / (all || 1));
}
