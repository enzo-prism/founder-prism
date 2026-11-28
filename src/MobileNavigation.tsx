import { useEffect, useState } from "react";
import { Bookmark, House, Info, Library, Menu, Terminal, Users, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import PrismMark from "./PrismMark";
import "./MobileNavigation.css";

const items = [
  { id: "home", label: "Home", href: "/", icon: House },
  { id: "library", label: "Library", href: "/#library", icon: Library },
  { id: "founders", label: "Founders", href: "/?view=founders#library", icon: Users },
  { id: "saved", label: "Saved", href: "/?view=saved", icon: Bookmark },
  { id: "about", label: "About", href: "/about", icon: Info },
  { id: "agents", label: "Agents", href: "/agents", icon: Terminal },
] as const;

export type LibraryDestination = "home" | "library" | "founders" | "saved";
type Props = {
  quietHero?: boolean;
  current?: (typeof items)[number]["id"];
  savedCount?: number;
  onNavigate?: (destination: LibraryDestination) => void;
};

export function MobileNavigation({ quietHero = false, current, savedCount = 0, onNavigate }: Props) {
  const [open, setOpen] = useState(false);
  const [revealed, setRevealed] = useState(() => window.scrollY > 0);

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
        <DialogTrigger className="menu-trigger" data-quiet={quietHero && !revealed} aria-label="Open navigation">
          <Menu size={20} />
        </DialogTrigger>
        <DialogContent className="mobile-drawer" showCloseButton={false} aria-describedby={undefined}>
          <div className="drawer-heading">
            <DialogTitle><PrismMark />Founder Prism</DialogTitle>
            <DialogClose className="drawer-close" aria-label="Close navigation"><X size={20} /></DialogClose>
          </div>
          <nav aria-label="Main navigation">
            {items.map(({ id, label, href, icon: Icon }) => (
              <a key={id} href={href} aria-current={current === id ? "page" : undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  setOpen(false);
                  if (onNavigate && id !== "about" && id !== "agents") {
                    event.preventDefault();
                    onNavigate(id);
                  }
                }}>
                <Icon size={19} aria-hidden="true" />{label}
                {id === "saved" && savedCount > 0 && <span>{savedCount}</span>}
              </a>
            ))}
          </nav>
        </DialogContent>
      </Dialog>
    </div>
  );
}
