// Supply one added, changed or deleted canonical URL per line after it goes live.
import { SITE_ORIGIN } from "../shared/seo.mjs";

const key = process.env.INDEXNOW_KEY;
if (!key || !/^[a-zA-Z0-9-]{8,128}$/.test(key)) throw new Error("Set INDEXNOW_KEY to the production verification key.");
let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;
const urlList = [...new Set(input.split(/\s+/).filter(Boolean))];
if (!urlList.length || urlList.length > 10000) throw new Error("Provide between one and 10,000 changed URLs.");
for (const value of urlList) {
  const url = new URL(value);
  if (url.origin !== SITE_ORIGIN || url.username || url.password || url.hash) throw new Error("Expected canonical Founder Prism URLs.");
}
const keyLocation = SITE_ORIGIN + "/" + key + ".txt";
const proof = await fetch(keyLocation);
if (!proof.ok || (await proof.text()).trim() !== key) throw new Error("The live site is not serving the configured verification file.");
const result = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8", "user-agent": "FounderPrism-IndexNow/1.0" },
  body: JSON.stringify({ host: new URL(SITE_ORIGIN).host, key, keyLocation, urlList }),
});
if (!result.ok) throw new Error("IndexNow returned HTTP " + result.status);
console.log("IndexNow received " + urlList.length + " changed URLs (HTTP " + result.status + ").");
