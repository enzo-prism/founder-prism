// Count distinct playback ranges for coverage, and real foreground seconds
// separately. Interrupting a sample never credits the gap between positions.
export function watchProgress() {
  let last: { position: number; time: number; rate: number } | undefined;
  let ranges: [number, number][] = [];
  let elapsed = 0;
  let covered = 0;
  const sent = new Set<number>();
  return {
    interrupt() { last = undefined; },
    sample(position: number, time: number, rate: number, duration: number) {
      const prev = last;
      last = { position, time, rate };
      if (!prev || rate <= 0 || rate !== prev.rate || !Number.isFinite(duration) || duration <= 0) return [];
      const delta = position - prev.position;
      const wall = (time - prev.time) / 1000;
      if (wall <= 0 || delta <= 0 || delta > wall * rate + 0.15) return [];
      elapsed += Math.min(wall, delta / rate);
      let start = prev.position, end = position;
      ranges = ranges.filter(([a, b]) => {
        if (b < start || a > end) return true;
        start = Math.min(start, a);
        end = Math.max(end, b);
        return false;
      });
      ranges.push([start, end]);
      covered = ranges.reduce((sum, [a, b]) => sum + b - a, 0);
      return [25, 50, 75].filter(mark => {
        if (covered * 100 < duration * mark || sent.has(mark)) return false;
        sent.add(mark);
        return true;
      });
    },
    stats(duration: number) {
      return {
        foreground_seconds: Math.round(elapsed * 10) / 10,
        watched_percent: duration > 0 ? Math.min(100, Math.floor(100 * covered / duration)) : 0,
      };
    },
  };
}
