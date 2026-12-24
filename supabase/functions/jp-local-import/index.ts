// Local collector upload only. Explicit device pairing; no service key in the client.
const base = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const reply = (v: unknown, status = 200) => Response.json(v, {status, headers: {"Cache-Control":"no-store"}});
async function rpc(name: string, args: unknown) {
  const r = await fetch(base + "/rest/v1/rpc/" + name, {
    method: "POST", headers: {apikey:service, Authorization:"Bearer "+service,"Content-Type":"application/json"},
    body: JSON.stringify(args), signal: AbortSignal.timeout(20000)
  });
  if (!r.ok) { await r.body?.cancel(); throw new Error("rpc_failed"); }
  return await r.json();
}
async function readBounded(req: Request) {
  if (!req.body) throw new Error("empty_body");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 1048576) { await reader.cancel(); throw new Error("oversized"); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length); let at=0;
  for (const chunk of chunks) { bytes.set(chunk,at); at+=chunk.length; }
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}
Deno.serve(async req => {
  if (req.method !== "POST" || req.headers.has("origin")) return reply({ok:false,error:"forbidden"},403);
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return reply({ok:false,error:"device_not_paired"},401);
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)))].map(b=>b.toString(16).padStart(2,"0")).join("");
  try {
    const body = await readBounded(req);
    let result;
    if (body?.action === "submit") {
      if (body.batch?.authorized_source !== true) return reply({ok:false,error:"source_permission_required"},400);
      result = await rpc("jp_local_submit_v030",{p_key:hash,p_batch:body.batch});
    } else if (body?.action === "status" && typeof body.receipt === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.receipt)) {
      result = await rpc("jp_local_receipt_v030",{p_key:hash,p_receipt:body.receipt});
    } else return reply({ok:false,error:"invalid_request"},400);
    return reply(result,result?.ok === true ? 200 : result?.error === "device_not_paired" ? 403 : result?.error === "queue_limit" ? 429 : 404);
  } catch(e) {
    // Never print submitted data, device key, or database response.
    return reply({ok:false,error:e instanceof Error && e.message==="oversized" ? "payload_too_large" : "validation_or_server_failure"},400);
  }
});
