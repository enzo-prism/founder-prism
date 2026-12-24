import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Play } from "lucide-react";
import { rpc, type Advice } from "../mcp/rpc";
import { clipPortrait, portraitCredits } from "../portraitCredits";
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
// Whoever answers steps out of the film behind the page: `invite` takes the
// portrait to build. With reduced motion all the answers sit side by side.
export function AskLive({ invite, still }: { invite: (image?: string) => void; still: boolean }) {
  const [chosen, setChosen] = useState(0);
  const log = useRef<HTMLDivElement>(null);
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  // Bring the whole answer on screen.
  useEffect(() => {
    const box = log.current;
    const form = box?.parentElement?.firstElementChild;
    if (!answer || !box || !form) return;
    // Show the question with its answer, or the answer alone where both don't
    // fit. Never leave the question half under the header.
    const style = getComputedStyle(box);
    const head = parseFloat(style.scrollMarginTop);
    const foot = window.innerHeight - parseFloat(style.scrollMarginBottom);
    const { top, bottom } = box.getBoundingClientRect();
    const field = form.getBoundingClientRect().top;
    const by = bottom - field > foot - head ? top - head : field < head ? field - head : Math.max(0, bottom - foot);
    if (Math.abs(by) > 1) window.scrollBy({ top: by, behavior: still ? "instant" : "smooth" });
  }, [answer, still]);

  async function ask(text: string) {
    const value = text.trim();
    if (!value) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setQuestion(value);
    setAsked(value);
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
      setChosen(0);
      invite(items[0] && clipPortrait(items[0].people)?.image);
      track("home_ask", { results: items.length });
    } catch {
      if (controller.signal.aborted) return;
      setAnswer(null);
      invite();
      setFailed(true);
    }
  }

  const picture = answer && clipPortrait(answer.items[chosen]?.people ?? [])?.image;
  const busy = !!asked && answer?.question !== asked && !failed;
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

      <div className="ask-log" ref={log} aria-live="polite" data-open={!!asked || undefined} data-busy={busy || undefined}>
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
        {answer && answer.items.length > 0 && (
          <div className="reply" data-faceless={!picture || undefined} data-cards={still || undefined}>
            <div className="reply-face" data-mark="reply" aria-hidden="true">
              {picture && <img src={picture} alt="" width="720" height="442" />}
            </div>
            <div className="reply-words">
              <ol className="ask-results">
                {answer.items.map((item, index) => {
                  const known = item.attribution?.startsWith("Transcript labels");
                  const image = portraitCredits.get(item.people[0])?.image;
                  return (
                    <li key={item.id} hidden={!still && index !== chosen}>
                      <h3>{item.lesson}</h3>
                      <blockquote>“{words(item)}”</blockquote>
                      <div className="ask-person">
                        {still && image && <img src={image} alt="" width="48" height="48" />}
                        <span>
                          <strong>{known ? item.people.join(" & ") : "In a clip with " + item.people.join(" & ")}</strong>
                          {item.company && <small>{item.company}</small>}
                        </span>
                        <a href={`/?clip=${encodeURIComponent(item.id)}&t=${item.secondsIntoClip ?? 0}`}>
                          <Play size={12} fill="currentColor" aria-hidden="true" /> Watch at {item.at ?? "0:00"}
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ol>
              {answer.items.length > 1 && !still && (
                <div className="ask-people" role="group" aria-label="Who answers">
                  {answer.items.map((item, index) => {
                    const image = clipPortrait(item.people)?.image;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={index === chosen}
                        onClick={() => {
                          setChosen(index);
                          invite(image);
                        }}
                      >
                        {image && <img src={image} alt="" width="48" height="48" />}
                        {item.people[0] ?? "Unattributed"}
                      </button>
                    );
                  })}
                </div>
              )}
              <a className="ask-more" href={"/library?q=" + encodeURIComponent(answer.question)}>
                See every match in the library <ArrowRight size={15} />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
