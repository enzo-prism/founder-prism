import { libraryClip, playbackSource } from "./server/playback.mjs";
import { readFileSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { crc32 } from "node:zlib";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
import { ROUTE_META, applyMetaToHtml } from "./shared/seo.mjs";
import { discoveryHtml, writeDiscoveryFiles } from "./scripts/discovery.mjs";

function routeMetaHtml(): Plugin {
  let outDir = "dist";
  return {
    name: "route-meta-html",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const baseHtml = await readFile(path.join(outDir, "index.html"), "utf8");
      // Ship the matching hashed app entry with the watch-page and canonical page functions.
      await writeFile(path.resolve("server/data/clip-shell.html"), baseHtml);
      for (const meta of Object.values(ROUTE_META)) {
        if (meta.path === "/") continue;
        const targetDir = path.join(outDir, (meta.output ?? meta.path).slice(1));
        await mkdir(targetDir, { recursive: true });
        const html = discoveryHtml(applyMetaToHtml(baseHtml, meta), meta);
        await writeFile(path.join(targetDir, "index.html"), html);
        if (meta.path === "/mcp") await writeFile(path.resolve("server/data/mcp-page.html"), html);
      }
      // The home page moves out of the root so "/" is not a file: Vercel
      // checks files before rewrites, so /?clip=<id> and Accept: text/markdown
      // can be handled cleanly before falling back to /home-page/index.html.
      await mkdir(path.join(outDir, "home-page"), { recursive: true });
      await writeFile(path.join(outDir, "home-page", "index.html"), discoveryHtml(baseHtml, ROUTE_META["/"]));
      await rm(path.join(outDir, "index.html"));
      // The Founder Prism agent skill, zipped for Claude's skill upload.
      await writeFile(
        path.join(outDir, "skills", "founder-prism.zip"),
        zipOne("founder-prism/SKILL.md", readFileSync("public/skills/founder-prism/SKILL.md")),
      );
      await writeDiscoveryFiles(outDir);
    },
  };
}

// A one-file zip (stored, not compressed) with the entry inside a folder, the
// layout Claude's skill upload expects: founder-prism/SKILL.md.
function zipOne(name: string, data: Buffer) {
  const file = Buffer.from(name);
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(file.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(file.length, 28);
  central.writeUInt32LE((0o100644 << 16) >>> 0, 38);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + file.length, 12);
  end.writeUInt32LE(local.length + file.length + data.length, 16);
  return Buffer.concat([local, file, data, central, file, end]);
}

type RawClip = {
  id: string;
  date: string;
  seconds: number;
  people: string[];
  poster?: boolean;
  tags?: string[];
  sources: { views?: number }[];
};

function buildHomeShelves(allClips: RawClip[]) {
  const picks = JSON.parse(readFileSync("public/data/everyone.json", "utf8")) as { clipId: string }[];
  const topicData = JSON.parse(readFileSync("public/data/topics.json", "utf8")) as {
    topics: { id: string }[];
    clips: Record<string, { t: string[]; s: number; h: string }>;
  };
  const byId = new Map(allClips.map((c) => [c.id, c]));
  const needed = new Set<string>([
    "tt-7543693187366341919",
    "tt-7697776333501336845",
    "tt-7656152788715572494",
    ...picks.map((p) => p.clipId),
  ]);
  const viewsOf = (c: RawClip) => Math.max(0, ...c.sources.map((s) => s.views ?? 0));
  const rankList = (list: typeof allClips, topic?: string) => {
    const weight = (c: (typeof allClips)[number]) => {
      const m = topicData.clips[c.id];
      return m ? m.s * 2 + (topic && m.t[0] === topic ? 1 : 0) : 0;
    };
    return [...list].sort(
      (a, b) => weight(b) - weight(a) || viewsOf(b) - viewsOf(a) || b.date.localeCompare(a.date),
    );
  };
  const take = (list: typeof allClips, n: number) => {
    for (const c of list.slice(0, n)) needed.add(c.id);
  };
  // Top 10 popular (take 20 to cover diversity deduping)
  take(
    allClips
      .filter((c) => c.tags?.includes("Popular"))
      .sort((a, b) => viewsOf(b) - viewsOf(a)),
    24,
  );
  // Topic shelves (take top 36 per topic to allow shelf deduping across rows)
  const topicCounts: Record<string, number> = {};
  for (const t of topicData.topics) {
    const matching = allClips.filter((c) => {
      const m = topicData.clips[c.id];
      return m && m.s >= 1 && m.t.includes(t.id);
    });
    topicCounts[t.id] = matching.length;
    take(rankList(matching, t.id), 36);
  }
  // Quick (<45s) & Recent
  take(
    rankList(
      allClips.filter((c) => c.seconds > 0 && c.seconds <= 45 && (topicData.clips[c.id]?.s ?? 0) >= 2),
    ),
    36,
  );
  take(
    [...allClips]
      .filter((c) => (topicData.clips[c.id]?.s ?? 0) >= 1)
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)),
    36,
  );
  // People counts & preview stills for top 24 founders
  const counts = new Map<string, number>();
  for (const c of allClips)
    for (const p of c.people.length ? c.people : ["Unattributed"])
      counts.set(p, (counts.get(p) ?? 0) + 1);
  const people = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  for (const [name] of people.filter(([n]) => n !== "Unattributed" && n !== "Enzo Sison").slice(0, 24)) {
    const stillClip = allClips.find((c) => c.people.includes(name) && c.poster);
    if (stillClip) needed.add(stillClip.id);
  }
  const clips = [...needed].map((id) => byId.get(id)).filter(Boolean);
  return JSON.stringify({ totalClips: allClips.length, people, topicCounts, clips });
}

