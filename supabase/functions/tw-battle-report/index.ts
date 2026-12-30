import {LEAGUES,norm,dateOK,todayTW,parseReports,candidateEvents,matchReport,scheduleEvents,signature} from "./report-core.js";
const ORIGIN="https://guoer11.github.io", BASE=Deno.env.get("SUPABASE_URL")!, KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"content-type,apikey,authorization","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const reply=(v:unknown,status=200)=>Response.json(v,{status,headers:cors});
const table="tw_battle_report_v600";
async function db(path:string,body?:unknown,prefer?:string){const r=await fetch(BASE+"/rest/v1/"+path,{method:body===undefined?"GET":"POST",headers:{apikey:KEY,Authorization:"Bearer "+KEY,"Content-Type":"application/json",...(prefer?{Prefer:prefer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});if(!r.ok){await r.body?.cancel();throw Error("資料庫 HTTP "+r.status);}return await r.json();}
async function auth(req:Request){const bearer=req.headers.get("authorization");if(!bearer?.startsWith("Bearer "))return null;const r=await fetch(BASE+"/auth/v1/user",{headers:{apikey:KEY,Authorization:bearer},signal:AbortSignal.timeout(10000)});if(!r.ok){await r.body?.cancel();return null;}const u=await r.json(),a=await db("rpc/analysis_access_v530",{p_user:u.id});return ["admin","member"].includes(a?.role)?{id:u.id,role:a.role}:null;}
async function schedule(){const r=await fetch("https://guoer11.github.io/ptcg-ranking/data/tournaments.json",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error("排名站賽程讀取失敗 HTTP "+r.status);const t=await r.text();if(t.length>15000000)throw Error("排名站賽程過大");return scheduleEvents(JSON.parse(t));}
function effectiveReport(event){
 const {name_overrides,...rest}=event;
 return {...rest,rows:event.rows.map((row,slot)=>{const name=name_overrides?.[String(slot)];return typeof name==="string"&&name!==row.archetype?{...row,original_archetype:row.archetype,archetype:name}:row;})};
}
const fields="event_id,event_date,league,division,venue,region,title,capacity,attendance,rows,name_overrides,created_at";
async function existing(ids:string[]){if(!ids.length)return [];return await db(table+"?select=event_id,rows&event_id=in.("+[...new Set(ids)].join(",")+")&limit=1000");}
async function types(){const [decks,families,members]=await Promise.all([db("research_deck_type?select=key,label,parent_key,image_url,secondary_image_url&retired=eq.false&limit=1000"),db("research_tier_family?select=key,label,image_url,secondary_image_url&limit=1000"),db("research_tier_family_member?select=group_key,family_key&limit=1000")]);return {decks,families,members};}
function archiveTopLimit(division:string){return division==="Junior"||division==="Senior"?8:16;}
function archiveDeckName(player:any){return String(player?.official_deck?.name||player?.deck_name_override||player?.manual_deck?.name||player?.deck_name||"").trim();}
function archiveDeckKey(value:string){return String(value||"").normalize("NFKC").trim().toLowerCase().replace(/[()\[\]{}「」『』【】（）]/g,"").replace(/[\s\u200b\uFEFF]/g,"");}
function archivePlayerName(player:any){return String(player?.real_name||player?.official_name||player?.name||"").trim();}
async function archivedTopEvents(start:string,end:string,league:string){
 const leagueFilter=league?"&league=eq."+league:"";
 const rows=await db("tw_match_archive_imports?select=tid,title,event_date,league,division,source_event_id,player_count,round_count,players:payload->players,knockout:payload->knockout&event_date=gte."+start+"&event_date=lte."+end+leagueFilter+"&order=event_date.desc,tid.asc&limit=1000");
 return (rows||[]).map((event:any)=>{
  const division=String(event.division||""),limit=archiveTopLimit(division);
  const players=Array.isArray(event.players)?event.players:[];
  const uniquePlayers=new Map<string,any>();
  for(const player of players){
   const playerId=String(player?.player_id||"").toLowerCase();
   if(/^tw\d{8}$/i.test(playerId))uniquePlayers.set(playerId,player);
  }
  const fieldPlayers=[...uniquePlayers.entries()].map(([player_id,player])=>({player_id,player}));
  const fieldDeckMap=new Map<string,any>();
  for(const {player_id,player} of fieldPlayers){
   const deckName=archiveDeckName(player);
   if(!deckName||/^(未記錄牌組|尚未記錄|未知|unknown)$/i.test(deckName))continue;
   const key=archiveDeckKey(deckName);
   if(!key)continue;
   let group=fieldDeckMap.get(key);
   if(!group){group={deck_name:deckName,players:0,dropped_players:0,sources:{}};fieldDeckMap.set(key,group);}
   group.players++;
   if(String(player?.status||"").toLowerCase()==="dropped")group.dropped_players++;
   const official=player?.official_deck||{},manual=player?.manual_deck||{};
   const source=String(player?.deck_source||official.source||manual.source||manual.origin||"未標記");
   group.sources[source]=(group.sources[source]||0)+1;
  }
  const field_decks=[...fieldDeckMap.values()].sort((a,b)=>b.players-a.players||a.deck_name.localeCompare(b.deck_name,"zh-Hant"));
  const field_count=fieldPlayers.length;
  const dropped_count=fieldPlayers.filter(({player})=>String(player?.status||"").toLowerCase()==="dropped").length;
  const ranked_count=Number(event.player_count||Math.max(0,field_count-dropped_count));
  const deck_record_count=field_decks.reduce((n,deck)=>n+deck.players,0);
  const missing_deck_count=Math.max(0,field_count-deck_record_count);
  const playersById=new Map(players.map((player:any)=>[String(player?.player_id||"").toLowerCase(),player]));
  const results=Array.isArray(event.knockout?.podium?.results)?event.knockout.podium.results:[];
  const topRows=results.map((result:any)=>{
   const rank=Number(result?.final_rank),playerId=String(result?.player_id||"").toLowerCase();
   if(!Number.isInteger(rank)||rank<1||rank>limit||!/^tw\d{8}$/i.test(playerId))return null;
   const player=playersById.get(playerId)||{},official=player.official_deck||{},manual=player.manual_deck||{};
   const code=String(official.code||manual.code||"");
   const deckImageAvailable=!!(official.preview_url||official.image_url||official.preview_path||official.image_path||manual.picture||manual.preview_url||/^[A-Za-z0-9]{6}-[A-Za-z0-9]{6}-[A-Za-z0-9]{6}$/.test(code));
   const band=rank===1?1:rank===2?2:rank<=4?4:rank<=8?8:16;
   return {rank,finish:String(result?.finish||""),band,deck_name:archiveDeckName(player)||"未記錄牌組",player_id:playerId,player_name:archivePlayerName(player),deck_source:String(player?.deck_source||official.source||manual.source||manual.origin||""),deck_image_available:deckImageAvailable};
  }).filter(Boolean).sort((a:any,b:any)=>a.rank-b.rank||a.player_id.localeCompare(b.player_id));
  return {tid:String(event.tid),source_event_id:String(event.source_event_id||""),title:String(event.title||event.tid),event_date:String(event.event_date||"").slice(0,10),league:String(event.league||""),division,player_count:Number(event.player_count||0),field_count,ranked_count,dropped_count,deck_record_count,missing_deck_count,field_decks,round_count:Number(event.round_count||0),top_limit:limit,bracket_event_id:String(event.knockout?.event_id||""),bracket_updated_at:event.knockout?.updated_at||null,top_rows:topRows};
 }).filter((event:any)=>event.top_rows.length>0||event.field_count>0);
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST"||(req.headers.get("origin")&&req.headers.get("origin")!==ORIGIN))return reply({error:"Forbidden"},403);
 try{
 const a=await auth(req);if(!a)return reply({error:"需授權會員登入"},401);
 const text=await req.text();if(text.length>250000)return reply({error:"戰報過大"},413);
 let p;try{p=JSON.parse(text)}catch{return reply({error:"格式錯誤"},400);}
 if(await db("rpc/analysis_api_rate_allow",{p_user:a.id,p_scope:"jp-research",p_cost:5})!==true)return reply({error:"請稍後再試"},429);
 if(p.action==="list"){
  const league=String(p.league||"");
  if((league&&!Object.hasOwn(LEAGUES,league))||!dateOK(p.start)||!dateOK(p.end)||p.start>p.end||p.end>todayTW()||(Date.parse(p.end)-Date.parse(p.start))/86400000>730)return reply({error:"查詢條件錯誤"},400);
  const leagueFilter=league?"&league=eq."+league:"";
  const rows=[];for(let offset=0;offset<5000;offset+=500){const chunk=await db(table+"?select="+fields+leagueFilter+"&event_date=gte."+p.start+"&event_date=lte."+p.end+"&order=event_date.desc,event_id.asc&limit=500&offset="+offset);rows.push(...chunk);if(chunk.length<500)break;}
  if(rows.length>=5000)return reply({error:"資料超過 5000 場，請縮小日期"},400);
  const archive_events=await archivedTopEvents(p.start,p.end,league);
  return reply({rows:rows.map(effectiveReport),archive_events,...await types()});
 }
 if(!["preview","save"].includes(p.action))return reply({error:"未知操作"},400);
 if(a.role!=="admin")return reply({error:"戰報匯入僅限管理者"},403);
 let reports;try{reports=parseReports(p.raw)}catch(e){return reply({error:e.message},400);}
 const events=await schedule(),matches=reports.map(r=>({...r,...matchReport(r,events)}));
 if(p.action==="preview"){
  const old=new Map((await existing(matches.flatMap(r=>r.candidates.map(e=>e.event_id)))).map(x=>[x.event_id,signature(x.rows)]));
  return reply({reports:matches.map(r=>({...r,status:r.event&&old.has(r.event.event_id)?old.get(r.event.event_id)===signature(r.rows)?"duplicate":"conflict":r.status,candidates:r.candidates.map(e=>({...e,stored:old.has(e.event_id)?old.get(e.event_id)===signature(r.rows)?"duplicate":"conflict":null}))}))});
 }
 if(p.confirm!==true||!Array.isArray(p.selections)||!p.selections.length||p.selections.length>50)return reply({error:"請先確認預覽結果"},400);
 const seen=new Set(),selected=[],result=[];
 for(const x of p.selections){
  if(!Number.isInteger(x.index)||x.index<0||x.index>=reports.length||seen.has(x.index)||typeof x.event_id!=="string"||!/^\d{3,12}$/.test(x.event_id))return reply({error:"選擇無效"},400);
  seen.add(x.index);const r=matches[x.index],e=candidateEvents(r,events).find(v=>v.event_id===x.event_id);
  if(r.issues.length||!e||r.region&&norm(r.region).replace(/市$|縣$/,"")!==norm(e.region).replace(/市$|縣$/,"")||r.capacity&&e.capacity&&r.capacity!==e.capacity||r.attendance!==null&&e.capacity&&r.attendance>e.capacity){result.push({index:x.index,status:"invalid"});continue;}
  selected.push({index:x.index,event:{event_id:e.event_id,event_date:e.date,league:e.league,division:e.division,venue:e.venue,region:e.region,title:e.title,capacity:e.capacity,attendance:r.attendance,rows:r.rows,created_by:a.id}});
 }
 const byId=new Map<string,any[]>();for(const x of selected){const id=x.event.event_id;if(!byId.has(id))byId.set(id,[]);byId.get(id)!.push(x);}
 const valid=[];for(const group of byId.values()){if(new Set(group.map(x=>signature(x.event.rows))).size>1){for(const x of group)result.push({index:x.index,event_id:x.event.event_id,status:"conflict"});}else valid.push(group);}
 const old=new Map((await existing(valid.map(g=>g[0].event.event_id))).map(x=>[x.event_id,signature(x.rows)]));
 const pending=valid.filter(g=>!old.has(g[0].event.event_id)).map(g=>g[0].event);
 const saved=pending.length?await db(table+"?on_conflict=event_id",pending,"resolution=ignore-duplicates,return=representation"):[];
 const inserted=new Set(saved.map(x=>x.event_id)),after=new Map((await existing(valid.map(g=>g[0].event.event_id))).map(x=>[x.event_id,signature(x.rows)]));
 for(const g of valid){const e=g[0].event,id=e.event_id,sig=signature(e.rows);g.forEach((x,i)=>result.push({index:x.index,event_id:id,status:after.get(id)!==sig?"conflict":inserted.has(id)&&i===0?"inserted":"duplicate"}));}
 return reply({results:result.sort((x,y)=>x.index-y.index)});
 }catch(e){return reply({error:String(e?.message||"戰報操作失敗").slice(0,200)},502);}
});
