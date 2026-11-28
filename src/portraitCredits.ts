import portraits from "../public/data/portraits.json";

type Portrait = {
  image: string;
  includeSharedClips?: boolean;
  source: string;
  credit: string;
  license?: string;
  licenseUrl?: string;
};
export const portraitCredits = new Map<string, Portrait>(
  Object.entries(portraits),
);

export function clipPortrait(people: string[]) {
  if (people.length === 1) return portraitCredits.get(people[0]);
  for (const person of people) {
    const portrait = portraitCredits.get(person);
    if (portrait?.includeSharedClips) return portrait;
  }
}
