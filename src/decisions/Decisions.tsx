import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Play } from "lucide-react";
import { MobileNavigation } from "../MobileNavigation";
import { SiteHeader } from "../SiteHeader";
import { clock } from "../types";
import examples from "../../shared/decision-index.json";
import { CopyText } from "./CopyText";
import Pilot from "./Pilot";
import "./decisions.css";

type Passage = {
  clipId: string;
  title: string;
  credits: string[];
  attribution: string;
  review: string;
  transcript: string;
  at: number;
  watchAt: string;
  source: string;
  why: string;
  limit: string;
};
export type Brief = {
  id: string | null;
  coverage: "reviewed" | "related" | "insufficient";
  question: string;
  constraint: string;
  options: string[];
  tradeoff: string;
  unresolved: string;
  nextStep: string;
  evidence: Passage[];
  runnerUp: { title: string; reason: string; url: string } | null;
  publicUrl: string | null;
};

function briefText(brief: Brief, adapted = false) {
  return [
    brief.question,
    adapted ? "Source material only · reassess fit for the edited decision." :
    brief.coverage === "reviewed" ? "Editorial example · check the transcript and fit separately." :
      brief.coverage === "related" ? "Related evidence · applicability has not been reviewed." : "Insufficient evidence.",
    !adapted && brief.options.length && "Options: " + brief.options.join(" / "),
    !adapted && brief.constraint && "Operating constraint: " + brief.constraint,
    !adapted && brief.tradeoff,
    ...brief.evidence.map((p) =>
      [
        p.title,
        "Clip credit: " + (p.credits.join(", ") || "Unattributed"),
        p.attribution,
        "Transcript status · " + p.review,
        p.transcript,
        p.watchAt,
        "Source post: " + p.source,
        "Editorial note: " + p.why,
        "Limit: " + p.limit,
      ].join("\n"),
    ),
    "Open question: " + brief.unresolved,
    !adapted && "Suggested experiment (inference): " + brief.nextStep,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function Adapt({ brief }: { brief: Brief }) {
  const [options, setOptions] = useState(brief.options.join(" or "));
  const [constraint, setConstraint] = useState(brief.constraint);
  const adapted = options !== brief.options.join(" or ") || constraint !== brief.constraint;
  const memo = [
    options && "My alternatives: " + options,
    constraint && "My constraint: " + constraint,
    briefText(brief, adapted),
    "Apply only the evidence that fits these alternatives and constraints. Explain which assumption would reverse the decision.",
  ]
    .filter(Boolean)
    .join("\n\n");
  return (
    <details className="db-adapt">
      <summary>Apply this to my decision</summary>
      <p>
        These details stay in this tab until you copy them to your assistant.
      </p>
      <label>
        My alternatives
        <textarea
          maxLength={1200}
          value={options}
          onChange={(e) => setOptions(e.target.value)}
        />
      </label>
      <label>
        My constraint
        <textarea
          maxLength={1200}
          value={constraint}
          onChange={(e) => setConstraint(e.target.value)}
        />
      </label>
      <div className="db-links">
        <CopyText label="Copy my decision and evidence" value={memo} exportKind="adapted_decision" />
        {brief.id && (
          <a href={"/decisions?example=" + brief.id}>
            Search with a different constraint
          </a>
        )}
      </div>
    </details>
  );
}

function Evidence({ brief }: { brief: Brief }) {
  return (
    <>
      <p className="db-coverage">
        {brief.coverage === "reviewed" ? "Editorial example · check transcript quality and fit separately."
          : brief.coverage === "related" ? "Related evidence · check whether it applies to your situation."
          : "Insufficient evidence for this decision."}
      </p>
      {brief.options.length > 0 && (
        <p className="db-options">{brief.options.join("  /  ")}</p>
      )}
      {brief.constraint && (
        <p>
          <strong>Constraint</strong> · {brief.constraint}
        </p>
      )}
      {brief.tradeoff && <p className="db-tradeoff">{brief.tradeoff}</p>}
      <div className="db-passages">
        {brief.evidence.map((p) => (
          <article key={p.clipId}>
            <header>
              <span>
                Clip credit · {p.credits.join(" & ") || "Unattributed"}
              </span>
              <h2>{p.title}</h2>
              <small>{p.attribution} · {p.review}</small>
            </header>
            <blockquote>{p.transcript}</blockquote>
            <div className="db-links">
              <a href={"/" + new URL(p.watchAt).search}>
                <Play size={13} /> Watch at {clock(p.at)}
              </a>
              <a href={p.source} target="_blank" rel="noreferrer">
                Source post <ArrowUpRight size={13} />
              </a>
            </div>
            <p>
              <strong>
                {brief.coverage === "reviewed"
                  ? "Why it applies"
                  : "Archive summary"}
              </strong>{" "}
              · {p.why}
            </p>
            <p>
              <strong>Limit</strong> · {p.limit}
            </p>
          </article>
        ))}
      </div>
      {brief.runnerUp && (
        <details>
          <summary>Why another clip ranked lower</summary>
          <p>
            <a href={"/" + new URL(brief.runnerUp.url).search}>
              {brief.runnerUp.title}
            </a>
          </p>
          <p>{brief.runnerUp.reason}</p>
        </details>
      )}
      <section className="db-next">
        <h2>What remains open</h2>
        <p>{brief.unresolved}</p>
        <h2>Suggested experiment</h2>
        <p>{brief.nextStep}</p>
        <small>Editorial inference</small>
      </section>
      <div className="db-links">
        <CopyText label="Copy cited brief" value={briefText(brief)} exportKind="decision_brief" />
        {brief.publicUrl && (
          <CopyText label="Copy public example link" value={brief.publicUrl} />
        )}
      </div>
      <Adapt brief={brief} />
    </>
  );
}

export default function Decisions({ slug }: { slug?: string }) {
  const example = examples.find((e) => e.id === slug);
  const seed = examples.find(
    (e) => e.id === new URLSearchParams(location.search).get("example"),
  );
  const [question, setQuestion] = useState(seed?.question ?? "");
  const [constraint, setConstraint] = useState("");
  const [initialBrief] = useState<Brief | null>(() => {
    const json = document.getElementById("initial-decision")?.textContent;
    if (!json) return null;
    try {
      const b = JSON.parse(json);
      return b.id === slug ? b : null;
    } catch {
      return null;
    }
  });
  const [request, setRequest] = useState<{
    caseId?: string;
    question?: string;
    constraint?: string;
  } | null>(() => (example && !initialBrief ? { caseId: example.id } : null));
  const [brief, setBrief] = useState<Brief | null>(initialBrief);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const results = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    fetch("/api/decision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return (await r.json()) as Brief;
      })
      .then((data) => {
        if (!controller.signal.aborted) setBrief(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [request, attempt]);
  return (
    <>
    <MobileNavigation current="decisions" />
    <SiteHeader current="decisions" />
    <main className="decision-page" data-hj-suppress>
      <nav aria-label="Decision briefs">
        <a href={slug ? "/decisions" : "/decisions/pilot"}>
          {slug ? (
            <>
              <ArrowLeft size={14} /> Decision briefs
            </>
          ) : (
            "Compare answers"
          )}
        </a>
      </nav>
      {slug === "pilot" ? (
        <Pilot />
      ) : slug && !example ? (
        <h1>Decision brief unavailable</h1>
      ) : (
        <>
          <h1>{example?.question ?? "Decision briefs"}</h1>
          {!slug && (
            <>
              <p className="db-intro">
                Choose a tradeoff to see the passages that bear on it, where the
                analogy ends and a small way to test it.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (question.trim().length < 3) return;
                  setBrief(null);
                  setError(false);
                  setRequest({
                    question: question.trim(),
                    constraint: constraint.trim(),
                  });
                  requestAnimationFrame(() =>
                    results.current?.scrollIntoView(),
                  );
                }}
              >
                <label>
                  What are you choosing between?
                  <input
                    minLength={3}
                    maxLength={400}
                    required
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Hire an operator or keep using contractors?"
                  />
                </label>
                <label>
                  Constraint to consider (optional)
                  <input
                    maxLength={160}
                    value={constraint}
                    onChange={(e) => setConstraint(e.target.value)}
                    placeholder="Demand varies from month to month"
                  />
                </label>
                <small>
                  Only include details you want to send to Founder Prism. You can
                  add private context to the finished brief on this device.
                </small>
                <button className="db-primary">Find evidence</button>
              </form>
            </>
          )}
          <section ref={results} aria-live="polite">
            {request &&
              !brief &&
              (error ? (
                <p role="alert">
                  The brief could not load.{" "}
                  <button
                    onClick={() => {
                      setError(false);
                      setAttempt((n) => n + 1);
                    }}
                  >
                    Retry
                  </button>
                </p>
              ) : (
                <p role="status">Finding passages…</p>
              ))}
            {brief && (
              <div key={brief.question + brief.constraint}>
                {!slug && <h2>{brief.question}</h2>}
                <Evidence brief={brief} />
              </div>
            )}
          </section>
          {!slug && (
            <section>
              <h2>Reviewed examples</h2>
              <div className="db-index">
                {examples.map((c) => (
                  <a href={"/decisions/" + c.id} key={c.id}>
                    <strong>{c.question}</strong>
                    <span>{c.constraint}</span>
                  </a>
                ))}
              </div>
            </section>
          )}
          {slug && (
            <footer>
              <a href="/decisions/pilot">Compare two answers to a decision →</a>
            </footer>
          )}
        </>
      )}
    </main>
    </>
  );
}
