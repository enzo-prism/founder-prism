import {createMcpHandler, McpServer} from "@modelcontextprotocol/server";
import {z} from "zod/v4";
import {agentLibrary, agentSubject, json, savedClips} from "../server/club.mjs";

export default { async fetch(request) {
  try {
    const subject = await agentSubject(request);
    if (!subject) return json({error:"A current read-only Founder Club agent key is required."},401);
    const handler = createMcpHandler(() => {
      const server = new McpServer({name:"founder-club", version:"1.0.0"});
      server.registerTool("list_saved_clips", {
        description:"Read clips this member expressly saved, with sources for tailored advice. Use the public transcript links to read and cite the actual words.",
        inputSchema:z.object({offset:z.number().int().nonnegative().default(0),limit:z.number().int().min(1).max(50).default(20)}),
        annotations:{readOnlyHint:true, destructiveHint:false}
      },async ({offset,limit}) => {
        const result = agentLibrary(await savedClips(subject),offset,limit);
        return {content:[{type:"text",text:JSON.stringify(result)}]};
      });
      return server;
    });
    const result = await handler.fetch(request);
    const h = new Headers(result.headers);
    h.set("Cache-Control","private, no-store"); h.set("Vary","Authorization"); h.set("X-Robots-Tag","noindex");
    return new Response(result.body,{status:result.status,headers:h});
  } catch { return json({error:"Couldn’t load this library."},503); }
} };
