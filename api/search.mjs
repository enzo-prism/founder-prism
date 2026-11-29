import { siteSearch } from "../server/library.mjs";
import { emitMetric, logWeakQuery } from "../server/metrics.mjs";

// Ranked search for the website. Answers are cached at the edge per query.
export default {
  async fetch(request) {
    const started = performance.now();
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 200);
    const founder = (url.searchParams.get("founder") ?? "").trim().slice(0, 120);
    try {
      const body = q
        ? await siteSearch(q, { founder }, url.origin)
        : { query: "", match: "weak", total: 0, advice: [], items: [] };
      if (q) {
        emitMetric("search.web", 1, { match: body.match ?? "unknown", outcome: "success" });
        emitMetric("search.web_duration_ms", Math.round(performance.now() - started), {
          match: body.match ?? "unknown",
        });
        if (body.match === "weak") logWeakQuery("web_search", q, { total: body.total });
      }
      return Response.json(body, {
        headers: {
          "cache-control":
            "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800",
          "access-control-allow-origin": "*",
        },
      });
    } catch (error) {
      emitMetric("search.web", 1, { match: "error", outcome: "error" });
      throw error;
    }
  },
};
