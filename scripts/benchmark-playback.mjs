import { readFileSync } from "node:fs";
import { chromium, webkit } from "@playwright/test";

// Print one JSON record per fresh browser context. Redirect stdout to retain a run.
const origin = process.env.PLAYER_ORIGIN || "https://founderprism.app";
const engine = process.env.PLAYER_ENGINE || "chromium";
const picks = JSON.parse(readFileSync(new URL("../public/data/everyone.json", import.meta.url))).slice(0, 20);
const browser = engine === "webkit" ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
try {
  for (const { clipId, title } of picks) {
    if (process.env.PLAYER_CLIP && clipId !== process.env.PLAYER_CLIP) continue;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    let row = { engine, clipId };
    try {
      await ctx.addInitScript(() => {
        Object.defineProperty(navigator, "globalPrivacyControl", { get: () => true });
        const timing = window.playbackBenchmark = {};
        document.addEventListener("click", e => {
          if (e.target.closest(".card-open")) timing.tap = performance.now();
        }, true);
        new MutationObserver(() => {
          const video = document.querySelector("video");
          if (!video || timing.mounted !== undefined || timing.tap === undefined) return;
          timing.mounted = performance.now();
          const frame = (_, metadata) => {
            timing.first ??= performance.now();
            if (metadata.mediaTime > 0) timing.moving = performance.now();
            else video.requestVideoFrameCallback(frame);
          };
          video.requestVideoFrameCallback(frame);
        }).observe(document, { childList: true, subtree: true });
      });
      const page = await ctx.newPage();
      const library = page.waitForResponse(r => r.url().endsWith("/data/library.json"));
      await page.goto(origin, { waitUntil: "domcontentloaded" });
      await (await library).finished();
      const card = page.locator(".card-open").filter({ has: page.getByRole("heading", { name: title, exact: true }) }).first();
      await card.tap({timeout:12000});
      await page.waitForFunction(() => window.playbackBenchmark.moving !== undefined, undefined, { timeout:15000 });
      if (new URL(page.url()).searchParams.get("clip") !== clipId) throw Error("Wrong clip opened");
      Object.assign(row, await page.evaluate(() => {
        const {tap, first, moving} = window.playbackBenchmark;
        return { firstMs: Math.round(first-tap), movingMs: Math.round(moving-tap), media: document.querySelector("video").currentSrc };
      }));
    } catch (error) {
      row.error = String(error).split("\n")[0];
      process.exitCode = 1;
    } finally {
      console.log(JSON.stringify(row));
      await ctx.close();
    }
  }
} finally { await browser.close(); }
