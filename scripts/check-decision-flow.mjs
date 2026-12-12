import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import { scorePilot } from "./score-decision-pilot.mjs";

const base = new URL(process.argv[2] || "http://127.0.0.1:5419").origin;
const browser = await chromium.launch(
  process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
);
try {
  for (const width of [390, 1280]) {
    const p = await browser.newPage({
      viewport: { width, height: 844 },
      reducedMotion: "reduce",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await p.addInitScript(() =>
      localStorage.setItem("fp-analytics-consent", "denied"),
    );
    await p.goto(base);
    await p
      .getByRole("link", { name: "Decision briefs", exact: true })
      .first()
      .click();
    await p
      .getByRole("link", {
        name: /Should I hire an operator while demand is uneven/,
      })
      .click();
    await expect(
      p.getByRole("heading", { name: "What remains open" }),
    ).toBeVisible();
    const source = p.getByRole("link", { name: "Watch at 0:10" }).first();
    assert.equal(
      new URL(await source.getAttribute("href"), base).searchParams.get("t"),
      "10.18",
    );
    await source.click();
    await expect(p.getByRole("dialog").first()).toBeVisible();
    await p.goBack();
    await p.getByText("Apply this to my decision", { exact: true }).click();
    await p
      .getByLabel("My constraint")
      .fill("Private constraint for browser test");
    await p
      .getByRole("button", { name: "Copy my decision and evidence" })
      .click();
    const edited = await p.evaluate(() => navigator.clipboard.readText());
    assert(edited.includes("Private constraint for browser test"));
    assert(edited.includes("Source material only") && !edited.includes("Suggested experiment (inference)"));
    await p.getByRole("button", { name: "Copy public example link" }).click();
    assert.equal(
      new URL(await p.evaluate(() => navigator.clipboard.readText())).pathname,
      "/decisions/hire-an-operator",
    );
    await p
      .getByRole("link", { name: "Search with a different constraint" })
      .click();
    await expect(p.getByLabel("What are you choosing between?")).toHaveValue(
      "Should I hire an operator while demand is uneven?",
    );
    await p
      .getByLabel("What are you choosing between?")
      .fill("How do I get my first 100 customers?");
    await p.getByRole("button", { name: "Find evidence" }).click();
    await expect(
      p.getByRole("link", { name: "Watch at 0:11" }).first(),
    ).toBeVisible();
    const constrained = "The checkout sometimes charges twice. Ship now or spend another week on polish?";
    await p.getByLabel("What are you choosing between?").fill(constrained);
    await p.getByRole("button", { name: "Find evidence" }).click();
    await expect(p.getByText(/Related evidence · check/)).toBeVisible();
    await expect(p.getByText(/Pause any affected checkout/)).toBeVisible();
    await expect(p.getByRole("button", { name: "Copy public example link" })).toHaveCount(0);
    await p.getByRole("button", { name: "Copy cited brief" }).click();
    const memo = await p.evaluate(() => navigator.clipboard.readText());
    assert(memo.includes("charges twice") && memo.includes("Transcript status") && memo.includes("Clip credit"));
    await p.getByRole("link", { name: "Compare answers", exact: true }).click();
    await p.getByLabel("Participant code").fill("P01");
    await p
      .getByLabel("Decision", { exact: true })
      .fill("A synthetic test decision");
    await p
      .getByLabel("Alternatives and constraint")
      .fill("Option one or option two under a time limit");
    await p
      .getByLabel("Evidence from the decision brief")
      .fill("Test evidence");
    await p
      .getByLabel("Usual assistant answer")
      .fill("Synthetic baseline proposal");
    await p
      .getByLabel("Answer with evidence")
      .fill("Synthetic alternative proposal");
    await p
      .getByRole("button", { name: "Randomize and hand to reviewer" })
      .click();
    const first = await p.locator(".pilot-answer").first().innerText();
    await p.reload();
    await expect(p.locator(".pilot-answer").first()).toHaveText(first);
    await p
      .getByLabel("Your preference")
      .selectOption(first.includes("alternative") ? "a" : "b");
    await p.getByLabel("Effect on your next action").selectOption("Sharpened");
    await p
      .getByLabel("What specifically made the difference?")
      .fill("Private participant feedback");
    await p.getByRole("button", { name: "Save rating and reveal" }).click();
    await expect(
      p.getByText("You preferred the answer with Founder Prism evidence."),
    ).toBeVisible();
    await p.getByText("Export pilot results", { exact: true }).click();
    const downloading = p.waitForEvent("download");
    await p.getByRole("button", { name: "Download results" }).click();
    const file = await downloading;
    const body = await readFile(await file.path(), "utf8");
    assert(
      !body.includes("Private participant feedback") &&
        !body.includes("Synthetic alternative"),
    );
    const batch = JSON.parse(body);
    assert.equal(scorePilot([batch, batch]).evidencePreferred, 1);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.close();
  }
  console.log(
    "Decision briefs, timestamped watch links, adaptation, private exports and blind pilot passed on phone and desktop widths.",
  );
} finally {
  await browser.close();
}
