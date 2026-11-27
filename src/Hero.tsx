import { useEffect, useRef, useState } from "react";
import { ArrowDown, Check, Copy, Pause, Play } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import "./Hero.css";

const marks = [
  ["grok", "Grok Bot"],
  ["muse", "Muse"],
  ["claude", "Claude"],
  ["codex", "Codex"],
];

function MemoryArt({ modalOpen }: { modalOpen: boolean }) {
  const stage = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [motion, setMotion] = useState(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => setMotion(!preference.matches);
    preference.addEventListener("change", syncPreference);
    let intersects = false;
    const syncVisibility = () => setVisible(intersects && !document.hidden);
    const observer = new IntersectionObserver(
      ([entry]) => {
        intersects = entry.intersectionRatio >= 0.08;
        syncVisibility();
      },
      { threshold: 0.08 },
    );
    if (stage.current) observer.observe(stage.current);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      observer.disconnect();
      preference.removeEventListener("change", syncPreference);
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);

  useEffect(() => {
    if (!video.current) return;
    if (visible && motion && !modalOpen) {
      if (!video.current.hasAttribute("src"))
        video.current.src = "/art/founder-memory.mp4";
      void video.current.play().catch(() => {});
    } else {
      video.current.pause();
    }
  }, [motion, visible, modalOpen]);

  return (
    <div className="memory-art" ref={stage}>
      <img
        className="memory-poster"
        src="/art/founder-memory.webp"
        width="920"
        height="610"
        alt=""
        fetchPriority="high"
      />
      <video
        ref={video}
        muted
        playsInline
        loop
        preload="none"
        aria-hidden="true"
        className="memory-loop"
        poster="/art/founder-memory.webp"
      />
      <button
        className="motion-control"
        type="button"
        onClick={() => setMotion(!motion)}
        aria-label={motion ? "Pause brain animation" : "Play brain animation"}
        title={motion ? "Pause animation" : "Play animation"}
      >
        {motion ? <Pause size={13} /> : <Play size={13} />}
      </button>
    </div>
  );
}

export default function Hero({ modalOpen }: { modalOpen: boolean }) {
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
    <section className="memory-hero" aria-labelledby="memory-title">
      <div className="memory-copy">
        <h1 id="memory-title">
          Founder <span>Prism</span>
        </h1>
        <p>The collective memory of founders, in their own words.</p>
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
        <ul className="agent-marks" aria-label="AI agents">
          {marks.map(([file, name]) => (
            <li key={file}>
              <img
                src={`/agent-marks/${file}.webp`}
                alt=""
                width="23"
                height="23"
              />
              {name}
            </li>
          ))}
        </ul>
      </div>
      <MemoryArt modalOpen={modalOpen} />
    </section>
  );
}
