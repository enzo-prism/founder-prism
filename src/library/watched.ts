// Recently opened clips, kept only in this browser for the Keep watching row.
const KEY = "founder-prism:watched";

export function readWatched(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function rememberWatched(id: string) {
  try {
    const next = [id, ...readWatched().filter((entry) => entry !== id)].slice(0, 24);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage can be unavailable (private mode, blocked site data).
  }
}
