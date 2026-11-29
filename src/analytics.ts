type Params = Record<string, string | number | boolean | undefined>;
type Choice = "granted" | "denied";
type Mode = "off" | "cookieless" | "full";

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
  !navigator.globalPrivacyControl &&
  !!(GA_ID || HOTJAR_ID);

function storedChoice(): Choice | null {
  try {
    if (document.cookie.split("; ").includes("fp-analytics-off=1")) return "denied";
    const value = localStorage.getItem(CHOICE_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    // Keep tracking off if the browser blocks access to saved preferences.
    return "denied";
  }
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

let active = false;
let fullMeasurement = false;
let regionalDefault: Mode | undefined;
let choice = storedChoice();
function safeRecordingUrl() {
  // Hotjar reads the initial URL itself. Keep free-text searches and unknown
  // parameters out of recordings while allowing public clips and campaigns.
  return [...new URLSearchParams(location.search)].every(([key, value]) => {
    if (key === "hjVerifyInstall") return value === String(HOTJAR_ID);
    if (key === "hjVerifyUUID") return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
    if (key === "view") return value === "all" || value === "founders";
    if (key === "category") return value === "popular";
    if (key === "clip") return /^(tt|ig)-[0-9-]+$/.test(value);
    if (key === "t") return /^\d+(\.\d+)?$/.test(value);
    return /^(utm_(source|medium|campaign|term|content|id)|analytics_debug)$/.test(key);
  });
}

function loadHotjar() {
  if (!HOTJAR_ID || !safeRecordingUrl()) return;
  // Hotjar's queue, as in its snippet: calls made before the script loads.
  window.hj =
    window.hj ??
    function (..._args: unknown[]) {
      // eslint-disable-next-line prefer-rest-params
      (window.hj!.q = window.hj!.q ?? []).push(arguments);
    };
  window._hjSettings = { hjid: HOTJAR_ID, hjsv: 6 };
  whenIdle(() => {
    if (active && safeRecordingUrl()) {
      loadScript(`https://static.hotjar.com/c/hotjar-${HOTJAR_ID}.js?sv=6`);
    }
  });
}

let pageKey = "";
function pageView() {
  if (!active) return;
  const clip = new URLSearchParams(location.search).get("clip") ?? "";
  const key = location.pathname + (/^(tt|ig)-[0-9-]+$/.test(clip) ? "?clip=" + clip : "");
  if (key === pageKey) return;
  const referrer = pageKey ? location.origin + pageKey : document.referrer.split(/[?#]/)[0];
  pageKey = key;
  window.hj?.("stateChange", key);
  if (!GA_ID) return;
  gtag("set", { page_location: location.origin + key, page_referrer: referrer });
  gtag("event", "page_view", { page_title: document.title });
}

function start(full: boolean) {
  if (!enabled) return;
  if (active) {
    if (full && !fullMeasurement) {
      fullMeasurement = true;
      window.gtag?.("consent", "update", { analytics_storage: "granted" });
      loadHotjar();
      if (pageKey) window.hj?.("stateChange", pageKey);
    }
    return;
  }
  fullMeasurement = full;
  active = true;
  if (GA_ID) {
    window.gtag = gtag;
    gtag("consent", "default", {
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: full ? "granted" : "denied",
      functionality_storage: "granted",
      security_storage: "granted",
    });
    gtag("set", "ads_data_redaction", true);
    gtag("set", "url_passthrough", false);
    const query = new URLSearchParams(location.search);
    for (const field of ["source", "medium", "campaign", "term", "content", "id"]) {
      const value = query.get("utm_" + field);
      if (value) gtag("set", "campaign_" + (field === "campaign" ? "name" : field), value.slice(0, 100));
    }
    // Disable the Google tag's automatic initial hit as well as the stream default.
    gtag("set", "send_page_view", false);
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
  if (full) loadHotjar();
  pageView();
}

function applyChoice() {
  if (!regionalDefault) return;
  const off = regionalDefault === "off" || choice === "denied";
  const full = choice === "granted" || regionalDefault === "full";
  if (active && (off || (fullMeasurement && !full))) stop();
  else if (!off) start(full);
}

async function loadRegionalDefault() {
  try {
    const response = await fetch("/api/analytics-default", {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    const mode = response.ok ? (await response.json()).mode : null;
    regionalDefault = mode === "off" || mode === "full" ? mode : "cookieless";
  } catch {
    regionalDefault = "cookieless";
  }
  applyChoice();
}

export function initAnalytics() {
  if (!enabled) return;
  void loadRegionalDefault();
  addEventListener("storage", (event) => {
    if (event.key !== CHOICE_KEY && event.key !== null) return;
    choice = storedChoice();
    applyChoice();
  });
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

function stop() {
  active = false;
  window.gtag?.("consent", "update", { analytics_storage: "denied" });
  // Unload the active recorder and expire the identifiers this site set.
  for (const cookie of document.cookie.split(";")) {
    const name = cookie.split("=")[0].trim();
    if (!/^(_ga($|_)|_hj)/.test(name)) continue;
    for (const domain of ["", "; Domain=" + location.hostname, "; Domain=founderprism.app"]) {
      document.cookie = name + "=; Max-Age=0; Path=/" + domain;
    }
  }
  location.reload();
}

/** Records the visitor's answer to the consent banner. */
export function setConsent(next: Choice) {
  choice = next;
  try {
    localStorage.setItem(CHOICE_KEY, choice);
    if (document.cookie.split("; ").includes("fp-analytics-off=1")) {
      document.cookie = "fp-analytics-off=; Max-Age=0; Path=/; SameSite=Lax; Secure";
    }
  } catch {
    // An opt-out must survive the reload that unloads an active recording,
    // including when local storage is full.
    if (choice === "denied") {
      document.cookie = "fp-analytics-off=1; Max-Age=31536000; Path=/; SameSite=Lax; Secure";
    }
  }
  applyChoice();
}

/** Sends one event to GA4 and tags the Hotjar session with its name. */
export function track(name: string, params: Params = {}) {
  if (!active) return;
  const clean: Params = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    clean[key] = typeof value === "string" ? value.slice(0, 100) : value;
  }
  window.gtag?.("event", name, clean);
  window.hj?.("event", name);
}
