import { useState } from "react";
import { CopyText } from "./CopyText";

type Origin = "invited" | "independent";
type Setup = {
  participant: string;
  decision: string;
  context: string;
  evidence: string;
  usual: string;
  grounded: string;
  origin: Origin;
};
type Trial = {
  id: string;
  participant: string;
  order: boolean;
  first: string;
  second: string;
  decision: string;
  origin: Origin;
  startedAt: string;
};
type Receipt = {
  id: string;
  participant: string;
  preference: "usual" | "grounded" | "tie";
  impact: string;
  reason: string;
  startedAt: string;
  completedAt: string;
  origin: Origin;
};
const prefix = "founder-prism:pilot:v1:";
const pendingKey = prefix + "pending";
const receiptPrefix = prefix + "receipt:";
const empty: Setup = {
  participant: "",
  decision: "",
  context: "",
  evidence: "",
  usual: "",
  grounded: "",
  origin: "invited",
};

function pending(): Trial | null {
  try {
    const t = JSON.parse(localStorage.getItem(pendingKey) || "null");
    return t &&
      typeof t.id === "string" &&
      typeof t.order === "boolean" &&
      typeof t.first === "string" &&
      typeof t.second === "string" &&
      !localStorage.getItem(receiptPrefix + t.id)
      ? t
      : null;
  } catch {
    return null;
  }
}

function receipts(): Receipt[] {
  return Object.keys(localStorage)
    .filter((k) => k.startsWith(receiptPrefix))
    .map((k) => JSON.parse(localStorage.getItem(k)!))
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt));
}

