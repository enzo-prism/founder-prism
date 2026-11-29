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
  const card = page.locator(".card-open").filter({has: page.getByRole("heading", {name: picks[0].title, exact: true})}).first();
  const download = page.waitForResponse(r => r.url().includes(".public.blob.vercel-storage.com/avc/") && r.request().resourceType() === "fetch");
  await card.hover();
  assert.equal(await (await download).finished(), null);
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await card.click();
  await page.waitForFunction(() => document.querySelector("video")?.currentTime > 0.1);
  assert.match(await video.evaluate(v => v.currentSrc), /^blob:/);
  console.log("Prepared video played from the claimed bytes.");
  await page.close();

  const failover = await ctx.newPage();
  await failover.route("**/*.public.blob.vercel-storage.com/avc/**", route => route.abort());
  await failover.goto(base);
  await failover.locator(".card-open").filter({has: failover.getByRole("heading", {name: picks[1].title, exact: true})}).first().click();
  await failover.waitForFunction(() => document.querySelector("video")?.currentTime > 0.1);
  assert.match(await failover.locator("video").evaluate(v => v.currentSrc), /\/api\/video\?format=avc/);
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
} finally { await browser.close(); }
