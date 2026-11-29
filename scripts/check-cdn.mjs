import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const base = process.argv[2] || "https://founderprism.app";
const picks = JSON.parse(readFileSync(new URL("../public/data/everyone.json", import.meta.url)));
const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext();
await ctx.addInitScript(() => Object.defineProperty(navigator, "globalPrivacyControl", { get: () => true }));
try {
  const page = await ctx.newPage();
  const video = page.locator(".player-pane video");
  await page.goto(base);
  const card = page.getByRole("region", { name: "Handpicked", exact: true }).locator(".card-open").first();
  const download = page.waitForResponse(r => r.url().includes(".public.blob.vercel-storage.com/avc/") && r.request().resourceType() === "fetch");
  const [response] = await Promise.all([download, card.hover()]);
  assert.equal(await response.finished(), null);
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await card.click();
  await page.waitForFunction(() => document.querySelector("video")?.currentTime > 0.1);
  assert.match(await video.evaluate(v => v.currentSrc), /^blob:/);
  assert.equal(new URL(page.url()).searchParams.get("clip"), picks[0].clipId);
  console.log("Prepared video played from the claimed bytes.");
  await page.close();

  const failover = await ctx.newPage();
  await failover.route("**/*.public.blob.vercel-storage.com/avc/**", route => route.abort());
  await failover.goto(base);
  await failover.getByRole("region", { name: "Handpicked", exact: true }).locator(".card-open").nth(1).click();
  await failover.waitForFunction(() => document.querySelector("video")?.currentTime > 0.1);
  assert.match(await failover.locator("video").evaluate(v => v.currentSrc), /\/api\/video\?format=avc/);
  assert.equal(new URL(failover.url()).searchParams.get("clip"), picks[1].clipId);
  console.log("A failed CDN request recovered and played through the archive proxy.");
  await failover.close();

  const deep = await ctx.newPage();
  await deep.route("**/data/library.json", route => route.abort());
  const url = new URL(base);
  if (url.hostname === "localhost") url.pathname = "/api/clip";
  url.searchParams.set("clip", picks[1].clipId);
  url.searchParams.set("t", "60");
  await deep.goto(url.href, { waitUntil: "domcontentloaded" });
  await deep.waitForFunction(() => {
    const v = document.querySelector("video");
    return v && v.readyState >= 2 && !v.seeking && v.currentTime >= 59.9;
  });
  assert.match(await deep.locator("video").evaluate(v => v.currentSrc), /\.public\.blob\.vercel-storage\.com\/avc\//);
  console.log("The timestamped clip reached 60 seconds with the catalog unavailable.");

  if (new URL(base).hostname === "founderprism.app") {
    // Exercise the real production measurement settings while keeping this test out of GA.
    const metrics = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await metrics.route("**/*", route => {
      const host = new URL(route.request().url()).hostname;
      return host === "founderprism.app" || host.endsWith(".public.blob.vercel-storage.com")
        ? route.continue() : route.abort();
    });
    await metrics.route("**/api/analytics-default", route => route.fulfill({ json: { mode: "cookieless" } }));
    const measured = await metrics.newPage();
    await measured.goto(base);
    await measured.waitForFunction(() => typeof window.gtag === "function");
    await measured.locator(".card-open").first().tap();
    await measured.waitForFunction(() => window.dataLayer?.some(event => event[1] === "video_first_frame"));
    const events = await measured.evaluate(() => window.dataLayer.filter(e => e[1] === "video_first_frame").map(e => e[2]));
    assert.equal(events.length, 1);
    assert.equal(events[0].delivery, "cdn");
    assert.equal(events[0].clip_id, picks[0].clipId);
    assert(events[0].startup_ms > 0);
    console.log("First-frame event captured in", events[0].startup_ms, "ms.");
    await metrics.close();
  }
} finally { await browser.close(); }
