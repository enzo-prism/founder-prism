import type { Clip, Source } from "../src/types.ts";
export const playbackOrigin: string;
export function playbackSource(source: Source): string | undefined;
export function playbackUrls(source: Source, base: string): {video: string; proxy: string};
export function libraryClip(clip: Clip & {segments: NonNullable<Clip["segments"]>}): unknown;
