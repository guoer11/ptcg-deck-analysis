// Reuse the existing official card-list parser without modifying jp-analysis.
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

const base=Deno.env.get("SUPABASE_URL")!, key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const reply=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"no-store"}});
async function rpc(name:string,args:unknown){
 const r=await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
 if(!r.ok){await r.body?.cancel();throw Error("database_error");}
 return await r.json();
}
async function boundedText(r:Response){
 if(!r.body)throw Error("empty_source");
 const reader=r.body.getReader();const decoder=new TextDecoder();let bytes=0,s="";
 while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>5000000){await reader.cancel();throw Error("source_too_large");}s+=decoder.decode(value,{stream:true});}
 return s+decoder.decode();
}
Deno.serve(async req=>{
 if(req.method!=="POST"||req.headers.has("origin"))return reply({ok:false},403);
 const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get("authorization")??"")?.[1];
 if(!token)return reply({ok:false},401);
 const hash=[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)))].map(x=>x.toString(16).padStart(2,"0")).join("");
 let claim;
 try{claim=await rpc("jp_local_deck_claim_v030",{p_hash:hash});}catch{return reply({ok:false,error:"claim_failed"},503);}
 if(claim?.ok!==true)return reply({ok:false},403);
 const lease=claim.lease;let reason:string|null=null;
 const deadline=Date.now()+70000;
 try{
  for(const code of claim.codes){
   if(Date.now()>deadline-15000)break;
   if(typeof code!=="string"||!/^[A-Za-z0-9]{6}(?:-[A-Za-z0-9]{6}){2}$/.test(code))throw Error("invalid_code");
   const resp=await fetch("https://www.pokemon-card.com/deck/confirm.html/deckID/"+code,{redirect:"manual",signal:AbortSignal.timeout(12000)});
   if(resp.status!==200||resp.headers.get("cf-mitigated")==="challenge"){
    await resp.body?.cancel();reason="official_http_"+resp.status;break;
   }
   if(!/text\/html/i.test(resp.headers.get("content-type")??"")){await resp.body?.cancel();reason="unexpected_source_type";break;}
   let cards;
   try{cards=parse(await boundedText(resp),code);}catch{reason="source_parse_failed";break;}
   await rpc("jp_local_deck_store_v030",{p_lease:lease,p_code:code,p_cards:cards});
   await new Promise(r=>setTimeout(r,1000));
  }
 }catch{reason="worker_or_network_error";}
 try{return reply(await rpc("jp_local_deck_finish_v030",{p_lease:lease,p_reason:reason}));}
 catch{return reply({ok:false,error:"finish_failed"},500);}
});
