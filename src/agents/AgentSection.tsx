import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Plug } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { agentNames, type AgentId } from "../agentClients";
import { companies } from "../companyCredits";
import { CopyAgentLink } from "../CopyAgentLink";
import PrismMark from "../PrismMark";
import { portraitCredits } from "../portraitCredits";
import "./AgentSection.css";

const AGENTS = Object.keys(agentNames) as AgentId[];
const BEAMS = ["#57d9ff", "#8fb8ff", "#b39cff", "#ff4fd8"];
const CIPHER = ":/+*#=%<>";

// Founders shown as the archive. The four demos quote faces 1, 3, 5 and 7.
const FACES = [
  "Steve Jobs",
  "Vinod Khosla",
  "Naval Ravikant",
  "Tony Xu",
  "Melanie Perkins",
  "Aravind Srinivas",
  "Jensen Huang",
  "Richard Branson",
];

// Each demo pairs a question with a verified excerpt copied from
// public/data/quotes.json (founder, words and timestamp).
const SCENARIOS = (
  [
    ["grok", "Who should my first hires be?", 1,
      "If you believe a company becomes the people it hires, then your key task becomes attracting the people.", 48.12],
    ["muse", "A giant just entered our market.", 3,
      "You can't compete against an incumbent on their territory.", 0.06],
    ["claude", "How do I make better product calls?", 5,
      "You can actually just sit for hours and hours using your own product, and you can make better decisions.", 56.24],
    ["codex", "Morale is low after a rough launch.", 7,
      "If you water flowers, they flourish. If you praise people, they flourish.", 19.62],
  ] as const
).map(([agent, ask, face, words, seconds]) => {
  const at = Math.floor(seconds);
  return {
    agent: agent as AgentId,
    ask,
    face,
    founder: FACES[face],
    company: companies.get(FACES[face])?.company,
    text: "“" + words + "”",
    time: Math.floor(at / 60) + ":" + String(at % 60).padStart(2, "0"),
  };
});

type Point = [number, number];
type Geometry = {
  w: number;
  h: number;
  vertical: boolean;
  prism: Point;
  intake: Point;
  exit: Point;
  faces: { at: Point; size: number }[];
  agents: Point[];
  tile: number;
};

function geometry(vertical: boolean): Geometry {
  if (vertical) {
    const row1 = [36, 108, 180, 252, 324].map((x) => ({ at: [x, 40] as Point, size: 46 }));
    const row2 = [90, 180, 270].map((x) => ({ at: [x, 102] as Point, size: 38 }));
    return {
      w: 360, h: 470, vertical,
      prism: [180, 236], intake: [180, 200], exit: [180, 274],
      faces: [...row1, ...row2],
      agents: [45, 135, 225, 315].map((x) => [x, 414] as Point),
      tile: 62,
    };
  }
  return {
    w: 1200, h: 440, vertical,
    prism: [600, 220], intake: [556, 220], exit: [646, 220],
    faces: [
      { at: [150, 64], size: 56 },
      { at: [290, 112], size: 64 },
      { at: [140, 176], size: 56 },
      { at: [300, 232], size: 64 },
      { at: [150, 290], size: 56 },
      { at: [290, 350], size: 64 },
      { at: [420, 150], size: 46 },
      { at: [420, 300], size: 46 },
    ],
    agents: [
      [1010, 70],
      [1082, 172],
      [1082, 270],
      [1010, 372],
    ],
    tile: 78,
  };
}

function facePath(g: Geometry, [x, y]: Point) {
  const [ix, iy] = g.intake;
  return g.vertical
    ? `M${x} ${y} C${x} ${y + 70} ${ix} ${iy - 70} ${ix} ${iy}`
    : `M${x} ${y} C${x + 140} ${y} ${ix - 150} ${iy} ${ix} ${iy}`;
}
function beamPath(g: Geometry, [x, y]: Point) {
  const [ex, ey] = g.exit;
  const gap = g.tile / 2 + 6;
  return g.vertical
    ? `M${ex} ${ey} C${ex} ${ey + 70} ${x} ${y - gap - 60} ${x} ${y - gap}`
    : `M${ex} ${ey} C${ex + 170} ${ey} ${x - gap - 170} ${y} ${x - gap} ${y}`;
}

