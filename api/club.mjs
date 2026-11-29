import {handleMember, json} from "../server/club.mjs";
export default { async fetch(request) {
  try { return await handleMember(request); }
  catch { return json({error:"Founder Club is temporarily unavailable. Please try again."},503); }
} };
