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
  const menu = page.getByRole("button", { name: "More pages" });
  const drawer = page.getByRole("dialog", { name: "Founder Prism" });
  const tabs = page.getByRole("navigation", { name: "Tabs" });
  // The tab bar is in reach from the first screen; the top bar stays quiet.
  await tabs.waitFor();
  assert.equal(await tabs.getByRole("link").count(), 4);
  assert.equal(
    await page.locator(".mobile-bar").evaluate((el) => getComputedStyle(el).opacity),
    "0",
  );
  assert.equal(await page.locator(".site-header").isVisible(), false);
  const hero = page.getByRole("region", { name: "Founder Prism", exact: true });
  const statement = hero.getByRole("heading", {
    level: 1,
    name: "History’s greatest founders, organized.",
    exact: true,
  });
  assert.equal(await hero.locator("h1").count(), 1);
  assert.equal(await page.title(), "Founder Prism — History’s Greatest Founders, Organized");
  assert.equal(
    await page.locator('meta[name="description"]').getAttribute("content"),
    "1,300+ short clips of firsthand advice from history’s greatest founders — with full transcripts and a free public MCP server for your AI agent.",
  );
  await statement.click();
  await menu.click();
  await drawer.waitFor();
  await page.waitForFunction(() => {
    const drawer = document.querySelector(".mobile-drawer");
    return drawer && !drawer.hasAttribute("data-starting-style");
  });
  // More opens a sheet from the bottom edge.
  const panel = await drawer.boundingBox();
  assert(panel && Math.abs(panel.x) < 1 && panel.width >= 389 && Math.abs(panel.y + panel.height - 844) < 2);
  await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "hidden" });
  assert(await menu.evaluate((el) => el === document.activeElement));
  await page.reload();
  await page.evaluate(() => window.scrollTo(0, 90));
  await page.waitForFunction(() => document.querySelector(".mobile-bar")?.dataset.quiet === "false");
  assert.equal(await tabs.getByRole("link", { name: "MCP" }).getAttribute("href"), "/mcp");
  // Founders lives in the More sheet.
  await menu.click();
  await drawer.getByRole("link", { name: "Founders" }).click();
  await page.getByRole("heading", { name: "Founders", exact: true }).waitFor();
  await page.goto(origin);
  await page.locator(".card-open").first().waitFor();
  assert(
    (await page.evaluate(() => document.documentElement.scrollWidth)) <= 390,
  );
  await statement.waitFor();
  for (const [slug, name] of Object.entries({
    grok: "Grok Bot",
    muse: "Muse",
    claude: "Claude",
    codex: "Codex",
  })) {
    await page.getByRole("link", { name: name + " setup guide" }).click();
    assert.equal(new URL(page.url()).pathname, "/agents/" + slug);
    await page
      .getByRole("heading", { name: "Connect " + name, level: 1 })
      .waitFor();
    assert.equal(
      await page
        .getByRole("link", { name: "Download catalog" })
        .getAttribute("href"),
      origin + "/data/catalog.json",
    );
    await page.goBack();
  }
  const quotes = await (
    await page.request.get(origin + "/data/quotes.json")
  ).json();
  const handpicked = page.locator('.shelf[data-variant="feature"]');
  const startingBylines = await handpicked
    .locator(".clip-card")
    .evaluateAll((cards) =>
      cards.flatMap((card) =>
        [...card.querySelectorAll(".card-byline")].map(
          (line) => line.firstChild.textContent,
        ),
      ),
    );
  assert.equal(new Set(startingBylines).size, startingBylines.length);
  const picks = await (await page.request.get(origin + "/data/everyone.json")).json();
  assert.deepEqual(await handpicked.locator(".clip-card h3").allTextContents(), picks.map((p) => p.topicLabel));
  assert.equal(await handpicked.locator('.clip-card img[src^="/portraits/"]').count(), picks.length);
  const topicData = await (await page.request.get(origin + "/data/topics.json")).json();
  const shelfTitles = await page.locator(".shelf h3[id]").allTextContents();
  for (const topic of topicData.topics)
    assert(shelfTitles.includes(topic.title), "missing shelf " + topic.title);
  const hiring = page.locator(".shelf", { has: page.getByRole("heading", { name: "Hiring & building the team" }) });
  await hiring.getByRole("button", { name: /^See all/ }).click();
  assert.equal(new URL(page.url()).searchParams.get("topic"), "hiring");
  const hiringCount = Object.values(topicData.clips).filter((c) => c.s >= 1 && c.t.includes("hiring")).length;
  assert.equal(await page.locator(".archive-count").innerText(), hiringCount + " clips");
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.locator(".shelf").first().waitFor();
  await page.getByRole("link", { name: /Browse all .* clips/ }).click();
  const fullCatalog = await (await page.request.get(origin + "/data/catalog.json")).json();
  assert.equal(await page.locator(".archive-count").innerText(), fullCatalog.length.toLocaleString("en-US") + " clips");
  const offShelf = fullCatalog.find((clip) => !picks.some((pick) => pick.clipId === clip.id));
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search clips by founder, company or transcript" }).fill(offShelf.title);
  const offShelfMeta = topicData.clips[offShelf.id];
  const offShelfHeading = offShelfMeta.s >= 1 ? offShelfMeta.h : offShelf.title;
  await page.getByRole("heading", { name: offShelfHeading, exact: true }).first().waitFor();
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByRole("heading", { name: picks[0].topicLabel, exact: true }).waitFor();
  assert.equal(await page.locator(".clip-card h3").first().innerText(), picks[0].topicLabel);
  const companies = await (
    await page.request.get(origin + "/data/founder-companies.json")
  ).json();
  const reel = page.getByRole("region", { name: "Founder quotes" });
  const shown = [];
  for (let index = 0; index <= quotes.length; index++) {
    const byline = reel.locator("figcaption a");
    const url = await byline.getAttribute("href");
    const quote = quotes.find((entry) => entry.url === url);
    assert(quote);
    assert(
      (await byline.innerText()).includes(companies[quote.founder].company),
    );
    shown.push(url);
    await reel.getByRole("button", { name: "Next quote" }).click();
  }
  assert.equal(new Set(shown.slice(0, quotes.length)).size, quotes.length);
  assert.notEqual(shown.at(-1), shown.at(-2));
  await menu.click();
  await drawer
    .getByRole("navigation")
    .getByRole("link", { name: "About" })
    .click();
  await page
    .getByRole("heading", { level: 1, name: "About Founder Prism" })
    .waitFor();
  await page.goBack();
  assert.equal(await page.locator(".card-meta").count(), 0);
  const art = page.locator(".cortex-canvas");
  await art.scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () => document.querySelector(".cortex-canvas")?.dataset.state === "live",
  );
  assert(await art.evaluate((c) => c.width > 0 && c.height > 0));
  assert.equal(await page.locator(".memory-art button").count(), 0);
  await page.getByRole("button", { name: "Copy server URL" }).click();
  await page.getByRole("button", { name: "Server URL copied" }).waitFor();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    origin + "/mcp",
  );
  await page.getByRole("link", { name: "Browse the library", exact: true }).click();
  assert.equal(new URL(page.url()).hash, "#library");
  await page.getByRole("button", { name: "Watch clip", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const details = dialog.getByRole("button", { name: "Clip details" });
  await details.waitFor();
  await details.click();
  const video = await dialog
    .getByRole("link", { name: "Download video" })
    .getAttribute("href");
  const sample = await page.request.get(video, {
    headers: { Range: "bytes=0-31" },
  });
  assert.equal(sample.status(), 206);
  assert((await sample.body()).includes(Buffer.from("ftyp")));
  const transcript = await dialog
    .getByRole("link", { name: "Download transcript" })
    .getAttribute("href");
  assert(
    (
      await (await page.request.get(new URL(transcript, origin).href)).text()
    ).includes("hundred people"),
  );
  assert.equal(await dialog.getByRole("button", { name: /^save/i }).count(), 0);
  await page.keyboard.press("Escape");
  await menu.click();
  assert.equal(await drawer.getByRole("link", { name: "Saved" }).count(), 0);
  await drawer.getByRole("link", { name: "Library", exact: true })
    .click();
  await page.getByRole("button", { name: "Popular", exact: true }).click();
  assert.equal(new URL(page.url()).searchParams.get("category"), "popular");
  await page.locator(".popular-tag").first().waitFor();
  assert.equal(
    await page.locator(".popular-tag").count(),
    await page.locator(".clip-card").count(),
  );
  assert.equal(await page.locator(".filter-row select").count(), 0);
  await page.locator(".card-open").first().click();
  await details.click();
  assert.equal(
    await dialog.locator(".detail-popular").textContent(),
    "Popular",
  );
  assert.doesNotMatch(
    await dialog.innerText(),
    /From the archive|Alternate player|Open video|On-screen credits|Machine transcript|[\d,.]+\s+(?:post )?views/i,
  );
  await page.keyboard.press("Escape");
  await menu.click();
  await drawer.getByRole("link", { name: "Agents", exact: true }).click();
  await page
    .getByRole("heading", { name: "Founder Prism for agents." })
    .waitFor();
  const catalog = await (await page.request.get(origin + "/data/catalog.json")).json();
  for (const name of ["Steve Jobs", "Elon Musk", "Naval Ravikant"]) {
    const credited = catalog.filter((clip) => clip.people.includes(name));
    await page.goto(origin + "/?founder=" + encodeURIComponent(name));
    const cards = page.locator(".clip-card");
    await cards.first().waitFor();
    const more = page.getByRole("button", { name: "Show more clips" });
    while (await more.isVisible()) await more.click();
    assert.equal(await cards.count(), credited.length, name);
    assert.deepEqual(
      (await cards.locator(".cover-art img").evaluateAll((images) =>
        images.map((img) => img.getAttribute("src")),
      )).sort(),
      credited.map((c) => "/stills/" + c.id + ".webp").sort(),
    );
    const shared = credited.find((clip) => clip.people.length > 1);
    assert(shared);
    await page.goto(origin + "/?clip=" + shared.id);
    const player = page.locator("video[controls]");
    await player.waitFor();
    const image = "/stills/" + shared.id + ".webp";
    assert.equal(await player.getAttribute("poster"), image);
    assert.equal((await page.request.get(origin + image)).status(), 200);
  }
  await page.goto(origin + "/mcp");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const preview = page.getByRole("button", { name: "Preview MCP App" }).first();
  await preview.waitFor();
  await page.route("**/mcp", route => route.fulfill({ status: 503, body: "Unavailable" }), { times: 1 });
  await preview.click();
  await page.getByRole("alert").filter({ hasText: "Couldn’t load this clip" }).waitFor();
  await preview.click();
  await page.waitForFunction(() => document.querySelector(".mcp-app-preview video")?.readyState >= 2);
  assert.equal(await page.locator(".mcp-error").count(), 0);
  await page.getByRole("tab", { name: /Compare founders/ }).click();
  assert.equal(await page.locator(".mcp-answer, .mcp-app-preview").count(), 0);
  await page.getByLabel("Founders to compare").fill("Airbnb");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Enter 2–5 founders" }).waitFor();
  await page.getByLabel("Founders to compare").fill("Airbnb, Steve Jobs");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.locator(".mcp-compare-group").first().waitFor();
  assert.equal(await page.locator(".mcp-compare-group").count(), 2);
  await page.goto(origin + "/#agents");
  await page.locator(".agent-stage[data-vertical]").waitFor();
  await page.setViewportSize({ width: 960, height: 800 });
  await page.locator(".agent-stage:not([data-vertical])").waitFor();
  const muse = page.getByRole("link", { name: "Muse setup guide" });
  const claude = page.getByRole("link", { name: "Claude setup guide" });
  await muse.focus();
  const label = await muse.locator(".agent-name").boundingBox();
  const tile = await claude.locator(".agent-tile").boundingBox();
  assert(label && tile && tile.y - (label.y + label.height) >= 16,
    "Muse's caption needs clearance above the Claude tile");
  console.log(
    "Verified mobile hero, clipboard, library navigation, downloads, Popular filters, agent setup, MCP preview recovery and founder comparison.",
  );
} finally {
  await browser.close();
}
