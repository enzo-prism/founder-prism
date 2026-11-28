import portraits from "../public/data/portraits.json";

type Portrait = {
  image: string;
  source: string;
  credit: string;
  license?: string;
  licenseUrl?: string;
};
export const portraitCredits = new Map<string, Portrait>(
  Object.entries(portraits),
);
