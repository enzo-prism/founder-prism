import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { companies } from "./companyCredits";
import quotes from "../public/data/quotes.json";
import "./QuoteReel.css";

function shuffle(previous?: string) {
  const deck = [...quotes];
  for (let i = deck.length - 1; i > 0; i--) {
    const slot = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[slot]] = [deck[slot], deck[i]];
  }
  if (deck[0].founder === previous && deck.length > 1) {
    const swap = 1 + Math.floor(Math.random() * (deck.length - 1));
    [deck[0], deck[swap]] = [deck[swap], deck[0]];
  }
  return deck;
}

const glyphs = " .:+*oO#@";
function signal(phase: number, drift: number) {
  const rows = [];
  for (let y = 0; y < 15; y++) {
    let line = "";
    for (let x = 0; x < 38; x++) {
      const t = x / 37;
      const envelope = Math.pow(Math.sin(Math.PI * t), 0.8);
      let light = 0;
      for (let strand = 0; strand < 5; strand++) {
        const height =
          7 +
          envelope *
            (4.4 * Math.sin(t * 8 + phase + strand * 0.54) +
              1.7 * Math.sin(t * 13 - phase + drift));
        light = Math.max(
          light,
          Math.max(0, 1 - Math.abs(y - height) / 1.6) * (0.62 + strand * 0.085),
        );
      }
      line += glyphs[Math.round(light * (glyphs.length - 1))];
    }
    rows.push(line);
  }
  return rows.join("\n");
}

function AsciiSignal({ seed }: { seed: number }) {
  const art = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = 0;
    let last = -1;
    const draw = (now: number) => {
      const progress = Math.min((now - start) / 960, 1);
      const tick = Math.floor(progress * 23);
      if (tick !== last && art.current) {
        art.current.textContent = signal(
          seed - 4 * (1 - progress) ** 2,
          seed * 0.7,
        );
        last = tick;
      }
      if (progress < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [seed]);
  return (
    <pre className="quote-signal" ref={art} aria-hidden="true">
      {signal(seed, seed * 0.7)}
    </pre>
  );
}

export default function QuoteReel({
  modalOpen,
  openClip,
}: {
  modalOpen: boolean;
  openClip: (id: string, at: number) => void;
}) {
  const region = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    );
    if (region.current) observer.observe(region.current);
    return () => observer.disconnect();
  }, []);
  const [deck, setDeck] = useState(() => shuffle());
  const [holding, setHolding] = useState(false);
  const [focused, setFocused] = useState(false);
  const quote = deck[0];
  const company = companies.get(quote.founder)?.company;
  const seed = quotes.indexOf(quote) + 1;
  function next() {
    setDeck((current) =>
      current.length > 1 ? current.slice(1) : shuffle(current[0].founder),
    );
  }
  useEffect(() => {
    if (!visible || modalOpen || holding || focused) return;
    const timer = window.setTimeout(next, 10000);
    return () => clearTimeout(timer);
  }, [quote, modalOpen, holding, focused, visible]);
  return (
    <section
      ref={region}
      className="quote-reel"
      aria-label="Founder quotes"
      onMouseEnter={() => setHolding(true)}
      onMouseLeave={() => setHolding(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      }}
    >
      <AsciiSignal seed={seed} />
      <figure className="quote-copy" key={quote.clipId}>
        <blockquote>
          <span className="sr-only">{quote.text}</span>
          <span aria-hidden="true">
            {("“" + quote.text + "”").split(" ").map((word, index) => (
              <span key={index}>
                <span
                  className="quote-word"
                  style={
                    {
                      "--delay": Math.min(index, 16) * 19 + "ms",
                    } as CSSProperties
                  }
                >
                  <span className="quote-clear">{word}</span>
                  <span className="quote-cipher">
                    {Array.from(
                      word,
                      (_, j) => ":/+*#"[((index + 1) * 7 + j * 3 + seed) % 5],
                    ).join("")}
                  </span>
                </span>{" "}
              </span>
            ))}
          </span>
        </blockquote>
        <figcaption>
          <a
            onClick={(event) => {
              if (
                event.metaKey ||
                event.ctrlKey ||
                event.altKey ||
                event.shiftKey
              )
                return;
              event.preventDefault();
              openClip(quote.clipId, quote.at);
            }}
            href={quote.url}
            aria-label={`Watch ${quote.founder}${company ? ` of ${company}` : ""} say this in the original clip`}
          >
            <span>{quote.founder}</span>
            {company && <span className="quote-company">{company}</span>}
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </figcaption>
      </figure>
      <button
        type="button"
        className="quote-next"
        onClick={next}
        aria-label="Next quote"
        title="Next quote"
      >
        <ArrowRight size={17} />
      </button>
    </section>
  );
}
