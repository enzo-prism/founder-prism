import { useEffect, useState, type CSSProperties } from "react";
import { Ellipsis, House, Info, Library, Plug, Scale, Search, Terminal, Users, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import PrismMark from "./PrismMark";
import "./MobileNavigation.css";

const items = [
  { id: "home", label: "Home", href: "/", icon: House },
  { id: "library", label: "Library", href: "/library", icon: Library },
  { id: "founders", label: "Founders", href: "/founders", icon: Users },
  { id: "decisions", label: "Decisions", href: "/decisions", icon: Scale },
  { id: "about", label: "About", href: "/about", icon: Info },
  { id: "agents", label: "Agents", href: "/agents", icon: Terminal },
  { id: "mcp", label: "MCP", href: "/mcp", icon: Plug },
] as const;

// The tab bar keeps the main places one tap away; More holds the rest.
const tabs = [
  { id: "home", label: "Home", href: "/", icon: House },
  { id: "library", label: "Library", href: "/library", icon: Library },
  { id: "search", label: "Search", href: "/library#search", icon: Search },
  { id: "mcp", label: "MCP", href: "/mcp", icon: Plug },
] as const;

export type LibraryDestination = "home" | "library" | "search";
type Props = {
  quietHero?: boolean;
  current?: (typeof items)[number]["id"] | "search";
  onNavigate?: (destination: LibraryDestination) => void;
};

export function MobileNavigation({ quietHero = false, current, onNavigate }: Props) {
  const [open, setOpen] = useState(false);
  const [revealed, setRevealed] = useState(() => window.scrollY > 0);
  const [tucked, setTucked] = useState(false);
  const [scrolled, setScrolled] = useState(() => window.scrollY > 4);

  // The bar steps aside while reading down the page and returns on the way
  // back up. With reduced motion it simply stays put.
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let last = window.scrollY;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = Math.max(0, window.scrollY);
      setScrolled(y > 4);
      if (still.matches || y < 120) setTucked(false);
      else if (y > last + 6) setTucked(true);
      else if (y < last - 6) setTucked(false);
      if (Math.abs(y - last) > 6) last = y;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    if (!quietHero || revealed) return;
    const reveal = () => setRevealed(true);
    const onScroll = () => { if (window.scrollY > 0) reveal(); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Tab") reveal(); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("click", reveal, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("click", reveal, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [quietHero, revealed]);

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 671px)");
    const close = () => setOpen(false);
    desktop.addEventListener("change", close);
    window.addEventListener("popstate", close);
    window.addEventListener("pagehide", close);
    return () => {
      desktop.removeEventListener("change", close);
      window.removeEventListener("popstate", close);
      window.removeEventListener("pagehide", close);
    };
  }, [open]);

  return (
    <div className={"mobile-navigation" + (quietHero ? " over-hero" : "")}>
      <Dialog open={open} onOpenChange={setOpen}>
        <div
          className="mobile-bar"
          data-quiet={quietHero && !revealed}
          data-tucked={tucked && !open}
          data-scrolled={scrolled}
        >
          <a
            className="mobile-brand"
            href="/"
            onClick={(event) => {
              if (!onNavigate || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onNavigate("home");
            }}
          >
            <PrismMark />
            Founder Prism
          </a>
        </div>
        <nav className="tab-bar" aria-label="Tabs">
          {tabs.map(({ id, label, href, icon: Icon }) => (
            <a
              key={id}
              href={href}
              aria-current={current === id ? "page" : undefined}
              onClick={(event) => {
                if (!onNavigate || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                if (id === "mcp") return;
                event.preventDefault();
                onNavigate(id);
              }}
            >
              <Icon size={21} aria-hidden="true" />
              <span>{label}</span>
            </a>
          ))}
          <DialogTrigger className="tab-more" aria-label="More pages" aria-current={current && !tabs.some((t) => t.id === current) ? "page" : undefined}>
            <Ellipsis size={21} aria-hidden="true" />
            <span>More</span>
          </DialogTrigger>
        </nav>
        <DialogContent className="mobile-drawer top-0 left-0 translate-x-0 translate-y-0" showCloseButton={false} aria-describedby={undefined}>
          <div className="drawer-heading">
            <DialogTitle><PrismMark />Founder Prism</DialogTitle>
            <DialogClose className="drawer-close" aria-label="Close navigation"><X size={20} /></DialogClose>
          </div>
          <nav aria-label="Main navigation">
            {items.map(({ id, label, href, icon: Icon }, index) => (
              <a key={id} href={href} aria-current={current === id ? "page" : undefined}
                style={{ "--i": index } as CSSProperties}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  setOpen(false);
                  if (onNavigate && (id === "library" || id === "home")) {
                    event.preventDefault();
                    onNavigate(id);
                  }
                }}>
                <Icon size={19} aria-hidden="true" />{label}
              </a>
            ))}
          </nav>
        </DialogContent>
      </Dialog>
    </div>
  );
}
