import quotes from "../../public/data/quotes.json";
import picks from "../../public/data/everyone.json";
import { portraitCredits } from "../portraitCredits";
import { companies } from "../companyCredits";

// Counted from the catalog when the site is built (vite.config.ts).
declare const __ARCHIVE__: { clips: number; people: number; words: number };
export const archive = __ARCHIVE__;
export const number = (n: number) => n.toLocaleString("en-US");
export const wordsRounded = number(Math.floor(archive.words / 1000) * 1000);

// Founders who rush past in the tunnel, with a verified line from
// public/data/quotes.json. Ordered so well-known faces come first.
const CAST = [
  "Steve Jobs", "Jensen Huang", "Melanie Perkins", "Brian Chesky", "Jeff Bezos", "Naval Ravikant",
  "Jony Ive", "MrBeast", "Vinod Khosla", "Richard Branson", "Brian Armstrong", "Mel Robbins",
  "Travis Kalanick", "Rick Rubin", "Seth Godin", "Jack Dorsey",
];
export const voices = CAST.flatMap((name) => {
  const quote = quotes.find((q) => q.founder === name);
  const image = portraitCredits.get(name)?.image;
  return quote && image
    ? [{ name, image, company: companies.get(name)?.company, text: quote.text, url: quote.url }]
    : [];
});

export const beats = [
  { big: number(archive.clips), unit: "clips", line: "The moments worth saving from founder interviews." },
  { big: number(archive.people), unit: "voices", line: "From Steve Jobs to Jensen Huang, in their own words." },
  { big: wordsRounded, unit: "words", line: "Every one transcribed, timed and searchable." },
  { big: "One", unit: "connection", line: "Plug it all into the AI you already use." },
];

const evidence = (founder: string) => {
  const quote = quotes.find((q) => q.founder === founder)!;
  return {
    founder,
    company: companies.get(founder)?.company,
    image: portraitCredits.get(founder)?.image,
    text: quote.text,
    url: quote.url,
    time: Math.floor(quote.at / 60) + ":" + String(Math.floor(quote.at % 60)).padStart(2, "0"),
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

// Things to ask an agent once it is connected.
export const jobs = [
  {
    title: "Settle an argument",
    prompt: "My cofounder wants to raise prices and I don’t. Use Founder Prism to compare what founders say on both sides, then tell me what would change your mind.",
    tool: "compare_founders",
  },
  {
    title: "Decide with evidence",
    prompt: "Should we raise a round now or stay lean for a year? Write me a decision brief from Founder Prism with the strongest case for each and one cheap experiment.",
    tool: "decision_brief",
  },
  {
    title: "Hire like you mean it",
    prompt: "Use Founder Prism to find what founders look for in first hires. Turn it into five interview questions, and cite the moment behind each one.",
    tool: "find_advice",
  },
  {
    title: "Study one mind",
    prompt: "Pull Jensen Huang’s clips on hardship from Founder Prism, read the transcripts, and turn them into a talk I can give my team on Monday.",
    tool: "get_transcript",
  },
];

export const reel = picks.flatMap((pick) => {
  const image = portraitCredits.get(pick.founder)?.image;
  return image ? [{ id: pick.clipId, founder: pick.founder, title: pick.title, image }] : [];
});
