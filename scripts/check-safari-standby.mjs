import assert from "node:assert/strict";
import { webkit } from "@playwright/test";

const origin = process.argv[2] || "http://localhost:5173";
const browser = await webkit.launch();
try {
  for (const saveData of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true,
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/27.0 Mobile/15E148 Safari/604.1",
    });
    await page.addInitScript(saver => {
      Object.defineProperty(navigator, "globalPrivacyControl", { get: () => true });
      Object.defineProperty(navigator, "connection", { value: {saveData: saver} });
    }, saveData);
    await page.goto(origin);
    const card = page.locator(".shelf .card-open[data-prime-clip]").first();
    await card.evaluate(e => e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }));
    const player = page.locator(".player-pane video");
    if (saveData) {
      await page.waitForTimeout(1200);
      assert.equal(await player.count(), 0);
    } else {
      await page.waitForFunction(() => document.querySelector(".player-pane video")?.readyState >= 1);
      const node = await player.elementHandle();
      assert(await node.evaluate(e => e.paused && e.currentTime === 0));
      assert.equal(await page.getByRole("dialog").count(), 0);
      assert.equal(await player.isVisible(), false);
      await card.tap();
      await page.waitForFunction(() => document.querySelector(".player-pane video")?.currentTime > 0.1);
      assert(await node.evaluate(e => e === document.querySelector(".player-pane video") && !e.paused));
      await page.getByRole("button", { name: "Clip details", exact: true }).click();
      await page.getByRole("button", { name: "Close clip", exact: true }).first().click();
      await page.waitForFunction(() => !new URL(location.href).searchParams.has("clip"));
      await page.waitForFunction(e => !e.isConnected && e.paused && !e.hasAttribute("src"), node);
    }
    await page.close();
  }
  console.log("Verified hidden paused preparation, native node reuse, clip details, cleanup and data saver.");
} finally { await browser.close(); }