// The site loads a light catalog: transcripts load per clip and search runs on
// the server, so cues, checksums and credit links stay out of the first load.
// home-shelves.json holds only the subset needed for first paint of the shelves.
function libraryData(): Plugin {
  const buildAll = () => {
    const readData = (file: string) => JSON.parse(readFileSync("public/data/" + file + ".json", "utf8"));
    const topics = readData("topics") as { topics: { id: string; label: string }[]; clips: Record<string, { t: string[] }> };
    const companies = readData("founder-companies") as Record<string, { company: string }>;
    const picks = readData("everyone") as { clipId: string; topicLabel: string }[];
    const editorial = new Map(picks.map(pick => [pick.clipId, pick.topicLabel]));
    const labels = new Map(topics.topics.map(topic => [topic.id, topic.label]));
    const clips = readData("catalog").map(libraryClip) as RawClip[];
    return clips.map(clip => {
      const subjects = topics.clips[clip.id]?.t.slice(0, 2).map(id => labels.get(id)).filter(Boolean);
      const credits = clip.people.flatMap(name => companies[name] ? [[name, companies[name].company]] : []);
      return {
        ...clip,
        topicLabel: editorial.get(clip.id) || subjects?.join(" · ") || undefined,
        companyCredits: credits.length ? Object.fromEntries(credits) : undefined,
      };
    });
  };
  return {
    name: "library-data",
    configureServer(server) {
      server.middlewares.use("/data/library.json", (_req, res) => {
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify(buildAll()));
      });
      server.middlewares.use("/data/home-shelves.json", (_req, res) => {
        res.setHeader("content-type", "application/json");
        res.end(buildHomeShelves(buildAll()));
      });
    },
    generateBundle() {
      const all = buildAll();
      this.emitFile({ type: "asset", fileName: "data/library.json", source: JSON.stringify(all) });
      this.emitFile({ type: "asset", fileName: "data/home-shelves.json", source: buildHomeShelves(all) });
    },
  };
}

// The counts the homepage quotes, taken from the catalog itself.
function archiveCounts() {
  const clips = JSON.parse(readFileSync("public/data/catalog.json", "utf8")) as {
    people: string[];
    segments: { text: string }[];
  }[];
  return {
    clips: clips.length,
    people: new Set(clips.flatMap((clip) => clip.people)).size,
    words: clips
      .flatMap((clip) => clip.segments)
      .reduce((sum, { text }) => sum + text.trim().split(/\s+/).length, 0),
  };
}

// The videos behind the homepage quotes, so a founder can say the line aloud.
function quoteVideos() {
  const ids = new Set(
    (JSON.parse(readFileSync("public/data/quotes.json", "utf8")) as { clipId: string }[]).map((quote) => quote.clipId),
  );
  const clips = JSON.parse(readFileSync("public/data/catalog.json", "utf8")) as {
    id: string;
    sources: { platform: string; id: string }[];
  }[];
  return Object.fromEntries(
    clips.filter((clip) => ids.has(clip.id)).map((clip) => [clip.id, playbackSource(clip.sources[0] as never)]),
  );
}

export default defineConfig({
  define: {
    __ARCHIVE__: JSON.stringify(archiveCounts()),
    __QUOTE_VIDEOS__: JSON.stringify(quoteVideos()),
  },
  plugins: [react(), tailwindcss(), routeMetaHtml(), libraryData()],
  server: {
    proxy: {
      // Browsers get the MCP page; agents reach the local MCP service.
      "/mcp": {
        target: "http://127.0.0.1:4398",
        bypass: (req) =>
          req.method === "GET" &&
          req.headers.accept?.includes("text/html") &&
          !req.headers.accept?.includes("text/markdown")
            ? "/index.html"
            : undefined,
      },
      "/api/video": "http://127.0.0.1:4398",
      "/api/decision": "http://127.0.0.1:4398",
      "/api/search": "http://127.0.0.1:4398",
      "/api/clip": "http://127.0.0.1:4398",
      "/api/page": "http://127.0.0.1:4398",
      "/clips": "http://127.0.0.1:4398",
    },
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
