import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const origin = new URL(process.argv[2] || "http://localhost:5173").origin;
const browser = await chromium.launch(
  process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
);
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(origin);
  await page.locator(".card-open").first().waitFor();
  assert(
    (await page.evaluate(() => document.documentElement.scrollWidth)) <= 390,
  );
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
  await page.getByRole("link", { name: "Agents", exact: true }).click();
  await page
    .getByRole("heading", { name: "Founder Prism for agents." })
    .waitFor();
  console.log(
    "Verified mobile layout, video and transcript downloads, saved clips, and agent setup.",
  );
} finally {
  await browser.close();
}
