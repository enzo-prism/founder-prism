import { readFileSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { crc32 } from "node:zlib";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
import { ROUTE_META, SITE_ORIGIN, applyMetaToHtml } from "./shared/seo.mjs";

function routeMetaHtml(): Plugin {
  let outDir = "dist";
  return {
    name: "route-meta-html",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const baseHtml = await readFile(path.join(outDir, "index.html"), "utf8");
      for (const meta of Object.values(ROUTE_META)) {
        if (meta.path === "/") continue;
        const targetDir = path.join(outDir, (meta.output ?? meta.path).slice(1));
        await mkdir(targetDir, { recursive: true });
        await writeFile(
          path.join(targetDir, "index.html"),
          applyMetaToHtml(baseHtml, meta),
        );
      }
      // The home page moves out of the root so "/" is not a file: Vercel
      // checks files before rewrites, and /?clip=<id> must reach api/clip,
      // which puts the clip's words in the HTML. "/" is rewritten here.
      await mkdir(path.join(outDir, "home-page"), { recursive: true });
      await writeFile(path.join(outDir, "home-page", "index.html"), baseHtml);
      await rm(path.join(outDir, "index.html"));
      // The Founder Prism agent skill, zipped for Claude's skill upload.
      await writeFile(
        path.join(outDir, "skills", "founder-prism.zip"),
        zipOne("founder-prism/SKILL.md", readFileSync("public/skills/founder-prism/SKILL.md")),
      );
      // Every page and clip, for search engines.
      const today = new Date().toISOString().slice(0, 10);
      const clips = (
        JSON.parse(readFileSync("public/data/catalog.json", "utf8")) as { id: string }[]
      ).map((clip) => `${SITE_ORIGIN}/?clip=${clip.id}`);
      const urls = [
        ...Object.values(ROUTE_META).map(
          (meta) =>
            `  <url><loc>${meta.canonical}</loc><lastmod>${today}</lastmod><priority>${meta.path === "/" ? "1.0" : "0.7"}</priority></url>`,
        ),
        ...clips.map((loc) => `  <url><loc>${loc.replaceAll("&", "&amp;")}</loc><priority>0.5</priority></url>`),
      ].join("\n");
      await writeFile(
        path.join(outDir, "sitemap.xml"),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      );
      await writeFile(
        path.join(outDir, "robots.txt"),
        `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`,
      );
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

// The site loads a light catalog: transcripts load per clip and search runs on
// the server, so cues, checksums and credit links stay out of the first load.
function libraryData(): Plugin {
  const build = () =>
    JSON.stringify(
      (
        JSON.parse(readFileSync("public/data/catalog.json", "utf8")) as {
          segments: unknown[];
          creditSources?: string[];
          sources: { sha256?: string; viewsPostId?: string }[];
        }[]
      ).map(({ segments, creditSources: _credits, sources, ...clip }) => ({
        ...clip,
        cues: segments.length,
        sources: sources.map(({ sha256: _sha, viewsPostId: _post, ...source }) => source),
      })),
    );
  return {
    name: "library-data",
    configureServer(server) {
      server.middlewares.use("/data/library.json", (_req, res) => {
        res.setHeader("content-type", "application/json");
        res.end(build());
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "data/library.json", source: build() });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), routeMetaHtml(), libraryData()],
  server: {
    proxy: {
      // Browsers get the MCP page; agents reach the local MCP service.
      "/mcp": {
        target: "http://127.0.0.1:4398",
        bypass: (req) =>
          req.method === "GET" && req.headers.accept?.includes("text/html")
            ? "/index.html"
            : undefined,
      },
      "/api/video": "http://127.0.0.1:4398",
      "/api/search": "http://127.0.0.1:4398",
      "/api/clip": "http://127.0.0.1:4398",
      "/clips": "http://127.0.0.1:4398",
    },
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
