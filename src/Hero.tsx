import { Fragment } from "react";
import { ArrowDown, ArrowRight, Search } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import HeroCortex from "./cortex/HeroCortex";
import "./Hero.css";

const statement = ["History’s", "greatest", "founders,", "organized."];

const questions = [
  { label: "Building a product", question: "How do I build a product people love?" },
  { label: "First hires", question: "How do I hire my first engineers?" },
  { label: "Raising money", question: "When should I raise money?" },
];

export default function Hero({ onAsk }: { onAsk: (question: string) => void }) {
  return (
    <section className="memory-hero" aria-label="Founder Prism">
      <div className="memory-copy">
        <h1 className="hero-statement">
          {statement.map((word, index) => (
            <Fragment key={word}>
              {index > 0 && " "}
              <span className="hero-word">
                <span
                  className={index === statement.length - 1 ? "hero-prism" : undefined}
                  style={{ animationDelay: `${180 + index * 70}ms` }}
                >
                  {word}
                </span>
              </span>
            </Fragment>
          ))}
        </h1>
        <p className="hero-sub">
          Search 1,300+ founder clips and watch the moment that answers your question.
        </p>
        <form
          className="hero-question"
          role="search"
          aria-label="Ask the founders"
          action="/#library"
          onSubmit={(event) => {
            event.preventDefault();
            const input = event.currentTarget.elements.namedItem("q") as HTMLInputElement;
            if (input.value.trim()) onAsk(input.value.trim());
            else input.focus();
          }}
        >
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            name="q"
            aria-label="Ask a founder question"
            data-hj-suppress
            placeholder="What decision are you facing?"
            maxLength={200}
            required
            enterKeyHint="search"
          />
          <button type="submit" aria-label="Find founder passages"><ArrowRight size={18} /></button>
        </form>
        <div className="hero-examples" role="group" aria-label="Example questions">
          {questions.map(({ label, question }) => (
            <button key={question} type="button" onClick={() => onAsk(question)}>
              {label}
            </button>
          ))}
        </div>
        <div className="memory-actions">
          <a className="hero-agents-link" href="/decisions">Decision briefs</a>
          <a
            href="#library"
            className={buttonVariants({ size: "lg", className: "library-cta" })}
          >
            Browse the library <ArrowDown size={16} />
          </a>
          <a className="hero-agents-link" href="/mcp#connect">
            Connect your agent
          </a>
        </div>
      </div>
      <div className="memory-art" aria-hidden="true">
        <HeroCortex />
      </div>
    </section>
  );
}
