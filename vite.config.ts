import { readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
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
      // Every page, for search engines; clips share the home page's canonical.
      const today = new Date().toISOString().slice(0, 10);
      const urls = Object.values(ROUTE_META)
        .map(
          (meta) =>
            `  <url><loc>${meta.canonical}</loc><lastmod>${today}</lastmod><priority>${meta.path === "/" ? "1.0" : "0.7"}</priority></url>`,
        )
        .join("\n");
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
    },
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
