// One clip as Markdown for AI agents: who, when, links back to the exact
// moment, and the transcript with speaker names. The server serves it at
// /clips/<id>.md and the clip view copies the same text, so both agree.

export const clock = (seconds) =>
  Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");

const speakerPattern = /^([^:]{2,60}):\s+/;
const genericSpeaker = (name) =>
  /^Speaker [A-Z] \(unidentified\)$/.test(name) || name === "Unassigned speaker";

/**
 * Splits "Name: words" cue prefixes into a speaker, labelled once per change
 * and only when more than one voice speaks.
 * @param {{ t: number, text: string }[]} cues
 * @param {(name: string) => boolean} isSpeaker
 */
export function speakerLines(cues, isSpeaker) {
  let current = null;
  const rows = cues.map((cue) => {
    const match = speakerPattern.exec(cue.text);
    let text = cue.text;
    if (match && (isSpeaker(match[1]) || genericSpeaker(match[1]))) {
      current = match[1]
        .replace(/ \(unidentified\)$/, "")
        .replace("Unassigned speaker", "Unknown speaker");
      text = cue.text.slice(match[0].length);
    }
    return { t: cue.t, text, speaker: current };
  });
  const voices = new Set(rows.map((row) => row.speaker).filter(Boolean));
  return rows.map((row, i) => ({
    ...row,
    label:
      voices.size > 1 && row.speaker && row.speaker !== rows[i - 1]?.speaker
        ? row.speaker
        : null,
  }));
}

export const clipUrl = (base, id, at) =>
  base + "/?clip=" + id + (Math.floor(at) > 0 ? "&t=" + Math.floor(at) : "");
export const markdownUrl = (base, id, at) =>
  base + "/clips/" + id + ".md" + (Math.floor(at) > 0 ? "?t=" + Math.floor(at) : "");

const longDate = (date) => {
  const d = new Date(date + "T12:00:00Z");
  return Number.isNaN(d.getTime())
    ? date
    : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
};

/** The cue playing at `at`, plus the one after it for context. */
export function momentOf(lines, at) {
  if (!(at > 0) || !lines.length) return null;
  let index = 0;
  // Links round down to whole seconds, so a cue starting within the next
  // second still counts as playing.
  for (let i = 0; i < lines.length; i++) if (lines[i].t < at + 1) index = i;
  return lines.slice(index, index + 2);
}

/**
 * @param {{
 *   clip: { id: string, people: string[], date: string, seconds: number, credit?: string, review?: string, sources: { platform: string, url?: string }[] },
 *   title: string,
 *   cues: { t: number, text: string }[],
 *   base: string,
 *   at?: number,
 *   companyOf?: (name: string) => string | undefined,
 * }} input
 */
export function clipMarkdown({ clip, title, cues, base, at = 0, companyOf = () => undefined }) {
  const lines = speakerLines(cues, (name) => clip.people.includes(name) || !!companyOf(name));
  const who = clip.people
    .map((name) => {
      const company = companyOf(name);
      return company ? name + " (" + company + ")" : name;
    })
    .join(", ");
  const out = ["# " + title, ""];
  if (who) out.push("Founders: " + who);
  out.push(
    "Date: " + longDate(clip.date) + (clip.seconds > 0 ? " · Length: " + clock(clip.seconds) : ""),
    "Watch: " + clipUrl(base, clip.id),
  );
  const moment = momentOf(lines, at);
  if (moment) out.push("Linked moment: " + clock(at) + " — " + clipUrl(base, clip.id, at));
  for (const source of clip.sources)
    if (source.url) out.push("Original (" + source.platform + "): " + source.url);
  if (clip.credit) out.push("Credit: " + clip.credit);
  if (clip.review) out.push("Review: " + clip.review);
  if (moment) {
    out.push("", "## At " + clock(at), "");
    for (const line of moment)
      out.push("> [" + clock(line.t) + "] " + (line.speaker ? line.speaker + ": " : "") + line.text);
  }
  out.push("", "## Transcript", "");
  if (!lines.length) out.push("This clip has no spoken words.");
  else {
    out.push("Machine transcript. Times are minutes:seconds into the clip; add &t=<seconds> to the watch link to open that moment.");
    if (lines.some((line) => /^Speaker [A-Z]$|^Unknown speaker$/.test(line.speaker ?? "")))
      out.push(
        "Speaker letters mark voices not matched to a named person, so attribute their words as \"in a clip credited to " +
          (clip.people.join(" and ") || "the archive") +
          "\" rather than naming who said them.",
      );
    out.push("");
    for (const line of lines)
      out.push("[" + clock(line.t) + "] " + (line.label ? "**" + line.label + ":** " : "") + line.text);
  }
  out.push(
    "",
    "---",
    "From Founder Prism (" + base + "), a free archive of founder video clips with transcripts.",
    "AI agents can search every clip through the public MCP server at " + base + "/mcp (no key or sign-in).",
    "",
  );
  return out.join("\n");
}
