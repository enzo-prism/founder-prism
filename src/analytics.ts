// Google Analytics 4 and Hotjar for founderprism.app.
//
// - Runs only on the production host, so previews and local work stay out of
//   the reports. IDs come from VITE_GA_MEASUREMENT_ID and VITE_HOTJAR_ID.
// - Google Consent Mode v2: advertising storage is always denied. Visitors in
//   Europe (by time zone) and anyone sending Global Privacy Control start with
//   analytics denied, so GA only receives cookieless pings until they accept.
//   Hotjar loads only once analytics is allowed.
// - The library changes its URL as people filter and search, so page views are
//   sent by hand: one per page or opened clip, never per keystroke. Turn off
//   "Page changes based on browser history events" in the GA4 stream's
//   enhanced measurement so they are not counted twice.

type Params = Record<string, string | number | boolean | undefined>;
type Choice = "granted" | "denied";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    hj?: ((...args: unknown[]) => void) & { q?: unknown[] };
    _hjSettings?: { hjid: number; hjsv: number };
  }
  interface Navigator {
    globalPrivacyControl?: boolean;
  }
}

const GA_ID = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined;
const HOTJAR_ID = Number(import.meta.env.VITE_HOTJAR_ID) || 0;
const HOSTS = ["founderprism.app", "www.founderprism.app"];
const CHOICE_KEY = "fp-analytics-consent";

const enabled =
  typeof window !== "undefined" &&
  import.meta.env.PROD &&
  HOSTS.includes(location.hostname) &&
  !!(GA_ID || HOTJAR_ID);

// EEA, UK and Switzerland (and their neighbours) by time zone: a privacy-first
// guess that needs no network request. Erring wide only means asking more.
function inEurope() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
    return (
      zone.startsWith("Europe/") ||
      /^(Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe)|Arctic\/Longyearbyen|Asia\/Nicosia|Asia\/Famagusta)$/.test(zone)
    );
  } catch {
    return false;
  }
}

function storedChoice(): Choice | null {
  try {
    const value = localStorage.getItem(CHOICE_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

/** Whether this visitor should be asked before analytics cookies are set. */
export function needsConsent() {
  return enabled && !navigator.globalPrivacyControl && inEurope();
}

function allowed(): boolean {
  if (navigator.globalPrivacyControl) return false;
  const choice = storedChoice();
  if (choice) return choice === "granted";
  return !inEurope();
}

const listeners = new Set<() => void>();
/** The banner listens so a "Privacy choices" link can reopen it. */
export function onConsentRequest(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function requestConsentChoice() {
  listeners.forEach((listener) => listener());
}
export function hasConsentChoice() {
  return storedChoice() !== null;
}
export const analyticsEnabled = enabled;

// gtag.js reads each call's arguments object, as in Google's snippet.
function gtag(..._args: unknown[]) {
  window.dataLayer = window.dataLayer ?? [];
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(arguments);
}

function loadScript(src: string) {
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

// Analytics waits for the page to settle so it never competes with the first
// screen; queued calls run once the scripts arrive.
function whenIdle(task: () => void) {
  const run = () =>
    "requestIdleCallback" in window
      ? requestIdleCallback(task, { timeout: 3000 })
      : setTimeout(task, 1200);
  if (document.readyState === "complete") run();
  else addEventListener("load", run, { once: true });
}

let hotjarLoaded = false;
function loadHotjar() {
  if (!HOTJAR_ID || hotjarLoaded) return;
  hotjarLoaded = true;
  // Hotjar's queue, as in its snippet: calls made before the script loads.
  window.hj =
    window.hj ??
    function (..._args: unknown[]) {
      // eslint-disable-next-line prefer-rest-params
      (window.hj!.q = window.hj!.q ?? []).push(arguments);
    };
  window._hjSettings = { hjid: HOTJAR_ID, hjsv: 6 };
  whenIdle(() => loadScript(`https://static.hotjar.com/c/hotjar-${HOTJAR_ID}.js?sv=6`));
}

let pageKey = "";
function pageView(force = false) {
  // A page is its path plus the open clip; search and filters are events.
  const params = new URLSearchParams(location.search);
  const clip = params.get("clip");
  const key = location.pathname + (clip ? "?clip=" + clip : "");
  if (!force && key === pageKey) return;
  const first = !pageKey;
  pageKey = key;
  if (!GA_ID) return;
  const url = new URL(location.href);
  url.hash = "";
  url.searchParams.delete("t");
  window.gtag?.("event", "page_view", {
    page_location: url.href,
    page_title: document.title,
    page_referrer: first ? document.referrer : undefined,
  });
}

/** Starts analytics once, from the app entry. */
export function initAnalytics() {
  if (!enabled) return;
  const granted = allowed();
  window.gtag = gtag;
  if (GA_ID) {
    gtag("consent", "default", {
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: granted ? "granted" : "denied",
      functionality_storage: "granted",
      security_storage: "granted",
      wait_for_update: 500,
    });
    gtag("set", "ads_data_redaction", true);
    gtag("set", "url_passthrough", false);
    gtag("js", new Date());
    gtag("config", GA_ID, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      ...(new URLSearchParams(location.search).has("analytics_debug")
        ? { debug_mode: true }
        : {}),
    });
    whenIdle(() => loadScript(`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`));
  }
  if (granted) loadHotjar();
  pageView(true);
  // The library announces every URL change with popstate.
  addEventListener("popstate", () => pageView());
  // Downloads gtag cannot see: links without a file extension (videos come
  // from Google Drive) and JSON data files.
  document.addEventListener(
    "click",
    (event) => {
      const link = (event.target as Element | null)?.closest?.("a[download]");
      if (!(link instanceof HTMLAnchorElement)) return;
      const name = link.dataset.file ?? new URL(link.href).pathname.split("/").pop() ?? "";
      const extension = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
      if (/^(pdf|xlsx?|docx?|txt|rtf|csv|exe|key|pps|ppt|pptx|7z|pkg|rar|gz|zip|avi|mov|mp4|mpe?g|wmv|midi?|mp3|wav|wma)$/.test(extension) && !link.dataset.file)
        return;
      track("file_download", {
        file_name: name,
        file_extension: extension,
        link_url: link.href,
        link_text: (link.getAttribute("aria-label") ?? link.textContent ?? "").trim().slice(0, 100),
      });
    },
    { capture: true },
  );
}

/** Records the visitor's answer to the consent banner. */
export function setConsent(choice: Choice) {
  try {
    localStorage.setItem(CHOICE_KEY, choice);
  } catch {
    /* private mode: the choice lasts for this page */
  }
  if (!enabled) return;
  window.gtag?.("consent", "update", { analytics_storage: choice });
  if (choice === "granted") loadHotjar();
}

/** Sends one event to GA4 and tags the Hotjar session with its name. */
export function track(name: string, params: Params = {}) {
  if (!enabled) return;
  const clean: Params = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    clean[key] = typeof value === "string" ? value.slice(0, 100) : value;
  }
  window.gtag?.("event", name, clean);
  if (hotjarLoaded) window.hj?.("event", name);
}
