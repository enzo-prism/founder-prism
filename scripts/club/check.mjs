// Exercise only dedicated throwaway members in this TestFlight development instance.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createClerkClient} from "@clerk/backend";
import {handleMember} from "../../server/club.mjs";
import agent from "../../api/club-agent.mjs";

if (!process.env.CLERK_SECRET_KEY?.startsWith("sk_test_")) throw Error("A Clerk development instance is required for this check.");
const client = createClerkClient({secretKey:process.env.CLERK_SECRET_KEY});
const origin = process.env.CLUB_CHECK_ORIGIN ?? "https://founderprism.app";
const live = !!process.env.CLUB_CHECK_ORIGIN;
const users = [];
async function account() {
  const user = await client.users.createUser({emailAddress:["founder-club-"+randomUUID()+"+clerk_test@example.com"],skipPasswordRequirement:true});
  users.push(user.id);
  const session = await client.sessions.createSession({userId:user.id});
  return {id:user.id,token:(await client.sessions.getToken(session.id)).jwt};
}
async function call(token, method="GET", query="") {
  const request = new Request(origin+"/api/club"+query,{method,headers:token?{Authorization:"Bearer "+token}:{}});
  return live ? fetch(request) : handleMember(request);
}
function agentRequest(token, message) {
  return new Request(origin+"/api/club-agent",{method:"POST",headers:{Authorization:"Bearer "+token,Accept:"application/json, text/event-stream","Content-Type":"application/json"},
    body:JSON.stringify({jsonrpc:"2.0",id:1,...message})});
}
async function rpc(token,message) {
  const request=agentRequest(token,message);
  const res=await (live?fetch(request):agent.fetch(request));
  const text=await res.text();
  const data=text.split("\n").find(x=>x.startsWith("data: "))?.slice(6) ?? text;
  return [res.status,JSON.parse(data)];
}
async function removeTestUser(id) {
  const {db}=await import("../../server/club.mjs");
  await db()`DELETE FROM club_members WHERE subject=${id}`;
  try { await client.users.deleteUser(id); } catch(e) { if(e.status !== 404) throw e; }
}
try {
  assert.equal((await call(null)).status,401);
  const a=await account(), b=await account();
  const clip="tt-7607151257421090079";
  for(let n=0;n<2;n++) assert.equal((await call(a.token,"POST","?clip="+clip)).status,200);
  let library=await (await call(a.token)).json();
  assert.deepEqual(library.items.map(r=>r.clip.id),[clip]);
  assert.deepEqual((await(await call(b.token)).json()).items,[]);
  const {token}=await(await call(a.token,"POST","?action=agent")).json();
  assert.equal((await call(token)).status,401);
  const [status,result]=await rpc(token,{method:"tools/call",params:{name:"list_saved_clips",arguments:{}}});
  assert.equal(status,200);
  assert.equal(JSON.parse(result.result.content[0].text).clips[0].id,clip);
  const [searchStatus, searchReply]=await rpc(token,{method:"tools/call",params:{name:"search_saved_passages",arguments:{query:"incumbent"}}});
  assert.equal(searchStatus,200);
  const hits=JSON.parse(searchReply.result.content[0].text).items;
  assert.ok(hits.length && hits.every(hit=>hit.id===clip && hit.passage && Number.isFinite(hit.secondsIntoClip)));
  const rotated=(await(await call(a.token,"POST","?action=agent")).json()).token;
  assert.equal((await rpc(token,{method:"tools/list"}))[0],401);
  assert.equal((await call(a.token,"DELETE","?action=agent")).status,200);
  assert.equal((await rpc(rotated,{method:"tools/list"}))[0],401);
  assert.equal((await call(a.token,"DELETE","?clip="+clip)).status,200);
  assert.deepEqual((await(await call(a.token)).json()).items,[]);
  assert.equal((await call(a.token,"DELETE","?action=account")).status,200);
  assert.equal((await call(a.token)).status,401);
  console.log("Verified private library isolation, idempotent saves, scoped MCP reads, key rotation/revocation, removal and account deletion.");
} finally {
  await Promise.all(users.map(removeTestUser));
}
