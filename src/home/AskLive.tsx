import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Play } from "lucide-react";
import { rpc, type Advice } from "../mcp/rpc";
import { portraitCredits } from "../portraitCredits";
import { track } from "../analytics";
import { questions } from "./content";

type Item = Advice & { attribution?: string };
type Answer = { question: string; items: Item[]; ms: number };

// Labelled speech starts with the speaker's name. Drop it when the credit
// under the quote already says so.
function words(item: Item) {
  const text = item.passage ?? "";
  const lead = item.people.map((name) => name + ": ").find((name) => text.startsWith(name));
  const clean = lead ? text.replaceAll(lead, "") : text;
  if (clean.length <= 210) return clean;
  return clean.slice(0, clean.lastIndexOf(" ", 200)) + "…";
}

// The homepage's own MCP client: every question is a real find_advice call.
export function AskLive() {
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function ask(text: string) {
    const value = text.trim();
    if (!value) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setQuestion(value);
    setAsked(value);
    setAnswer(null);
    setFailed(false);
    const start = performance.now();
    try {
      const { result } = await rpc<{ structuredContent?: { items: Item[] } }>(
        "tools/call",
        { name: "find_advice", arguments: { question: value, limit: 3, context: 0 } },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const items = result.structuredContent?.items ?? [];
      setAnswer({ question: value, items, ms: Math.round(performance.now() - start) });
      track("home_ask", { results: items.length });
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    }
  }

  const busy = !!asked && !answer && !failed;
  return (
    <div className="ask-live">
      <form
        className="ask-form"
        role="search"
        aria-label="Ask the founders"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void ask(question);
        }}
      >
        <input
          type="search"
          name="q"
          aria-label="Ask a founder question"
          data-hj-suppress
          placeholder="What are you trying to decide?"
          maxLength={200}
          required
          enterKeyHint="search"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <button type="submit" aria-label="Ask"><ArrowRight size={20} /></button>
      </form>
      <div className="ask-chips" role="group" aria-label="Example questions">
        {questions.map((example) => (
          <button key={example} type="button" onClick={() => void ask(example)}>{example}</button>
        ))}
      </div>

      <div className="ask-log" aria-live="polite" data-open={!!asked || undefined}>
        {asked && (
          <p className="ask-trace">
            <span>find_advice</span>
            <span data-hj-suppress>“{asked}”</span>
            <span className="ask-status" data-busy={busy || undefined}>
              {busy
                ? "Searching"
                : failed
                  ? "The server didn’t answer. Try again."
                  : `${answer!.items.length} answers in ${(answer!.ms / 1000).toFixed(1)} s`}
            </span>
          </p>
        )}
        {answer && !answer.items.length && <p className="ask-empty">The archive has little on this. Try other words.</p>}
        {answer && (
          <ol className="ask-results">
            {answer.items.map((item, index) => {
              const portrait = portraitCredits.get(item.people[0])?.image;
              const known = item.attribution?.startsWith("Transcript labels");
              return (
                <li key={item.id} style={{ animationDelay: index * 110 + "ms" }}>
                  <div className="ask-person">
                    {portrait && <img src={portrait} alt="" width="48" height="48" />}
                    <span>
                      <strong>{known ? item.people.join(" & ") : "In a clip with " + item.people.join(" & ")}</strong>
                      {item.company && <small>{item.company}</small>}
                    </span>
                  </div>
                  <h3>{item.lesson}</h3>
                  <blockquote>“{words(item)}”</blockquote>
                  <a href={`/?clip=${encodeURIComponent(item.id)}&t=${item.secondsIntoClip ?? 0}`}>
                    <Play size={12} fill="currentColor" aria-hidden="true" /> Watch at {item.at ?? "0:00"}
                  </a>
                </li>
              );
            })}
          </ol>
        )}
        {answer && answer.items.length > 0 && (
          <a className="ask-more" href={"/library?q=" + encodeURIComponent(answer.question)}>
            See every match in the library <ArrowRight size={15} />
          </a>
        )}
      </div>
    </div>
  );
}
