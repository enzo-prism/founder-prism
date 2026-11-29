import { siteSearch } from "../server/library.mjs";

// Ranked search for the website. Answers are cached at the edge per query.
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 200);
    const body = q ? await siteSearch(q) : { query: "", total: 0, items: [] };
    return Response.json(body, {
      headers: {
        "cache-control":
          "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800",
        "access-control-allow-origin": "*",
      },
    });
  },
};
