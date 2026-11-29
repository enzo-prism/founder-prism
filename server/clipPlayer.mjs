// The MCP App view for show_clip: the clip's video, starting at the cited
// second, with WebVTT captions, clickable transcript, per-cue quote copy, and
// host follow-up actions. Hosts that render MCP Apps (Claude, ChatGPT, VS Code,
// Goose and others) load this HTML in a sandboxed iframe and send the tool
// result over postMessage (JSON-RPC, MCP Apps spec 2026-01-26).

export const CLIP_PLAYER_URI = "ui://founder-prism/clip-player.html";
export const APP_MIME_TYPE = "text/html;profile=mcp-app";

export const clipPlayerHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Founder Prism clip</title>
<style>
  :root {
    color-scheme: light dark;
    --bg: var(--color-background-primary, light-dark(#fff, #111));
    --panel: var(--color-background-secondary, light-dark(#f5f5f5, #1a1a1a));
    --text: var(--color-text-primary, light-dark(#161616, #f2f2f2));
    --muted: var(--color-text-secondary, light-dark(#666, #a3a3a3));
    --line: var(--color-border-secondary, light-dark(#e5e5e5, #2a2a2a));
    --accent: light-dark(#5b4bc4, #b3a6ff);
    font-family: var(--font-sans, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif);
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: transparent; color: var(--text); }
  body { padding: 2px; font-size: 14px; line-height: 1.45; }
  .clip { display: grid; grid-template-columns: minmax(0, 260px) minmax(0, 1fr); gap: 16px; align-items: start; }
  @media (max-width: 560px) { .clip { grid-template-columns: minmax(0, 1fr); } }
  .player { position: relative; border-radius: 12px; overflow: hidden; background: #000; }
  video { display: block; width: 100%; max-height: 460px; background: #000; }
  h1 { margin: 0 0 4px; font-size: 17px; line-height: 1.3; font-weight: 650; }
  .meta { margin: 0 0 10px; color: var(--muted); font-size: 13px; }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 10px; }
  button.link { border: 1px solid var(--line); background: var(--panel); color: var(--text); border-radius: 999px; padding: 5px 11px; font: inherit; font-size: 12.5px; cursor: pointer; }
  button.link:hover { border-color: var(--accent); }
  .cues { max-height: 330px; overflow-y: auto; border-top: 1px solid var(--line); padding-top: 4px; }
  .cue-wrap { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 4px; border-radius: 8px; }
  .cue-wrap:hover { background: var(--panel); }
  .cue-wrap[aria-current="true"] { background: var(--panel); box-shadow: inset 2px 0 0 var(--accent); }
  .cue { display: grid; grid-template-columns: 42px minmax(0, 1fr); gap: 8px; width: 100%; padding: 6px 4px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .cue time { color: var(--muted); font: 12px/1.9 ui-monospace, SFMono-Regular, Menlo, monospace; }
  .cue b { display: block; font-size: 12px; color: var(--muted); font-weight: 600; }
  .copy-cue { opacity: 0.45; border: 0; background: none; color: var(--muted); font: 500 11px/1 var(--font-sans, sans-serif); padding: 7px 7px; border-radius: 6px; cursor: pointer; }
  .cue-wrap:hover .copy-cue, .copy-cue:focus-visible, .copy-cue[data-done] { opacity: 1; color: var(--accent); }
  .note { color: var(--muted); font-size: 12px; margin: 8px 0 0; }
  .status { color: var(--muted); padding: 12px 2px; }
</style>
</head>
<body>
<div id="app"><p class="status">Loading the clip…</p></div>
<script>
(() => {
  const app = document.getElementById("app");
  let nextId = 0;
  const pending = new Map();
  const send = (message) => window.parent.postMessage(message, "*");
  const request = (method, params) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      send({ jsonrpc: "2.0", id, method, params });
    });
  const notify = (method, params) => send({ jsonrpc: "2.0", method, params });
  const niceDate = (d) => {
    const date = new Date(d + "T12:00:00Z");
    return isNaN(date) ? d : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  };
  const clock = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  const el = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props);
    for (const child of [].concat(children)) if (child != null) node.append(child);
    return node;
  };
  const open = (url) => request("ui/open-link", { url }).catch(() => window.open(url, "_blank", "noopener"));
  const askHost = (text, fallbackUrl) =>
    request("ui/message", { role: "user", content: { type: "text", text } }).catch(() => fallbackUrl && open(fallbackUrl));

  function theme(context) {
    if (!context) return;
    if (context.theme) document.documentElement.style.colorScheme = context.theme;
    const vars = context.styles && context.styles.variables;
    if (vars) for (const [key, value] of Object.entries(vars)) if (value) document.documentElement.style.setProperty(key, value);
  }

  function render(clip) {
    if (!clip || !clip.video) {
      app.replaceChildren(el("p", { className: "status", textContent: "This clip could not be shown." }));
      return;
    }
    const video = el("video", { controls: true, playsInline: true, preload: "metadata", src: clip.video, crossOrigin: "anonymous" });
    if (clip.poster) video.poster = clip.poster;
    if (clip.captions) {
      const track = el("track", { kind: "captions", src: clip.captions, srclang: "en", label: "English" });
      video.append(track);
    }
    let seekTo = clip.at;
    video.addEventListener("loadedmetadata", () => { if (seekTo > 0) video.currentTime = seekTo; });
    if (clip.fallbackVideo && clip.video !== clip.fallbackVideo) {
      video.addEventListener("error", () => {
        seekTo = video.currentTime || clip.at;
        const resume = !video.paused;
        video.src = clip.fallbackVideo;
        if (resume) video.play().catch(() => {});
      }, { once: true });
    }
    const baseClipUrl = clip.url || "";
    const rows = (clip.cues || []).map((cue) => {
      const seekBtn = el("button", { className: "cue", type: "button" }, [
        el("time", { textContent: clock(cue.t) }),
        el("span", {}, [cue.label ? el("b", { textContent: cue.label }) : null, cue.text]),
      ]);
      seekBtn.addEventListener("click", () => { video.currentTime = cue.t; video.play().catch(() => {}); });
      const copyBtn = el("button", { className: "copy-cue", type: "button", title: "Copy quote and link", textContent: "Copy" });
      copyBtn.addEventListener("click", () => {
        const link = baseClipUrl + (Math.floor(cue.t) > 0 ? "&t=" + Math.floor(cue.t) : "");
        const by = cue.label || clip.people || "Founder Prism";
        const quote = '"' + cue.text + '" — ' + by + " (" + clock(cue.t) + ") " + link;
        navigator.clipboard?.writeText(quote).then(() => {
          copyBtn.textContent = "Copied";
          copyBtn.dataset.done = "1";
          setTimeout(() => { copyBtn.textContent = "Copy"; delete copyBtn.dataset.done; }, 1600);
        }).catch(() => {});
      });
      return el("div", { className: "cue-wrap" }, [seekBtn, copyBtn]);
    });
    let active = -1;
    const mark = (time) => {
      let index = -1;
      (clip.cues || []).forEach((cue, i) => { if (cue.t <= time + 0.25) index = i; });
      if (index === active) return;
      if (rows[active]) rows[active].removeAttribute("aria-current");
      active = index;
      if (rows[active]) {
        rows[active].setAttribute("aria-current", "true");
        rows[active].scrollIntoView({ block: "nearest" });
      }
    };
    video.addEventListener("timeupdate", () => mark(video.currentTime));
    const watch = el("button", { className: "link", type: "button", textContent: "Open on Founder Prism ↗" });
    watch.addEventListener("click", () => open(clip.watchAt || clip.url));
    const actions = [watch];
    if (clip.primaryFounder) {
      const more = el("button", { className: "link", type: "button", textContent: "More from " + clip.primaryFounder });
      const founderUrl = clip.founderSlug ? new URL("/founders/" + clip.founderSlug, clip.url).href : clip.url;
      more.addEventListener("click", () =>
        askHost("Use Founder Prism get_founder for " + clip.primaryFounder + " and show me their best lessons.", founderUrl),
      );
      actions.push(more);
    }
    if (clip.markdown) {
      const md = el("button", { className: "link", type: "button", textContent: "Markdown ↗" });
      md.addEventListener("click", () => open(clip.markdown));
      actions.push(md);
    }
    if (clip.source) {
      const original = el("button", { className: "link", type: "button", textContent: "Original post ↗" });
      original.addEventListener("click", () => open(clip.source));
      actions.push(original);
    }
    app.replaceChildren(
      el("div", { className: "clip" }, [
        el("div", { className: "player" }, video),
        el("div", {}, [
          el("h1", { textContent: clip.title }),
          el("p", { className: "meta", textContent: [clip.people, niceDate(clip.date), clip.length, clip.at > 0 ? "from " + clock(clip.at) : ""].filter(Boolean).join(" · ") }),
          el("div", { className: "actions" }, actions),
          rows.length ? el("div", { className: "cues" }, rows) : el("p", { className: "note", textContent: "No spoken words in this clip." }),
          clip.credit ? el("p", { className: "note", textContent: clip.credit }) : null,
        ]),
      ]),
    );
    mark(clip.at || 0);
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const message = event.data;
    if (!message || message.jsonrpc !== "2.0") return;
    if (message.id != null && !message.method) {
      const waiter = pending.get(message.id);
      if (!waiter) return;
      pending.delete(message.id);
      message.error ? waiter.reject(message.error) : waiter.resolve(message.result);
      return;
    }
    if (message.method === "ui/notifications/tool-result") render(message.params && message.params.structuredContent);
    else if (message.method === "ui/notifications/host-context-changed") theme(message.params);
    else if (message.id != null) send({ jsonrpc: "2.0", id: message.id, result: {} });
  });

  request("ui/initialize", {
    protocolVersion: "2026-01-26",
    appInfo: { name: "Founder Prism clip player", version: "1.1.0" },
    appCapabilities: { availableDisplayModes: ["inline"] },
  })
    .then((result) => {
      theme(result && result.hostContext);
      notify("ui/notifications/initialized", {});
    })
    .catch(() => notify("ui/notifications/initialized", {}));

  let lastHeight = 0;
  new ResizeObserver(() => {
    const height = Math.ceil(document.documentElement.getBoundingClientRect().height);
    if (height === lastHeight) return;
    lastHeight = height;
    notify("ui/notifications/size-changed", { height });
  }).observe(document.body);
})();
</script>
</body>
</html>`;
