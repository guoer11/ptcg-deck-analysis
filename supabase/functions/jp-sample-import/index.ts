// v0.0.1: limited operator-only integration test. No official list requests from server.
const ORIGIN="https://guoer11.github.io", HASH="eeeeb292dc22c454247e7ba3c4f636134eb213d4512c0b37ddf65cff06aa9a59";
const EXPIRES=Date.parse("2026-12-02T23:59:59+08:00"), EVENT=1115633;
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"content-type,x-test-token","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:cors});
const codeOK=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9]{6}(?:-[A-Za-z0-9]{6}){2}$/.test(v);
const url=Deno.env.get("SUPABASE_URL")!, key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function db(path:string,body?:unknown,prefer?:string){
 const r=await fetch(url+"/rest/v1/"+path,{method:body===undefined?"GET":"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",...(prefer?{Prefer:prefer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});
 if(!r.ok){await r.body?.cancel();throw Error("Database HTTP "+r.status);}
 const t=await r.text();return t?JSON.parse(t):null;
}
function parse(html:string,code:string){
 const inputs=new Map<string,string>();
 for(const m of html.matchAll(/<input\b[^>]*>/gi)){
  const attrs=new Map<string,string>();
  for(const x of m[0].matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))attrs.set(x[1].toLowerCase(),x[2]??x[3]);
  if(attrs.has("id"))inputs.set(attrs.get("id")!,attrs.get("value")??"");
 }
 if(inputs.get("copyDeckID")!==code)throw Error("deck code mismatch");
 const lookup=(name:string)=>new Map([...html.matchAll(new RegExp("PCGDECK\\."+name+"\\[(\\d+)\\]\\s*=\\s*'([^']*)'","g"))].map(x=>[x[1],x[2]]));
 const names=lookup("searchItemNameAlt"),full=lookup("searchItemName"),images=lookup("searchItemCardPict"),cards=[];
 for(const category of ["pke","gds","tool","tech","sup","sta","ene","ajs"]){
  if(!inputs.has("deck_"+category))throw Error("missing card category");
  for(const item of inputs.get("deck_"+category)!.split("-").filter(Boolean)){
   const m=/^(\d+)_(\d+)_\d+$/.exec(item);if(!m)throw Error("invalid card format");
   const card_id=m[1],count=Number(m[2]),name_jp=names.get(card_id),image=images.get(card_id);
   if(count<1||count>60||!name_jp||!full.get(card_id)||!image?.startsWith("/assets/images/card_images/"))throw Error("invalid card");
   cards.push({card_id,count,name_jp,full_name:full.get(card_id),category,image_url:"https://www.pokemon-card.com"+image});
  }
 }
 if(cards.reduce((s,c)=>s+c.count,0)!==60)throw Error("not 60 cards");
 return cards;
}
async function status(){
 const results=await db("jp_results?event_id=eq."+EVENT+"&select=deck_code,rank&order=result_no");
 const codes=[...new Set<string>(results.map((x:any)=>x.deck_code).filter(codeOK))];
 const decks=codes.length?await db("jp_decks?deck_code=in.("+codes.join(",")+")&select=deck_code,total_cards"): [];
 return {results:results.length,unique_codes:codes.length,complete:decks.length,total_cards:decks.reduce((s:number,x:any)=>s+x.total_cards,0)};
}
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST"||(origin&&origin!==ORIGIN))return reply({error:"Forbidden"},403);
 const token=req.headers.get("x-test-token")??"";
 if(token.length>128||Date.now()>EXPIRES)return reply({error:"Test authorization expired or invalid"},401);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)))).map(x=>x.toString(16).padStart(2,"0")).join("");
 if(hash!==HASH)return reply({error:"Unauthorized"},401);
 try{
  const text=await req.text();if(text.length>20000)return reply({error:"Payload too large"},413);
  const p=JSON.parse(text);
  if(p.action==="status")return reply(await status());
  if(p.action==="save"){
   const e=p.event,rows=p.results;
   if(!e||e.event_id!==EVENT||e.event_date!=="2026-11-15"||e.event_type!==2||!Array.isArray(rows)||rows.length!==16||rows.some((x:any)=>!Number.isInteger(x.rank)||x.rank<1||x.rank>16||!Number.isInteger(x.points)||x.points<0||!codeOK(x.deck_code)))return reply({error:"Only the known 16-result City League sample is accepted"},400);
   for(const k of ["title","division","prefecture","shop_name"])if(typeof e[k]!=="string"||e[k].length>300)return reply({error:"Invalid event metadata"},400);
   if(!Number.isInteger(e.capacity)||e.capacity<1||e.capacity>1000)return reply({error:"Invalid capacity"},400);
   // One sample snapshot only; a second run may repeat it but cannot replace the registered deck list.
   const old=await db("jp_results?event_id=eq."+EVENT+"&select=rank,points,deck_code&order=result_no");
   if(old.length&&JSON.stringify(old.map((x:any)=>[x.rank,x.points,x.deck_code]))!==JSON.stringify(rows.map((x:any)=>[x.rank,x.points,x.deck_code])))return reply({error:"Existing sample differs; manual review required"},409);
   await db("rpc/jp_save_sample_v001",{p_event:e,p_results:rows});return reply(await status());
  }
  if(p.action==="deck"){
   const code=p.deck_code;if(!codeOK(code))return reply({error:"Invalid code"},400);
   const allowed=await db("jp_results?event_id=eq."+EVENT+"&deck_code=eq."+code+"&select=deck_code&limit=1");
   if(!allowed.length)return reply({error:"Code not registered in sample"},403);
   const existing=await db("jp_decks?deck_code=eq."+code+"&select=total_cards");
   if(existing.length)return reply({deck_code:code,total_cards:60,cached:true});
   const resp=await fetch("https://www.pokemon-card.com/deck/confirm.html/deckID/"+code,{redirect:"error",signal:AbortSignal.timeout(20000)});
   if(!resp.ok){await resp.body?.cancel();return reply({error:"Official deck HTTP "+resp.status},502);}
   const html=await resp.text();if(html.length>5000000)throw Error("oversized deck page");
   const cards=parse(html,code);
   await db("jp_decks",{deck_code:code,cards,total_cards:60,source_kind:"live",updated_at:new Date().toISOString()},"resolution=ignore-duplicates,return=minimal");
   return reply({deck_code:code,total_cards:60,card_ids:cards.length,cached:false});
  }
  return reply({error:"Unknown action"},400);
 }catch(e){return reply({error:e instanceof Error?e.message:"Unknown error"},500);}
});