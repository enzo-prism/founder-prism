import { ArrowUpRight } from "lucide-react";
import PrismMark from "./PrismMark";
import { analyticsEnabled, requestConsentChoice } from "./analytics";
import "./SiteChrome.css";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <span className="footer-brand">
        <PrismMark />
        Founder Prism
      </span>
      <div>
        <a href="/library">Library</a>
        <a href="/founders">Founders</a>
        <a href="/decisions">Decisions</a>
        <a href="/mcp">MCP</a>
        <a href="/agents">Agents</a>
        <a href="/about">About</a>
        <a href="/contact">Contact</a>
        <a href="/privacy">Privacy</a>
        <a href="https://www.instagram.com/the_design_prism/">
          Instagram <ArrowUpRight />
        </a>
        <a href="https://www.tiktok.com/@the_design_prism">
          TikTok <ArrowUpRight />
        </a>
        <a href="https://github.com/enzo-prism/founder-prism">
          GitHub <ArrowUpRight />
        </a>
        {analyticsEnabled && (
          <button type="button" className="footer-privacy" onClick={requestConsentChoice}>
            Privacy choices
          </button>
        )}
      </div>
    </footer>
  );
}
