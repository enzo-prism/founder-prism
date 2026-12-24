import {createMcpHandler, McpServer} from "@modelcontextprotocol/server";
import {z} from "zod/v4";
import {agentLibrary, agentSubject, json, savedClips} from "../server/club.mjs";

export default { async fetch(request) {
  try {
    const subject = await agentSubject(request);
    if (!subject) return json({error:"A current read-only Founder Club agent key is required."},401);
    const handler = createMcpHandler(() => {
      const server = new McpServer({name:"founder-club", version:"1.0.0"}, {capabilities:{tools:{listChanged:false}}});
      server.registerTool("list_saved_clips", {
        description:"Read clips this member expressly saved, with sources for tailored advice. Use the public transcript links to read and cite the actual words.",
        inputSchema:z.object({offset:z.number().int().nonnegative().default(0),limit:z.number().int().min(1).max(50).default(20)}),
        annotations:{readOnlyHint:true, destructiveHint:false}
      },async ({offset,limit}) => {
        const result = agentLibrary(await savedClips(subject),offset,limit);
        return {content:[{type:"text",text:JSON.stringify(result)}]};
      });
      server.registerTool("search_saved_passages", {
        description:"Find spoken passages relevant to the member’s question within their saved videos. Cite clips using the returned timestamped links.",
        inputSchema:z.object({query:z.string().trim().min(1).max(240),limit:z.number().int().min(1).max(12).default(5)}),
        annotations:{readOnlyHint:true, destructiveHint:false}
      },async ({query,limit}) => {
        const ids=new Set((await savedClips(subject)).map(c=>c.id));
        let result = {items:[],total:0};
        if (ids.size) {
          const {searchPassages}=await import("../server/library.mjs");
          result=await searchPassages({query,limit,offset:0,context:1,perClip:2},"https://founderprism.app",ids);
        }
        return {content:[{type:"text",text:JSON.stringify(result)}]};
      });
      return server;
    }, {maxSubscriptions:0}); // Nothing to announce, so never hold a listen stream open.
    const result = await handler.fetch(request);
    const h = new Headers(result.headers);
    h.set("Cache-Control","private, no-store"); h.set("Vary","Authorization"); h.set("X-Robots-Tag","noindex");
    return new Response(result.body,{status:result.status,headers:h});
  } catch { return json({error:"Couldn’t load this library."},503); }
} };
