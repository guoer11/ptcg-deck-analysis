const BASE=Deno.env.get("SUPABASE_URL")!,KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cors={"Access-Control-Allow-Origin":"https://guoer11.github.io","Access-Control-Allow-Headers":"content-type,authorization,apikey","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store","Vary":"Origin"};
const reply=(v:unknown,status=200)=>Response.json(v,{status,headers:cors});
async function db(path:string,data?:unknown){const r=await fetch(BASE+"/rest/v1/"+path,{method:data===undefined?"GET":"POST",headers:{apikey:KEY,Authorization:"Bearer "+KEY,"Content-Type":"application/json",...(path.startsWith("rpc/")?{}:{Prefer:"resolution=merge-duplicates,return=minimal"})},...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(12000)});if(!r.ok){await r.body?.cancel();throw Error("國際資料庫 HTTP "+r.status);}const t=await r.text();return t?JSON.parse(t):null;}
function route(p:any){if(p.action==="tournaments")return ["tournaments","tournaments"];const id=Number(p.id),d=p.division;if(!Number.isInteger(id)||id<1||id>999999||!["MA","SR","JR"].includes(d))throw Error("賽事或組別錯誤");const tid=String(id).padStart(4,"0"),k=id+":"+d+":",q="tournamentId="+tid+"&division="+d;if(p.action==="details")return [k+"details","tournament?id="+tid+"&division="+d];if(["decks","standings"].includes(p.action))return [k+p.action,p.action+"?"+q];if(p.action==="round"&&Number.isInteger(p.round)&&p.round>=1&&p.round<=30)return [k+"round:"+p.round,"pairings?"+q+"&round="+p.round];if(p.action==="deck"&&Number.isInteger(p.player)&&p.player>0&&p.player<100000000)return [k+"deck:"+p.player,"decklist?tournamentId="+tid+"&playerId="+p.player];throw Error("查詢條件錯誤");}
function missingDivision(v:any){return !!v&&typeof v==="object"&&v.players===null&&v.round===null&&Number.isInteger(v.season)&&typeof v.city==="string"&&typeof v.date==="string";}
function valid(p:any,v:any){if(["tournaments","decks","standings","round"].includes(p.action)&&!Array.isArray(v))return false;if(p.action==="tournaments")return v.length>0&&v.every(x=>Number.isInteger(x.id)&&Number.isInteger(x.season));if(p.action==="details")return missingDivision(v)||(Number.isInteger(v?.players)&&v.players>=0&&Number.isInteger(v.round)&&v.round>=0&&v.round<=30);if(p.action==="decks")return v.every(x=>typeof x.identifier==="string"&&Number.isFinite(Number(x.players)));if(p.action==="standings")return v.every(x=>x&&x.tp_id!=null&&(x.placement!=null||(x.placement===null&&Number(x.dqed)===1)));if(p.action==="round")return v.every(x=>x.p1_id!=null&&x.completed!=null);if(p.action==="deck"){const kinds=["pokemon","trainer","energy"];return kinds.every(k=>Array.isArray(v?.[k])&&v[k].every(x=>typeof x.name==="string"&&Number.isInteger(x.count)&&x.count>0))&&kinds.flatMap(k=>v[k]).reduce((n,x)=>n+x.count,0)===60;}return false;}

