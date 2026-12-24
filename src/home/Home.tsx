import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowDown, ArrowRight, Check, Copy, Play, Plug, Square, Volume2 } from "lucide-react";
import type { CortexRenderer } from "../cortex/renderer";
import { portrait } from "../cortex/pictures";
import { MobileNavigation } from "../MobileNavigation";
import { SiteHeader } from "../SiteHeader";
import { SiteFooter } from "../SiteFooter";
import { ConnectPicker } from "../mcp/ConnectPicker";
import { CLIENTS } from "../mcp/clients";
import { track } from "../analytics";
import { Stage } from "./Stage";
import { AskLive } from "./AskLive";
import { useSpoken } from "./useSpoken";
import { archive, beats, comparison, faces, jobs, number, reel, voices } from "./content";
import { between, clamp, faceTime, orbitAngle, pinned, smooth, useFilm, type Cues, type Frame } from "./film";
import "./Home.css";

const apps = CLIENTS.filter((client) => client.id !== "other");
const headline = ["Give", "your", "agent", "a", "founder’s", "brain."];
const rows = [0, 1, 2].map((row) => reel.filter((_, i) => i % 3 === row));

function CopyButton({ text, label, children, className }: {
  text: string;
  label: string;
  children: React.ReactNode;
  className: string;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className={className}
      aria-label={"Copy " + label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          track("copy_setup", { item: label });
        } catch {
          // The text stays selectable on the page.
        }
      }}
    >
      {children}
      {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      <span className="sr-only" role="status">{copied ? "Copied" : ""}</span>
    </button>
  );
}

