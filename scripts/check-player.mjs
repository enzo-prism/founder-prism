import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "@playwright/test";

const origin = new URL(process.argv[2] || "http://localhost:5173").origin;
const catalog = await (await fetch(origin + "/data/catalog.json")).json();
const clip = catalog.find(
  (item) =>
    item.sources.length > 1 && item.seconds > 45 && item.segments.length > 4,
);
const deepLink = origin + "/?clip=" + clip.id + "&t=4";
const engines = { chromium, firefox, webkit };

async function verifyByteRanges() {
  const copies = await (
    await fetch(origin + "/data/playback-copies.json")
  ).json();
  const [id, copy] = Object.entries(copies)[0];
  const source = catalog
    .flatMap((entry) => entry.sources)
    .find(
      (entry) =>
        (entry.platform === "TikTok" ? "tt-" : "ig-") + entry.id === id,
    );
  for (const [format, bytes] of [
    ["", source.bytes],
    ["&format=avc", copy.bytes],
  ]) {
    const url = origin + "/api/video?id=" + id + format;
    const head = await fetch(url, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(Number(head.headers.get("Content-Length")), bytes);
    for (const [range, start, end] of [
      ["bytes=0-1", 0, 1],
      ["bytes=16384-16447", 16384, 16447],
      ["bytes=-64", bytes - 64, bytes - 1],
    ]) {
      const response = await fetch(url, { headers: { Range: range } });
      assert.equal(response.status, 206);
      assert.equal(
        response.headers.get("Content-Range"),
        "bytes " + start + "-" + end + "/" + bytes,
      );
      assert.equal((await response.arrayBuffer()).byteLength, end - start + 1);
    }
    const invalid = await fetch(url, {
      headers: { Range: "bytes=" + bytes + "-" },
    });
    assert.equal(invalid.status, 416);
  }
  console.log("Verified original and playback byte ranges.");
}

async function verify(engineName) {
  const engine = engines[engineName];
  const browser = await engine.launch(
    engine === chromium && process.env.CHROME_CHANNEL
      ? { channel: process.env.CHROME_CHANNEL }
      : {},
  );
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 850 },
    });
    const media = page.locator(".player-pane video");
    const sample = () =>
      media.evaluate((v) => ({
        time: v.currentTime,
        paused: v.paused,
        rate: v.playbackRate,
        muted: v.muted,
        captions: v.textTracks[0].mode,
      }));
    await page.goto(deepLink);
    await page.waitForFunction(
      () => document.querySelector(".player-pane video")?.currentTime >= 3.9,
    );
    await media.evaluate((v) => {
      v.pause();
      v.currentTime = 11;
      v.playbackRate = 1.5;
      v.muted = true;
      v.textTracks[0].mode = "showing";
    });
    await page.waitForFunction(
      () => !document.querySelector(".player-pane video").seeking,
    );
    const version = page.getByRole("combobox", { name: /^Video version/ });
    await version.click();
    await page.getByRole("option", { name: clip.sources[1].platform })
      .filter({ has: page.locator(`time[datetime="${clip.sources[1].date}"]`) }).click();
    await page.waitForFunction(
      () => document.querySelector(".player-pane video")?.currentTime >= 10.9,
    );
    const state = await sample();
    assert(
      state.paused &&
        Math.abs(state.time - 11) < 0.25 &&
        state.rate === 1.5 &&
        state.muted &&
        state.captions === "showing",
      JSON.stringify(state),
    );
    await page.locator(".cue-row").nth(2).click();
    const cue = clip.segments[2].t;
    await page.waitForFunction((t) => {
      const v = document.querySelector(".player-pane video");
      return v && !v.paused && v.currentTime > t + 0.25;
    }, cue);
    await version.click();
    await page.getByRole("option", { name: clip.sources[0].platform })
      .filter({ has: page.locator(`time[datetime="${clip.sources[0].date}"]`) }).click();
    await page.waitForFunction((t) => {
      const v = document.querySelector(".player-pane video");
      return v && !v.paused && v.currentTime > t + 0.5;
    }, cue);
    const previousMedia = await media.elementHandle();
    await page.keyboard.press("Escape");
    await media.waitFor({ state: "detached" });
    assert(
      await previousMedia.evaluate((v) => v.paused && !v.hasAttribute("src")),
    );
    await previousMedia.dispose();
    await page.close();
    const failure = await browser.newPage();
    let serveVideo = false;
    await failure.route(/\/api\/video\?|\.public\.blob\.vercel-storage\.com\/avc\//, (route) =>
      serveVideo
        ? route.continue()
        : route.fulfill({
            status: 503,
            contentType: "text/plain",
            body: "Unavailable",
          }),
    );
    await failure.goto(deepLink, { waitUntil: "domcontentloaded" });
    const retry = failure.getByRole("button", { name: "Retry video" });
    await retry.waitFor();
    await failure.locator("iframe[title^='Archive player']").waitFor();
    serveVideo = true;
    await retry.click();
    await failure.waitForFunction(() => {
      const v = document.querySelector(".player-pane video");
      return v && v.currentTime > 4.25 && !v.paused;
    });
    await failure.close();

    const phone = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    await phone.addInitScript(() => {
      Object.defineProperty(document, "fullscreenEnabled", { value: false });
      Object.defineProperty(
        HTMLVideoElement.prototype,
        "webkitEnterFullscreen",
        { value: undefined },
      );
    });
    await phone.goto(origin + "/?founder=Brian%20Chesky#library");
    await phone.locator(".card-open").first().tap();
    const details = phone.getByRole("button", { name: "Clip details" });
    await details.waitFor();
    const bounds = await phone.locator(".player-pane").boundingBox();
    assert(
      bounds &&
        Math.abs(bounds.x) < 1 &&
        Math.abs(bounds.y) < 1 &&
        bounds.width >= 389 &&
        bounds.height >= 840,
      JSON.stringify(bounds),
    );
    await phone.waitForFunction(
      () => document.querySelector(".player-pane video")?.currentTime > 0.25,
    );
    await phone.evaluate(
      () => (window.testVideo = document.querySelector(".player-pane video")),
    );
    await phone.setViewportSize({ width: 844, height: 390 });
    await details.tap();
    assert(
      await phone.evaluate(
        () => window.testVideo === document.querySelector(".player-pane video"),
      ),
    );
    await phone.getByRole("link", { name: "Download transcript" }).waitFor();
    console.log(
      engineName +
        " passed playback, seeking, version changes, recovery, and phone rotation.",
    );
  } finally {
    await browser.close();
  }
}

await verifyByteRanges();
const results = await Promise.allSettled(
  (process.env.BROWSERS || "chromium,firefox,webkit").split(",").map(verify),
);
for (const result of results) {
  if (result.status === "rejected") {
    console.error(result.reason);
    process.exitCode = 1;
  }
}
