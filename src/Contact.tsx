import { ArrowLeft, ArrowUpRight, Mail } from "lucide-react";
import { MobileNavigation } from "./MobileNavigation";
import PrismMark from "./PrismMark";

export default function Contact() {
  return (
    <>
      <MobileNavigation />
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
          Contact<span aria-hidden="true" className="heading-period">.</span>
        </h1>
        <p className="about-lead">
          Founder Prism is created and maintained by Enzo Sison at{" "}
          <a href="https://design-prism.com">Prism</a> (Design Prism LLC,
          Silicon Valley, California).
        </p>

        <h2>Direct contact</h2>
        <ul>
          <li>
            <strong>Email:</strong>{" "}
            <a href="mailto:enzo@design-prism.com">
              <Mail size={14} style={{ display: "inline", verticalAlign: "-2px" }} />{" "}
              enzo@design-prism.com
            </a>{" "}
            — attribution corrections, rights-holder inquiries, partnerships,
            and press.
          </li>
          <li>
            <strong>Company:</strong>{" "}
            <a href="https://design-prism.com">
              design-prism.com <ArrowUpRight size={13} />
            </a>{" "}
            — Prism builds growth systems, websites, and apps for founders and
            practices.
          </li>
          <li>
            <strong>Bug reports &amp; MCP feedback:</strong>{" "}
            <a href="https://github.com/enzo-prism/founder-prism/issues">
              GitHub Issues <ArrowUpRight size={13} />
            </a>{" "}
            — report search bugs, transcript typos, or new MCP client guides.
          </li>
        </ul>

        <h2>Attribution, transcripts &amp; clip requests</h2>
        <p>
          Every clip in Founder Prism preserves its original Instagram or TikTok
          post link, speaker credits, and transcript review status. If you spot
          a misattributed speaker, an inaccurate company link, or a transcript
          error, email{" "}
          <a href="mailto:enzo@design-prism.com">enzo@design-prism.com</a> with
          the clip URL (for example{" "}
          <code>https://founderprism.app/?clip=…</code>) and we will review and
          update the canonical catalog promptly.
        </p>
        <p>
          Rights holders or featured speakers who would like a credit updated or
          a clip removed can write to the same address with the clip ID for fast
          handling.
        </p>

        <h2>Original social channels</h2>
        <section className="about-sources" aria-label="Prism channels">
          <a href="https://www.instagram.com/the_design_prism/">
            Instagram <ArrowUpRight size={14} />
          </a>
          <a href="https://www.tiktok.com/@the_design_prism">
            TikTok <ArrowUpRight size={14} />
          </a>
          <a href="https://github.com/enzo-prism/founder-prism">
            GitHub <ArrowUpRight size={14} />
          </a>
          <a href="/privacy">Privacy policy</a>
        </section>
      </main>
    </>
  );
}
