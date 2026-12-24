import quotes from "../../public/data/quotes.json";
import picks from "../../public/data/everyone.json";
import { portraitCredits } from "../portraitCredits";
import { companies } from "../companyCredits";

// Counted from the catalog when the site is built (vite.config.ts).
declare const __ARCHIVE__: { clips: number; people: number; words: number };
export const archive = __ARCHIVE__;
export const number = (n: number) => n.toLocaleString("en-US");

declare const __QUOTE_VIDEOS__: Record<string, string | undefined>;

const clock = (seconds: number) => Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");

// Every line is a verified quote from public/data/quotes.json.
const spoken = (names: string[]) =>
  names.flatMap((name) => {
    const quote = quotes.find((q) => q.founder === name);
    const image = portraitCredits.get(name)?.image;
    return quote && image
      ? [{
          name, image, company: companies.get(name)?.company, text: quote.text, url: quote.url,
          video: __QUOTE_VIDEOS__[quote.clipId], at: quote.at, end: quote.end, time: clock(quote.at),
        }]
      : [];
  });

// Founders who rush past in the tunnel.
export const voices = spoken([
  "Jeff Bezos", "Naval Ravikant", "Jony Ive", "MrBeast", "Vinod Khosla", "Richard Branson",
  "Brian Armstrong", "Mel Robbins", "Travis Kalanick", "Seth Godin", "Jack Dorsey",
]);

// Founders who stop and speak, built from the brain's own points.
export const faces = spoken(["Steve Jobs", "Melanie Perkins", "Jensen Huang", "Brian Chesky", "Rick Rubin"]);

const portraitsOf = (names: string[]) => names.flatMap((name) => portraitCredits.get(name)?.image ?? []);
/** The people in the last scene, and the three who fit on a phone. */
export const room = {
  wide: portraitsOf(["Rick Rubin", "Melanie Perkins", "Steve Jobs", "Jensen Huang", "Brian Chesky"]),
  narrow: portraitsOf(["Melanie Perkins", "Steve Jobs", "Jensen Huang"]),
};

export const beats = [
  { count: archive.clips, unit: "clips", line: "The moments worth saving from founder interviews." },
  { count: archive.people, unit: "voices", line: "Founders, investors and builders, in their own words." },
  { count: Math.floor(archive.words / 1000) * 1000, unit: "words", line: "Every one transcribed, timed and ready for your agent." },
];

const evidence = (founder: string) => {
  const quote = quotes.find((q) => q.founder === founder)!;
  return {
    founder,
    company: companies.get(founder)?.company,
    image: portraitCredits.get(founder)?.image,
    text: quote.text,
    url: quote.url,
    time: clock(quote.at),
  };
};

// An illustrated answer. The quotes are real; the two answers are examples.
export const comparison = {
  question: "A giant just entered our market. What do we do?",
  plain:
    "Focus on your unique value proposition, listen to your customers, and stay agile. Consider running a SWOT analysis to find your competitive advantages.",
  lead: "Don’t meet them head on. Tony Xu built DoorDash against bigger rivals:",
  quote: evidence("Tony Xu"),
  close: "So pick the customers they can’t afford to serve well, and win those first.",
};

export const questions = [
  "How do I find product-market fit?",
  "How do I compete with a much bigger company?",
  "Should I give up on my startup?",
];

const portraitOf = (name: string) => portraitCredits.get(name)?.image;

// Things to ask an agent once it is connected, each with a line the archive
// returns for it. Lines are verbatim from the clip's transcript.
export const jobs = [
  {
    title: "Settle an argument",
    prompt: "My cofounder wants to raise prices and I don’t. Use Founder Prism to compare what founders say on both sides, then tell me what would change your mind.",
    tool: "compare_founders",
    cite: {
      who: "Alex Hormozi", image: portraitOf("Alex Hormozi"),
      text: "…price being the single strongest lever on profits in any kind of business…",
      url: "/?clip=tt-7655534088970997006&t=24.08", time: "0:24",
    },
  },
  {
    title: "Decide with evidence",
    prompt: "Should we raise a round now or stay lean for a year? Write me a decision brief from Founder Prism with the strongest case for each and one cheap experiment.",
    tool: "decision_brief",
    cite: {
      who: "In a clip with Elad Gil", image: portraitOf("Elad Gil"),
      text: "the very best companies are almost always incredibly capital efficient.",
      url: "/?clip=ig-18035538332702297&t=0", time: "0:00",
    },
  },
  {
    title: "Hire like you mean it",
    prompt: "Use Founder Prism to find what founders look for in first hires. Turn it into five interview questions, and cite the moment behind each one.",
    tool: "find_advice",
    cite: {
      who: "Mark Zuckerberg", image: portraitOf("Mark Zuckerberg"),
      text: "if they don't really believe in it, then they're not gonna really work hard",
      url: "/?clip=tt-7592267725062311198&t=46.14", time: "0:46",
    },
  },
  {
    title: "Study one mind",
    prompt: "Pull Jensen Huang’s clips on hardship from Founder Prism, read the transcripts, and turn them into a talk I can give my team on Monday.",
    tool: "get_transcript",
    cite: {
      who: "Jensen Huang", image: portraitOf("Jensen Huang"),
      text: "to be CEO is a lifetime of sacrifice",
      url: "/?clip=tt-7651421349176462605&t=0", time: "0:00",
    },
  },
];

export const reel = picks.flatMap((pick) => {
  const image = portraitCredits.get(pick.founder)?.image;
  return image ? [{ id: pick.clipId, founder: pick.founder, title: pick.title, image }] : [];
});
