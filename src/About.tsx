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
        <h1>About Founder Prism</h1>
        <p className="about-lead">
          Founder Prism is a product by{" "}
          <a href="https://design-prism.com">Prism</a> for founders who want to
          change the world and the AI agents working alongside them.
        </p>
        <p>
          It began with clips Prism posted on Instagram and TikTok. A founder
          might explain a hard decision in fifteen seconds, then disappear into
          the feed. This library gives those moments a permanent home.
        </p>
        <p>
          Browse by founder, search the transcripts, and jump to the moment
          someone said something worth remembering. Your agent can use the same
          archive to compare advice, check the original wording, and bring back
          a clip you can watch for yourself.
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
            Founder portraits are AI-assisted black-and-white paintings based on
            photographs. Steve Jobs, Elon Musk, and Naval Ravikant have a painted cover
            on every clip that credits them. Shared interviews without a designated
            portrait use their original frame with a painted texture.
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
