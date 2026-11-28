import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { ArrowUpRight, Check } from "lucide-react";
import { agentNames, type AgentId } from "../agentClients";
import { companies } from "../companyCredits";
import { CopyAgentLink } from "../CopyAgentLink";
import PrismMark from "../PrismMark";
import "./AgentSection.css";

const AGENTS = Object.keys(agentNames) as AgentId[];
const BEAMS = ["#57d9ff", "#8fb8ff", "#b39cff", "#ff4fd8"];
const CIPHER = ":/+*#=%<>";
const GLYPHS = 16;

// Each demo pairs a business question with a verified excerpt copied from
// public/data/quotes.json (founder, words and timestamp), so the console only
// ever shows what a founder actually said.
const SCENARIOS = (
  [
    ["grok", "We're making our first hires. Where should my time go?", "hiring the first team", "Vinod Khosla",
      "If you believe a company becomes the people it hires, then your key task becomes attracting the people.", 48.12],
    ["muse", "A big incumbent just entered our market. How do we respond?", "competing with incumbents", "Tony Xu",
      "You can't compete against an incumbent on their territory.", 0.06],
    ["claude", "How do I make better product calls this quarter?", "product decisions", "Aravind Srinivas",
      "You can actually just sit for hours and hours using your own product, and you can make better decisions.", 56.24],
    ["codex", "Team morale dipped after a hard launch. What do founders do?", "team morale", "Richard Branson",
      "If you water flowers, they flourish. If you praise people, they flourish.", 19.62],
  ] as const
).map(([agent, ask, query, founder, words, seconds]) => {
  const at = Math.floor(seconds);
  return {
    agent: agent as AgentId,
    ask,
    query,
    founder,
    company: companies.get(founder)?.company,
    text: "\u201c" + words + "\u201d",
    time: Math.floor(at / 60) + ":" + String(at % 60).padStart(2, "0"),
  };
});

type Point = [number, number];
type Geometry = {
  w: number;
  h: number;
  vertical: boolean;
  source: Point;
  intake: Point;
  prism: Point;
  exit: Point;
  nodes: Point[];
  ends: Point[];
};

function geometry(vertical: boolean): Geometry {
  if (vertical) {
    const nodes: Point[] = [45, 135, 225, 315].map((x) => [x, 262]);
    return {
      w: 360, h: 320, vertical,
      source: [180, 0], intake: [180, 82], prism: [180, 108], exit: [180, 134],
      nodes, ends: nodes.map(([x, y]) => [x, y - 38]),
    };
  }
  const nodes: Point[] = [54, 132, 210, 288].map((y) => [512, y]);
  return {
    w: 600, h: 342, vertical,
    source: [0, 171], intake: [228, 171], prism: [262, 171], exit: [292, 171],
    nodes, ends: nodes.map(([x, y]) => [x - 76, y]),
  };
}

function beamPath(g: Geometry, [x, y]: Point) {
  const [ex, ey] = g.exit;
  return g.vertical
    ? `M${ex} ${ey} C${ex} ${ey + 70} ${x} ${y - 70} ${x} ${y}`
    : `M${ex} ${ey} C${ex + 80} ${ey} ${x - 96} ${y} ${x} ${y}`;
}

// Scenario timeline, in milliseconds from the start of each session.
function timeline(s: (typeof SCENARIOS)[number]) {
  const type = 420;
  const typed = type + s.ask.length * 24;
  const tool = typed + 380;
  const result = tool + 950;
  const quoted = result + s.text.length * 15;
  const cite = quoted + 160;
  const end = cite + 3600;
  return { type, typed, tool, result, quoted, cite, end };
}

