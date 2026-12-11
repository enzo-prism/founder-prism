import { decisionBrief, decisionInput } from "../server/decision-brief.mjs";
export default {
  async fetch(request) {
    const base = new URL(request.url).origin;
    const headers = { "cache-control": "no-store" };
    if (request.method !== "POST")
      return Response.json(
        { error: "Use POST." },
        { status: 405, headers: { ...headers, allow: "POST" } },
      );
    let input;
    try {
      input = decisionInput.safeParse(await request.json());
    } catch {
      return Response.json(
        { error: "Invalid JSON." },
        { status: 400, headers },
      );
    }
    if (!input.success)
      return Response.json(
        { error: "Check the question and constraint lengths." },
        { status: 400, headers },
      );
    const brief = await decisionBrief(input.data, base);
    return Response.json(brief, { headers, status: brief.error ? 400 : 200 });
  },
};
