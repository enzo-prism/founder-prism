import assert from "node:assert/strict";
import { watchProgress } from "../src/watchProgress.ts";

const watch = watchProgress();
assert.deepEqual(watch.sample(20.98, 0, 1, 54), []);
assert.deepEqual(watch.sample(21.98, 1000, 1, 54), []);
assert.deepEqual(watch.sample(50, 1100, 1, 54), []); // a jump
watch.interrupt(); // hidden, resting, buffering or seeking
assert.deepEqual(watch.sample(0, 40000, 1, 54), []);
assert.deepEqual(watch.sample(12.5, 52500, 1, 54), [25]);
watch.interrupt();
watch.sample(0, 53000, 1, 54);
assert.deepEqual(watch.sample(12.5, 65500, 1, 54), []); // rewatch
assert.deepEqual(watch.stats(54), { foreground_seconds: 26, watched_percent: 25 });
watch.sample(12.5, 66000, 2, 54);
assert.deepEqual(watch.sample(27, 73250, 2, 54), [50]);
assert.deepEqual(watch.sample(54, 86750, 2, 54), [75]);
assert.deepEqual(watch.stats(54), { foreground_seconds: 46.8, watched_percent: 100 });
console.log("Verified foreground playback, offset starts, seeks, interruptions, rewatches and playback rate.");
