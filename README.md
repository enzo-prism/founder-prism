# Founder Prism

[Open the library](https://founderprism.app) · [Agent setup](https://founderprism.app/agents) · [Public MCP endpoint](https://founderprism.app/mcp)

A free, searchable video library of firsthand founder advice — created by [Prism](https://design-prism.com) for founders and the AI agents working alongside them. The [About page](https://founderprism.app/about) tells the story of the archive.

Founder Prism is a searchable video library from [@the_design_prism on Instagram](https://www.instagram.com/the_design_prism/) and [TikTok](https://www.tiktok.com/@the_design_prism). Browse by person, search spoken words, watch and download every source version, jump to a timestamp, or download a transcript.

## The archive

The November 27, 2026 snapshot contains 1,364 clip entries and 1,835 source videos. It covers 1,140 TikTok videos, including three recovered historical masters, 687 Instagram Reels, and eight video slides in two Instagram carousels. An Instagram version was paired with a TikTok entry in 471 cases using visual similarity, similar runtime, and aligned audio. Ambiguous matches remain separate. The directory contains founders and other credited guests.

1,359 entries have timed speech transcripts. Two recordings have no intelligible words in the source assessment. Three carousel videos have no audio track. Each entry has a downloadable text record, including these five. The app preserves existing archive review labels, distinguishes automated transcripts from previously reviewed records, and flags uncertain voice mapping. An on-screen credit may identify a participant without establishing who spoke a particular sentence.

The attribution review examined all 126 previously unnamed entries. Reviewed entries include an evidence note and source links in the public catalog, transcript exports and MCP results.

Each public catalog record includes its sources, credits, dates, transcript cues, file sizes, SHA-256 checksums, and download links. The snapshot is versioned. Updating it is a deliberate publication step.

## Founder directory

[/founders](https://founderprism.app/founders) lists everyone credited in the catalog, grouped by whether a founding relationship has a source. Each person’s count includes each credited clip once, including shared interviews and paired cross-platform posts. Company names link to founding evidence. Personal wealth estimates are in USD and link to the dated Forbes profile. Missing values mean no verified estimate is included. The directory is generated from the catalog, founding credits, and [wealth estimates](public/data/net-worth.json) at build time. MCP exposes the same records through `list_founders` and the `founderDirectory` URL in `get_library`.

## Homepage and mobile playback

The homepage is one scrolling film about giving an AI agent founder advice. A fixed WebGL canvas plays behind the page, and the same cortex points become every scene: the brain, a warp tunnel of founders, five founders' faces that say a line each, white light split by a prism, a ring of AI apps fed from one server address, and a group of founders at the end. In between come an example answer with and without Founder Prism, a question box that makes real `find_advice` calls to `/mcp`, the setup picker, four prompts to copy, and the way into the library.

- [src/home/film.ts](src/home/film.ts) decides what the points show at each scroll position (`direct`) and runs the one animation loop (`useFilm`).
- [src/home/Home.tsx](src/home/Home.tsx) holds the sections and moves their words. [src/home/content.ts](src/home/content.ts) holds the copy. Its quotes come from `quotes.json`, and its counts are taken from the catalog at build time.
- [src/cortex/pictures.ts](src/cortex/pictures.ts) turns the painted portraits into pictures the points can draw. When the question box gets an answer, the founder who gave it is drawn beside it.
- [src/home/useSpoken.ts](src/home/useSpoken.ts) plays a quote's sound from the clip's own video, between the quote's `at` and `end`, only after a tap.
- The brain on the first screen can be dragged round. The points react to the pointer, to touch, and to a phone's tilt on browsers that share it without asking. A click or tap sends a wave through them.
- With reduced motion, the scenes unpin into a normal page with one still brain. Without WebGL2, the painted portraits take the place of the drawn ones.

The clip library lives at `/library`. Older addresses (`/#library`, `/?q=`, `/?founder=`, `/?topic=`, `/?category=`, `/?view=`) still open it. A clip's permanent address stays `/?clip=<id>`.

Hover effects read the pointer through one delegated listener in [src/pointer.ts](src/pointer.ts), which sets `--mx`, `--my`, `--tx` and `--ty` on any `data-glow` element. [src/polish.css](src/polish.css) uses them for card tilt and torchlight, spectral button borders and arrow nudges. They run only on fine pointers. On phones, the top bar hides while you scroll down and returns when you scroll up. The featured clip responds to horizontal swipes. On touch screens, the founder filter opens the system picker, such as the iOS wheel, instead of the searchable directory, so the keyboard does not appear.

The excerpts live in [public/data/quotes.json](public/data/quotes.json). Each record carries the founder, clip ID, verbatim text, and a direct playback link in `url`. The `at` and `end` values are word-aligned playback times in seconds for the default video version. `cueAt` identifies the original transcript cue, which can begin earlier or have a slightly different boundary. The selections were screened across all 1,364 clips, matched against words transcribed from the archived audio, and timed with a second acoustic alignment. The build validates clip bounds, links, founder credits, and contiguous transcript wording, including excerpts that span cues. Agents can discover this collection through the `featuredQuotes` field of `get_library`.

The library opens as horizontal shelves, like a streaming app. Handpicked comes first, then Keep watching (with saved resume timestamps and progress bars), Saved moments (bookmarked transcript lines with one-click Markdown export), the Top 10 most watched, 13 topic shelves, a row of founders, a shelf of clips under 45 seconds and Recently added. The topics follow a founder's path: Starting, Product, Growth, Hiring, Leadership, Fundraising, Strategy, Resilience, Mindset, AI, Wealth, Life and Stories. Each topic shelf leads with the strongest lessons and avoids repeating a founder in adjacent cards. A clip leads only one shelf. See all, or a topic chip, opens the topic as a grid, which still combines with search, the founder filter and Popular. Shelves load first from a compact build-time `/data/home-shelves.json` (~120 KB gzipped) while the full `/data/library.json` loads in idle time or on first search/filter. Keep watching and Saved moments are stored only in this browser. The library accepts plain-language questions. Matching passages link to the exact moment, can be saved to the same local shelf as player bookmarks, and can be copied with citations. Results respect active filters. Weak coverage and temporary search outages appear separately.

[public/data/topics.json](public/data/topics.json) holds the topic data. Every transcript was read and given up to three topics, most relevant first (`t`). Each clip also has a score from 0 to 3 for how useful it is to a founder (`s`). Score 0 marks promos, film scenes and other non-lessons, which stay searchable but stay off shelves. Each clip also has a short headline that states the lesson (`h`). Home shelves show a brief editorial topic for handpicked clips and up to two archive topics for other clips. The web and iPhone home feeds receive the same topic label and per-person company credits in their existing library requests. Search results and the player retain the lesson titles. Search matches both the headline and the original caption.

Everyone is a finite editorial collection. Its [ordered picks](public/data/everyone.json) each feature a different founder explaining a concrete decision, practice, or tradeoff. Review the transcript and attribution before adding a pick. Headlines describe the lesson in editorial language. Search, founder filters, topics, and Browse all clips operate on the full archive. Agents can discover the selection through `get_library.everyonePicks`. Founder filters retain chronological order, and Popular retains its view-based ranking. Search and the founder directory also accept a company name.

Video previews pair each credited person with one company they founded or co-founded when a source confirms it. Guests and people without a confirmed company appear by name. The [company credits](https://founderprism.app/data/founder-companies.json) include the supporting source for each pairing, also returned by the MCP tool `list_founders`.

Everyone uses painted founder portraits. Founder filters, search, Popular, the full archive, featured clips and the player use cropped video frames. Frame selection favors open eyes, a relaxed mouth and a clear view of the speaker. Clips without a usable face retain an archive still. The MCP `poster` links to the source still. The `previewFrameTimes` export maps newly selected frames to seconds in the default video. Older archive stills have no recorded timestamp. [Portrait credits](public/data/portraits.json) record each photographic source, creator and applicable license. The images are adaptations. Photo license terms apply separately from the MIT software license. Human-readable credits are available on the About page.

For new portraits, give ImageGen a named photographic reference and an existing painted cover as the style reference. Preserve the first subject’s facial proportions, age, and distinguishing features. Frame a centered chest-up portrait with headroom, sculptural light, ivory dry-brushed oils, visible bristles, and dark corners for playback controls. Exclude text, logos and borders. Export a 720 × 442 WebP and add the photographic source to the credits.

On phones, the homepage opens directly on the hero. A tap, scroll, or keyboard navigation reveals the menu button. It opens a left-side drawer for Home, Library, Founders, About, and Agents. Other pages show the button immediately.

On phones and devices with a primary touch pointer, the first tap on a clip, quote or featured Play button opens a full-screen player. Returning to details keeps subsequent pauses and resumes inline. Supported browsers enter native fullscreen, with an edge-to-edge viewport player when the browser declines. Clip details returns to the transcript without replacing the playing video. Cue buttons seek the video. For clips with multiple recordings, the platform beside the date opens a version picker. Each option shows its posting date and the current choice has a checkmark. Switching updates the player, date and video download together. Video and transcript downloads wrap within the phone screen. Publication dates, platforms, attribution evidence, and transcript review notes remain available in the public catalog and MCP.

## Popular clips

The [Popular category](https://founderprism.app/library?category=popular) includes clips with at least 50,000 views on one original Instagram or TikTok post. The library shows both platforms together. The six founder shortcuts rank by clip count and omit Enzo Sison, who remains in the full founder directory. MCP and existing platform-filtered links can still narrow results to a single platform. The category sorts by the highest qualifying post count. Carousel slides share their parent post’s metric. The November 27 snapshot contains 52 qualifying clips. Of those, 37 qualified on Instagram and 17 on TikTok, including two on both. Metrics cover 1,832 of 1,835 source entries. Three historical TikTok posts have no available count.

To update the catalog from a new platform analytics export, run `node scripts/import-views.mjs metrics.json` with an array of records containing `platform`, `id`, `views` and `asOf` (YYYY-MM-DD). Use each source ID in the public catalog. Include the original `parentId` for carousel slides. The importer preserves newer measurements and recalculates the Popular tag. Commit the updated catalog to publish. MCP clients can pass `category: "popular"` to `search_clips` and `search_passages`.

## Run locally

Use Node.js 24 or later and npm.

```sh
npm ci
npm run mcp
```

In another terminal:

```sh
npm run dev
```

Open the Vite URL. The development server proxies the media route and MCP endpoint to the local service on port 4398. If Vite is served on another origin, set `PUBLIC_BASE_URL` to that origin when starting the local MCP service. The production build runs with `npm run build`. Both the build and development server generate transcript exports from the catalog, and the build re-embeds the archive with `node scripts/embed.mjs` when the catalog's passages, lessons or titles change (about three minutes on a laptop; `--check` exits 1 when the stored vectors are stale). Editing `server/data/questions.json` re-embeds only those questions, in seconds; add a few for new clips. Commit the updated `server/data/embeddings/` with the catalog. [.npmrc](.npmrc) sets `onnxruntime-node-install=skip` so installs on Linux skip onnxruntime's optional CUDA download, and [vercel.json](vercel.json) bundles only the Linux x64 runtime with the API functions. Run `npm run lint`, `npm run eval` and `node scripts/check-mcp.mjs` to check the implementation. Run `npx playwright install chromium firefox webkit` and `node scripts/check-player.mjs <site-url>` for real-media playback, seeking, network recovery, version switching, and mobile rotation checks. For the site smoke test, install Chromium with `npx playwright install chromium` and run `node scripts/check-site.mjs <site-url>`.

## Agent access

Founder Prism is a public, read-only MCP server at `https://founderprism.app/mcp` (Streamable HTTP, no key, `v2.4.0`). [/mcp#connect](https://founderprism.app/mcp#connect) has a picker for 17 apps, defined in [src/mcp/clients.ts](src/mcp/clients.ts). It offers one-click installs for Claude (the documented custom-connector deep link), Cursor, VS Code, Kiro, Goose and LM Studio; commands for Claude Code, Codex and Gemini CLI; config snippets for Antigravity, Windsurf and Raycast; and written steps + one-click test prompts for ChatGPT, Grok, Perplexity and Le Chat. The picker remembers the visitor's choice, and `?client=<id>` preselects one. Client guides remain at [/agents](https://founderprism.app/agents) ([Grok Bot](https://founderprism.app/agents/grok), [Muse](https://founderprism.app/agents/muse), [Claude](https://founderprism.app/agents/claude), [Codex](https://founderprism.app/agents/codex)).

```sh
claude mcp add --transport http --scope user founder-prism https://founderprism.app/mcp
```

```sh
codex mcp add founder-prism --url https://founderprism.app/mcp
```

```sh
gemini mcp add --transport http -s user founder-prism https://founderprism.app/mcp
```

The [Founder Prism plugin package](https://founderprism.app/plugins/founder-prism.zip) connects the public MCP server to compatible OpenAI clients. The source is in `plugins/founder-prism`. To install it with Codex from this repository’s marketplace:

```bash
codex plugin marketplace add enzo-prism/founder-prism
codex plugin add founder-prism@founder-prism-marketplace
```

Start a new conversation after installation. The package uses the public archive without credentials. Public directory discovery in ChatGPT and Codex requires OpenAI review and publication.

The official MCP SDK serves both the current protocol and legacy stateless HTTP clients. The archive only changes with a deployment, so the server advertises no list changes and answers `subscriptions/listen` with an error at once instead of holding a stream open. Every tool declares a typed `outputSchema`, returns citation-ready Markdown in `content[0].text` alongside typed `structuredContent`, and supports company names (e.g. `Airbnb`) and minor spelling typos in founder lookups.

| Tool               | What the agent gets                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `find_advice`      | Plain-language hybrid search across founders (balanced for multi-founder queries, supports `excludeIds`)                  |
| `compare_founders` | Contrast 2–5 founders (names or company names) on one subject in a single call                                            |
| `search_passages`  | Ranked transcript passages with context and speaker labels, `excludeIds`, or `exact: true` to locate a quote              |
| `search_clips`     | Clips by words, founder, topic, length, platform or Popular, sorted by relevance, views, date or usefulness               |
| `browse`           | Handpicked, popular, recent, short, top rated and featured quote collections                                              |
| `get_founder`      | One person's companies, net worth, topics, handpicked clip, featured quote, portrait and best clips (names/companies)     |
| `list_founders`    | Searchable directory with slugs, clip counts, companies and dated net-worth estimates                                     |
| `get_clip`         | Every source version, watch and download links, file checksums and transcript URLs                                        |
| `get_transcript`   | Timestamped text or paged cues with `watchAt` links, optional `fromSeconds`/`toSeconds` slicing, and TXT/JSON/VTT exports |
| `get_library`      | Snapshot scope, the 13 topics with counts, usage and credit guidance, and bulk data links                                 |
| `show_clip`        | Inline MCP App player with captions, clickable transcript, quote copy and host follow-up actions                          |
| `search`, `fetch`  | The standard shapes ChatGPT deep research and company knowledge expect; `fetch` returns the clip as Markdown              |

Search is ranked by meaning and keywords together, so agents can ask the way people talk. [server/search.mjs](server/search.mjs) folds and stems words, drops filler, expands founder vocabulary (hiring, firing, B2B sales, fundraising, timing, zero-budget marketing, burnout), infers the library topic a question points to and ranks with BM25 over each clip's lesson, title, speakers, topics and transcript. [server/semantic.mjs](server/semantic.mjs) embeds the question with [bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5) (quantized ONNX, committed under `server/models/`, run in the function with `onnxruntime-node`) and compares it with stored int8 vectors for every passage window, lesson headline and whole clip in `server/data/embeddings/`. It also compares the question with the ones each clip answers, written by Claude from its lesson summary in [server/data/questions.json](server/data/questions.json) for 973 of the 1,364 clips, because a question often sits closer to another question than to a founder's reply. [server/library.mjs](server/library.mjs) blends the two (`TUNING`), so "when should I fire someone" finds clips about letting people go even without the word "fire". If the model or vectors fail to load, search falls back to keywords alone. Passages are windows of consecutive cues widened to sentence boundaries. Usefulness scores and reach from [topics.json](public/data/topics.json) and the catalog nudge the ranking. `find_advice` keeps one clip per founder by default, balances slots when multiple founders are named, and resolves distinctive company names ("Airbnb founder on design"). Each result has `relevance` (strong, related or weak) and `similarity`, and each answer has `match` (strong, partial or weak). Match is weak when no clip comes close or when most of the question's key words never occur in the archive, and `next` then tells the agent to say the archive has little on the question. Past the third clip, `find_advice` returns a result only when its blended score is solid, so an answer can have fewer clips than `limit`. The `search` tool leaves weak results out.

Search quality is measured. [scripts/search-eval](scripts/search-eval) holds 84 questions, including five the archive cannot answer, and 2,945 graded question–clip pairs. `npm run eval` scores `find_advice` (nDCG@5, whether the first result directly answers, the share of returned clips that are on topic, off-topic results per question, and whether unanswerable questions are flagged weak) and fails below the floors in `judgments.json`. Some of the written questions use nearly the same words as the test, so the eval ignores those; `--as-served` keeps them. On December 24 matching those questions raised nDCG@5 from 0.607 to 0.657, a direct first answer from 53% to 59% of questions, and the on-topic share from 66% to 72% (0.690, 67% and 73% as served). All five unanswerable questions are flagged. Grade new results before trusting a score change: unjudged clips count as off-topic.

Server instructions put the essentials in the first 512 characters, because some clients truncate them. They tell agents to call `find_advice` first, to cite each quote with its `watchAt` link, and to avoid putting words from an unidentified speaker in the credited founder's mouth. The prompts `ask_the_founders`, `founder_playbook`, `compare_founders` and `research_lessons` package common research flows, and founder names autocomplete. Resources: `founder-prism://archive/overview`, `founder-prism://topics/{topic}` (listed), `founder-prism://founders/{name}` and `founder-prism://clips/{id}/transcript`. The bulk export is available at `/data/catalog.json`. Use `/?clip={id}&t={seconds}` to cite a moment. Discovery files live at [/llms.txt](public/llms.txt) and [/.well-known/mcp/server-card.json](public/.well-known/mcp/server-card.json), and the server is listed in the [official MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=app.founderprism) as `app.founderprism/founder-prism` from [server.json](server.json).

`show_clip` is an [MCP App](https://modelcontextprotocol.io/extensions/apps/overview). Its result points to `ui://founder-prism/clip-player.html` ([server/clipPlayer.mjs](server/clipPlayer.mjs)), a single hand-written HTML file served with `text/html;profile=mcp-app`. Its CSP allows media and fetches from the site origin only. The host loads the player in a sandboxed iframe. The player then receives the tool result over postMessage, seeks to `at` and highlights the active cue. Its links open through the host. Hosts without MCP Apps get the text result and a `watchAt` link. `find_advice` carries `anthropic/alwaysLoad`, so Claude Code keeps it loaded when it defers tools.

The [Founder Prism agent skill](public/skills/founder-prism/SKILL.md) teaches an agent when to use the archive, how to quote accurately and how to turn advice into next steps. The build also packs it as `/skills/founder-prism.zip` for upload to Claude. [/mcp#skill](https://founderprism.app/mcp#skill) has the download and the `curl` commands for Claude Code (`~/.claude/skills`) and Codex (`~/.agents/skills`).

### Clip pages for agents and crawlers

`/?clip={id}` is rendered by [api/clip.mjs](api/clip.mjs). The build bundles the matching app shell with the function so the clip response includes this deployment’s hashed JavaScript even on a protected preview. Local development can fetch the Vite shell. It adds the clip's title, description, canonical URL, Open Graph image, VideoObject JSON-LD and a link to the Markdown version. Its initial HTML contains a native video with a CDN source and poster, the title, original and attribution links, review status and timestamped transcript. The player works with JavaScript disabled. React replaces it with the interactive player on load. Timestamp variants point to the same production canonical URL. Unknown IDs return HTTP 404. `/clips/{id}.md` returns the same clip as Markdown ([shared/clipMarkdown.mjs](shared/clipMarkdown.mjs), shared with the browser), and `?t={seconds}` marks a moment. In the clip view, **Ask AI** copies that Markdown for an assistant. It can also open Claude, ChatGPT, Perplexity or Grok with a prompt that links it, starting at the current playback time. The sitemap lists every clip URL.

To publish a new version to the registry, raise `version` in `server.json` (and `version` in [server/mcp.mjs](server/mcp.mjs)), deploy, then sign in with the founderprism.app domain proof and publish. The registry checks `/.well-known/mcp-registry-auth` against an Ed25519 key kept outside the repo (on the maintainer's Mac at `~/.config/mcp-registry/founderprism.app.hex`). A replacement key needs a new public key in that file.

```sh
mcp-publisher login http --domain founderprism.app --private-key-file ~/.config/mcp-registry/founderprism.app.hex
mcp-publisher publish
```

To test a deployment, pass its full MCP URL to `node scripts/check-mcp.mjs`.

## Implementation and updates

React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Lucide, and the Model Context Protocol SDK. The interface uses the local system font.

The UI and MCP server read the same committed `public/data/catalog.json`. Source recordings live in Google Drive. The same-origin video route streams byte ranges from a catalog allowlist. Web players and MCP use immutable H.264 MP4s from the public playback CDN. The player falls back to the same-origin `format=avc` route on a delivery error. Fast-start H.264 sources retain their source bytes. An original H.264 file with its index at the end has a lossless fast-start playback copy. HEVC sources have separate fast-start H.264 MP4 playback copies with their original audio and timing. The [playback manifest](public/data/playback-copies.json) records their Drive file IDs and byte lengths. The MCP source record exposes both `playbackUrl` and the original `downloadUrl`. When importing new footage, inspect the video stream with ffprobe and add a playback copy for a format that browsers cannot reliably decode. The November 27 audit verified fast-start H.264 playback for all 1,835 source versions. This includes 953 HEVC transcodes, one lossless MP4 remux, and 881 original fast-start files. The archived originals retain their checksums and download URLs. The player keeps the playhead, play or pause state, playback speed, volume and captions when switching source versions. A prolonged buffer exposes a retry control. Native network errors receive one automatic retry before the player offers Drive’s preview and a manual retry. Video downloads go directly to the original archived bytes. The runtime needs no private account tokens.

For a new HEVC master with AAC audio, a portable FFmpeg command is:

```sh
ffmpeg -i source.mp4 -map 0:v:0 -map '0:a:0?' \
  -vf "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2" \
  -c:v libx264 -crf 23 -pix_fmt yuv420p -c:a copy -movflags +faststart playback.mp4
```

Upload the playback copy to the archive’s web playback folder, record its verified Drive file ID and byte count under the platform-prefixed source ID in the manifest, and confirm that a public byte-range request returns MP4 data. Preserve the original source download and checksum.

Run `node scripts/publish-playback.mjs all` with the project playback store’s `BLOB_READ_WRITE_TOKEN` and a private writable `PLAYBACK_PUBLISH_STATE` directory. The publisher verifies source sizes and original checksums, reads every new object back from the public CDN, and writes [the CDN manifest](server/playback-cdn.json) after verification. Commit the manifest with the catalog update. Entries without a published rendition use the archive proxy.

To repeat the 20-clip tap benchmark, run `node scripts/benchmark-playback.mjs` for Chrome and run it again with `PLAYER_ENGINE=webkit`. Set `PLAYER_ORIGIN` to test a different deployment. Each line reports a fresh browser context, the selected URL, and milliseconds from the card click to the first composited frame and to the first advancing frame. The player also sends `video_first_frame` with `startup_ms` for library and Up Next clicks when analytics is active.

On iPhone Safari, a card that settles near the center of the screen for 650 ms can prepare a paused native player. Each browse visit has a 2 MiB preparation budget charged at the full file size, even when Safari only reads metadata. The player skips preparation on detected data-saving or slow connections. A matching tap reuses that element in the full-viewport player. A different card or timestamp takes the regular playback path. The measurement event identifies a successful prepared start with `delivery=cdn_standby`. Run `node scripts/check-safari-standby.mjs <origin>` to verify reuse, dismissal and the data-saver path.

To update a clip, preserve its ID, add or correct its source records and timestamped cues in the catalog, and add its poster under `public/stills`. Only publish media already available to the intended audience. The export script validates source identity, share URLs, file sizes, checksums, poster references, and cue structure before building. The default deployment configuration targets Vercel.

## Analytics and search

`src/analytics.ts` runs Google Analytics 4 and Hotjar on founderprism.app only; previews and local builds send nothing. Vercel builds production with these public identifiers:

- `VITE_GA_MEASUREMENT_ID`: the Founder Prism Web stream (`G-26Z41QH9GJ`, property `565742411`)
- `VITE_HOTJAR_ID`: the Founder Prism site in the Prism organization (`6856196`)

Analytics starts automatically, and the footer’s Privacy choices panel opens on request. First-time visitors in the EEA, UK, Switzerland, or an unknown location get cookieless GA4 until they opt in. Elsewhere GA4 and Hotjar start by default. Vercel supplies the country for this decision. A saved opt-out or Global Privacy Control disables both tags. Withdrawing consent unloads the recorder. Advertising storage stays denied. Hotjar uses manual URL tracking and suppresses keystrokes. The app skips recording on landings with free-text search or unrecognized parameters.

The app sends one page view per page or clip change. The GA4 stream has automatic browser-history page views, form interactions and site search disabled. Search events report result counts and MCP playground events distinguish preset and custom questions.

Events:

| Event | When | Parameters |
| --- | --- | --- |
| `search` | a library search settles (1.2 s after its results arrive) | `results` |
| `clip_open` | a clip opens | `clip_id`, `video_title`, `founder`, `from` (library or link) |
| `passage_save`, `copy_for_ai` | Successful passage saves and evidence copies | Source or clip ID, no copied text |
| `video_start`, `video_progress` (25/50/75), `video_end`, `video_complete` | Progress counts distinct foreground playback. End records reaching the end. Completion also requires 95% coverage. | GA4 video fields, `clip_id`, `founder`, plus `foreground_seconds` and `watched_percent` on progress and end events |
| `share` | a clip link is shared or copied | `method`, `item_id` |
| `file_download` | a video or data file is downloaded (gtag reports `.txt` transcripts itself) | `file_name`, `file_extension`, `link_url` |
| `clip_tab`, `transcript_seek`, `select_up_next` | the clip view is used | `tab`, `clip_id`, `from_clip` |
| `select_founder`, `select_topic`, `select_popular` | library filters are used | `founder`, `topic` |
| `copy_setup` | an MCP URL, command or config is copied | `item` |
| `mcp_install` | an Add to … install link is clicked | `client` |
| `connect_client` | an app is chosen in the Connect picker | `client` |
| `open_in_ai` | a clip or test prompt is opened in an assistant | `target`, `clip_id` or `item` |
| `mcp_try` | a question is asked on the /mcp playground | `sample` |

GA4 has these event-scoped custom dimensions: `clip_id`, `founder`, `topic`, `tab`, `item`, `client`, `sample` and `from`. Register `target` as one too, to break down `open_in_ai`. The key events are `copy_setup`, `mcp_install` and `share`. Hotjar sessions are tagged with the same event names, so recordings can be filtered by them.

Add `?analytics_debug` to a URL to see its events in GA4 DebugView.

### Search and AI discovery

The release build renders readable HTML for every public route (`/`, `/library`, `/founders`, `/about`, `/mcp`, `/agents`, `/privacy`, `/contact`) plus canonical prerendered pages at `/founders/{slug}` (232 speakers with `Person` JSON-LD) and `/topics/{topic}` (13 topic hubs with `CollectionPage` JSON-LD) via [api/page.mjs](api/page.mjs). The homepage publishes a `@graph` JSON-LD identity (`Organization`, `WebSite` with `SearchAction`, and `SoftwareApplication`). Sending `Accept: text/markdown` to any route — including `/` and unknown paths (HTTP 404) — returns `Content-Type: text/markdown; charset=utf-8` with `Vary: Accept`. Agents can also follow `/llms.txt` (including an explicit "When to use Founder Prism" section) to `/llms-topics.txt` and fetch one primary-topic Markdown index at a time.

Server-side observability in [server/metrics.mjs](server/metrics.mjs) emits low-cardinality Vercel Custom Metrics (`mcp.request`, `mcp.initialize`, `mcp.tool_call`, `mcp.duration_ms`, `search.web`, `search.web_duration_ms`) without logging question text in application metrics. Search URLs may still appear in infrastructure logs.

[The build generator](scripts/discovery.mjs) writes the video extension into the existing [production sitemap](https://founderprism.app/sitemap.xml) alongside every canonical route, founder page and topic hub. Each clip with a poster gets its title, description, thumbnail, media URL and duration. The watch page uses the same rendition in its VideoObject. Videos at least 30 seconds long expose the existing `&t={seconds}` format through SeekToAction. Upload dates use the catalog’s precision. Sitemap entries omit modification dates because a build does not establish when a page’s content changed.

A plain GET or HEAD on `/mcp` also serves the setup document when a reader sends `*/*` or `text/html`, and Markdown when a reader sends `text/markdown`. Protocol POSTs and event-stream requests still reach the MCP handler.

The wildcard robots group permits public watch pages, topic resources, thumbnails and the playback proxy. The rest of `/api/` stays excluded from crawling. The CDN serves public MP4 byte ranges. Search Console uses the DNS-verified `sc-domain:founderprism.app` property and the sitemap URL above.

After deploying search changes:

1. Run `python3 scripts/check-discovery.py https://founderprism.app` from this checkout. It validates every watch URL against the catalog, directory and topic indexes, then checks sample HTML, video metadata, timestamp links, Markdown and missing clips.
2. For a sitemap change, submit the existing URL in Search Console. Check its last download, discovered web and video counts, then inspect representative watch URLs. Track video indexing and search impressions separately from sitemap submissions. AI referrals can be reviewed in GA4 by session source.
3. To notify IndexNow of changed documents, supply the production `INDEXNOW_KEY` environment variable and pipe one affected canonical URL per line to `node scripts/notify-indexnow.mjs`. The production build serves the corresponding verification file. The command checks the live file before submitting. Routine deployments with identical content need no submission.

Provider references: [Google AI search guidance](https://developers.google.com/search/docs/appearance/ai-features), [video sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/video-sitemaps), [video and key-moment markup](https://developers.google.com/search/docs/appearance/structured-data/video), [OpenAI search crawlers](https://developers.openai.com/api/docs/bots), and [IndexNow submissions](https://www.indexnow.org/documentation).

## Decision briefs and founder pilot

Open `/decisions` for the reviewed examples or enter a public-safe question and optional search constraint. Each public example has a canonical URL, prerendered evidence and a Markdown representation. Private adaptation fields stay in the browser until copied. The read-only MCP tool `decision_brief` accepts a `caseId` or a `question`, each with an optional `constraint`. When both are sent the question wins. It shares the web service’s source passages, limits and separately labeled suggested experiment. Archive search promotes reviewed passages for matching questions while preserving filters and exclusions.

The editorial records in `server/data/decision-cases.json` pin their excerpts to the catalog. Build validation fails when the quoted cues, timestamps or index drift. `node scripts/check-decisions.mjs` also checks retrieval, limited coverage and pilot scoring.

Only a standalone example receives reviewed status. One recognized question with extra sentences or a separate constraint gets related passages and a conditional editorial test. Unknown context prompts clarification. These rules cover the ten example decisions. Attribution comes from transcript labels, and transcript status remains separate.

With `npm run mcp` running locally, run `node scripts/check-constraints.mjs` to exercise 30 synthetic inputs across the web POST handler, MCP and the search API. Run `node scripts/check-watch-progress.mjs` with Node 24 for playback accounting. Progress before this change used playhead position, so historical completion rates are not directly comparable.

For the two-week pilot, assign five volunteers codes P01 through P05. Each brings two real decisions. A facilitator prepares both variants using the same model, settings, options and context in separate fresh chats. Add the brief only to the evidence variant. Enter both answers at `/decisions/pilot` and hand the randomized pair to the founder to rate before revealing its origin. Keep feedback private unless the participant chooses to export it. Log later, independently initiated decisions separately from requested comparisons. Export the receipts from each device and run `node scripts/score-decision-pilot.mjs exports/*.json` locally. It deduplicates repeated exports, counts up to two invited comparisons per founder, and checks the seven-of-ten preference and three-of-five voluntary-return thresholds. Each founder’s fourteen-day window starts with their first invited decision. Incomplete observations remain visible.

## Brand assets

The navigation and [favicon](https://www.design-prism.com/favicon-rounded.png) use the official Design Prism artwork. The [1200 × 630 sharing image](public/founder-prism-share.png) pairs the homepage headline with the ASCII brain from the homepage. The homepage serves this image in its Open Graph and X metadata. Clip deep links serve clip-specific metadata, including the video still when available.

## Hero artwork

The live ASCII cortex uses the [fsaverage5 pial surfaces and sulcal depth distributed by Nilearn](https://github.com/nilearn/nilearn/tree/0fcc4c152445bbc8ad2d69da882766cff8fc4ad4/nilearn/datasets/data/fsaverage5), derived from the FreeSurfer average brain. Grok Bot, Muse, Claude, and Codex are shown with their respective app marks.

[scripts/build-cortex.mjs](scripts/build-cortex.mjs) packs the mesh into [public/art/cortex.bin](public/art/cortex.bin), about 250 KB. The file holds quantised positions, normals and sulcal depth, with extra samples on long triangle edges. To rebuild it, run `node scripts/build-cortex.mjs /path/to/fsaverage5`, with the two pial and two sulc GIFTI files from the linked dataset in that folder.

[src/cortex/renderer.ts](src/cortex/renderer.ts) draws it in five WebGL2 passes:

1. The surface and its effects (stars, orbits, prism, light beam and streams) are splatted as depth-tested points at twice the character grid.
2. A cell pass filters each 2×2 block into one glyph and colour.
3. The glyphs are drawn from a monospace atlas generated in the browser.
4. The glyphs are blurred at quarter resolution for bloom, which fades slowly so moving light leaves a trail.
5. A final pass composites the bloom as an offset cyan and magenta halo and fades the edges.

The opening timings live in `INTRO`. The animation pauses when the tab is hidden, and draws fewer pixels on devices that fall behind, unless that makes no difference. With reduced motion it shows a single settled frame. Without WebGL2, if the mesh fails to load, or if the WebGL context is lost, it shows the poster [public/art/founder-memory.webp](public/art/founder-memory.webp). In development, `window.__cortex` exposes the renderer, and `__cortex.seek(time, intro)` renders a chosen moment for screenshots.

To rebuild the poster, install NumPy and Pillow, then run `python scripts/render-memory.py --mesh-dir /path/to/fsaverage5 --font /path/to/monospace.ttf --poster-only`. The poster uses Menlo at 9 px.

Page headings use [Host Grotesk](src/fonts/host-grotesk-LICENSE.txt), under the SIL Open Font License.

## License

The application and MCP server code are MIT licensed. Video recordings, stills, transcripts, quoted material, and third-party marks retain their respective rights. The software license does not grant reuse rights to that material.

### Native iPhone watch links

The production hosts `founderprism.app` and `open.founderprism.app` serve the Apple association file for `app.founderprism.ios`. A shared watch URL carries the clip ID and optional `t` in seconds. The iPhone clip action points to the second host so a tap from Safari can hand off to the native player. A browser that handles the link follows a temporary redirect back to the same web clip and time. The app can fetch one lightweight record from `/api/clip?format=json&clip={id}` without waiting for the full catalog.

## Founder Club for iPhone

The optional TestFlight membership uses Clerk for identity and a dedicated Neon database for private saved-video lists. Public playback, search and the public MCP server work independently. Member requests to `/api/club` require a current Clerk session. The private MCP endpoint at `/api/club-agent` accepts a member-issued read-only bearer key. It lists only that member’s saved clips and can rank transcript passages within that private selection, with timestamps and public source links. The database stores only the key digest. Replacement, revocation and account deletion disable future reads. See the [Founder Club privacy page](https://founderprism.app/club-privacy/).

Apply `scripts/club/schema.sql` to the dedicated database for the deployment. The service reads `DATABASE_URL`, `CLERK_SECRET_KEY`, and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`. The Vercel integration supplies production credentials for clerk.founderprism.app. Keep CLUB_BETA_SECRET_KEY and CLUB_BETA_PUBLISHABLE_KEY set to the original development instance while older TestFlight builds are supported. The production app sends X-Founder-Club-Environment: production. The API verifies each token and active session with the selected instance and stores production members under separate database subjects. Agent keys retain the same isolation.

`node --env-file=<private-env-file> scripts/club/check.mjs` exercises duplicate saves, two-member isolation, read-only agent access, revocation, and account deletion using disposable Clerk development users. Supply `CLUB_CHECK_ORIGIN` to exercise a deployed API using the same beta instance. The script removes its test records.

The website and iPhone app both use the optional `founder` query parameter on `/api/search`. The server applies the founder filter before ranking clips and transcript passages. Omitting the parameter searches the full archive.
