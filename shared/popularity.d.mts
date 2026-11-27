export const popularThreshold: number;
export function matchesSource(
  sources: readonly { platform: string; views?: number }[],
  platform?: string,
  category?: string,
): boolean;
export function mostViewedSource<
  S extends { platform: string; views?: number },
>(
  sources: readonly S[],
  platform?: string,
): (S & { views: number }) | undefined;
