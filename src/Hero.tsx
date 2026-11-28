import { Fragment } from "react";
import { ArrowDown } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import HeroCortex from "./cortex/HeroCortex";
import "./Hero.css";

const statement = ["The", "best", "founder", "advice,", "handpicked."];

export default function Hero() {
  return (
    <section className="memory-hero" aria-label="Founder Prism">
      <div className="memory-copy">
        <p className="hero-statement">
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
        </p>
        <div className="memory-actions">
          <a
            href="#library"
            className={buttonVariants({ size: "lg", className: "library-cta" })}
          >
            View library <ArrowDown size={16} />
          </a>
          <a className="hero-agents-link" href="#agents">
            Use it with your agent
          </a>
        </div>
      </div>
      <div className="memory-art" aria-hidden="true">
        <HeroCortex />
      </div>
    </section>
  );
}
