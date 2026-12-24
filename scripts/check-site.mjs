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
    name: "Give your agent a founder’s brain.",
    exact: true,
  });
  assert.equal(await hero.locator("h1").count(), 1);
  assert.equal(await page.title(), "Founder Prism — Give Your AI Agent a Founder’s Brain");
  assert.equal(
    await page.locator('meta[name="description"]').getAttribute("content"),
    "Connect Claude, ChatGPT, Codex or Cursor to 1,300+ clips of real founder advice. Every answer carries the exact quote and the second it was said. Free, no key.",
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
  await statement.waitFor();
  await page.evaluate(() => window.scrollTo(0, 90));
  await page.waitForFunction(() => document.querySelector(".mobile-bar")?.dataset.quiet === "false");
  assert.equal(await tabs.getByRole("link", { name: "MCP" }).getAttribute("href"), "/mcp");
  // Founders lives in the More sheet.
  await menu.click();
  await drawer.getByRole("link", { name: "Founders" }).click();
  await page.getByRole("heading", { name: "Founders", exact: true }).waitFor();
  // Each act of the story is on the page, and none spills sideways.
  await page.goto(origin);
  await statement.waitFor();
  for (const name of [
    "Same question. Through the prism.",
    "Ask them something hard.",
    "One address. Every agent.",
    "Then give it real work.",
    "Or watch for yourself.",
  ])
    await page.getByRole("heading", { level: 2, name }).waitFor();
  assert((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  await page.waitForFunction(() => document.querySelector(".stage canvas")?.dataset.state === "live");
  await page.getByRole("button", { name: "Copy server URL" }).first().click();
  await page.getByText("Copied", { exact: true }).first().waitFor({ state: "attached" });
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), origin + "/mcp");
  // Founders say their lines, and each one links to its moment.
  const cast = page.getByRole("region", { name: "In their own words" });
  assert.equal(await cast.getByRole("figure").count(), 5);
  assert.equal(await cast.getByRole("button", { name: "Hear them say it" }).count(), 5);
  assert.equal(await cast.locator('a[href^="/?clip="]').count(), 5);
  // The homepage question box makes a real find_advice call.
  await page.getByRole("button", { name: "How do I compete with a much bigger company?" }).click();
  await page.locator(".ask-results li").first().waitFor();
  assert.equal(await page.locator(".ask-results li").count(), 3);
  assert.match(await page.getByRole("link", { name: /Watch at/ }).first().getAttribute("href"), /^\/\?clip=.+&t=/);
  // Addresses from before the library had its own page still open it.
  for (const [old, now] of [
    ["/#library", "/library"],
    ["/?topic=hiring#library", "/library?topic=hiring"],
    ["/?q=pricing", "/library?q=pricing"],
    ["/?view=saved", "/library"],
    ["/#search", "/library#search"],
  ]) {
    await page.goto("about:blank");
    await page.goto(origin + old);
    await page.locator(".card-open").first().waitFor();
    assert.equal(page.url(), origin + now);
  }
  await page.goto(origin + "/agents");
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
  await page.goto(origin + "/library");
  await page.locator(".card-open").first().waitFor();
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
    await page.goto(origin + "/library?founder=" + encodeURIComponent(name));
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
  // With motion on, the pinned scenes follow the scroll and stay in frame.
  const film = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await film.goto(origin + "/#agents");
  const hub = film.getByRole("heading", { name: "One address. Every agent." });
  await film.waitForFunction(() => Number(document.querySelector(".hub")?.style.opacity) > 0.9);
  const place = await hub.boundingBox();
  assert(place && place.y > 0 && place.y < 800);
  assert((await film.evaluate(() => document.documentElement.scrollWidth)) <= 1280);
  await film.close();
  console.log(
    "Verified homepage story, live question, clipboard, old library links, library navigation, downloads, Popular filters, agent setup, MCP preview recovery and founder comparison.",
  );
} finally {
  await browser.close();
}