export default function Pilot() {
  const [setup, setSetup] = useState<Setup>({ ...empty });
  const [trial, setTrial] = useState<Trial | null>(pending);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [selection, setSelection] = useState("");
  const [impact, setImpact] = useState("");
  const [reason, setReason] = useState("");
  const [includeNotes, setIncludeNotes] = useState(false);
  const [error, setError] = useState("");
  const field = (key: keyof Setup, value: string) =>
    setSetup((s) => ({ ...s, [key]: value }));
  const common = [
    "Decision: " + setup.decision,
    "Options and operating constraint: " + setup.context,
    "Compare the options in at most 150 words. Explain the assumption that could reverse the choice and suggest a small next action. Cite any evidence you rely on.",
  ].join("\n\n");
  function start() {
    if (
      ![
        setup.context,
        setup.decision,
        setup.evidence,
        setup.usual,
        setup.grounded,
      ].every((v) => v.trim())
    ) {
      setError("Enter the decision, context, evidence and both answers.");
      return;
    }
    const order = (crypto.getRandomValues(new Uint8Array(1))[0] & 1) === 1;
    const t: Trial = {
      id: crypto.randomUUID(),
      participant: setup.participant.trim().toUpperCase(),
      startedAt: new Date().toISOString(),
      origin: setup.origin,
      decision: setup.decision,
      order,
      first: order ? setup.grounded : setup.usual,
      second: order ? setup.usual : setup.grounded,
    };
    try {
      const existing = pending();
      if (existing) {
        setTrial(existing);
        setError("Finish the comparison already in progress on this device.");
        return;
      }
      localStorage.setItem(pendingKey, JSON.stringify(t));
      setTrial(t);
      setSetup({ ...empty });
      setError("");
      window.scrollTo(0, 0);
    } catch {
      setError(
        "This comparison needs browser storage. Enable it before starting.",
      );
    }
  }
  function finish() {
    if (!trial || !reason.trim() || !selection || !impact) return;
    const result: Receipt = {
      id: trial.id,
      participant: trial.participant,
      origin: trial.origin,
      startedAt: trial.startedAt,
      completedAt: new Date().toISOString(),
      preference:
        selection === "tie"
          ? "tie"
          : (selection === "a") === trial.order
            ? "grounded"
            : "usual",
      impact,
      reason: reason.trim(),
    };
    try {
      const key = receiptPrefix + trial.id;
      const prior = localStorage.getItem(key);
      if (!prior) localStorage.setItem(key, JSON.stringify(result));
      if (
        JSON.parse(localStorage.getItem(pendingKey) || "null")?.id === trial.id
      )
        localStorage.removeItem(pendingKey);
      setReceipt(prior ? JSON.parse(prior) : result);
      setTrial(null);
      setError("");
    } catch {
      setError("Could not save the rating. Keep this tab open and retry.");
    }
  }
  function download() {
    try {
      const records = receipts().map(({ reason: note, ...r }) =>
        includeNotes ? { ...r, reason: note } : r,
      );
      if (!records.length) {
        setError("Complete a comparison before exporting.");
        return;
      }
      const url = URL.createObjectURL(
        new Blob([JSON.stringify({ version: 1, records }, null, 2)], {
          type: "application/json",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "founder-prism-pilot.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setError("");
    } catch {
      setError("This device could not export its pilot records.");
    }
  }
  return (
    <>
      <h1>
        {trial ? "Which answer would you act on?" : "Compare two answers"}
      </h1>
      {error && <p role="alert">{error}</p>}
      {trial ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            finish();
          }}
        >
          <p>{trial.decision}</p>
          {[trial.first, trial.second].map((answer, i) => (
            <section key={i}>
              <h2>Answer {i ? "B" : "A"}</h2>
              <div className="pilot-answer">{answer}</div>
            </section>
          ))}
          <label>
            Your preference
            <select
              required
              value={selection}
              onChange={(e) => setSelection(e.target.value)}
            >
              <option value="">Choose an answer</option>
              <option value="a">Answer A</option>
              <option value="b">Answer B</option>
              <option value="tie">Neither has an advantage</option>
            </select>
          </label>
          <label>
            Effect on your next action
            <select
              required
              value={impact}
              onChange={(e) => setImpact(e.target.value)}
            >
              <option value="">Choose an effect</option>
              {["Changed", "Sharpened", "Confirmed", "No effect"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            What specifically made the difference?
            <textarea
              maxLength={1200}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <button className="db-primary">Save rating and reveal</button>
        </form>
      ) : receipt ? (
        <section>
          <h2>Rating saved</h2>
          <p>
            {receipt.preference === "tie"
              ? "Neither answer had an advantage."
              : receipt.preference === "grounded"
                ? "You preferred the answer with Founder Prism evidence."
                : "You preferred the usual assistant answer."}
          </p>
          <p>
            {receipt.impact} · {receipt.reason}
          </p>
          <button
            className="db-secondary"
            onClick={() => {
              setSetup({ ...empty, participant: receipt.participant });
              setReceipt(null);
              setSelection("");
              setReason("");
              setImpact("");
            }}
          >
            Start another decision
          </button>
        </section>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          <p>
            Have a facilitator prepare both answers in separate chats with the
            same assistant and settings. Hand the screen to the founder after
            randomization. The source labels stay hidden until the rating is
            saved.
          </p>
          <label>
            Participant code
            <input
              required
              pattern="[Pp]0[1-5]"
              title="Use a pilot code from P01 through P05"
              placeholder="P01"
              value={setup.participant}
              onChange={(e) => field("participant", e.target.value)}
            />
          </label>
          <label>
            Decision
            <textarea
              required
              maxLength={600}
              value={setup.decision}
              onChange={(e) => field("decision", e.target.value)}
            />
          </label>
          <label>
            Alternatives and constraint
            <textarea
              required
              maxLength={1800}
              value={setup.context}
              onChange={(e) => field("context", e.target.value)}
            />
          </label>
          <label>
            Why is this decision being submitted?
            <select
              value={setup.origin}
              onChange={(e) => field("origin", e.target.value)}
            >
              <option value="invited">Requested as part of the pilot</option>
              <option value="independent">
                Founder returned with another decision unprompted
              </option>
            </select>
          </label>
          <label>
            Evidence from the decision brief
            <textarea
              required
              maxLength={24000}
              value={setup.evidence}
              onChange={(e) => field("evidence", e.target.value)}
            />
          </label>
          <div className="db-links">
            <CopyText label="Copy usual prompt" value={common} />
            <CopyText
              label="Copy evidence prompt"
              value={common + "\n\nFounder Prism evidence:\n" + setup.evidence}
            />
          </div>
          <label>
            Usual assistant answer
            <textarea
              required
              maxLength={16000}
              value={setup.usual}
              onChange={(e) => field("usual", e.target.value)}
            />
          </label>
          <label>
            Answer with evidence
            <textarea
              required
              maxLength={16000}
              value={setup.grounded}
              onChange={(e) => field("grounded", e.target.value)}
            />
          </label>
          <small>
            The pending pair is saved on this device until rated. The completed
            record keeps the rating and feedback. Use a participant code in
            place of a name.
          </small>
          <button className="db-primary">Randomize and hand to reviewer</button>
        </form>
      )}
      {!trial && (
        <details>
          <summary>Export pilot results</summary>
          <p>
            The export contains the participant codes, ratings, effects and
            dates recorded on this device. Decision text and answer pairs are
            excluded.
          </p>
          <label>
            <span>
              <input
                style={{ width: "auto" }}
                type="checkbox"
                checked={includeNotes}
                onChange={(e) => setIncludeNotes(e.target.checked)}
              />{" "}
              Include written feedback in the export
            </span>
          </label>
          <button className="db-secondary" onClick={download}>
            Download results
          </button>
        </details>
      )}
    </>
  );
}
