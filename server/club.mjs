import { createHash, randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { createClerkClient } from "@clerk/backend";
import { catalog } from "./catalog.mjs";
import { libraryClip } from "./playback.mjs";
import picks from "../public/data/everyone.json" with { type: "json" };

const clips = new Map(catalog.map(clip => [clip.id, clip]));
const titles = new Map(picks.map(pick => [pick.clipId, pick.title]));
const digest = token => createHash("sha256").update(token).digest("hex");
const headers = { "Cache-Control": "private, no-store", "Vary": "Authorization", "X-Robots-Tag": "noindex" };
export const json = (body, status = 200) => Response.json(body, { status, headers });
export function db() { return neon(process.env.DATABASE_URL); }
function identity() {
  return createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY, publishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY });
}

export async function member(request) {
  if (!request.headers.get("authorization")?.startsWith("Bearer ")) return null;
  const provider = identity();
  const auth = await provider.authenticateRequest(request, { acceptsToken: "session_token" });
  const session = auth.toAuth();
  if (!session?.isAuthenticated || !session.userId || !session.sessionId) return null;
  try {
    const active = await provider.sessions.getSession(session.sessionId);
    return active.status === "active" && active.userId === session.userId ? active.userId : null;
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

export async function agentSubject(request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (fc_[a-f0-9]{64})$/)?.[1];
  if (!token) return null;
  const rows = await db()`SELECT subject FROM club_members WHERE agent_digest=${digest(token)} AND NOT deleting`;
  const subject = rows[0]?.subject;
  if (!subject) return null;
  try {
    const user = await identity().users.getUser(subject);
    return user.banned || user.locked ? null : subject;
  } catch (error) {
    if (error.status !== 404) throw error;
    await db()`DELETE FROM club_members WHERE subject=${subject}`;
    return null;
  }
}

export async function savedClips(subject) {
  const rows = await db()`SELECT s.clip_id FROM club_saves s JOIN club_members m USING(subject)
    WHERE s.subject=${subject} AND NOT m.deleting ORDER BY s.saved_at DESC, s.clip_id`;
  return rows.map(row => clips.get(row.clip_id)).filter(Boolean);
}

export function agentLibrary(clips, offset, limit) {
  return { total: clips.length, nextOffset: offset+limit < clips.length ? offset+limit : null,
    clips: clips.slice(offset, offset+limit).map(c => ({ id: c.id, title: titles.get(c.id) ?? c.title, speakers: c.people,
      watch: "https://founderprism.app/?clip="+c.id, transcript: "https://founderprism.app/clips/"+c.id+".md" })) };
}

export async function handleMember(request) {
  const subject = await member(request);
  if (!subject) return json({error:"Sign in to Founder Club."}, 401);
  const sql = db();
  const method = request.method;
  if (!["GET","POST","DELETE"].includes(method)) return json({error:"Unsupported method."},405);
  const action = new URL(request.url).searchParams.get("action") ?? "saves";
  await sql`INSERT INTO club_members(subject) VALUES(${subject}) ON CONFLICT DO NOTHING`;
  if (method === "DELETE" && action === "account") {
    // Block reads, writes, and existing agent keys even if provider deletion needs a retry.
    await sql.transaction([
      sql`UPDATE club_members SET deleting=true, agent_digest=NULL WHERE subject=${subject}`,
      sql`DELETE FROM club_saves WHERE subject=${subject}`
    ]);
    try { await identity().users.deleteUser(subject); }
    catch (e) { if (e.status !== 404) throw e; }
    await sql`DELETE FROM club_members WHERE subject=${subject}`;
    return json({deleted:true});
  }
  const [account] = await sql`SELECT deleting,agent_digest IS NOT NULL AS connected FROM club_members WHERE subject=${subject}`;
  if (!account || account.deleting) return json({error:"Account deletion in progress."},409);
  if (action === "agent" && method !== "GET") {
    const token = method === "POST" ? "fc_"+randomBytes(32).toString("hex") : null;
    const updated = await sql`UPDATE club_members SET agent_digest=${token ? digest(token) : null}
      WHERE subject=${subject} AND NOT deleting RETURNING subject`;
    if (!updated.length) return json({error:"Account unavailable."},409);
    return json({token});
  }
  if (action !== "saves") return json({error:"Unknown action."},404);
  if (method === "GET") {
    const saved = await savedClips(subject);
    return json({connected:account.connected, items:saved.map(c => ({title:titles.get(c.id) ?? c.title, clip:libraryClip(c)}))});
  }
  const id = new URL(request.url).searchParams.get("clip");
  if (!clips.has(id)) return json({error:"Clip not found."},404);
  if (method === "POST") {
    await sql`INSERT INTO club_saves(subject,clip_id) SELECT subject,${id}::text FROM club_members
      WHERE subject=${subject} AND NOT deleting FOR SHARE ON CONFLICT DO NOTHING`;
  } else { await sql`DELETE FROM club_saves WHERE subject=${subject} AND clip_id=${id}`; }
  return json({id,saved:method==="POST"});
}
