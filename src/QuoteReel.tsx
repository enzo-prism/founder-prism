import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { companies } from "./companyCredits";
import quotes from "../public/data/quotes.json";
import { VoiceSignal, type Voice } from "./quotes/VoiceSignal";
import "./QuoteReel.css";

const HOLD = 10000;
const LEAD = 300; // how far the cipher edge runs ahead of the clear text, ms
const CIPHER = ":/+*#=%<>";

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

// When each character resolves, paced like speech: quick letters, a breath
// between words and longer pauses at punctuation.
function cadence(text: string) {
  const times: number[] = [];
  let t = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    times.push(t);
    if (ch === " ") t += 38;
    else if (/[,;:—–]/.test(ch)) t += 170;
    else if (/[.!?]/.test(ch)) t += 240;
    else t += 15 + ((i * 7919) % 9);
  }
  return { times, total: t };
}

type Phase = "in" | "shown" | "out";

export default function QuoteReel({
  modalOpen,
  openClip,
}: {
  modalOpen: boolean;
  openClip: (id: string, at: number) => void;
}) {
  const region = useRef<HTMLElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const voice = useRef<Voice>({ level: 0, impulse: 0, seed: 1 });
  const [visible, setVisible] = useState(false);
  const [deck, setDeck] = useState(() => shuffle());
  const [phase, setPhase] = useState<Phase>("in");
  const [holding, setHolding] = useState(false);
  const [focused, setFocused] = useState(false);
  const quote = deck[0];
  const company = companies.get(quote.founder)?.company;
  const seed = quotes.indexOf(quote) + 1;
  const position = quotes.length - deck.length + 1;
  const display = "“" + quote.text + "”";
  const words = display.split(" ");

  // Mutable animation state, read by the frame loop.
  const paused = !visible || modalOpen || holding || focused;
  const live = useRef({ phase, paused, elapsed: 0, started: 0 });
  useLayoutEffect(() => {
    live.current.paused = paused;
    live.current.phase = phase;
  }, [paused, phase]);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    );
    if (region.current) observer.observe(region.current);
    return () => observer.disconnect();
  }, []);

  function advance() {
    setDeck((current) =>
      current.length > 1 ? current.slice(1) : shuffle(current[0].founder),
    );
    setPhase("in");
  }

  function next() {
    if (live.current.phase === "out") return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) advance();
    else setPhase("out");
  }

  // Decode the quote in, hold it, then dissolve it out.
  useLayoutEffect(() => {
    const container = text.current;
    if (!container) return;
    const chars = Array.from(container.querySelectorAll<HTMLElement>(".q-char"));
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { times, total } = cadence(display);
    const state = new Array<string>(chars.length).fill("");
    const glyph = new Array<string>(chars.length).fill("");
    const wordStarts = new Set<number>();
    chars.forEach((el, i) => {
      if (i === 0 || el.dataset.start === "1") wordStarts.add(i);
    });
    const set = (i: number, s: string, g = "", hue = -1) => {
      const el = chars[i];
      if (state[i] !== s) {
        el.dataset.s = s;
        state[i] = s;
      }
      if (g && glyph[i] !== g) {
        el.dataset.g = g;
        glyph[i] = g;
      }
      if (hue >= 0) el.style.setProperty("--h", hue.toFixed(2));
    };
    voice.current.seed = seed;
    const timing = live.current;
    timing.elapsed = 0;

    let frame = 0;
    let last = performance.now();
    let clock = 0;
    let spoken = -1;
    const loop = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const current = live.current;
      if (reduced && current.phase !== "shown") {
        chars.forEach((_, i) => set(i, current.phase === "in" ? "v" : "h"));
        if (current.phase === "out") {
          advance();
          return;
        }
        setPhase("shown");
      } else if (current.phase === "in") {
        clock += dt;
        for (let i = 0; i < chars.length; i++) {
          const at = times[i];
          if (clock < at - LEAD) set(i, "h");
          else if (clock < at) {
            const flip = Math.floor(clock / 55) + i * 3;
            set(i, "c", CIPHER[flip % CIPHER.length], 1 - (at - clock) / LEAD);
          } else if (clock < at + 420) set(i, "l");
          else set(i, "v");
          if (clock >= at && i > spoken) {
            spoken = i;
            if (wordStarts.has(i)) voice.current.impulse = Math.min(1.4, voice.current.impulse + 0.55);
          }
        }
        voice.current.level = clock < total ? 1 : 0.15;
        if (clock > total + 440) setPhase("shown");
      } else if (current.phase === "shown") {
        voice.current.level = 0;
        if (!current.paused) current.elapsed += dt;
        if (current.elapsed >= HOLD) setPhase("out");
      } else if (current.phase === "out") {
        current.started ||= now;
        const t = now - current.started;
        const n = chars.length;
        for (let i = 0; i < n; i++) {
          const at = (n - 1 - i) * 5;
          if (t < at) continue;
          if (t < at + 140) {
            const flip = Math.floor(t / 45) + i;
            set(i, "x", CIPHER[flip % CIPHER.length], (t - at) / 140);
          } else set(i, "h");
        }
        voice.current.level = 0;
        if (t > n * 5 + 160) {
          current.started = 0;
          advance();
          return;
        }
      }
      const progress = Math.min(1, current.elapsed / HOLD);
      ring.current?.style.setProperty("--p", progress.toFixed(4));
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
    // The loop reads phase changes through `live`; it restarts per quote.
  }, [quote.clipId, display, seed]);

  return (
    <section
      ref={region}
      className="quote-reel"
      data-phase={phase}
      data-paused={paused || undefined}
      aria-label="Founder quotes"
      onMouseEnter={() => setHolding(true)}
      onMouseLeave={() => setHolding(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      }}
    >
      <span className="quote-sweep" key={"sweep" + quote.clipId} aria-hidden="true" />
      <VoiceSignal voice={voice} />
      <figure className="quote-copy" key={quote.clipId}>
        <blockquote>
          <span className="sr-only">{quote.text}</span>
          <span aria-hidden="true" ref={text}>
            {words.map((word, w) => (
              <span key={w}>
                <span className="quote-word">
                  {Array.from(word, (ch, c) => (
                    <span
                      key={c}
                      className="q-char"
                      data-s="h"
                      data-start={c === 0 ? "1" : undefined}
                    >
                      {ch}
                    </span>
                  ))}
                </span>
                {w < words.length - 1 && (
                  <span className="q-char q-space" data-s="h">
                    {" "}
                  </span>
                )}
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
          <span className="quote-count" aria-hidden="true">
            {String(position).padStart(2, "0")}
            <span> / {String(quotes.length).padStart(2, "0")}</span>
          </span>
        </figcaption>
      </figure>
      <button
        type="button"
        className="quote-next"
        onClick={next}
        aria-label="Next quote"
        title="Next quote"
      >
        <svg className="quote-timer" viewBox="0 0 44 44" aria-hidden="true">
          <defs>
            <linearGradient id="quote-timer-gradient" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#57d9ff" />
              <stop offset="0.5" stopColor="#b39cff" />
              <stop offset="1" stopColor="#ff4fd8" />
            </linearGradient>
          </defs>
          <circle className="quote-timer-track" cx="22" cy="22" r="20.5" />
          <circle ref={ring} className="quote-timer-bar" cx="22" cy="22" r="20.5" pathLength="1" />
        </svg>
        <ArrowRight size={17} />
      </button>
    </section>
  );
}
