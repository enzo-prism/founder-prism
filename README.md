# Founder Prism

[Open the library](https://founderprism.app) · [Agent setup](https://founderprism.app/agents) · [Public MCP endpoint](https://founderprism.app/mcp)

A searchable video library from [@the_design_prism on Instagram](https://www.instagram.com/the_design_prism/) and [TikTok](https://www.tiktok.com/@the_design_prism). Browse by person, search spoken words, watch and download every source version, jump to a timestamp, or download a transcript.

## The archive

The November 27, 2026 snapshot contains 1,364 clip entries and 1,835 source videos. It covers 1,140 TikTok videos, including three recovered historical masters, 687 Instagram Reels, and eight video slides in two Instagram carousels. An Instagram version was paired with a TikTok entry in 471 cases using visual similarity, similar runtime, and aligned audio. Ambiguous matches remain separate. The directory contains founders and other credited guests.

1,359 entries have timed speech transcripts. Two recordings have no intelligible words in the source assessment. Three carousel videos have no audio track. Each entry has a downloadable text record, including these five. The app preserves existing archive review labels, distinguishes automated transcripts from previously reviewed records, and flags uncertain voice mapping. An on-screen credit may identify a participant without establishing who spoke a particular sentence.

The attribution review examined all 126 previously unnamed entries. Reviewed entries include an evidence note and source links in the clip details, transcript exports and MCP results.

Each public catalog record includes its sources, credits, dates, transcript cues, file sizes, SHA-256 checksums, and download links. The snapshot is versioned. Updating it is a deliberate publication step.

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

Open the Vite URL. The development server proxies the media route and MCP endpoint to the local service on port 4398. If Vite is served on another origin, set `PUBLIC_BASE_URL` to that origin when starting the local MCP service. The production build runs with `npm run build`. Both the build and development server generate transcript exports from the catalog. Run `npm run lint` and `node scripts/check-mcp.mjs` to check the implementation. For the browser smoke test, install Chromium with `npx playwright install chromium` and run `node scripts/check-site.mjs <site-url>`.

## Agent access

Open **Agents** in the site navigation for the exact public endpoint and copyable client configuration. Use a Streamable HTTP MCP client and the site's `/mcp` path. Access is public and read-only. The official MCP SDK negotiates current and legacy stateless HTTP clients.

| Tool              | What the agent can retrieve                                                         |
| ----------------- | ----------------------------------------------------------------------------------- |
| `get_library`     | Snapshot scope, credit guidance, and bulk catalog                                   |
| `list_founders`   | Searchable directory with clip counts                                               |
| `search_clips`    | Paginated clip metadata filtered by terms, person, or platform                      |
| `search_passages` | Verbatim transcript passages and timestamped citations                              |
| `get_clip`        | Every source version, watch and download links, file checksums, and transcript URLs |
| `get_transcript`  | Paginated cues and complete TXT, JSON, and WebVTT exports                           |

`research_lessons` is a research prompt for comparing advice across clips. The resource `founder-prism://archive/overview` describes coverage. The URI template `founder-prism://clips/{id}/transcript` returns the complete transcript with attribution. The bulk export is available at `/data/catalog.json`. Use `/?clip={id}&t={seconds}` to cite a moment.

To test a deployment, pass its full MCP URL to `node scripts/check-mcp.mjs`.

## Implementation and updates

React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Lucide, and the Model Context Protocol SDK. The interface uses the local system font. Bookmarks stay in the visitor's browser.

The UI and MCP server read the same committed `public/data/catalog.json`. Source recordings live in Google Drive. The same-origin video route streams byte ranges from a catalog allowlist so browsers can play and seek. The alternate player uses Drive's preview for devices with different codec support. Video downloads go directly to the original archived bytes. The runtime needs no private account tokens.

To update a clip, preserve its ID, add or correct its source records and timestamped cues in the catalog, and add its poster under `public/stills`. Only publish media already available to the intended audience. The export script validates source identity, share URLs, file sizes, checksums, poster references, and cue structure before building. The default deployment configuration targets Vercel.

## License

The application and MCP server code are MIT licensed. Video recordings, stills, transcripts, quoted material, and third-party marks retain their respective rights. The software license does not grant reuse rights to that material.
