// v0.1.0: private operator dashboard. No official list requests from server.
const ORIGIN="https://guoer11.github.io", HASH="eeeeb292dc22c454247e7ba3c4f636134eb213d4512c0b37ddf65cff06aa9a59";
const EXPIRES=Date.parse("2026-12-02T23:59:59+08:00"), EVENT=1115633;
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"content-type,x-test-token,authorization","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:cors});
const codeOK=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9]{6}(?:-[A-Za-z0-9]{6}){2}$/.test(v);
const url=Deno.env.get("SUPABASE_URL")!, key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function db(path:string,body?:unknown,prefer?:string){
 const r=await fetch(url+"/rest/v1/"+path,{method:body===undefined?"GET":"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",...(prefer?{Prefer:prefer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});
 if(!r.ok){await r.body?.cancel();throw Error("Database HTTP "+r.status);}
 const t=await r.text();return t?JSON.parse(t):null;
}
async function authenticate(req:Request){
 const bearer=req.headers.get("authorization");
 if(bearer?.startsWith("Bearer ")){
  const res=await fetch(url+"/auth/v1/user",{headers:{apikey:key,Authorization:bearer},signal:AbortSignal.timeout(10000)});
  if(res.ok){const user=await res.json();if(user.app_metadata?.jp_analysis_admin===true)return "admin";}
  return null;
 }
 const token=req.headers.get("x-test-token")??"";
 if(!token||token.length>128||Date.now()>EXPIRES)return null;
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)))).map(x=>x.toString(16).padStart(2,"0")).join("");
 return hash===HASH?"sample":null;
}

