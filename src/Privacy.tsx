import { ArrowLeft } from "lucide-react";
import { MobileNavigation } from "./MobileNavigation";
import PrismMark from "./PrismMark";
import { analyticsEnabled, requestConsentChoice } from "./analytics";

export default function Privacy() {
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
          Privacy policy<span aria-hidden="true" className="heading-period">.</span>
        </h1>
        <p className="about-lead">
          Founder Prism is free. The web library at <code>founderprism.app</code>{" "}
          and the public MCP server at <code>https://founderprism.app/mcp</code>{" "}
          work without an account, sign in, email address, or API key. This page
          explains what little we collect, why, who handles it, and how long we
          keep it.
        </p>
        <p>
          <em>Effective November 30, 2026.</em> Founder Prism is run by Design
          Prism LLC (“Prism,” “we,” “us”).
        </p>

        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Saved in your browser only:</strong> your Keep watching
            progress, bookmarked transcript moments, preferred MCP client, and
            analytics choice are stored in your browser’s{" "}
            <code>localStorage</code>. If your browser blocks that storage, a
            cookie named <code>fp-analytics-off</code> remembers an opt out
            instead. None of this is sent to us.
          </li>
          <li>
            <strong>Website analytics:</strong> Google Analytics 4 measures page
            views and clip activity. Where analytics are fully on, Hotjar records
            how visitors move through pages. These tools receive device and
            browser details, an approximate location derived from your IP
            address, the pages you view, and what you click. When analytics are
            fully on, they also set their own cookies. Search boxes are
            masked in recordings, and recording is skipped when a page opens with
            a search in its address.
          </li>
          <li>
            <strong>MCP server and search requests:</strong> when an AI assistant
            calls the MCP server, or you search the site, we receive what is
            needed to answer, such as the question or founder name, and the name
            of the assistant app. We record aggregated counts: which tool ran, a
            general client family (for example “claude” or “cursor”), how well
            the archive matched, and how long it took. When a search finds little
            in the archive, we log the first 120 characters of the query, with no
            account, name, or other identifier attached, so we can see where the
            library has gaps. Please don’t put personal information in questions.
          </li>
          <li>
            <strong>What the MCP server never sees:</strong> it only receives the
            arguments an assistant sends in a tool call. It cannot read your
            conversations, chat history, memory, or files.
          </li>
          <li>
            <strong>Hosting data:</strong> Vercel, which hosts the site and
            server, processes standard request data such as IP address, user
            agent, and the requested address to deliver pages and protect the
            service from abuse. Vercel also tells our server your country so we
            can pick the right analytics default. We don’t store it.
          </li>
          <li>
            <strong>Email:</strong> if you write to us, we keep your message and
            email address so we can reply.
          </li>
        </ul>

        <h2>How we use it</h2>
        <p>
          We use this information to run and secure Founder Prism, fix errors,
          learn which clips and setup guides are useful, and fill gaps in the
          archive. We don’t use it for advertising, we don’t build profiles of
          individuals, and advertising storage is always denied in Google
          Analytics.
        </p>

        <h2>Who we share it with</h2>
        <p>
          We don’t sell or rent personal information. We share data only with
          the service providers that run Founder Prism for us, each under its own
          privacy terms:
        </p>
        <ul>
          <li>
            <strong>Vercel:</strong> hosting, request logs, operational metrics,
            and storage for the video files.
          </li>
          <li>
            <strong>Google (Google Analytics 4):</strong> website measurement.
          </li>
          <li>
            <strong>Hotjar:</strong> session recording and heatmaps.
          </li>
        </ul>
        <p>
          Links to an original TikTok or Instagram post take you to that
          platform, and its own privacy policy applies there. We may also
          disclose information if the law requires it.
        </p>

        <h2>How long we keep it</h2>
        <ul>
          <li>
            <strong>Browser storage:</strong> until you clear site data in your
            browser. The opt out cookie lasts one year. Opting out removes the
            Google Analytics and Hotjar cookies.
          </li>
          <li>
            <strong>Server logs, metrics, and low match queries:</strong> no
            longer than 30 days.
          </li>
          <li>
            <strong>Google Analytics:</strong> no longer than 14 months.
          </li>
          <li>
            <strong>Hotjar recordings:</strong> no longer than 365 days.
          </li>
          <li>
            <strong>Emails:</strong> as long as needed to answer and follow up on
            your request.
          </li>
        </ul>

        <h2>Your choices</h2>
        <ul>
          <li>
            <strong>Regional defaults:</strong> visitors in the EEA, UK,
            Switzerland, or an unknown region get cookieless Google Analytics and
            no Hotjar until they opt in.
          </li>
          <li>
            <strong>Global Privacy Control:</strong> when your browser sends a GPC
            signal, analytics and session recording stay off automatically.
          </li>
          <li>
            <strong>Change your mind anytime:</strong> use Privacy choices in the
            footer. Opting out removes analytics cookies and reloads without
            tracking.
          </li>
          <li>
            <strong>Requests:</strong> to ask what we hold about you, or to have
            something deleted, email us at the address below.
          </li>
        </ul>
        {analyticsEnabled && (
          <p>
            <button
              type="button"
              className="install-link"
              onClick={requestConsentChoice}
            >
              Manage privacy choices
            </button>
          </p>
        )}

        <h2>Founder Club</h2>
        <p>
          The optional Founder Club in the Founder Prism iPhone app uses its own
          sign in and saved video list. Its details are on the{" "}
          <a href="/club-privacy/">Founder Club privacy page</a>.
        </p>

        <h2>Children</h2>
        <p>
          Founder Prism isn’t directed at children under 13, and we don’t
          knowingly collect their personal information.
        </p>

        <h2>Changes</h2>
        <p>
          If we change this policy, we’ll update this page and its effective
          date.
        </p>

        <h2>Contact</h2>
        <p>
          Questions or privacy requests can go to{" "}
          <a href="mailto:enzo@design-prism.com">enzo@design-prism.com</a> or
          through the <a href="/contact">Contact page</a>. Design Prism LLC,
          Silicon Valley, California.
        </p>
      </main>
    </>
  );
}
