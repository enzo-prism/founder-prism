import { useEffect, useState } from "react";

// Reserve at most one small MP4 at a time. Charge the entire rendition against
// the visit's budget because Safari decides how many bytes metadata preload reads.
export function useSafariStandby(browsing: boolean) {
  const [clip, setClip] = useState<string | null>(null);
  useEffect(() => {
    if (!browsing || !/iPhone.*Version\/.*Safari\//.test(navigator.userAgent)) return;
    const network = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (network?.saveData || ["slow-2g", "2g", "3g"].includes(network?.effectiveType ?? "")) return;

    let remaining = 2 * 1024 * 1024;
    let current: string | null = null;
    let timer: ReturnType<typeof setTimeout>;
    function choose() {
      const card = document.hidden ? null : document.elementFromPoint(innerWidth / 2, innerHeight / 2)
        ?.closest<HTMLElement>("[data-prime-clip]");
      const id = card?.dataset.primeClip ?? null;
      if (id === current) return;
      const bytes = Number(card?.dataset.primeBytes);
      current = id && bytes > 0 && bytes <= remaining ? id : null;
      if (current) remaining -= bytes;
      setClip(current);
    }
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(choose, 650);
    }
    function onHistory(event: PopStateEvent) {
      if (!event.isTrusted) return;
      current = null;
      setClip(null);
      schedule();
    }
    schedule();
    window.addEventListener("popstate", onHistory);
    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    document.addEventListener("visibilitychange", schedule);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", onHistory);
      document.removeEventListener("scroll", schedule, true);
      document.removeEventListener("visibilitychange", schedule);
      setClip(null);
    };
  }, [browsing]);
  return clip;
}
