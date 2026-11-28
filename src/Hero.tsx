import { useEffect, useRef, useState } from "react";
import { ArrowDown, Check, Copy } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { AgentLinks } from "./AgentLinks";
import "./Hero.css";

export default function Hero() {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const field = useRef<HTMLInputElement>(null);
  const animation = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = animation.current;
    if (!video) return;
    function resume() {
      if (!document.hidden && video?.paused) void video.play().catch(() => {});
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) resume();
    });
    observer.observe(video);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      observer.disconnect();
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);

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
        <p className="hero-statement">The best founder advice, handpicked.</p>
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
        <video
          ref={animation}
          className="memory-loop"
          src="/art/founder-memory.mp4"
          poster="/art/founder-memory.webp"
          autoPlay
          muted
          playsInline
          loop
          disablePictureInPicture
          tabIndex={-1}
          width="920"
          height="610"
        />
      </div>
    </section>
  );
}
