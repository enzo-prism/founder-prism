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
          I spent my first three years building Prism cutting clips from founder
          interviews. Whenever thirty seconds helped me make a decision, I saved
          those thirty seconds so I could watch them again.
        </p>
        <p className="about-byline">
          Enzo Sison, founder of <a href="https://design-prism.com">Prism</a>
        </p>
        <h2>How the study folder became a library</h2>
        <p>
          Running a one-person company meant I had no co-founder across the desk
          when I needed to talk through pricing or decide which project to keep.
          I’d ask ChatGPT, then go looking for a founder who had faced the same
          decision. Sometimes the part I needed was buried in a three-hour interview.
        </p>
        <p>
          I started posting my clips on Instagram and TikTok. By the time the
          collection reached 1,364 clips, those posts had been watched more than
          22.5 million times. People were saving the same moments I was. I wanted
          someone who remembered a few words from a clip to be able to find it
          months later. That’s why Founder Prism is free and searchable by transcript.
        </p>
        <figure className="about-lineage">
          <img
            src="/art/avatar-lineage.webp"
            width={1448}
            height={1086}
            alt="Aang faces a long line of past Avatars stretching into the distance."
          />
          <figcaption>
            In <cite>Avatar: The Last Airbender</cite>, Aang can draw on the lives
            of the Avatars who came before him. That’s how I picture using this archive.
          </figcaption>
        </figure>
        <h2>A clip to bring to your next decision</h2>
        <p>
          Say you’re stuck between two bad options. In one of my saved clips,
          Airbnb co-founder Brian Chesky says, “The third option is one you
          haven’t come up with yet.” You can{" "}
          <a href="/?clip=ig-18032781932877829&amp;t=4.14">hear him say it at 0:04</a>{" "}
          or play the whole clip to hear how he gets there.
        </p>
        <p>
          You can give your AI agent the same archive through the free MCP
          connection. Tell it the two options you’re weighing and ask it to find
          founders who approached a similar choice differently. It can bring back
          their words and links to the exact moments, so you can judge which
          advice fits your situation.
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