// Milliseconds from the start of each demo.
function timeline(s: (typeof SCENARIOS)[number]) {
  const type = 350;
  const typed = type + s.ask.length * 30;
  const pull = typed + 250; // founder → prism
  const push = pull + 650; // prism → agent
  const answer = push + 650;
  const quoted = answer + s.text.length * 14;
  const end = quoted + 3400;
  return { type, typed, pull, push, answer, quoted, end };
}

export default function AgentSection() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const faceLines = useRef<(SVGPathElement | null)[]>([]);
  const beams = useRef<(SVGPathElement | null)[]>([]);
  const motes = useRef<(SVGCircleElement | null)[]>([]);
  const packet = useRef<SVGGElement>(null);
  const prism = useRef<HTMLSpanElement>(null);
  const chat = useRef<HTMLDivElement>(null);
  const ask = useRef<HTMLSpanElement>(null);
  const quote = useRef<HTMLSpanElement>(null);
  const cipher = useRef<HTMLSpanElement>(null);
  const nodes = useRef<(HTMLAnchorElement | null)[]>([]);

  const [vertical, setVertical] = useState(false);
  const [active, setActive] = useState(0);
  const [booted, setBooted] = useState(false);
  const live = useRef({ active: 0, clock: 0, hold: false, visible: false, restart: false });
  const g = geometry(vertical);
  const scenario = SCENARIOS[active];

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setVertical(entry.contentRect.width < 640),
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
    let hit = -1;

    const point = (path: SVGPathElement | null | undefined, t: number) => {
      if (!path) return null;
      return path.getPointAtLength(Math.max(0, Math.min(1, t)) * path.getTotalLength());
    };
    const ease = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

    function paint(now: number) {
      const s = SCENARIOS[state.active];
      const tl = timeline(s);
      const t = reduced ? tl.end - 1 : state.clock;

      // Chat.
      const typed = Math.max(0, Math.min(s.ask.length, Math.floor((t - tl.type) / 30)));
      if (ask.current) ask.current.textContent = s.ask.slice(0, typed);
      const shown = Math.max(0, Math.min(s.text.length, Math.floor((t - tl.answer) / 14)));
      if (quote.current) quote.current.textContent = t < tl.answer ? "" : s.text.slice(0, shown);
      if (cipher.current) {
        let edge = "";
        if (t >= tl.answer && shown < s.text.length) {
          for (let i = 0; i < Math.min(6, s.text.length - shown); i++)
            edge += s.text[shown + i] === " " ? " " : CIPHER[(Math.floor(now / 50) + i * 3) % CIPHER.length];
        }
        cipher.current.textContent = edge;
      }
      const box = chat.current;
      if (box) {
        box.dataset.phase =
          t < tl.typed ? "asking" : t < tl.answer ? "thinking" : t < tl.quoted ? "answering" : "done";
        box.dataset.out = String(!state.hold && t > tl.end - 400);
      }
      element!.querySelectorAll<HTMLElement>(".agent-face").forEach((face) => {
        face.toggleAttribute("data-lit", Number(face.dataset.index) === s.face && t >= tl.typed);
      });
      prism.current?.toggleAttribute("data-flash", t >= tl.push - 120 && t < tl.push + 380);

      // The answer travels: founder → prism → agent.
      const p = packet.current;
      if (p) {
        let at: DOMPoint | null = null;
        if (!reduced && t >= tl.pull && t < tl.push)
          at = point(faceLines.current[s.face], ease((t - tl.pull) / (tl.push - tl.pull)));
        else if (!reduced && t >= tl.push && t < tl.answer)
          at = point(beams.current[state.active], ease((t - tl.push) / (tl.answer - tl.push)));
        if (at) {
          p.setAttribute("transform", `translate(${at.x} ${at.y})`);
          p.setAttribute("opacity", "1");
          p.setAttribute("fill", t < tl.push ? "#ffffff" : BEAMS[state.active]);
        } else p.setAttribute("opacity", "0");
      }
      if (!reduced && t >= tl.answer && hit !== state.active) {
        hit = state.active;
        const node = nodes.current[state.active];
        node?.removeAttribute("data-hit");
        void node?.offsetWidth;
        node?.setAttribute("data-hit", "");
      }

      // Ambient motes drift from every founder toward the prism.
      motes.current.forEach((dot, i) => {
        if (!dot) return;
        const line = faceLines.current[i % FACES.length];
        const phase = (((now / 3200 + i * 0.29) % 1) + 1) % 1;
        const at = reduced ? null : point(line, phase);
        if (!at) {
          dot.setAttribute("opacity", "0");
          return;
        }
        dot.setAttribute("cx", at.x.toFixed(1));
        dot.setAttribute("cy", at.y.toFixed(1));
        dot.setAttribute("opacity", (0.55 * Math.sin(Math.PI * phase)).toFixed(2));
      });
    }

    function tick(now: number) {
      const dt = Math.min(64, now - last);
      last = now;
      const tl = timeline(SCENARIOS[state.active]);
      if (state.restart) {
        state.restart = false;
        state.clock = 0;
        hit = -1;
      }
      state.clock += dt;
      if (state.hold) state.clock = Math.min(state.clock, tl.end - 450);
      if (state.clock >= tl.end) {
        state.active = (state.active + 1) % SCENARIOS.length;
        state.clock = 0;
        hit = -1;
        setActive(state.active);
      }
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
      { threshold: 0.2 },
    );
    observer.observe(element);
    document.addEventListener("visibilitychange", sync);
    paint(performance.now());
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

  const pct = ([x, y]: Point) => ({ left: `${(x / g.w) * 100}%`, top: `${(y / g.h) * 100}%` });

  return (
    <section
      ref={section}
      className="agent-section"
      id="agents"
      aria-labelledby="agent-section-title"
      data-booted={booted || undefined}
      style={{ "--beam": BEAMS[active] } as CSSProperties}
    >
      <header className="agent-head">
        <h2 id="agent-section-title">
          Power up your agent<span className="heading-period">.</span>
        </h2>
        <p>Founder wisdom, inside the AI you already use.</p>
      </header>

      <div className="agent-demo" onPointerLeave={release} onBlur={release}>
        <div
          ref={stage}
          className="agent-stage"
          data-vertical={vertical || undefined}
          style={{ aspectRatio: `${g.w} / ${g.h}` }}
        >
          <svg className="agent-lines" viewBox={`0 0 ${g.w} ${g.h}`} aria-hidden="true">
            <defs>
              {BEAMS.map((color, i) => (
                <linearGradient
                  key={color}
                  id={"as-beam-" + i}
                  gradientUnits="userSpaceOnUse"
                  x1={g.exit[0]}
                  y1={g.exit[1]}
                  x2={g.agents[i][0]}
                  y2={g.agents[i][1]}
                >
                  <stop offset="0" stopColor="#fff" />
                  <stop offset="0.4" stopColor={color} />
                  <stop offset="1" stopColor={color} />
                </linearGradient>
              ))}
              <linearGradient
                id="as-face"
                gradientUnits="userSpaceOnUse"
                x1={g.vertical ? 0 : 100}
                y1={g.vertical ? 30 : 0}
                x2={g.vertical ? 0 : g.intake[0]}
                y2={g.vertical ? g.intake[1] : 0}
              >
                <stop offset="0" stopColor="#fff" stopOpacity="0.05" />
                <stop offset="1" stopColor="#fff" stopOpacity="0.55" />
              </linearGradient>
              <radialGradient id="as-halo">
                <stop offset="0" stopColor="#fff" stopOpacity="0.3" />
                <stop offset="0.4" stopColor="#b39cff" stopOpacity="0.12" />
                <stop offset="1" stopColor="#b39cff" stopOpacity="0" />
              </radialGradient>
              <filter id="as-glow" x="-200%" y="-200%" width="500%" height="500%">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <circle
              className="agent-halo"
              cx={g.prism[0]}
              cy={g.prism[1]}
              r={g.vertical ? 90 : 150}
              fill="url(#as-halo)"
            />
            {g.faces.map((face, i) => (
              <path
                key={i}
                ref={(el) => {
                  faceLines.current[i] = el;
                }}
                className="agent-feed"
                data-lit={i === scenario.face || undefined}
                d={facePath(g, face.at)}
                stroke="url(#as-face)"
                pathLength={1}
                style={{ "--i": i } as CSSProperties}
              />
            ))}
            {g.agents.map((at, i) => (
              <path
                key={i}
                ref={(el) => {
                  beams.current[i] = el;
                }}
                className="agent-beam"
                data-active={i === active || undefined}
                d={beamPath(g, at)}
                stroke={`url(#as-beam-${i})`}
                pathLength={1}
                style={{ "--i": i } as CSSProperties}
              />
            ))}
            {Array.from({ length: FACES.length * 2 }, (_, i) => (
              <circle
                key={i}
                ref={(el) => {
                  motes.current[i] = el;
                }}
                r={1.7}
                fill="#fff"
                opacity={0}
              />
            ))}
            <g ref={packet} opacity={0} filter="url(#as-glow)">
              <circle r={9} opacity={0.3} />
              <circle r={4} />
            </g>
          </svg>

          {g.faces.map((face, i) => (
            <span
              key={FACES[i]}
              className="agent-face"
              data-index={i}
              aria-hidden="true"
              style={
                {
                  ...pct(face.at),
                  "--size": (face.size / g.w) * 100 + "cqi",
                  "--i": i,
                } as CSSProperties
              }
            >
              <img
                src={portraitCredits.get(FACES[i])?.image}
                alt=""
                loading="lazy"
                decoding="async"
              />
            </span>
          ))}

          <span ref={prism} className="agent-prism" aria-hidden="true" style={pct(g.prism)}>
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
                  ...pct(g.agents[i]),
                  "--tile": (g.tile / g.w) * 100 + "cqi",
                  "--beam": BEAMS[i],
                  "--i": i,
                } as CSSProperties
              }
              onPointerEnter={() => focusAgent(i)}
              onFocus={() => focusAgent(i)}
            >
              <span className="agent-tile">
                <img src={"/agent-marks/" + id + ".webp"} alt="" width="40" height="40" />
              </span>
              <span className="agent-name">{agentNames[id]}</span>
            </a>
          ))}
        </div>

        <div
          ref={chat}
          className="agent-chat"
          aria-hidden="true"
          data-phase="asking"
          onPointerEnter={() => focusAgent(live.current.active)}
        >
          <div className="chat-ask" key={"ask" + active}>
            <span ref={ask} />
          </div>
          <div className="chat-answer" key={"answer" + active}>
            <img className="chat-agent" src={"/agent-marks/" + scenario.agent + ".webp"} alt="" />
            <div className="chat-bubble">
              <span className="chat-dots">
                <i />
                <i />
                <i />
              </span>
              <p className="chat-quote">
                <span ref={quote} />
                <span ref={cipher} className="chat-cipher" />
              </p>
              <div className="chat-cite">
                <img src={portraitCredits.get(scenario.founder)?.image} alt="" />
                <span className="chat-founder">{scenario.founder}</span>
                {scenario.company && <span className="chat-company">{scenario.company}</span>}
                <span className="chat-time">▶ {scenario.time}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="agent-actions">
        <a
          className={buttonVariants({ size: "lg", className: "agent-copy-button" })}
          href="/mcp#connect"
          data-glow
        >
          <Plug size={16} /> Connect your AI
        </a>
        <CopyAgentLink quiet className="agent-guides" />
      </div>
    </section>
  );
}
