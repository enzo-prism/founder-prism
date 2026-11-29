import { Fragment } from "react";
import { ArrowDown } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import HeroCortex from "./cortex/HeroCortex";
import "./Hero.css";

const statement = ["History’s", "greatest", "founders,", "organized."];

export default function Hero() {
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
          1,300+ short clips of firsthand advice, full transcripts, and a public
          MCP server for your AI agent.
        </p>
        <div className="memory-actions">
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
