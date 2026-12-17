// v0.1.0: private operator dashboard. No official list requests from server.
const ORIGIN="https://guoer11.github.io";
const EVENT=1115633;
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"content-type,x-test-token,authorization","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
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

const validId=(x:unknown)=>typeof x==="number"&&Number.isSafeInteger(x)&&x>0;
async function patch(id:number,data:unknown){
 const res=await fetch(url+"/rest/v1/jp_events?event_id=eq."+id,{method:"PATCH",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error("Status update HTTP "+res.status);
}
async function getEvent(id:number){
 const data=await db("rpc/jp_event_detail_v522",{p_event_id:id});
 if(!data?.event)throw Error("Event not registered");
 if(Number(data.event.event_id)!==id||!Array.isArray(data.results)||!Array.isArray(data.decks)||!Array.isArray(data.missing)||!Number.isInteger(data.unpublished))throw Error("Invalid event snapshot");
 return data;
}
async function authenticate(req:Request){
 const bearer=req.headers.get("authorization");
 if(bearer?.startsWith("Bearer ")){
  const res=await fetch(url+"/auth/v1/user",{headers:{apikey:key,Authorization:bearer},signal:AbortSignal.timeout(10000)});
  if(res.ok){const user=await res.json();const access=await db("rpc/analysis_access_v530",{p_user:user.id});if(["admin","member"].includes(access?.role))return {role:access.role,id:user.id,owner:access.owner===true};}
  return null;
 }
 return null;
}
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST"||(origin&&origin!==ORIGIN))return reply({error:"Forbidden"},403);
 try{
  const access=await authenticate(req);if(!access)return reply({error:"尚未取得網站授權，請聯絡管理者"},401);const role=access.role;
  const text=await req.text();if(text.length>50000)return reply({error:"Payload too large"},413);
  const p=JSON.parse(text);
  if(!access.id||await db("rpc/analysis_api_rate_allow",{p_user:access.id,p_scope:"jp-analysis",p_cost:1})!==true)return reply({error:"查詢頻率過高，請稍後再試"},429);
  if(p.action==="access")return reply({role,user_id:access.id,can_manage_members:access.owner===true});
  if(["member_list","member_save","member_remove","member_note"].includes(p.action)){
   if(role!=="admin"||access.owner!==true)return reply({error:"僅最高管理者可管理會員"},403);
   if(p.action==="member_list")return reply({rows:await db("analysis_members?select=email,note,enabled,member_role,created_at,updated_at&order=created_at.desc&limit=1000")});
   const email=String(p.email??"").trim().toLowerCase();
   if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return reply({error:"電子郵件格式錯誤"},400);
   const filter=url+"/rest/v1/analysis_members?"+new URLSearchParams({email:"eq."+email});
   const headers={apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"};
   if(p.action==="member_remove"){
    const r=await fetch(filter,{method:"DELETE",headers:{...headers,Prefer:"return=minimal"},signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw Error("會員移除失敗");
   }else{
    const hasNote=Object.hasOwn(p,"note");
    if((hasNote||p.action==="member_note")&&(typeof p.note!=="string"||[...p.note.trim()].length>80))return reply({error:"備註須為80字以內的文字"},400);
    const note=hasNote?p.note.trim():"";
    if(p.action==="member_note"){
     const r=await fetch(filter,{method:"PATCH",headers:{...headers,Prefer:"return=representation"},body:JSON.stringify({note,updated_at:new Date().toISOString()}),signal:AbortSignal.timeout(15000)});
     if(!r.ok)throw Error("備註更新失敗");
     if(!(await r.json()).length)return reply({error:"找不到該會員"},404);
    }else{
     if(typeof p.enabled!=="boolean")return reply({error:"授權狀態錯誤"},400);
     if(Object.hasOwn(p,"member_role")&&!["member","admin"].includes(p.member_role))return reply({error:"權限設定錯誤"},400);
     await db("analysis_members?on_conflict=email",{email,enabled:p.enabled,updated_at:new Date().toISOString(),...(hasNote?{note}:{}),...(Object.hasOwn(p,"member_role")?{member_role:p.member_role}:{})},"resolution=merge-duplicates,return=minimal");
    }
   }
   return reply({ok:true});
  }

  // Player research uses the existing authenticated membership gate and service-only RPCs.
  if(["jp_player_rank_status","jp_player_rank_keys","jp_player_rank_save","jp_player_rank_batch"].includes(p.action)){
   if(role!=="admin")return reply({error:"排名更新僅限管理者"},403);
   if(p.action==="jp_player_rank_save")return reply({error:"請重新整理網站，使用 v5.11.1 排名接續更新"},409);
   if(p.action==="jp_player_rank_status"){
    if(!["master","senior","junior"].includes(p.league))return reply({error:"組別錯誤"},400);
    return reply(await db("rpc/jp_player_rank_status_v5111",{p_league:p.league}));
   }
   if(p.authorized_source!==true)return reply({error:"需確認官方授權存取及再利用"},400);
   if(p.action==="jp_player_rank_keys")return reply({keys:await db("rpc/jp_player_rank_keys_v5110",{})});
   if(p.season!==2027||!["master","senior","junior"].includes(p.league)||!["append","refresh","restart"].includes(p.mode)||!Number.isInteger(p.start)||p.start<1||p.start>10000||!Number.isInteger(p.total_pages)||p.total_pages<p.start||p.total_pages>10000||(p.expected!==null&&(typeof p.expected!=="string"||p.expected.length>50||!Number.isFinite(Date.parse(p.expected))))||!Array.isArray(p.stats)||!p.stats.length||p.stats.length>50||p.start+p.stats.length-1>p.total_pages||!Array.isArray(p.rows)||p.rows.length>p.stats.length*20)return reply({error:"排名批次格式異常"},400);
   const stats=[],rows=[];
   for(const [i,s] of p.stats.entries()){if(!s||s.page!==p.start+i||!Number.isInteger(s.count)||s.count<1||s.count>20||(s.page<p.total_pages&&s.count!==20)||!Number.isInteger(s.first_rank)||!Number.isInteger(s.last_rank)||s.first_rank<1||s.first_rank>(s.page-1)*20+1||s.last_rank<s.first_rank||s.last_rank>(s.page-1)*20+s.count)return reply({error:"排名頁面格式異常"},400);stats.push({page:s.page,count:s.count,first_rank:s.first_rank,last_rank:s.last_rank});}
   for(const x of p.rows){if(!x||typeof x.player_id!=="string"||!/^[0-9]{10}$/.test(x.player_id)||!Number.isInteger(x.page)||!Number.isInteger(x.rank)||!stats.some(s=>s.page===x.page&&x.rank>=s.first_rank&&x.rank<=s.last_rank))return reply({error:"排名欄位異常"},400);rows.push({player_id:x.player_id,rank:x.rank,page:x.page});}
   if(new Set(rows.map(x=>x.player_id)).size!==rows.length)return reply({error:"玩家 ID 重複"},400);
   return reply(await db("rpc/jp_player_rank_batch_v5111",{p_league:p.league,p_mode:p.mode,p_start:p.start,p_total:p.total_pages,p_expected:p.expected,p_stats:stats,p_rows:rows}));
  }
  if(p.action==="jp_wcs_save_results"){
   if(role!=="admin")return reply({error:"資格賽事補抓僅限管理者"},403);
   const e=p.event,rows=p.results;
   if(p.authorized_source!==true||!e||!validId(e.event_id)||e.event_type!==1||!/^\d{4}-\d{2}-\d{2}$/.test(e.event_date)||!Array.isArray(rows)||rows.length<1||rows.length>64||p.source_count!==rows.length)return reply({error:"需確認授權及完整官方賽果"},400);
   for(const k of ["title","division","prefecture","shop_name"])if(typeof e[k]!=="string"||e[k].length>300)return reply({error:"賽事欄位異常"},400);
   if(e.capacity!==null&&(!Number.isInteger(e.capacity)||e.capacity<1||e.capacity>100000))return reply({error:"賽事人數異常"},400);
   const clean=[];
   for(const x of rows){
    if(!x||typeof x.player_id!=="string"||!/^[0-9]{10}$/.test(x.player_id)||typeof x.name!=="string"||!x.name.trim()||x.name.length>120||!Number.isInteger(x.rank)||x.rank<1||x.rank>100000||(x.point!==null&&(!Number.isInteger(x.point)||x.point<0||x.point>999999999)))return reply({error:"賽果欄位異常"},400);
    clean.push({player_id:x.player_id,name:x.name.trim(),rank:x.rank,point:x.point,deck_id:null});
   }
   if(new Set(clean.map(x=>x.player_id)).size!==clean.length)return reply({error:"玩家 ID 重複"},400);
   return reply(await db("rpc/jp_wcs_save_results_v5130",{p_event:e,p_rows:clean}));
  }
  if(p.action==="jp_wcs_status"){
   if(role!=="admin")return reply({error:"資格賽事管理僅限管理者"},403);
   return reply(await db("rpc/jp_wcs_status_v5130",{}));
  }
  if(p.action==="jp_player_rank_profile"){
   if(typeof p.key!=="string"||!/^[0-9a-f]{64}$/.test(p.key))return reply({error:"查詢條件錯誤"},400);
   return reply(await db("rpc/jp_player_wcs_profile_v5130",{p_key:p.key}));
  }
  if(p.action==="jp_player_search"){
   const q=p.query??"",d=p.division??"",t=p.event_type??0,o=p.offset??0;
   if(typeof q!=="string"||q.length>120||!["","ジュニア","シニア","オープン","マスター"].includes(d)||![0,1,2].includes(t)||!Number.isInteger(o)||o<0||o>10000)return reply({error:"查詢條件錯誤"},400);
   const league=p.league??"master",sort=p.sort??"rank";
   if(!["master","senior","junior"].includes(league)||!["rank","entries","date"].includes(sort))return reply({error:"排名篩選條件錯誤"},400);
   const wcs=p.wcs??"";
   if(!["","csp","cl","any"].includes(wcs))return reply({error:"世界賽資格篩選條件錯誤"},400);
   return reply(await db("rpc/jp_player_wcs_search_v5130",{p_owner:access.id,p_query:q.trim(),p_division:d,p_type:t,p_favorite:p.favorite===true,p_offset:o,p_league:league,p_sort:sort,p_wcs:wcs}));
  }
  if(p.action==="jp_player_profile"){
   const o=p.offset??0;
   if(typeof p.key!=="string"||!/^[0-9a-f]{64}$/.test(p.key)||!Number.isInteger(o)||o<0||o>10000)return reply({error:"查詢條件錯誤"},400);
   return reply(await db("rpc/jp_player_profile_v5100",{p_owner:access.id,p_key:p.key,p_offset:o}));
  }
  if(p.action==="jp_player_favorite"){
   if(typeof p.key!=="string"||!/^[0-9a-f]{64}$/.test(p.key)||typeof p.save!=="boolean")return reply({error:"收藏條件錯誤"},400);
   return reply(await db("rpc/jp_player_favorite_v5100",{p_owner:access.id,p_key:p.key,p_save:p.save}));
  }
  if(p.action==="jp_player_queue"||p.action==="jp_player_save"||p.action==="jp_player_review_mark"){
   if(role!=="admin")return reply({error:"僅管理者可補齊資料"},403);
   if(p.action==="jp_player_queue")return reply(await db("rpc/jp_player_queue_v590",{}));
   if(p.action==="jp_player_review_mark"){
    if(p.authorized_source!==true||!validId(p.event_id)||!["incomplete_snapshot","invalid_fields"].includes(p.reason)||(p.count!==null&&(!Number.isInteger(p.count)||p.count<0||p.count>100000)))return reply({error:"差異標記無效"},400);
    return reply(await db("rpc/jp_player_review_mark_v590",{p_event_id:p.event_id,p_reason:p.reason,p_count:p.count}));
   }
   if(p.confirm!==undefined&&(typeof p.confirm!=="string"||!/^[0-9a-f]{64}$/.test(p.confirm)))return reply({error:"差異確認碼無效"},400);
   if(p.authorized_source!==true||!validId(p.event_id)||!Array.isArray(p.results)||p.results.length<1||p.results.length>64||p.source_count!==p.results.length)return reply({error:"需確認資料使用許可及完整賽果"},400);
   const rows=[];
   for(const x of p.results){
    if(!x||typeof x.player_id!=="string"||!/^[0-9]{10}$/.test(x.player_id)||typeof x.name!=="string"||!x.name.trim()||x.name.length>120||!Number.isInteger(x.rank)||x.rank<1||x.rank>100000||(x.point!==null&&(!Number.isInteger(x.point)||x.point<0||x.point>999999999))||(x.deck_id!==null&&!codeOK(x.deck_id)))return reply({error:"賽果欄位不完整或格式異常"},400);
    rows.push({player_id:x.player_id,name:x.name.trim(),rank:x.rank,point:x.point,deck_id:x.deck_id});
   }
   if(new Set(rows.map(x=>x.player_id)).size!==rows.length)return reply({error:"官方帳號重複"},400);
   const eventFlags=await db("jp_events?select=results_only&event_id=eq."+p.event_id+"&limit=1");
   if(eventFlags[0]?.results_only){
    if(p.confirm!==undefined)return reply({error:"歷史賽果差異須另行核對，避免覆蓋原始履歷"},409);
    for(const x of rows)x.deck_id=null;
   }
   return reply(await db("rpc/jp_player_review_save_v590",{p_event_id:p.event_id,p_rows:rows,p_confirm:p.confirm??null}));
  }
  if(role==="member"&&!["events","event"].includes(p.action))return reply({error:"資料管理僅限管理者"},403);
  if(p.action==="events"){
   const offset=p.offset??0;if(!Number.isInteger(offset)||offset<0||offset>10000)return reply({error:"Invalid offset"},400);
   return reply({role,user_id:access.id,can_manage_members:access.owner===true,events:await db("jp_events?select=*&results_only=eq.false&order=event_date.desc,event_id.desc&limit=100&offset="+offset+(role==="sample"?"&event_id=eq."+EVENT:""))});
  }
  const id=p.event_id;if(!validId(id)||(role==="sample"&&id!==EVENT))return reply({error:"Not authorized for event"},403);
  if(p.action==="event")return reply(await getEvent(id));
  if(p.action==="save"){
   if(role!=="admin")return reply({error:"新增或更新賽事需正式管理者權限"},403);
   const e=p.event,rows=p.results;
   if(!e||e.event_id!==id||!/^\d{4}-\d{2}-\d{2}$/.test(e.event_date)||![1,2].includes(e.event_type)||!Array.isArray(rows)||rows.length<1||rows.length>64||p.source_count!==rows.length||rows.some((x:any)=>!Number.isInteger(x.rank)||x.rank<1||x.rank>100000||(x.points!==null&&(!Number.isInteger(x.points)||x.points<0))||(x.deck_code!==null&&!codeOK(x.deck_code))))return reply({error:"Invalid complete snapshot; maximum 64 rankings"},400);
   for(const k of ["title","division","prefecture","shop_name"])if(typeof e[k]!=="string"||e[k].length>300)return reply({error:"Invalid event metadata"},400);
   if(e.capacity!==null&&(!Number.isInteger(e.capacity)||e.capacity<1||e.capacity>100000))return reply({error:"Invalid capacity"},400);
   const flags=await db("jp_events?select=results_only&event_id=eq."+id+"&limit=1");
   if(flags[0]?.results_only)return reply({error:"本場只保留歷史賽果，不重新下載牌組"},409);
   await db("rpc/jp_save_event_v010",{p_event:e,p_results:rows});
   const data=await getEvent(id);return reply({missing:data.missing,results:data.results.length,unpublished:data.unpublished});
  }
  if(p.action==="deck"){
   const code=p.deck_code;if(!codeOK(code))return reply({error:"Invalid code"},400);
   const flags=await db("jp_events?select=results_only&event_id=eq."+id+"&limit=1");
   if(flags[0]?.results_only)return reply({error:"歷史賽事不下載牌組"},409);
   const allowed=await db("jp_results?event_id=eq."+id+"&deck_code=eq."+code+"&select=deck_code&limit=1");
   if(!allowed.length)return reply({error:"Code not registered"},403);
   const existing=await db("jp_decks?deck_code=eq."+code+"&select=total_cards");
   if(existing.length)return reply({deck_code:code,total_cards:60,cached:true});
   try{
    const resp=await fetch("https://www.pokemon-card.com/deck/confirm.html/deckID/"+code,{redirect:"error",signal:AbortSignal.timeout(20000)});
    if(!resp.ok){await resp.body?.cancel();throw Error("Official deck HTTP "+resp.status);}
    const html=await resp.text();if(html.length>5000000)throw Error("oversized deck page");
    const cards=parse(html,code);
    await db("jp_decks",{deck_code:code,cards,total_cards:60,source_kind:"live",updated_at:new Date().toISOString()},"resolution=ignore-duplicates,return=minimal");
    return reply({deck_code:code,total_cards:60,card_ids:cards.length,cached:false});
   }catch(e){await patch(id,{sync_state:"partial",sync_error:String(e).slice(0,300)});throw e;}
  }
  if(p.action==="finish"){
   const data=await getEvent(id);const state=data.missing.length?"partial":"complete";
   await patch(id,{sync_state:state,sync_error:data.missing.length?"仍有公開牌組待補":null,last_sync_at:new Date().toISOString()});
   return reply({state,results:data.results.length,complete:data.decks.length,missing:data.missing.length,unpublished:data.unpublished});
  }
  return reply({error:"Unknown action"},400);
 }catch(e){return reply({error:e instanceof Error?e.message:"Unknown error"},500);}
});