export default function AgentSection({ clips, founders }: { clips: number; founders: number }) {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const beams = useRef<(SVGPathElement | null)[]>([]);
  const intake = useRef<SVGPathElement>(null);
  const glyphs = useRef<(SVGTextElement | null)[]>([]);
  const ambient = useRef<(SVGCircleElement | null)[]>([]);
  const burst = useRef<SVGGElement>(null);
  const ask = useRef<HTMLSpanElement>(null);
  const tool = useRef<HTMLDivElement>(null);
  const quoteDone = useRef<HTMLSpanElement>(null);
  const quoteCipher = useRef<HTMLSpanElement>(null);
  const cite = useRef<HTMLDivElement>(null);
  const consoleBox = useRef<HTMLDivElement>(null);
  const nodes = useRef<(HTMLAnchorElement | null)[]>([]);

  const [vertical, setVertical] = useState(false);
  const [active, setActive] = useState(0);
  const [booted, setBooted] = useState(false);
  const live = useRef({ active: 0, clock: 0, hold: false, visible: false, restart: false });
  const g = geometry(vertical);
  const scenario = SCENARIOS[active];

  // Pick the layout from the stage's own width.
  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setVertical(entry.contentRect.width < 520),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const focusAgent = useCallback((index: number) => {
    const state = live.current;
    state.hold = true;
    if (state.active !== index) {
      state.active = index;
      state.restart = true;
      setActive(index);
    }
  }, []);
  const release = useCallback(() => {
    live.current.hold = false;
  }, []);

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const state = live.current;
    let frame = 0;
    let running = false;
    let last = performance.now();
    let burstStart = -1;
    let hitFor = -1;
    const seeds = Array.from({ length: GLYPHS }, (_, i) => ({
      p: i / GLYPHS,
      speed: 0.12 + ((i * 37) % 11) / 90,
      char: "",
    }));
    const letters = SCENARIOS.map((s) => s.text.replace(/[^a-z]/gi, "")).join("");

    const point = (path: SVGPathElement | null | undefined, t: number) => {
      if (!path) return null;
      const length = path.getTotalLength();
      return path.getPointAtLength(Math.max(0, Math.min(1, t)) * length);
    };

    function paint(now: number) {
      const s = SCENARIOS[state.active];
      const tl = timeline(s);
      const t = reduced ? tl.end - 1 : state.clock;

      // Console.
      const typedCount = Math.max(0, Math.min(s.ask.length, Math.floor((t - tl.type) / 24)));
      if (ask.current) ask.current.textContent = s.ask.slice(0, typedCount);
      consoleBox.current?.setAttribute("data-typing", String(t >= tl.type && t < tl.tool));
      const toolState = t < tl.tool ? "hidden" : t < tl.result ? "run" : "done";
      tool.current?.setAttribute("data-state", toolState);
      const resolved = Math.max(0, Math.min(s.text.length, Math.floor((t - tl.result) / 15)));
      if (quoteDone.current) quoteDone.current.textContent = t < tl.result ? "" : s.text.slice(0, resolved);
      if (quoteCipher.current) {
        let edge = "";
        if (t >= tl.result && resolved < s.text.length) {
          const span = Math.min(8, s.text.length - resolved);
          for (let i = 0; i < span; i++)
            edge += s.text[resolved + i] === " " ? " " : CIPHER[(Math.floor(now / 50) + i * 3) % CIPHER.length];
        }
        quoteCipher.current.textContent = edge;
      }
      cite.current?.setAttribute("data-visible", String(t >= tl.cite));
      consoleBox.current?.setAttribute("data-out", String(!state.hold && t > tl.end - 380));

      // The answer travels down the active beam while the tool runs.
      if (!reduced && t >= tl.tool + 120 && burstStart < 0) burstStart = now;
      const b = burst.current;
      if (b) {
        const k = burstStart < 0 ? -1 : (now - burstStart) / 720;
        if (k >= 0 && k <= 1) {
          const eased = 1 - Math.pow(1 - k, 3);
          const p = point(beams.current[state.active], eased);
          if (p) b.setAttribute("transform", `translate(${p.x} ${p.y})`);
          b.setAttribute("opacity", String(Math.min(1, k * 6)));
        } else b.setAttribute("opacity", "0");
        if (k > 1 && hitFor !== state.active) {
          hitFor = state.active;
          const node = nodes.current[state.active];
          node?.removeAttribute("data-hit");
          void node?.offsetWidth;
          node?.setAttribute("data-hit", "");
        }
      }

      // Archive glyphs stream into the prism.
      const lit = t >= tl.tool && t < tl.result;
      seeds.forEach((seed, i) => {
        const el = glyphs.current[i];
        if (!el) return;
        if (reduced) {
          el.setAttribute("opacity", "0");
          return;
        }
        const p = point(intake.current, seed.p);
        if (!p) return;
        el.setAttribute("x", p.x.toFixed(1));
        el.setAttribute("y", (p.y + (vertical ? 0 : ((i % 3) - 1) * 7) + 3).toFixed(1));
        if (vertical) el.setAttribute("x", (p.x + ((i % 3) - 1) * 9).toFixed(1));
        const fade = Math.min(1, seed.p * 5) * Math.min(1, (1 - seed.p) * 4);
        el.setAttribute("opacity", (fade * (lit ? 0.95 : 0.5)).toFixed(2));
        if (!seed.char || Math.random() < 0.02) {
          seed.char = letters[Math.floor(Math.random() * letters.length)] ?? "·";
          el.textContent = Math.random() < 0.3 ? CIPHER[i % CIPHER.length] : seed.char;
        }
      });

      // Ambient light rides every beam; the active one runs hot.
      ambient.current.forEach((dot, i) => {
        if (!dot) return;
        const beam = i % AGENTS.length;
        const hot = beam === state.active;
        const phase = ((now / (hot ? 1300 : 2600) + i * 0.37) % 1 + 1) % 1;
        const p = reduced ? null : point(beams.current[beam], phase);
        if (!p) {
          dot.setAttribute("opacity", "0");
          return;
        }
        dot.setAttribute("cx", p.x.toFixed(1));
        dot.setAttribute("cy", p.y.toFixed(1));
        dot.setAttribute("opacity", ((hot ? 0.9 : 0.35) * Math.sin(Math.PI * phase)).toFixed(2));
      });
    }

    function tick(now: number) {
      const dt = Math.min(64, now - last);
      last = now;
      const s = SCENARIOS[state.active];
      const tl = timeline(s);
      if (state.restart) {
        state.restart = false;
        state.clock = 0;
        burstStart = -1;
        hitFor = -1;
      }
      state.clock += dt;
      if (state.hold) state.clock = Math.min(state.clock, tl.end - 400);
      if (state.clock >= tl.end) {
        state.active = (state.active + 1) % SCENARIOS.length;
        state.clock = 0;
        burstStart = -1;
        hitFor = -1;
        setActive(state.active);
      }
      // Glyphs speed up while the tool is searching the archive.
      const searching = state.clock >= tl.tool && state.clock < tl.result;
      for (const seed of seeds) seed.p = (seed.p + (dt / 1000) * seed.speed * (searching ? 3.2 : 1)) % 1;
      paint(now);
      if (running) frame = requestAnimationFrame(tick);
    }

    const sync = () => {
      const should = state.visible && !document.hidden && !reduced;
      if (should && !running) {
        running = true;
        last = performance.now();
        frame = requestAnimationFrame(tick);
      } else if (!should && running) {
        running = false;
        cancelAnimationFrame(frame);
      }
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        state.visible = entry.isIntersecting;
        if (entry.isIntersecting) setBooted(true);
        sync();
      },
      { threshold: 0.15 },
    );
    observer.observe(element);
    document.addEventListener("visibilitychange", sync);
    paint(performance.now());
    // Reduced motion repaints on hover instead of animating.
    const repaint = () => reduced && requestAnimationFrame(() => paint(performance.now()));
    element.addEventListener("pointerover", repaint);
    element.addEventListener("focusin", repaint);
    return () => {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      element.removeEventListener("pointerover", repaint);
      element.removeEventListener("focusin", repaint);
    };
  }, [vertical]);

  const [px, py] = g.prism;
  const intakePath = g.vertical
    ? `M${g.source[0]} ${g.source[1]} L${g.intake[0]} ${g.intake[1]}`
    : `M${g.source[0]} ${g.source[1]} L${g.intake[0]} ${g.intake[1]}`;

  return (
    <section
      ref={section}
      className="agent-section"
      id="agents"
      aria-labelledby="agent-section-title"
      data-booted={booted || undefined}
    >
      <div className="agent-copy">
        <p className="agent-eyebrow">
          <span className="agent-eyebrow-dot" aria-hidden="true" />
          Founder Prism × your agent
        </p>
        <h2 id="agent-section-title">
          Power up your agent<span className="heading-period">.</span>
        </h2>
        <p className="agent-lead">
          Connect the archive to the agent you already use. Ask it about
          hiring, pricing or a competitor, and it answers with what founders
          actually said, quoted word for word and linked to the moment in the
          clip.
        </p>
        <ol className="agent-steps">
          <li>
            <span className="agent-step-index">01</span>
            <span>
              <strong>Copy the link</strong>
              One URL. Public, read-only, no account.
            </span>
          </li>
          <li>
            <span className="agent-step-index">02</span>
            <span>
              <strong>Add it to your agent</strong>
              Grok Bot, Muse, Claude or Codex, in under a minute.
            </span>
          </li>
          <li>
            <span className="agent-step-index">03</span>
            <span>
              <strong>Ask about your business</strong>
              {clips.toLocaleString("en-US")} clips from {founders} founders,
              searchable by what was said.
            </span>
          </li>
        </ol>
        <div className="agent-actions">
          <CopyAgentLink className="agent-copy-button" />
          <a className="agent-guides" href="/agents">
            Setup guides <ArrowUpRight size={14} />
          </a>
        </div>
      </div>

      <div className="agent-demo" onPointerLeave={release} onBlur={release}>
        <div
          ref={stage}
          className="agent-stage"
          data-vertical={vertical || undefined}
          style={{ aspectRatio: `${g.w} / ${g.h}` }}
        >
          <svg
            className="agent-beams"
            viewBox={`0 0 ${g.w} ${g.h}`}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="as-intake" gradientUnits="userSpaceOnUse"
                x1={g.source[0]} y1={g.source[1]} x2={g.intake[0]} y2={g.intake[1]}>
                <stop offset="0" stopColor="#fff" stopOpacity="0" />
                <stop offset="1" stopColor="#fff" stopOpacity="0.9" />
              </linearGradient>
              {BEAMS.map((color, i) => (
                <linearGradient key={color} id={"as-beam-" + i} gradientUnits="userSpaceOnUse"
                  x1={g.exit[0]} y1={g.exit[1]} x2={g.ends[i][0]} y2={g.ends[i][1]}>
                  <stop offset="0" stopColor="#fff" />
                  <stop offset="0.35" stopColor={color} />
                  <stop offset="1" stopColor={color} />
                </linearGradient>
              ))}
              <filter id="as-glow" x="-200%" y="-200%" width="500%" height="500%">
                <feGaussianBlur stdDeviation="3.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <radialGradient id="as-halo">
                <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
                <stop offset="0.45" stopColor="#b39cff" stopOpacity="0.12" />
                <stop offset="1" stopColor="#b39cff" stopOpacity="0" />
              </radialGradient>
            </defs>

            <circle className="agent-halo" cx={px} cy={py} r={g.vertical ? 70 : 92} fill="url(#as-halo)" />
            <path ref={intake} className="agent-intake" d={intakePath} stroke="url(#as-intake)" pathLength={1} />
            {g.ends.map((end, i) => (
              <path
                key={i}
                ref={(el) => {
                  beams.current[i] = el;
                }}
                className="agent-beam"
                data-active={i === active || undefined}
                d={beamPath(g, end)}
                stroke={`url(#as-beam-${i})`}
                pathLength={1}
                style={{ "--i": i } as CSSProperties}
              />
            ))}
            {Array.from({ length: AGENTS.length * 2 }, (_, i) => (
              <circle
                key={i}
                ref={(el) => {
                  ambient.current[i] = el;
                }}
                r={1.6}
                fill={BEAMS[i % AGENTS.length]}
                opacity={0}
              />
            ))}
            {Array.from({ length: GLYPHS }, (_, i) => (
              <text
                key={i}
                ref={(el) => {
                  glyphs.current[i] = el;
                }}
                className="agent-glyph"
                textAnchor="middle"
                opacity={0}
              />
            ))}
            <g ref={burst} opacity={0} filter="url(#as-glow)">
              <circle r={7} fill={BEAMS[active]} opacity={0.35} />
              <circle r={3.2} fill="#fff" />
            </g>
          </svg>

          <span className="agent-source" aria-hidden="true">
            {clips.toLocaleString("en-US")} clips · transcripts
          </span>
          <span
            className="agent-prism"
            aria-hidden="true"
            style={{ left: `${(px / g.w) * 100}%`, top: `${(py / g.h) * 100}%` }}
          >
            <PrismMark />
          </span>

          {AGENTS.map((id, i) => (
            <a
              key={id}
              ref={(el) => {
                nodes.current[i] = el;
              }}
              className="agent-node"
              href={"/agents/" + id}
              aria-label={agentNames[id] + " setup guide"}
              data-active={i === active || undefined}
              style={
                {
                  left: `${(g.nodes[i][0] / g.w) * 100}%`,
                  top: `${(g.nodes[i][1] / g.h) * 100}%`,
                  "--beam": BEAMS[i],
                  "--i": i,
                } as CSSProperties
              }
              onPointerEnter={() => focusAgent(i)}
              onFocus={() => focusAgent(i)}
            >
              <span className="agent-tile">
                <img src={"/agent-marks/" + id + ".webp"} alt="" width="32" height="32" />
                <span className="agent-name">{agentNames[id]}</span>
                <span className="agent-state">
                  {i === active ? "answering" : "connected"}
                </span>
              </span>
            </a>
          ))}
        </div>

        <div
          ref={consoleBox}
          className="agent-console"
          aria-hidden="true"
          style={{ "--beam": BEAMS[active] } as CSSProperties}
          onPointerEnter={() => focusAgent(live.current.active)}
        >
          <div className="console-head" key={scenario.agent}>
            <img src={"/agent-marks/" + scenario.agent + ".webp"} alt="" width="18" height="18" />
            <span className="console-agent">{agentNames[scenario.agent]}</span>
            <span className="console-server">founder-prism · mcp</span>
            <span className="console-live">live</span>
          </div>
          <div className="console-body" key={"body" + active}>
            <div className="console-ask">
              <span className="console-you">You</span>
              <span>
                <span ref={ask} />
                <span className="console-caret" />
              </span>
            </div>
            <div ref={tool} className="console-tool" data-state="hidden">
              <span className="console-tool-icon">
                <span className="console-spinner" />
                <Check size={12} strokeWidth={3} />
              </span>
              <code>search_passages</code>
              <span className="console-arg">“{scenario.query}”</span>
              <span className="console-meta">{clips.toLocaleString("en-US")} clips</span>
            </div>
            <p className="console-quote">
              <span ref={quoteDone} />
              <span ref={quoteCipher} className="console-cipher" />
            </p>
            <div ref={cite} className="console-cite" data-visible="false">
              <span className="console-founder">{scenario.founder}</span>
              {scenario.company && <span>{scenario.company}</span>}
              <span className="console-time">▶ {scenario.time}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