const JP="https://www.pokemon-card.com",TW="https://asia.pokemon-card.com";
const idOK=(x:unknown)=>typeof x==="string"&&/^\d{1,10}$/.test(x);
const clean=(s:string)=>s.replace(/<[^>]*>/g,"").replace(/&nbsp;|&#160;/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/\s+/g," ").trim();
const cap=(s:string,re:RegExp)=>s.match(re)?.[1]??"";
const num=(x:string)=>{const m=x.match(/(\d+)\s*\/\s*(\d+|[A-Za-z-]+)/);return m?Number(m[1])+"/"+(/^\d+$/.test(m[2])?Number(m[2]):m[2].toUpperCase()):"";};
async function official(u:string){
 const r=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(20000)});
 if(!r.ok){await r.body?.cancel();throw Error("官方 HTTP "+r.status+"；停止，不重試");}
 const s=await r.text();if(s.length>3000000)throw Error("官方回應太大");return s;
}
function twSeries(html:string){
 const section=cap(html,/<section\b[^>]*class=["'][^"']*\bexpansionLinkColumn\b[^"']*["'][^>]*>([\s\S]*?)<\/section>/i);
 const found=new Map<string,string>();
 for(const m of section.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
  const link=m[1].replace(/&amp;/g,"&");
  const code=cap(link,/^(?:https:\/\/asia\.pokemon-card\.com)?\/tw\/card-search\/list\/\?expansionCodes=([A-Za-z0-9_-]{1,30})$/i);
  const name=clean(m[2]);if(code&&name&&name.length<=200)found.set(code.toUpperCase(),name);
 }
 if(found.size===1){const [code,name]=[...found][0];return {code,name};}
 if(found.size>1)return {code:"",name:null};
 const block=cap(html,/<span\b[^>]*class=["'][^"']*\bexpansionSymbol\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
 const file=cap(block,/\/card-img\/mark\/([A-Za-z0-9_-]+)\.(?:png|gif)/i);
 const code=cap(file,/^(?:twhk|tw)_exp_([A-Za-z0-9_-]+)$/i)||cap(file,/^([A-Za-z0-9-]+)_F$/i);
 return {code:code.toUpperCase(),name:null};
}
function parseCard(region:string,id:string,html:string,source:string){
 const name=clean(cap(html,/<title[^>]*>([\s\S]*?)\s*\|/i));
 let set="",number="",image="",artist="",hpText="",productName:string|null=null;
 if(region==="jp"){
  const block=cap(html,/<div[^>]*class=["']subtext[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  set=cap(block,/regulation_logo_1\/([A-Za-z0-9_-]+)\.(?:gif|png)/i);
  number=num(clean(block));image=cap(html,/<img[^>]+src=["'](\/assets\/images\/card_images\/[^"']+)["']/i);
  if(image)image=JP+image;
  artist=clean(cap(html,/<div[^>]*class=["']author["'][^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i));
  hpText=cap(html,/<span[^>]*class=["']hp["'][^>]*>\s*(\d+)/i)||cap(html,/HP\s*<\/[^>]+>\s*<[^>]+>\s*(\d+)/i);
 }else{
  const series=twSeries(html);set=series.code;productName=series.name;
  number=num(clean(cap(html,/<span[^>]*class=["']collectorNumber["'][^>]*>([\s\S]*?)<\/span>/i)));
  image=cap(html,/<div[^>]*class=["']cardImage["'][^>]*>\s*<img[^>]*src=["']([^"']+)["']/i).replace(/^http:/,"https:");
  artist=clean(cap(html,/<div[^>]*class=["']illustrator["'][^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i));
  hpText=cap(html,/<span[^>]*class=["']hitPoint["'][^>]*>HP<\/span>\s*<span[^>]*class=["']number["'][^>]*>\s*(\d+)/i);
 }
 if(!name||name.length>200||!image||!(region==="jp"?image.startsWith(JP+"/assets/images/card_images/"):image.startsWith(TW+"/tw/card-img/")))throw Error("卡片 "+id+" 詳細頁格式異常");
 // No collector number or artist: save source metadata, but never infer a match.
 return {card_id:id,name,set_code:set.toUpperCase(),collector_number:number,illustrator:artist||null,hp:hpText?Number(hpText):null,image_url:image,source_url:source,updated_at:new Date().toISOString(),...(region==="tw"?{product_name:productName,series_checked:true}:{})};
}
async function count(table:string){
 const r=await fetch(url+"/rest/v1/"+table+"?select=*",{method:"HEAD",headers:{apikey:key,Authorization:"Bearer "+key,Prefer:"count=exact",Range:"0-0"}});
 if(!r.ok)throw Error("Count HTTP "+r.status);
 const n=r.headers.get("content-range")?.split("/").pop();if(!n||!/^\d+$/.test(n))throw Error("Count unavailable");return Number(n);
}
const table=(region:string)=>region==="jp"?"jp_card_catalog":"tw_card_catalog";
function regionScope(p:any){
 const region=p.region,scope=p.scope;
 if(!["jp","tw"].includes(region)||typeof scope!=="string"||!(region==="jp"?scope==="standard":scope==="standard"||/^[A-Za-z0-9_-]{1,20}$/.test(scope)))throw Error("Invalid catalog scope");return {region,scope};
}
async function list(region:string,scope:string,page:number){
 if(region==="jp"){
  const v=JSON.parse(await official(JP+"/card-search/resultAPI.php?keyword=&regulation_sidebar_form=XY&sm_and_keyword=true&page="+page));
  if(v.result!==1||v.regulation!=="XY"||Number(v.thisPage)!==page||!Array.isArray(v.cardList))throw Error("日本列表格式異常");
  return {ids:[...new Set<string>(v.cardList.map((x:any)=>String(x.cardID)).filter(idOK))],last:Number(v.maxPage),total:Number(v.hitCnt)};
 }
 const u=TW+"/tw/card-search/list/?regulation=1&pageNo="+page+(scope==="standard"?"":"&expansionCodes="+encodeURIComponent(scope));
 const s=await official(u),actual=Number(cap(s,/class=["']resultPageNumber["'][^>]*>\s*第\s*(\d+)\s*頁/i)),last=Number(cap(s,/class=["']resultTotalPages["'][^>]*>[\s\S]*?共\s*(\d+)\s*頁/i));
 const ids=[...new Set([...s.matchAll(/<a[^>]*href=["'](?:https:\/\/asia\.pokemon-card\.com)?\/tw\/card-search\/detail\/(\d+)\/["']/gi)].map(x=>x[1]))];
 if(actual!==page||!last||!ids.length)throw Error("台灣列表無資料或格式異常");
 return {ids,last,total:Number(cap(s,/class=["']resultNumber["'][^>]*>\s*(\d+)/i))};
}
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin");if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST"||(origin&&origin!==ORIGIN))return reply({error:"Forbidden"},403);
 try{
  const role=await authenticate(req);if(!role)return reply({error:"需要管理者登入"},401);
  const raw=await req.text();if(raw.length>50000)return reply({error:"Payload too large"},413);const p=JSON.parse(raw);
  if(p.action==="lookup"){
   if(!Array.isArray(p.ids)||p.ids.length>500||p.ids.some((x:any)=>!idOK(x)))return reply({error:"Invalid ids"},400);
   const ids=[...new Set<string>(p.ids)];const exact=ids.length?await db("card_name_mapping?jp_card_id=in.("+ids.join(",")+")&select=jp_card_id,jp_name,zh_name,tw_image_url"):[];const names=p.names??[];
   if(!Array.isArray(names)||names.length>200||names.some((x:any)=>typeof x!=="string"||!x||x.length>200))return reply({error:"Invalid names"},400);
   const filter=encodeURIComponent("in.("+names.map((x:string)=>'"'+x.replaceAll("\\","\\\\").replaceAll('"','\\"')+'"').join(",")+")");
   const officialNames=names.length?await db("card_name_by_name?jp_name="+filter+"&select=jp_name,zh_name"):[];
   const manual=names.length?await db("card_name_overrides?jp_name="+filter+"&select=jp_name,zh_name"):[];
   return reply({exact,officialNames,manual});
  }
  if(role!=="admin")return reply({error:"卡牌庫管理僅限管理者"},403);
  if(p.action==="manual"){
   const jp=typeof p.jp_name==="string"?p.jp_name.trim():"",zh=typeof p.zh_name==="string"?p.zh_name.trim():"";
   if(!jp||jp.length>200||zh.length>200)return reply({error:"Invalid name"},400);
   if(!zh){
    const q=new URLSearchParams({jp_name:"eq."+jp});
    const res=await fetch(url+"/rest/v1/card_name_overrides?"+q,{method:"DELETE",headers:{apikey:key,Authorization:"Bearer "+key},signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error("Delete HTTP "+res.status);
   }else await db("card_name_overrides",{jp_name:jp,zh_name:zh,updated_at:new Date().toISOString()},"resolution=merge-duplicates,return=minimal");
   return reply({saved:true});
  }
  if(p.action==="status")return reply({jp:await count("jp_card_catalog"),tw:await count("tw_card_catalog"),matched:await count("card_name_mapping"),nameMatched:await count("card_name_by_name"),repairPending:await count("card_catalog_repair_pending"),sync:await db("card_catalog_sync?select=*&order=last_sync_at.desc.nullslast&limit=100")});
  if(p.action==="repair_list"){
   return reply({pending:await db("card_catalog_repair_pending?select=card_id,name,set_code&order=card_id.asc&limit=40")});
  }
  if(p.action==="repair"){
   const id=p.id;if(!idOK(id))return reply({error:"Invalid card id"},400);
   const rows=await db("tw_card_catalog?card_id=eq."+id+"&select=card_id,name,set_code,collector_number,illustrator,hp,product_name,series_checked");
   if(rows.length!==1)return reply({error:"Unknown card id"},404);
   const old=rows[0];
   if(old.series_checked)return reply({cached:true,id,name:old.name,set_code:old.set_code});
   if(!(await db("card_catalog_repair_pending?card_id=eq."+id+"&select=card_id")).length)return reply({cached:true,id,name:old.name,set_code:old.set_code});
   const source=TW+"/tw/card-search/detail/"+id+"/";
   const card=parseCard("tw",id,await official(source),source);
   if(card.name!==old.name)throw Error("官方卡名與既有資料不同，保留原資料，請人工確認");
   const next={series_checked:true,updated_at:new Date().toISOString(),...(card.set_code?{set_code:card.set_code}:{}),...(card.product_name?{product_name:card.product_name}:{}),...(!old.collector_number&&card.collector_number?{collector_number:card.collector_number}:{}),...(!old.illustrator&&card.illustrator?{illustrator:card.illustrator}:{}),...(old.hp==null&&card.hp!=null?{hp:card.hp}:{})};
   const res=await fetch(url+"/rest/v1/tw_card_catalog?card_id=eq."+id+"&series_checked=eq.false",{method:"PATCH",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify(next),signal:AbortSignal.timeout(15000)});
   if(!res.ok){await res.body?.cancel();throw Error("Database HTTP "+res.status);}
   const saved=await res.json();if(!Array.isArray(saved))throw Error("修復回傳格式錯誤");
   return reply({cached:!saved.length,id,name:old.name,set_code:card.set_code||old.set_code,verified:!!card.set_code,changed:!!saved.length&&!!card.set_code&&card.set_code!==old.set_code});
  }
  if(p.action==="list"){
   const {region,scope}=regionScope(p),page=p.page;
   if(!Number.isInteger(page)||page<1||page>1500)return reply({error:"Invalid page"},400);
   const result=await list(region,scope,page);if(!Number.isInteger(result.last)||result.last<page||result.ids.length<1||result.ids.length>100)throw Error("官方分頁格式異常");
   const present=await db(table(region)+"?card_id=in.("+result.ids.join(",")+")&select=card_id");
   const known=new Set(present.map((x:any)=>x.card_id));
   return reply({...result,missing:result.ids.filter(id=>!known.has(id))});
  }
  if(p.action==="card"){
   const {region}=regionScope(p),id=p.id;
   if(!idOK(id))return reply({error:"Invalid card id"},400);
   const tbl=table(region),existing=await db(tbl+"?card_id=eq."+id+"&select=card_id,collector_number");
   if(existing.length)return reply({cached:true,number:existing[0].collector_number});
   const source=region==="jp"?JP+"/card-search/details.php/card/"+id:TW+"/tw/card-search/detail/"+id+"/";
   const card=parseCard(region,id,await official(source),source);
   await db(tbl,card,"resolution=ignore-duplicates,return=minimal");
   return reply({cached:false,number:card.collector_number,name:card.name});
  }
  if(p.action==="finish"){
   const {region,scope}=regionScope(p),page=p.page,last=p.last,ids=p.ids;
   if(!Number.isInteger(page)||!Number.isInteger(last)||page<1||last<page||!Array.isArray(ids)||!ids.length||ids.length>100||ids.some((x:any)=>!idOK(x)))return reply({error:"Invalid checkpoint"},400);
   const rows=await db(table(region)+"?card_id=in.("+[...new Set(ids)].join(",")+")&select=card_id");
   if(rows.length!==new Set(ids).size)throw Error("本頁有未完成卡片，不推進進度");
   await db("card_catalog_sync",{region,scope,next_page:page+1,last_page:last,last_sync_at:new Date().toISOString(),state:page===last?"complete":"pending"},"resolution=merge-duplicates,return=minimal");return reply({next_page:page+1,complete:page===last});
  }
  return reply({error:"Unknown action"},400);
 }catch(e){return reply({error:e instanceof Error?e.message:"Unknown error"},500);}
});