const printNorm=(v:unknown)=>String(v??"").normalize("NFKC").replace(/[’‘]/g,"'").replace(/\s+/g," ").trim().toLowerCase();
const printNum=(v:unknown)=>String(v??"").trim().split("/")[0].replace(/^0+(?=\d)/,"");
const printEnergy=(v:unknown)=>{const s=printNorm(v),m=s.match(/^(?:basic )?(grass|fire|water|lightning|psychic|fighting|darkness|metal) energy$/);return m?.[1]||null;};
const printDecode=(s:string)=>s.replace(/&amp;/g,"&").replace(/&#0*39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&#(\d+);/g,(_,x)=>{const n=Number(x);return n>0&&n<=0x10ffff?String.fromCodePoint(n):"";}).trim();
function printParse(html:string){
 const match=html.match(/<span class=["']card-text-name["']>\s*<a[^>]*>([^<]+)<\/a>\s*<\/span>/i);
 const type=html.match(/<p class=["']card-text-type["']>\s*([^<]+)/i);
 const table=html.match(/<table class=["']card-prints-versions["'][^>]*>([\s\S]*?)<\/table>/i);
 if(!match||!type||!table)throw Error("來源印刷版本格式未確認");
 const name=printDecode(match[1]),kind=/^pokémon/i.test(type[1].trim())?"pokemon":/^trainer/i.test(type[1].trim())?"trainer":/^energy/i.test(type[1].trim())?"energy":"";
 if(!kind)throw Error("來源卡牌種類未確認");
 const links=[...table[1].matchAll(/href=["']\/cards\/(?:(jp|en)\/)?([A-Za-z0-9]{2,15})\/([A-Za-z0-9]{1,12})(?:\?[^"']*)?["']/g)].map(m=>({market:m[1]==="jp"?"JP":"EN",set:m[2],number:printNum(m[3])}));
 return {name,kind,links};
}
async function printPage(market:string,set:string,number:string){
 if(!/^[A-Za-z0-9]{2,15}$/.test(set)||!/^[A-Za-z0-9]{1,12}$/.test(number))throw Error("印刷系列或編號未確認");
 const url="https://limitlesstcg.com/cards/"+(market==="JP"?"jp/":"")+set+"/"+number;
 const r=await fetch(url,{headers:{Accept:"text/html"},redirect:"follow",signal:AbortSignal.timeout(9000)});
 if(!r.ok||!["limitlesstcg.com","www.limitlesstcg.com"].includes(new URL(r.url).hostname)){await r.body?.cancel();throw Error("印刷來源 HTTP "+r.status);}
 const html=await r.text();if(html.length>3000000)throw Error("印刷來源回應過大");
 const actual=new URL(r.url).pathname.match(/^\/cards\/(?:(jp|en)\/)?([A-Za-z0-9]{2,15})\/([A-Za-z0-9]{1,12})\/?$/);
 if(!actual||(market==="JP")!==(actual[1]==="jp")||actual[2].toUpperCase()!==set.toUpperCase()||printNum(actual[3])!==printNum(number))throw Error("來源跳轉至不同印刷版本");
 return {...printParse(html),url:r.url};
}

// Prefer ordinary, recent international printings for LIVE exports, not the oldest reprint.
// The order is a compatibility preference, not a tournament-legality assertion.
// Current known international sets; update this list as new sets are verified.
const LIVE_PRINT_SETS=["DLR","30C","PBL","CRI","POR","ASC","PFL","MEG","BLK","WHT","DRI","JTG","PRE","SSP","SCR","SFA","TWM","TEF","MEE","MEP","SVP","SVE","PAF","PAR","MEW","OBF","PAL","SVI"];
const LIVE_REVIEWED_PRINTS=[["MEG","114"],["POR","76"],["MEG","131"]];
const livePrintSet=(set:unknown)=>LIVE_PRINT_SETS.includes(String(set).toUpperCase());
function livePrintCandidates(links:{market:string,set:string,number:string}[]){
 const rows=links.filter(x=>x.market==="EN"&&livePrintSet(x.set));
 const priority=(x:{set:string,number:string})=>LIVE_REVIEWED_PRINTS.findIndex(([s,n])=>s===x.set.toUpperCase()&&n===x.number);
 return rows.sort((a,b)=>{
  const pa=priority(a),pb=priority(b);
  if(pa>=0||pb>=0)return (pa<0?999:pa)-(pb<0?999:pb);
  const as=LIVE_PRINT_SETS.indexOf(a.set.toUpperCase()),bs=LIVE_PRINT_SETS.indexOf(b.set.toUpperCase());
  return as-bs||((/^\d+$/.test(a.number)?Number(a.number):99999)-(/^\d+$/.test(b.number)?Number(b.number):99999));
 });
}

async function printResolve(p:any){
 const market=String(p.market),direction=String(p.direction);
 if(!["EN","JP","TW"].includes(market)||!["EN","TW"].includes(direction))throw Error("轉換市場錯誤");
 if(market==="EN"){
  const set=String(p.set??"").toUpperCase(),number=printNum(p.number);const name=String(p.name??"");
  if(!/^[A-Z0-9]{2,15}$/.test(set)||!/^[A-Za-z0-9]{1,12}$/.test(number)||!name||name.length>200)throw Error("英文印刷資料不完整");
  const page=await printPage("EN",set,number);
  if(printNorm(name)!==printNorm(page.name)&&!(printEnergy(name)&&printEnergy(name)===printEnergy(page.name)))throw Error("英文名稱與來源印刷不符："+name);
  const english={name:page.name,set,number,kind:page.kind};
  if(direction==="EN"){
   if(livePrintSet(set))return {english,source:page.url};
   const en=livePrintCandidates(page.links)[0];
   if(!en)throw Error("沒有已確認的近期英文印刷版本："+name);
   const target=await printPage("EN",en.set,en.number);
   if(printNorm(target.name)!==printNorm(page.name)||target.kind!==page.kind||!target.links.some(x=>x.market==="EN"&&x.set.toUpperCase()===set&&x.number===number))throw Error("新版英文印刷未能反向確認");
   return {english:{name:target.name,set:en.set.toUpperCase(),number:en.number,kind:target.kind},source:target.url,original_source:page.url};
  }
  const jp=await db("rpc/intl_editor_jp_prints",{p_prints:page.links.filter(x=>x.market==="JP").slice(0,250),p_energy:page.kind==="energy"?printEnergy(page.name):null});
  return {english,jp,source:page.url};
 }
 if(!/^\d{1,10}$/.test(String(p.id)))throw Error("官方卡牌 ID 錯誤");
 if(direction!=="EN")throw Error("台日轉台灣請使用既有官方轉換");
 const src=(await db((market==="JP"?"jp_card_catalog":"tw_card_catalog")+"?select=name&card_id=eq."+String(p.id)+"&limit=1"))?.[0];
 if(!src)throw Error("本地官方卡牌未收錄");
 const names:Record<string,string>={"基本草エネルギー":"Grass","基本炎エネルギー":"Fire","基本水エネルギー":"Water","基本雷エネルギー":"Lightning","基本超エネルギー":"Psychic","基本闘エネルギー":"Fighting","基本悪エネルギー":"Darkness","基本鋼エネルギー":"Metal","基本草能量":"Grass","基本火能量":"Fire","基本水能量":"Water","基本雷能量":"Lightning","基本超能量":"Psychic","基本鬥能量":"Fighting","基本惡能量":"Darkness","基本鋼能量":"Metal"};
 const energy=names[String(src.name).replace(/[【】［］\s]/g,"")];
 if(energy){const number=String(["Grass","Fire","Water","Lightning","Psychic","Fighting","Darkness","Metal"].indexOf(energy)+1),page=await printPage("EN","MEE",number);if(page.kind!=="energy"||printEnergy(page.name)!==energy.toLowerCase())throw Error("英文基本能量版本未核對");return {english:{name:page.name,set:"MEE",number,kind:"energy"},source:page.url,method:"basic-energy-type"};}
 let anchors=await db("rpc/intl_editor_jp_anchors",{p_market:market,p_id:String(p.id)});
 // Reviewed Taiwan Dawn reprints: MTL 20 and M-P 84 use "各1張" rather than "各一張".
 // Only these catalog IDs and the reviewed effect fingerprint qualify, never name alone.
 if(market==="TW"&&src.name==="小光"&&["19303","20088"].includes(String(p.id))&&(!Array.isArray(anchors)||!anchors.length)){
  const verified=(await db("tw_card_catalog?select=effect_key&card_id=eq."+String(p.id)+"&limit=1"))?.[0];
  if(verified?.effect_key==="c37bde7f85670940c70f7e4d2dca7b0c7368a8e0d46a9f48b2dfdb68adac65b6")anchors=await db("rpc/intl_editor_jp_anchors",{p_market:"TW",p_id:"14395"});
 }
 if(!Array.isArray(anchors)||!anchors.length)throw Error("尚無可靠的日本印刷對照");
 let error="尚無英文印刷對照";
 for(const j of anchors.slice(0,3)){
  try{
   const set=String(j.set_code||""),num=printNum(j.collector_number);
   const jp=await printPage("JP",set,num);
   if(printNorm(j.name)!==printNorm(jp.name))throw Error("日本官方與來源卡名不符");
   const en=livePrintCandidates(jp.links)[0];
   if(!en)throw Error("來源未列出已確認的近期英文印刷版本");
   const page=await printPage("EN",en.set,en.number);
   // Reciprocal link proves both pages identify the same cross-market print group.
   if(!page.links.some(x=>x.market==="JP"&&x.set.toUpperCase()===set.toUpperCase()&&x.number===num))throw Error("英文來源未能反向確認日本印刷");
   return {english:{name:page.name,set:en.set.toUpperCase(),number:en.number,kind:page.kind},source:page.url,jp_source:jp.url};
  }catch(e){error=e instanceof Error?e.message:"來源未確認";}
 }
 throw Error(error);
}


async function printResolveCached(p:any){
 const market=String(p.market),direction=String(p.direction);
 if(!["EN","JP","TW"].includes(market)||!["EN","TW"].includes(direction)||market!=="EN"&&direction!=="EN")throw Error("轉換市場錯誤");
 const set=String(p.set??"").toUpperCase(),number=printNum(p.number),id=String(p.id??"");
 if(market==="EN"?(!/^[A-Z0-9]{2,15}$/.test(set)||!/^[A-Za-z0-9]{1,12}$/.test(number)||typeof p.name!=="string"||!p.name.trim()||p.name.length>200):!/^\d{1,10}$/.test(id))throw Error("印刷資料不完整");
 const key="printing:"+market+":print:"+direction+":"+(market==="EN"?set+":"+number:id);
 const old=(await db("intl_labs_cache?cache_key=eq."+encodeURIComponent(key)+"&select=payload,fetched_at&limit=1"))?.[0];
 if(old?.payload?.english&&(direction!=="EN"||livePrintSet(old.payload.english.set))&&Date.now()-Date.parse(old.fetched_at)<86400000){
  if(market==="EN"&&printNorm(p.name)!==printNorm(old.payload.english.name)&&!(printEnergy(p.name)&&printEnergy(p.name)===printEnergy(old.payload.english.name)))throw Error("英文名稱與來源印刷不符："+p.name);
  return old.payload;
 }
 const v=await printResolve(p);
 // Keep only successful print links; never cache a missing bridge or an error.
 if(market!=="EN"||direction==="EN"||v.jp?.length){
  try{const capacity=await db("rpc/intl_capacity_status",{});if(Number.isFinite(Number(capacity?.db_bytes))&&Number(capacity.db_bytes)<400000000)await db("intl_labs_cache",{cache_key:key,payload:v,fetched_at:new Date().toISOString()});}catch(e){console.warn("print cache unavailable");}
 }
 return v;
}

Deno.serve(async req=>{if(req.method==="OPTIONS")return new Response(null,{headers:cors});if(req.method!=="POST")return reply({error:"Method not allowed"},405);try{const auth=req.headers.get("authorization");if(!auth?.startsWith("Bearer "))return reply({error:"需要管理者登入"},403);const u=await fetch(BASE+"/auth/v1/user",{headers:{apikey:KEY,Authorization:auth},signal:AbortSignal.timeout(10000)});if(!u.ok)return reply({error:"需要管理者登入"},403);const user=await u.json();if(typeof user.id!=="string")return reply({error:"需要登入"},403);const access=await db("rpc/analysis_role_v500",{p_user:user.id});if(!["admin","member"].includes(access))return reply({error:"尚未取得網站授權"},403);const raw=await req.text();if(raw.length>50000)return reply({error:"Payload too large"},413);const p=JSON.parse(raw);if(access==="member"){if(!["tournaments","details","standings","decks","deck","round","print_resolve","player_search","player_profile","player_favorite"].includes(p.action)||p.archive===true)return reply({error:"資料管理僅限管理者"},403);p.refresh=false;p.archive=false;}
if(p.action==="player_search"){const q=String(p.query??"").trim(),division=String(p.division??""),country=String(p.country??"").toUpperCase(),offset=Number(p.offset??0);if(q.length>120||!["","JR","SR","MA"].includes(division)||!/^([A-Z]{2})?$/.test(country)||!Number.isInteger(offset)||offset<0||offset>100000)return reply({error:"搜尋條件錯誤"},400);return reply({data:await db("rpc/intl_player_search_v410",{p_owner:user.id,p_query:q,p_div:division,p_country:country,p_fav:p.favorite===true,p_offset:offset})});}
if(p.action==="player_profile"||p.action==="player_favorite"){const player=Number(p.player);if(!Number.isInteger(player)||player<1||player>999999999)return reply({error:"選手 ID 錯誤"},400);if(p.action==="player_profile")return reply({data:await db("rpc/intl_player_profile_v410",{p_owner:user.id,p_player:player})});const op=String(p.op),note=String(p.note??""),seen=String(p.seen??"");if(!["save","remove","seen"].includes(op)||note.length>500||!/^(\d{1,6}:(JR|SR|MA))?$/.test(seen))return reply({error:"收藏資料錯誤"},400);return reply({data:await db("rpc/intl_player_favorite_v410",{p_owner:user.id,p_player:player,p_op:op,p_note:note,p_seen:seen})});}
if(p.action==="print_resolve")return reply({data:await printResolveCached(p)});if(p.action==="capacity")return reply({data:await db("rpc/intl_capacity_status",{})});if(p.action==="archive_missing"){const id=Number(p.id);if(!Number.isInteger(id)||id<1||id>999999||!["JR","SR"].includes(p.division))return reply({error:"收錄組別錯誤"},400);return reply({data:await db("rpc/intl_archive_missing",{event_id:id,division_code:p.division})});}if(p.archive===true&&(p.action==="round"||p.action==="deck"&&!["JR","SR"].includes(p.division)))return reply({error:"批次僅收錄孩童及少年組完整牌組"},400);const [key,path]=route(p),get=async(k:string)=>(await db("intl_labs_cache?cache_key=eq."+encodeURIComponent(k)+"&select=payload,fetched_at&limit=1"))?.[0];const old=await get(key);if(p.action==="deck"){const s=await get(Number(p.id)+":"+p.division+":standings");if(!s?.payload?.some(x=>String(x.tp_id)===String(p.player)&&Number(x.decklist)===1))return reply({error:"牌組尚未確認公開"},400);}const incompleteArchive=p.archive===true&&((["standings","decks"].includes(p.action)&&Array.isArray(old?.payload)&&old.payload.length===0)||(p.action==="details"&&Number(old?.payload?.decklists)!==1));if(old&&(!(p.refresh||incompleteArchive)||Date.now()-Date.parse(old.fetched_at)<600000))return reply({data:old.payload,fetched_at:old.fetched_at,cached:true});if(p.archive===true||access==="member"){const capacity=await db("rpc/intl_capacity_status",{});if(!Number.isFinite(Number(capacity?.db_bytes))||Number(capacity.db_bytes)>=400000000)return reply({error:"容量保護：資料庫達400 MB或無法確認容量，停止批次收錄"},409);}try{const r=await fetch("https://mew.limitlesstcg.com/labs/data/tcg/"+path,{headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(12000)});if(!r.ok){await r.body?.cancel();throw Error("來源 HTTP "+r.status+"；不自動重試");}const t=await r.text();if(t.length>12000000)throw Error("來源回應過大");const j=JSON.parse(t);if(j.ok!==true||!valid(p,j.message))throw Error("來源資料不完整或格式異常（"+({tournaments:"賽事清單",details:"賽事基本資料",standings:"排名",decks:"牌組分類",round:"對戰輪次",deck:"完整牌組"} as Record<string,string>)[p.action]+"）");const at=new Date().toISOString();if(p.action==="details"&&missingDivision(j.message)){if(old&&!missingDivision(old.payload))return reply({data:old.payload,fetched_at:old.fetched_at,cached:true,warning:"來源暫未提供本組資料，保留先前有效快取"});return reply({data:j.message,fetched_at:at,cached:false,division_metadata_missing:true});}if(["standings","decks"].includes(p.action)&&Array.isArray(j.message)&&!j.message.length&&Array.isArray(old?.payload)&&old.payload.length)return reply({data:old.payload,fetched_at:old.fetched_at,cached:true,warning:"來源暫回空資料，保留既有有效紀錄"});await db("intl_labs_cache",{cache_key:key,payload:j.message,fetched_at:at});return reply({data:j.message,fetched_at:at,cached:false});}catch(e){if(old)return reply({data:old.payload,fetched_at:old.fetched_at,cached:true,warning:"更新失敗，保留原快取："+(e instanceof Error?e.message:"未知錯誤")});throw e;}}catch(e){return reply({error:e instanceof Error?e.message:"查詢失敗"},400);}});