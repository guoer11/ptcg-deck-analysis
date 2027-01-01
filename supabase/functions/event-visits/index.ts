// Per-account private visit history. All identity is derived from the verified auth token.
const ORIGIN="https://guoer11.github.io",BASE=Deno.env.get("SUPABASE_URL"),KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"content-type,apikey,authorization","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const reply=(body,status=200)=>Response.json(body,{status,headers:cors});
async function request(path,method="GET",body,authorization="Bearer "+KEY){
 const r=await fetch(BASE+path,{method,headers:{apikey:KEY,Authorization:authorization,"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});
 if(!r.ok){await r.body?.cancel();throw Error("服務暫時無法使用");}return r.json();
}
function validKey(m,k){return typeof k==="string"&&(m==="INT"?/^[1-9]\d{0,15}:(JR|SR|MA)$/:/^[1-9]\d{0,15}$/).test(k);}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST"||(req.headers.get("origin")&&req.headers.get("origin")!==ORIGIN))return reply({error:"Forbidden"},403);
 try{
  const bearer=req.headers.get("authorization");if(!bearer?.startsWith("Bearer "))return reply({error:"請先登入"},401);
  let u;try{u=await request("/auth/v1/user","GET",undefined,bearer);}catch{return reply({error:"請重新登入"},401);}
  if(!/^[0-9a-f-]{36}$/i.test(u?.id||""))return reply({error:"請重新登入"},401);
  const a=await request("/rest/v1/rpc/analysis_access_v530","POST",{p_user:u.id});
  if(!["admin","member"].includes(a?.role))return reply({error:"需授權會員登入"},403);
  if(Number(req.headers.get("content-length")||0)>2048)return reply({error:"內容過大"},413);
  const raw=await req.text();if(raw.length>2048)return reply({error:"內容過大"},413);
  let p;try{p=JSON.parse(raw);}catch{return reply({error:"格式錯誤"},400);}
  if(!p||!["list","mark","unmark","reset"].includes(p.action)||Object.hasOwn(p,"user_id")||Object.hasOwn(p,"p_user"))return reply({error:"操作無效"},400);
  if(p.action!=="list"&&(!["JP","TW","INT"].includes(p.market)||["mark","unmark"].includes(p.action)&&!validKey(p.market,p.key)||p.action==="reset"&&p.confirm!==true))return reply({error:"請確認賽事或地區"},400);
  if(await request("/rest/v1/rpc/analysis_api_rate_allow","POST",{p_user:u.id,p_scope:"jp-analysis",p_cost:1})!==true)return reply({error:"請稍後再同步"},429);
  if(p.action==="unmark"){
   // The verified account, market and exact event key are mandatory filters.
   const q=new URLSearchParams({user_id:"eq."+u.id,market:"eq."+p.market,event_key:"eq."+p.key});
   const r=await fetch(BASE+"/rest/v1/event_visit_v650?"+q.toString(),{method:"DELETE",headers:{apikey:KEY,Authorization:"Bearer "+KEY,Prefer:"return=minimal"},signal:AbortSignal.timeout(15000)});
   if(!r.ok){await r.body?.cancel();throw Error("瀏覽紀錄清除失敗");}
   return reply({saved:true});
  }
  const result=await request("/rest/v1/rpc/event_visit_apply_v650","POST",{p_user:u.id,p_action:p.action,p_market:p.action==="list"?null:p.market,p_key:p.action==="mark"?p.key:null});
  return reply(result,result?.saved===false?409:200);
 }catch{return reply({error:"瀏覽紀錄暫時無法同步"},502);}
});
