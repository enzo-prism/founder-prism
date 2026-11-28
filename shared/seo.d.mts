export interface RouteMeta {
  path: string;
  output?: string;
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  canonical: string;
}

export const SITE_ORIGIN: string;
export const ROUTE_META: Record<string, RouteMeta>;
export function getRouteMeta(pathname: string): RouteMeta;
export function applyMetaToHtml(html: string, meta: RouteMeta): string;
