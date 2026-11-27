import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const origin = new URL(process.argv[2] || "http://localhost:5173").origin;
const browser = await chromium.launch(
  process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
);
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    permissions: ["clipboard-read", "clipboard-write"],
    reducedMotion: "reduce",
  });
  await page.goto(origin);
  await page.locator(".card-open").first().waitFor();
  assert(
    (await page.evaluate(() => document.documentElement.scrollWidth)) <= 390,
  );
  await page
    .getByRole("heading", { level: 1, name: "Founder Prism", exact: true })
    .waitFor();
  assert.equal(await page.locator(".agent-marks li").count(), 4);
  assert.equal(await page.locator(".memory-loop").getAttribute("src"), null);
  await page.getByRole("button", { name: "Copy AI agent link" }).click();
  await page.getByRole("button", { name: "Agent link copied" }).waitFor();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    origin + "/mcp",
  );
  await page.getByRole("link", { name: "View library", exact: true }).click();
  assert.equal(new URL(page.url()).hash, "#library");
  await page.getByRole("button", { name: "Watch clip", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const video = await dialog
    .getByRole("link", { name: "Download video" })
    .getAttribute("href");
  const sample = await page.request.get(video, {
    headers: { Range: "bytes=0-31" },
  });
  assert.equal(sample.status(), 206);
  assert((await sample.body()).includes(Buffer.from("ftyp")));
  const transcript = await dialog
    .getByRole("link", { name: "Download TXT" })
    .getAttribute("href");
  assert(
    (
      await (await page.request.get(new URL(transcript, origin).href)).text()
    ).includes("hundred people"),
  );
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await page.keyboard.press("Escape");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: /Saved/ })
    .click();
  assert.equal(await page.locator(".clip-card").count(), 1);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Library", exact: true })
    .click();
  await page.getByRole("button", { name: "Popular", exact: true }).click();
  assert.equal(new URL(page.url()).searchParams.get("category"), "popular");
  await page.locator(".popular-tag").first().waitFor();
  assert.equal(
    await page.locator(".popular-tag").count(),
    await page.locator(".clip-card").count(),
  );
  await page.getByLabel("Filter by platform").selectOption("Instagram");
  assert(
    (await page.locator(".card-meta").first().innerText()).includes(
      "Instagram",
    ),
  );
  const viewCountLabel = /[\d,.]+\s+(?:post )?views/i;
  for (const label of await page.locator(".card-meta").allTextContents()) {
    assert.doesNotMatch(label, viewCountLabel);
  }
  await page.locator(".card-open").first().click();
  assert.match(await dialog.locator(".eyebrow").first().textContent(), /\bPopular\b/i);
  assert.doesNotMatch(
    await dialog.locator(".originals").innerText(),
    viewCountLabel,
  );
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Agents", exact: true }).click();
  await page
    .getByRole("heading", { name: "Founder Prism for agents." })
    .waitFor();
  console.log(
    "Verified mobile hero, clipboard, library navigation, downloads, saved clips, Popular filters and agent setup.",
  );
} finally {
  await browser.close();
}
