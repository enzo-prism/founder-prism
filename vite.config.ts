import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
import { ROUTE_META, applyMetaToHtml } from "./shared/seo.mjs";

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
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), routeMetaHtml()],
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
    },
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
