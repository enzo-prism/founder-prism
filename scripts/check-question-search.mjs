import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

const origin = new URL(process.argv[2] ?? "http://localhost:5173").origin;
const browser = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 }, reducedMotion: "reduce",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await page.goto(origin);
    const hero = page.getByRole("search", { name: "Ask the founders" });
    const input = hero.getByRole("searchbox");
    await expect(input).toBeInViewport();
    const question = "How do I build a product people love?";
    if (width === 390) {
      await page.getByRole("button", { name: "Building a product" }).click();
    } else {
      await input.fill(question);
      await input.press("Enter");
    }
    const answers = page.getByRole("region", { name: "Founder answers" });
    await expect(answers.getByRole("heading", { name: question })).toBeVisible();
    const card = answers.getByRole("article").first();
    const watch = card.getByRole("link", { name: /Watch at/ });
    const target = new URL(await watch.getAttribute("href"), origin);
    const expand = card.getByRole("button", { name: "Read full passage" });
    if (await expand.count()) await expand.click();
    const quote = await card.locator("blockquote").innerText();
    const save = card.getByRole("button", { name: /Save passage/ });
    await save.click();
    await expect(save).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(save).toHaveAttribute("aria-pressed", "true");
    await answers.getByRole("button", { name: "Copy all for AI" }).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert(copied.includes(target.href) && copied.includes(quote));
    await watch.click();
    await expect(page.getByRole("dialog").first()).toBeVisible();
    await page.waitForFunction((start) => {
      const media = document.querySelector('[role="dialog"] video');
      return media && media.readyState >= 2 && media.currentTime >= start - 0.35 && media.currentTime < start + 5;
    }, Number(target.searchParams.get("t")));
    const url = new URL(page.url());
    for (const key of ["clip", "t"]) assert.equal(url.searchParams.get(key), target.searchParams.get(key));
    await page.goBack();
    await expect(answers).toBeVisible();
    assert.equal(new URL(page.url()).searchParams.get("q"), question);
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page.getByRole("heading", { name: "Saved moments" })).toBeVisible();
    await expect(page.locator(".saved-moment-card blockquote").first()).toContainText(quote);

    await page.route("**/api/search?*", (route) => route.fulfill({ status: 503, body: "Unavailable" }), { times: 1 });
    await page.getByRole("button", { name: "First hires", exact: true }).click();
    await page.getByRole("button", { name: "Retry search" }).click();
    await expect(answers.getByRole("heading", { name: "How do I hire my first engineers?" })).toBeVisible();
    await page.goto(origin + "/?" + new URLSearchParams({ q: "what flour ratio should I use for a sourdough starter" }));
    await expect(page.getByText("Limited coverage in the archive")).toBeVisible();
    assert.equal(await answers.count(), 0);
    await page.goto(origin + "/?" + new URLSearchParams({ q: question, founder: "Steve Jobs" }));
    await expect(answers).toBeVisible();
    const credits = await answers.locator(".ask-strip-meta strong").allTextContents();
    assert(credits.length && credits.every((credit) => credit.includes("Steve Jobs")));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.close();
  }
  console.log("Verified homepage questions, cited playback links, bookmarks, clipboard export, weak coverage, founder filters and retry on phone and desktop.");
} finally {
  await browser.close();
}
