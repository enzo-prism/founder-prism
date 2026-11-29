import type { RouteMeta } from "../shared/seo.mjs";

export function discoveryHtml(html: string, meta: RouteMeta): string;
export function writeDiscoveryFiles(outDir: string): Promise<void>;
