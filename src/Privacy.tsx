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
          Founder Prism is free and works without an account, sign-in, email
          address, or API key — on both the web library and the public MCP
          server.
        </p>

        <h2>Local browser storage</h2>
        <p>
          Your Keep watching progress, bookmarked transcript moments, and
          preferred MCP client choice are stored strictly in your own browser’s{" "}
          <code>localStorage</code>. None of those study notes are uploaded to a
          server or shared across devices. Clearing site data in your browser
          erases them immediately.
        </p>

        <h2>Analytics &amp; Global Privacy Control</h2>
        <p>
          Production traffic on <code>founderprism.app</code> uses privacy-first
          analytics to understand which clips, searches, and MCP setup guides
          are most useful:
        </p>
        <ul>
          <li>
            <strong>Regional defaults:</strong> Visitors in the EEA, UK,
            Switzerland, or unknown regions receive cookieless Google Analytics
            4 until they explicitly opt in.
          </li>
          <li>
            <strong>Global Privacy Control (GPC):</strong> When your browser
            sends a GPC signal, analytics and session recording stay off
            automatically.
          </li>
          <li>
            <strong>No ad tracking or keystroke capture:</strong> Advertising
            storage is always denied, free-text search inputs suppress keystroke
            recording, and landings with search query strings skip session
            recording.
          </li>
          <li>
            <strong>Revocable anytime:</strong> Opting out expires analytics
            cookies and reloads without tracking.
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

        <h2>Public MCP server &amp; API requests</h2>
        <p>
          The MCP endpoint at <code>https://founderprism.app/mcp</code> and the
          public search endpoint are read-only and unauthenticated. To monitor
          reliability and identify topics where the archive has gaps, the server
          records low-cardinality operational metrics (tool name, normalized
          client family, match quality tier, and latency) and anonymized
          low-coverage query logs without user identifiers.
        </p>

        <h2>Contact</h2>
        <p>
          Questions or privacy requests can be sent directly to{" "}
          <a href="mailto:enzo@design-prism.com">enzo@design-prism.com</a> or
          via the <a href="/contact">Contact page</a>.
        </p>
      </main>
    </>
  );
}
