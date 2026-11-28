import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowDown, Check, Copy } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { AgentLinks } from "./AgentLinks";
import HeroCortex from "./cortex/HeroCortex";
import "./Hero.css";

const statement = ["The", "best", "founder", "advice,", "handpicked."];

export default function Hero() {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const field = useRef<HTMLInputElement>(null);

  const endpoint = new URL("/mcp", window.location.origin).href;

  useEffect(() => {
    if (status === "manual") {
      field.current?.focus();
      field.current?.select();
    }
    if (status !== "copied") return;
    const timeout = window.setTimeout(() => setStatus("idle"), 2400);
    return () => window.clearTimeout(timeout);
  }, [status]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(endpoint);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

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
          <Button
            variant="outline"
            size="lg"
            className="agent-cta"
            onClick={copyLink}
          >
            {status === "copied" ? <Check size={16} /> : <Copy size={16} />}
            <span aria-live="polite">
              {status === "copied" ? "Agent link copied" : "Copy AI agent link"}
            </span>
          </Button>
        </div>
        {status === "manual" && (
          <label className="manual-link">
            Copy the MCP endpoint
            <input
              ref={field}
              readOnly
              value={endpoint}
              onFocus={(e) => e.target.select()}
            />
          </label>
        )}
        <AgentLinks />
      </div>
      <div className="memory-art" aria-hidden="true">
        <HeroCortex />
      </div>
    </section>
  );
}
