import { MobileNavigation } from "./MobileNavigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { portraitCredits } from "./portraitCredits";
import PrismMark from "./PrismMark";

export default function About() {
  return (
    <>
      <MobileNavigation current="about" />
      <header className="site-header">
        <div className="topbar">
          <a className="brand" href="/">
            <PrismMark />
            Founder Prism.
          </a>
          <a className="agent-link" href="/#library">
            <ArrowLeft size={15} /> Library
          </a>
        </div>
      </header>
      <main className="about-page agents-page">
        <h1>
          About Founder Prism
          <span aria-hidden="true" className="heading-period">.</span>
        </h1>
        <p className="about-lead">
          Founder Prism is a free, searchable video library of firsthand advice
          from the world’s best builders — created by{" "}
          <a href="https://design-prism.com">Prism</a> for founders and the AI
          agents working alongside them.
        </p>
        <p>
          It started with short clips Prism shared on Instagram and TikTok. A
          founder would explain a hard call in fifteen seconds, then disappear
          into the feed. Founder Prism gives those moments a permanent home.
        </p>
        <p>
          Every clip is indexed word for word. Browse by founder or topic,
          search the transcripts, and jump to the exact second someone said it —
          no algorithm, no paywall, no sign-in.
        </p>
        <p>
          Your AI agent can read the exact same archive over MCP to compare
          perspectives, check the original wording, and bring back a timestamped
          clip you can watch for yourself.
        </p>
        <div className="about-links">
          <a href="/#library">
            Browse the library <ArrowUpRight size={15} />
          </a>
          <a href="/agents">
            Connect your agent <ArrowUpRight size={15} />
          </a>
        </div>
        <details className="art-credits">
          <summary>Thumbnail artwork and photo credits</summary>
          <p>
            Founder cards feature painted portraits based on reference
            photographs. Clip previews use frames from the original videos.
          </p>
          <ul>
            {[...portraitCredits].map(([name, art]) => (
              <li key={name}>
                <a href={art.source}>{name}</a> · {art.credit}
                {art.license &&
                  (art.licenseUrl ? (
                    <>
                      {" "}
                      · <a href={art.licenseUrl}>{art.license}</a>
                    </>
                  ) : (
                    <> · {art.license}</>
                  ))}
              </li>
            ))}
          </ul>
        </details>
        <section
          className="about-sources"
          aria-label="Prism and the original accounts"
        >
          <a href="https://design-prism.com">
            Prism <ArrowUpRight size={14} />
          </a>
          <a href="https://www.instagram.com/the_design_prism/">
            Instagram <ArrowUpRight size={14} />
          </a>
          <a href="https://www.tiktok.com/@the_design_prism">
            TikTok <ArrowUpRight size={14} />
          </a>
        </section>
      </main>
    </>
  );
}