export default function Home() {
  const endpoint = location.origin + "/mcp";
  const address = endpoint.replace(/^https?:\/\//, "");
  const [still] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [scrolled, setScrolled] = useState(false);
  const root = useRef<HTMLElement>(null);
  const renderer = useRef<CortexRenderer | null>(null);
  const hero = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLAnchorElement | null)[]>([]);
  const lines = useRef<(HTMLDivElement | null)[]>([]);
  const light = useRef<HTMLDivElement>(null);
  const chips = useRef<(HTMLSpanElement | null)[]>([]);
  const hub = useRef<HTMLDivElement>(null);
  const reels = useRef<(HTMLDivElement | null)[]>([]);
  const wall = useRef<HTMLDivElement>(null);
  const speakers = useRef<(HTMLElement | null)[]>([]);
  const stack = useRef<(HTMLLIElement | null)[]>([]);
  const cues = useRef<Cues>({ voice: 0, satellites: apps.length });
  const { state: sound, play, stop, progress, speaking } = useSpoken();
  // The founder who answers steps out of the tunnel, one at a time.
  const wanted = useRef<string>(undefined);
  const invite = useCallback((image?: string) => {
    wanted.current = image;
    const before = cues.current.guest?.key;
    if (before === image) return;
    if (!image) {
      cues.current.guest = undefined;
      return;
    }
    const enter = () => {
      // A slow portrait must not replace a founder picked after it.
      if (wanted.current !== image || !renderer.current?.hasPicture(image)) return;
      cues.current.guest = { key: image, before: cues.current.guest?.key, at: performance.now() / 1000 };
    };
    if (renderer.current?.hasPicture(image)) enter();
    else
      portrait(image)
        .then((ink) => {
          renderer.current?.addPicture(image, ink);
          enter();
        })
        .catch(() => undefined);
  }, []);

  const draw = useCallback((frame: Frame) => {
    const { y, width, height: h, marks } = frame;
    const phone = width < 760;
    // Scenes far off screen are left alone, so the one in view gets the time.
    const around = (scene: { top: number; height: number }) => y > scene.top - h * 2 && y < scene.top + scene.height + h * 2;

    // Opening: the headline lifts away as the brain closes in.
    if (hero.current) {
      const out = between(y, h * 0.04, h * 0.4);
      hero.current.style.opacity = String(1 - out);
      hero.current.style.transform = `translate3d(0, ${-out * 70}px, 0) scale(${1 - out * 0.05})`;
      hero.current.style.visibility = out >= 1 ? "hidden" : "";
    }

    // Voices: portraits come at the camera while four lines take turns.
    const v = pinned(frame, "voices");
    const near = y > marks.voices.top - h && y < marks.faces.top;
    const travel = v * (voices.length * 0.27 + 1.2) + between(y, marks.voices.top - h * 0.5, marks.voices.top) * 0.5;
    cards.current.forEach((card, i) => {
      if (!card) return;
      const depth = 2.1 + i * 0.27 - travel;
      const shown = near && depth > 0.42 && depth < 2.1;
      card.style.visibility = shown ? "visible" : "hidden";
      if (!shown) return;
      const s = 1 / depth;
      const side = i % 2 ? 1 : -1;
      const lane = ((i * 7) % 5) / 4 - 0.5;
      const x = phone ? side * (0.12 + Math.abs(lane) * 0.22) * width : side * 0.4 * width;
      const yy = phone ? (i % 4 < 2 ? -1 : 1) * 0.33 * h : lane * 0.46 * h;
      card.style.opacity = String(smooth(between(depth, 1.75, 1.15)) * between(depth, 0.42, 0.6));
      card.style.transform = `translate(-50%, -50%) translate3d(${x * s}px, ${yy * s}px, 0) scale(${s * (phone ? 0.72 : 0.92)}) rotate(${side * lane * 5}deg)`;
      card.style.zIndex = String(Math.round(s * 100));
    });
    lines.current.forEach((line, i) => {
      if (!line) return;
      const size = 1 / beats.length;
      const local = (v - i * size) / size;
      const come = i ? smooth(between(local, 0.02, 0.24)) : smooth(between(y, marks.voices.top - h * 0.3, marks.voices.top + h * 0.1));
      const leave = smooth(between(local, 0.8, 0.98));
      const figure = line.querySelector<HTMLElement>("[data-count]");
      if (figure) {
        // The figure counts up as it arrives.
        const full = beats[i].count;
        const text = number(come >= 1 ? full : Math.round(full * come ** 3));
        if (figure.textContent !== text) figure.textContent = text;
      }
      line.style.opacity = String(come * (1 - leave));
      line.style.transform = `translate(-50%, -50%) scale(${0.86 + come * 0.14 + leave * 0.35})`;
      line.style.filter = leave > 0.01 ? `blur(${leave * 8}px)` : "";
      line.style.visibility = come * (1 - leave) < 0.01 ? "hidden" : "visible";
    });

    // Faces: each founder's line lights up word by word, or as they say it.
    const turn = faceTime(frame);
    const said = progress();
    cues.current.voice += ((said === null ? 0 : 1) - cues.current.voice) * 0.12;
    if (said === null && cues.current.voice < 0.01) cues.current.voice = 0;
    speakers.current.forEach((speaker, i) => {
      if (!speaker) return;
      const local = turn - i;
      const come = i
        ? smooth(between(local, -0.04, 0.12))
        : smooth(between(y, marks.faces.top - h * 0.2, marks.faces.top + h * 0.1));
      const leave = i === faces.length - 1 ? 0 : smooth(between(local, 0.74, 0.9));
      const shown = come * (1 - leave);
      const off = shown < 0.01 || y > marks.light.top;
      speaker.style.visibility = off ? "hidden" : "visible";
      const mine = speaking.current?.name === faces[i].name;
      if (mine && (off || shown < 0.3)) stop();
      if (off) return;
      speaker.style.opacity = String(shown);
      speaker.style.setProperty("--shift", ((1 - come) * 50 - leave * 50).toFixed(1) + "px");
      const words = speaker.querySelectorAll<HTMLElement>("[data-word]");
      const lit = (mine && said !== null ? said * 1.04 : between(local, i ? 0.04 : -0.01, 0.42)) * words.length;
      words.forEach((word, n) => word.style.setProperty("--lit", clamp(lit - n).toFixed(2)));
    });

    // Light: the plain answer on one side, the refracted one on the other.
    if (light.current && around(marks.light)) {
      const p = pinned(frame, "light");
      const style = light.current.style;
      style.setProperty("--ask", smooth(between(y, marks.light.top - h * 0.35, marks.light.top)).toFixed(3));
      style.setProperty("--plain", smooth(between(p, 0.04, 0.24)).toFixed(3));
      style.setProperty("--fade", smooth(between(p, 0.42, 0.62)).toFixed(3));
      style.setProperty("--lit", smooth(between(p, 0.38, 0.6)).toFixed(3));
      style.setProperty("--quote", smooth(between(p, 0.5, 0.7)).toFixed(3));
      style.setProperty("--close", smooth(between(p, 0.64, 0.8)).toFixed(3));
    }

    // Orbit: every app circles one address.
    if (around(marks.orbit)) {
      const spin = orbitAngle(frame);
      const come = smooth(between(y, marks.orbit.top - h * 0.5, marks.orbit.top + h * 0.1));
      const open = smooth(between(y, marks.orbit.top + marks.orbit.height - h, marks.orbit.top + marks.orbit.height - h * 0.35));
      if (hub.current) {
        hub.current.style.opacity = String(come * (1 - open));
        hub.current.style.transform = `translate(-50%, -50%) scale(${0.9 + come * 0.1})`;
      }
      const count = chips.current.filter((chip) => chip?.offsetParent).length || 1;
      cues.current.satellites = count;
      let place = 0;
      chips.current.forEach((chip) => {
        if (!chip?.offsetParent) return;
        const angle = (place++ / count) * Math.PI * 2 - spin;
        const grow = (0.7 + come * 0.3) * (1 + open * 0.7);
        const x = Math.cos(angle) * width * (phone ? 0.36 : 0.37) * grow;
        const yy = Math.sin(angle) * h * (phone ? 0.33 : 0.34) * grow;
        const front = Math.sin(angle) * 0.5 + 0.5;
        chip.style.transform = `translate(-50%, -50%) translate3d(${x}px, ${yy}px, 0) scale(${0.84 + front * 0.26})`;
        chip.style.opacity = String(come * (1 - open) * (0.62 + front * 0.38) * (phone ? smooth(between(Math.abs(Math.sin(angle)), 0.45, 0.7)) : 1));
      });
    }

    // Work: each card settles over the last, which sinks back.
    const { work } = marks;
    if (y > work.top - h && y < work.top + work.height) {
      const tops = stack.current.map((card) => card?.getBoundingClientRect());
      stack.current.forEach((card, i) => {
        const here = tops[i];
        const next = tops[i + 1];
        if (!card || !here || !next) return;
        const covered = clamp(1 - (next.top - here.top) / here.height);
        const [job, shade] = [card.firstElementChild, card.querySelector(".job-shade")] as HTMLElement[];
        job.style.transform = `scale(${(1 - covered * 0.07).toFixed(4)})`;
        shade.style.opacity = (covered * 0.75).toFixed(3);
      });
    }

    // Library: a leaning wall of film that rises to face you.
    const drift = clamp((y - marks.library.top + h) / (marks.library.height + h));
    if (wall.current) {
      const rise = smooth(between(drift, 0.12, 0.62));
      wall.current.style.transform = `rotateX(${(46 - rise * 34).toFixed(2)}deg) rotateZ(${(-13 + rise * 9).toFixed(2)}deg) scale(${(1.32 - rise * 0.16).toFixed(3)})`;
    }
    reels.current.forEach((row, i) => {
      if (row) row.style.transform = `translate3d(${(i % 2 ? -26 + drift * 22 : -4 - drift * 22).toFixed(2)}%, 0, 0)`;
    });
  }, [progress, speaking, stop]);
  useFilm(root, renderer, cues, draw, still);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > window.innerHeight * 0.7);
    window.addEventListener("scroll", update, { passive: true });
    update();
    return () => window.removeEventListener("scroll", update);
  }, []);

  // The page renders after load, so a #link scrolls here itself. Older links
  // open the library, which now has its own page.
  useEffect(() => {
    const go = () => {
      const id = location.hash.slice(1);
      if (id === "library" || id === "search") location.replace("/library" + (id === "search" ? "#search" : ""));
      else if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "instant" }));
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);

  return (
    <div className="home" data-still={still || undefined}>
      <a className="skip" href="#ask">Skip the intro</a>
      <Stage renderer={renderer} still={still} />
      <MobileNavigation quietHero current="home" />
      <div className="home-header" data-scrolled={scrolled || undefined}>
        <SiteHeader clear />
      </div>
      <main ref={root} className="story">
        <section className="scene hero" aria-label="Founder Prism">
          <div className="hero-copy" ref={hero}>
            <h1>
              {headline.map((word, i) => (
                <span key={word}>
                  <span className="hero-word">
                    <span className={i > 3 ? "prism-text" : undefined} style={{ animationDelay: 120 + i * 80 + "ms" }}>
                      {word}
                    </span>
                  </span>{" "}
                </span>
              ))}
            </h1>
            <p className="hero-line">
              Founder Prism plugs {number(archive.clips)} moments of real founder advice into the AI you
              already use. Every answer comes with the exact quote and the second it was said.
            </p>
            <div className="hero-actions">
              <a className="button-light" href="#connect" data-glow>
                <Plug size={17} aria-hidden="true" /> Connect your agent
              </a>
              <a className="button-line" href="#ask">Try it live</a>
            </div>
            <p className="hero-note">Free. No key, no sign-in. Works with Claude, ChatGPT, Codex, Cursor and {apps.length - 4} more.</p>
          </div>
          <span className="hero-cue" aria-hidden="true"><ArrowDown size={18} /></span>
        </section>

        <section className="scene voices" data-mark="voices" aria-label="What is inside">
          <div className="pin">
            {voices.map((voice, i) => (
              <a
                key={voice.name}
                ref={(element) => { cards.current[i] = element; }}
                className="voice"
                href={voice.url}
                tabIndex={still ? undefined : -1}
              >
                <img src={voice.image} alt="" width="720" height="442" loading="lazy" decoding="async" />
                <span className="voice-name">{voice.name}{voice.company && <small>{voice.company}</small>}</span>
                <q>{voice.text}</q>
              </a>
            ))}
            {beats.map((beat, i) => (
              <div key={beat.unit} className="beat" ref={(element) => { lines.current[i] = element; }}>
                <h2 aria-label={number(beat.count) + " " + beat.unit}>
                  <b data-count aria-hidden="true">{number(beat.count)}</b> <span aria-hidden="true">{beat.unit}</span>
                </h2>
                <p>{beat.line}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="scene faces" data-mark="faces" aria-label="In their own words">
          <div className="pin">
            {faces.map((face, i) => {
              const status = sound?.name === face.name ? sound.status : undefined;
              return (
                <figure
                  key={face.name}
                  className="speaker"
                  data-side={i % 2 ? "right" : "left"}
                  data-status={status}
                  ref={(element) => { speakers.current[i] = element; }}
                >
                  <img src={face.image} alt="" width="720" height="442" loading="lazy" decoding="async" />
                  <blockquote aria-label={face.text}>
                    {face.text.split(" ").map((word, n) => (
                      <span key={n} data-word aria-hidden="true">{word} </span>
                    ))}
                  </blockquote>
                  <figcaption>
                    <strong>{face.name}</strong>
                    {face.company && <small>{face.company}</small>}
                  </figcaption>
                  <div className="speaker-actions">
                    {face.video && (
                      <button type="button" className="hear" onClick={() => play(face)} aria-pressed={!!status && status !== "failed"}>
                        {status === "playing" || status === "loading"
                          ? <Square size={13} fill="currentColor" aria-hidden="true" />
                          : <Volume2 size={17} aria-hidden="true" />}
                        {status === "playing" || status === "loading" ? "Stop" : status === "failed" ? "Sound didn’t load" : "Hear them say it"}
                      </button>
                    )}
                    <a href={face.url}><Play size={12} fill="currentColor" aria-hidden="true" /> Watch at {face.time}</a>
                  </div>
                </figure>
              );
            })}
          </div>
        </section>

        <section className="scene light" data-mark="light" aria-labelledby="light-title">
          <div className="pin" ref={light}>
            <div className="light-head">
              <h2 id="light-title">Same question. Through the prism.</h2>
              <p className="light-question">{comparison.question}</p>
            </div>
            <article className="answer plain">
              <h3>Your agent today</h3>
              <p>{comparison.plain}</p>
            </article>
            <article className="answer lit">
              <h3>Your agent with Founder Prism</h3>
              <p>{comparison.lead}</p>
              <a className="proof" href={comparison.quote.url}>
                <blockquote>“{comparison.quote.text}”</blockquote>
                <span>
                  {comparison.quote.image && <img src={comparison.quote.image} alt="" width="36" height="36" loading="lazy" />}
                  <span>{comparison.quote.founder}<small>{comparison.quote.company}</small></span>
                  <em><Play size={11} fill="currentColor" aria-hidden="true" /> {comparison.quote.time}</em>
                </span>
              </a>
              <p className="answer-close">{comparison.close}</p>
            </article>
            <p className="light-note">Example answers. The quote is real: open it and watch.</p>
          </div>
        </section>

        <section className="scene ask" id="ask" data-mark="ask" aria-labelledby="ask-title">
          <h2 id="ask-title">Ask them something hard.</h2>
          <p className="scene-line">This calls the same server your agent will. Pick a question or type your own.</p>
          <AskLive invite={invite} still={still} />
        </section>

        <section className="scene orbit" id="agents" data-mark="orbit" aria-labelledby="orbit-title">
          <div className="pin">
            {apps.map((app, i) => (
              <span
                key={app.id}
                className="satellite"
                data-minor={i % 2 === 1 || undefined}
                ref={(element) => { chips.current[i] = element; }}
              >
                {app.name}
              </span>
            ))}
            <div className="hub" ref={hub}>
              <h2 id="orbit-title">One address. Every agent.</h2>
              <CopyButton className="address" text={endpoint} label="server URL"><code>{address}</code></CopyButton>
              <p>Paste it into your AI’s connectors and start asking.</p>
            </div>
          </div>
        </section>

        <section className="scene connect-scene" id="connect" data-mark="connect" aria-labelledby="connect-title">
          <h2 id="connect-title">Pick your AI. You’re a minute away.</h2>
          <div className="agents-page connect-shell">
            <ConnectPicker endpoint={endpoint} />
          </div>
        </section>

        <section className="scene work" data-mark="work" aria-labelledby="work-title">
          <h2 id="work-title">Then give it real work.</h2>
          <ul>
            {jobs.map((job, i) => (
              <li key={job.title} style={{ "--place": i } as CSSProperties} ref={(element) => { stack.current[i] = element; }}>
                <div className="job">
                  <div className="job-ask">
                    <h3>{job.title}</h3>
                    <p>{job.prompt}</p>
                    <div className="job-actions">
                      <CopyButton className="copy-prompt" text={job.prompt} label={"the prompt: " + job.title}>Copy prompt</CopyButton>
                      <code>{job.tool}</code>
                    </div>
                  </div>
                  <a className="job-cite" href={job.cite.url}>
                    {job.cite.image && <img src={job.cite.image} alt="" width="720" height="442" loading="lazy" decoding="async" />}
                    <span>
                      <q>{job.cite.text}</q>
                      <small><strong>{job.cite.who}</strong><em><Play size={11} fill="currentColor" aria-hidden="true" /> {job.cite.time}</em></small>
                    </span>
                  </a>
                  <span className="job-shade" />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="scene library-scene" data-mark="library" aria-labelledby="library-title">
          <div className="library-head">
            <h2 id="library-title">Or watch for yourself.</h2>
            <p className="scene-line">All {number(archive.clips)} clips live in the library, sorted by founder and topic.</p>
            <a className="button-light" href="/library" data-glow>Open the library <ArrowRight size={17} aria-hidden="true" /></a>
          </div>
          <div className="wall"><div className="reels" ref={wall}>
            {rows.map((row, i) => (
              <div key={i} className="reel" ref={(element) => { reels.current[i] = element; }}>
                {row.map((clip) => (
                  <a key={clip.id} href={"/?clip=" + clip.id}>
                    <img src={clip.image} alt="" width="720" height="442" loading="lazy" decoding="async" />
                    <span><strong>{clip.founder}</strong>{clip.title}</span>
                  </a>
                ))}
              </div>
            ))}
          </div></div>
        </section>

        <section className="scene final" data-mark="final" aria-labelledby="final-title">
          <div className="final-people" data-mark="people" aria-hidden="true" />
          <h2 id="final-title">Build like they’re <span className="prism-text">in the room.</span></h2>
          <div className="hero-actions">
            <a className="button-light" href="#connect" data-glow><Plug size={17} aria-hidden="true" /> Connect your agent</a>
            <a className="button-line" href="/library">Browse the library</a>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
