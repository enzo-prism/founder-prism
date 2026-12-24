import type { MouseEvent } from "react";
import { Plug } from "lucide-react";
import PrismMark from "./PrismMark";
import "./SiteChrome.css";

const LINKS = [
  { id: "library", label: "Library", href: "/library" },
  { id: "founders", label: "Founders", href: "/founders" },
  { id: "decisions", label: "Decisions", href: "/decisions" },
  { id: "mcp", label: "MCP", href: "/mcp" },
] as const;

export type SitePlace = (typeof LINKS)[number]["id"];

// The same bar on every page. Over the homepage film it starts clear.
export function SiteHeader({
  current,
  clear,
  onLibrary,
}: {
  current?: SitePlace;
  clear?: boolean;
  /** The library resets in place instead of reloading. */
  onLibrary?: () => void;
}) {
  return (
    <header className="site-header" data-clear={clear || undefined}>
      <div className="topbar">
        <a className="brand" href="/">
          <PrismMark /> Founder Prism<span className="brand-dot">.</span>
        </a>
        <nav aria-label="Main navigation">
          {LINKS.map(({ id, label, href }) => (
            <a
              key={id}
              href={href}
              aria-current={current === id ? "page" : undefined}
              onClick={(event: MouseEvent) => {
                if (id !== "library" || !onLibrary || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onLibrary();
              }}
            >
              {label}
            </a>
          ))}
          <a className="header-connect" href="/mcp#connect">
            <Plug size={14} aria-hidden="true" /> Connect your agent
          </a>
        </nav>
      </div>
    </header>
  );
}
