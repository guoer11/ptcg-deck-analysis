"use strict";
function twDeckLabelKey(value){
 return String(value??"").normalize("NFKC").trim().toLowerCase().replace(/[()\[\]{}「」『』【】（）]/g,"").replace(/[\s\u200b\uFEFF]/g,"");
}
function twAnalysisFieldEvents(data,filters={},environmentForDate=()=>null){
 const events=Array.isArray(data?.archive_events)?data.archive_events:[];
 return events.filter(event=>{
  if(filters.requireTid&&!filters.tid)return false;
  if(filters.tid&&String(event?.tid||"")!==String(filters.tid))return false;
  if(filters.eventDivision&&String(event?.division||"")!==String(filters.eventDivision))return false;
  if(filters.league&&String(event?.league||"")!==String(filters.league))return false;
  if(filters.division&&String(event?.division||"")!==String(filters.division))return false;
  const date=String(event?.event_date||"").slice(0,10);
  if(filters.start&&date<filters.start||filters.end&&date>filters.end)return false;
  const currentEnvironment=environmentForDate(date);
  if(filters.environment&&(filters.environment==="unassigned"?!!currentEnvironment:currentEnvironment?.id!==filters.environment))return false;
  return Number(event?.field_count)>0&&Array.isArray(event?.field_decks);
 });
}
function twAnalysisFieldAggregate(events){
 const map=new Map();
 let total=0,ranked=0,dropped=0,identified=0,missing=0;
 for(const event of Array.isArray(events)?events:[]){
  const fieldCount=Math.max(0,Number(event?.field_count)||0);
  const rankedCount=Math.max(0,Number(event?.ranked_count)||0);
  const droppedCount=Math.max(0,Number(event?.dropped_count)||0);
  const deckCount=Math.max(0,Number(event?.deck_record_count)||0);
  total+=fieldCount;ranked+=rankedCount;dropped+=droppedCount;identified+=deckCount;
  const missingCount=Number(event?.missing_deck_count);
  missing+=Math.max(0,Number.isFinite(missingCount)?missingCount:fieldCount-deckCount);
  for(const deck of Array.isArray(event?.field_decks)?event.field_decks:[]){
   const label=String(deck?.deck_name||"").trim(),key=twDeckLabelKey(label),players=Math.max(0,Number(deck?.players)||0);
   if(!key||!players)continue;
   let group=map.get(key);
   if(!group){group={key,deck_name:label,players:0,dropped_players:0,events:0,sources:{}};map.set(key,group);}
   group.players+=players;group.dropped_players+=Math.max(0,Number(deck?.dropped_players)||0);group.events++;
   for(const [source,count] of Object.entries(deck?.sources&&typeof deck.sources==="object"?deck.sources:{})){
    group.sources[source]=(group.sources[source]||0)+Math.max(0,Number(count)||0);
   }
  }
 }
 return {events:Array.isArray(events)?events.length:0,total,ranked,dropped,identified,missing,groups:[...map.values()].sort((a,b)=>b.players-a.players||a.deck_name.localeCompare(b.deck_name,"zh-Hant"))};
}
function twAnalysisSourceReports(data,filters={},environmentForDate=()=>null){
 const division=String(filters.division||""),environment=String(filters.environment||""),top=Number(filters.top)||16;
 const start=String(filters.start||""),end=String(filters.end||"");
 const sourceRows=Array.isArray(data?.rows)?data.rows:[];
 const archiveEvents=Array.isArray(data?.archive_events)?data.archive_events:[];
 const archiveKeys=new Set(archiveEvents.filter(event=>event?.source_event_id).map(event=>String(event.source_event_id)+"|"+String(event.division||"")));
 const manual=sourceRows.filter(event=>!archiveKeys.has(String(event.event_id||"")+"|"+String(event.division||""))).map(event=>({
  ...event,archive:false,
  rows:(Array.isArray(event.rows)?event.rows:[]).filter(row=>Number(row?.band)<=top)
 }));
 const archived=archiveEvents.map(event=>{
  const rows=(Array.isArray(event?.top_rows)?event.top_rows:[]).map(row=>({...row,archetype:String(row?.deck_name||"").trim()}))
   .filter(row=>row.archetype&&row.archetype!=="未記錄牌組"&&Number.isFinite(Number(row.band))&&Number(row.band)>0&&Number(row.band)<=top);
  return {
   event_id:"archive:"+String(event?.tid||""),tid:String(event?.tid||""),
   source_event_id:String(event?.source_event_id||""),title:String(event?.title||""),
   event_date:String(event?.event_date||"").slice(0,10),league:String(event?.league||""),
   division:String(event?.division||""),venue:String(event?.title||""),region:"",
   archive:true,rows
  };
 }).filter(event=>event.tid&&event.rows.length);
 return [...manual,...archived].filter(event=>{
  if(filters.requireTid&&!filters.tid)return false;
  if(filters.tid&&String(event.tid||"")!==String(filters.tid))return false;
  if(filters.eventDivision&&event.division!==filters.eventDivision)return false;
  if(filters.league&&event.league!==filters.league)return false;
  if(division&&event.division!==division)return false;
  if(start&&event.event_date<start||end&&event.event_date>end)return false;
  const currentEnvironment=environmentForDate(event.event_date);
  if(environment&&(environment==="unassigned"?!!currentEnvironment:currentEnvironment?.id!==environment))return false;
  return event.rows.length>0;
 });
}
(()=>{
 const E=id=>document.getElementById(id),txt=(id,value)=>E(id).textContent=String(value),el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const leagues={Great:"超級球",Ultra:"高級球",Premier:"紀念球",Master:"大師球"},divisions={Open:"公開組",Junior:"孩童組",Senior:"少年組",Master:"大師組"},ranks={1:"冠軍",2:"亞軍",4:"四強",8:"八強",16:"十六強"},statuses={matched:"已比對",review:"待選擇賽事",unmatched:"找不到對應賽事",invalid:"內容需修正",duplicate:"已收錄",conflict:"與已收錄戰報不同",inserted:"已新增"};
 const norm=s=>String(s??"").normalize("NFKC").trim().toLowerCase().replace(/臺/g,"台").replace(/[\s\u200b\uFEFF]/g,"");
 const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10),shift=(d,n)=>new Date(Date.parse(d+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
 const goodDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+"T00:00:00Z").toISOString().slice(0,10)===d;
 const validRange=(a,b)=>goodDate(a)&&goodDate(b)&&a<=b&&b<=today()&&Date.parse(b)-Date.parse(a)<=730*86400000;
 let ticket=0,impTicket=0,loadData=null,loadLeague="",preview=null,rawSnapshot="",importBusy=false,mode="share",tab="tier",analysisMode="across",lastAnalysisLeague="Ultra",tierSnapshot=null,trendSnapshot=null,loadedEnv=false;
 async function call(action,payload={}){
  await refreshCredential();if(!canResearch()||!credential?.Authorization)throw Error("需授權會員登入");
  const r=await fetch(BASE+"/functions/v1/tw-battle-report",{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json",...credential},body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(60000)});const v=await r.json();if(!r.ok)throw Error(v.error||"HTTP "+r.status);return v;
 }
 function officialLink(id){const a=el("a","查看官方賽事 ↗");if(/^\d{3,12}$/.test(String(id)))a.href="https://asia.pokemon-card.com/tw/event-search/"+id+"/";a.target="_blank";a.rel="noopener noreferrer";return a;}
 function rankList(rows){const root=el("div",undefined,"tw-rank-list");for(const b of [1,2,4,8,16]){const rs=rows.filter(x=>x.band===b);if(!rs.length)continue;const line=el("div",undefined,"tw-rank-row");line.append(el("strong",ranks[b]),el("span",rs.map(x=>x.archetype).join("、")));root.append(line);}return root;}
 function updateSave(){E("twReportSave").disabled=importBusy||!preview||rawSnapshot!==E("twReportRaw").value||![...E("twReportPreviewRows").querySelectorAll("input[data-select-report]")].some(x=>x.checked&&!x.disabled);}
 function clearPreview(){preview=null;rawSnapshot="";E("twReportPreviewRows").replaceChildren();updateSave();}
 function importControls(b){importBusy=b;E("twReportPreview").disabled=b;E("twReportClear").disabled=b;E("twReportRaw").disabled=b;updateSave();}
 function renderPreview(reports){
  const root=E("twReportPreviewRows");root.replaceChildren();
  for(const r of reports){
   const card=el("article",undefined,"tw-report-card"),heading=el("div",undefined,"row"),label=el("label"),check=el("input");check.type="checkbox";check.dataset.selectReport=String(r.index);
   label.append(check,document.createTextNode(" "+r.date+"｜"+(leagues[r.league]||"未知賽事")+"｜"+(r.shop||"店家未知")));heading.append(label,el("span",statuses[r.status]||r.status,"muted"));card.append(heading,el("p",r.rows.length+" 筆入賞｜"+(r.attendance??"未知")+"/"+(r.capacity??"未知")+" 人","muted"));
   const select=el("select");select.setAttribute("aria-label","官方賽事 "+(r.index+1));select.dataset.eventReport=String(r.index);select.append(new Option("請選擇官方賽事",""));
   for(const ev of r.candidates){const o=new Option(ev.event_id+"｜"+ev.region+" "+ev.venue+"｜"+divisions[ev.division]+" "+ev.time+(ev.stored?"｜"+statuses[ev.stored]:""),ev.event_id);o.dataset.stored=ev.stored||"";o.disabled=!!ev.stored;select.append(o);}
   if(r.event)select.value=r.event.event_id;
   const change=()=>{const o=select.selectedOptions[0];check.disabled=!!r.issues.length||!select.value||!!o?.dataset.stored;if(check.disabled)check.checked=false;updateSave();};
   check.checked=r.status==="matched";select.disabled=!!r.issues.length||!r.candidates.length||r.status==="duplicate"||r.status==="conflict";check.onchange=updateSave;select.onchange=()=>{check.checked=!!select.value;change();};card.append(select);
   if(r.event)card.append(officialLink(r.event.event_id));
   if(r.issues.length)card.append(el("p",r.issues.join("；"),"tw-report-warning"));if(r.status==="unmatched")card.append(el("p","目前官方賽程未找到相符場次，不會入庫。","muted"));if(r.status==="conflict")card.append(el("p","保留原資料；不同來源或新增名次須再核對，不會直接覆蓋。","tw-report-warning"));
   card.append(rankList(r.rows));root.append(card);change();
  }
  updateSave();
 }
 async function previewReports(){if(role!=="admin"||importBusy)return;clearPreview();const raw=E("twReportRaw").value;if(!raw.trim()){txt("twReportStatus","請先貼上戰報文字。");return;}const mine=++impTicket,epoch=sessionEpoch;importControls(true);txt("twReportStatus","正在辨識並核對排名站賽程…");try{const d=await call("preview",{raw});if(mine!==impTicket||epoch!==sessionEpoch)return;preview=d.reports;rawSnapshot=raw;renderPreview(preview);txt("twReportStatus","辨識 "+preview.length+" 場｜"+preview.reduce((s,r)=>s+r.rows.length,0)+" 筆牌型；請確認勾選的賽事。");}catch(e){if(mine===impTicket&&epoch===sessionEpoch)txt("twReportStatus",e.message);}finally{if(mine===impTicket&&epoch===sessionEpoch)importControls(false);}}
 async function saveReports(){if(role!=="admin"||importBusy||!preview||rawSnapshot!==E("twReportRaw").value)return;const selections=[...E("twReportPreviewRows").querySelectorAll("input[data-select-report]")].filter(x=>x.checked&&!x.disabled).map(x=>({index:Number(x.dataset.selectReport),event_id:E("twReportPreviewRows").querySelector('select[data-event-report="'+x.dataset.selectReport+'"]').value}));if(!selections.length||!confirm("確認匯入 "+selections.length+" 場戰報？同場不同內容將保留原資料。"))return;
 const mine=++impTicket,epoch=sessionEpoch;importControls(true);try{const d=await call("save",{raw:rawSnapshot,selections,confirm:true});if(mine!==impTicket||epoch!==sessionEpoch)return;const tally=d.results.reduce((m,r)=>(m[r.status]=(m[r.status]||0)+1,m),{});for(const r of d.results){const node=E("twReportPreviewRows").querySelector('input[data-select-report="'+r.index+'"]');if(node){node.checked=false;node.disabled=true;node.closest("article").append(el("p","入庫結果："+(statuses[r.status]||r.status),"muted"));}}txt("twReportStatus",Object.entries(tally).map(([k,v])=>(statuses[k]||k)+" "+v+" 場").join("｜"));preview=null;loadData=null;loadLeague="";}catch(e){if(mine===impTicket&&epoch===sessionEpoch)txt("twReportStatus",e.message);}finally{if(mine===impTicket&&epoch===sessionEpoch)importControls(false);}}
 function listEnvOptions(){const s=E("twReportEnv"),old=s.value,env=researchEnvs.filter(x=>x.market_code==="TW"&&x.effective_from<=today()).sort((a,b)=>b.effective_from.localeCompare(a.effective_from));s.replaceChildren(new Option("全部台灣環境",""),...env.map(e=>new Option(researchEnvironmentLabel(e),e.id)),new Option("尚未設定環境","unassigned"));s.value=[...s.options].some(o=>o.value===old)?old:"";}
 function topLimitForDivision(division){return division==="Junior"||division==="Senior"?8:16;}
 function topRowsForEvent(event){return (Array.isArray(event?.rows)?event.rows:[]).map((row,slot)=>({row,slot})).filter(item=>Number(item.row?.band)<=topLimitForDivision(event?.division));}
 function listReports(data){
  const root=E("twReportList"),q=norm(E("twReportSearch").value),division=E("twReportDivision").value,env=E("twReportEnv").value;
  const ordered=data.rows.filter(r=>{const e=researchEnvironmentFor("TW",r.event_date);return (!division||r.division===division)&&(!env||(e?.id||"unassigned")===env)&&(!q||norm([r.event_date,r.region,r.venue,r.title].join(" ")).includes(q));}).map(r=>({...r,visibleRows:topRowsForEvent(r)})).filter(r=>r.visibleRows.length).sort((a,b)=>b.event_date.localeCompare(a.event_date)||a.event_id.localeCompare(b.event_id));
  const archived=(Array.isArray(data.archive_events)?data.archive_events:[]).filter(r=>{
   const e=researchEnvironmentFor("TW",r.event_date);
   return (!division||r.division===division)&&(!env||(e?.id||"unassigned")===env)&&(!q||norm([r.event_date,r.title,r.tid,r.division].join(" ")).includes(q));
  }).sort((a,b)=>String(b.event_date).localeCompare(String(a.event_date))||String(a.tid).localeCompare(String(b.tid)));
  root.replaceChildren();
  const deckCount=ordered.reduce((n,r)=>n+r.visibleRows.length,0)+archived.reduce((n,r)=>n+r.top_rows.length,0);
  txt("twReportListStatus",(loadLeague?leagues[loadLeague]+"聯盟賽":"全部聯盟")+"｜符合 "+(ordered.length+archived.length)+" 場／戰報 "+ordered.length+" 場、排名站完整封存 "+archived.length+" 場，共 "+deckCount+" 副上位牌組（孩童／少年 TOP 8、大師／公開 TOP 16）。");
  if(!ordered.length&&!archived.length){root.append(el("p","尚無符合條件的戰報或完整封存賽事。","muted"));if(typeof visitRefreshList==="function")visitRefreshList("TW");return;}
  let priorEnv=null,priorDate=null;
  for(const r of ordered){
   const eventEnv=researchEnvironmentFor("TW",r.event_date),key=eventEnv?.id||"unassigned",date=eventDateInfo(r.event_date);
   if(key!==priorEnv){const head=eventSetTheme(el("div",undefined,"browser-section-label event-env-section"),eventEnv);head.append(el("strong",eventEnv?researchEnvironmentLabel(eventEnv):"尚未設定環境"));if(eventEnv)head.append(el("span",eventEnv.effective_from+" 起","muted"));root.append(head);priorEnv=key;priorDate=null;}
   if(date.key!==priorDate){root.append(eventDateGroup(date));priorDate=date.key;}
   const card=el("button",undefined,"browser-event-card event-themed-card");card.type="button";card.title=r.venue+"｜"+r.event_date;
   const head=el("div",undefined,"browser-card-head browser-compact-head"),d=el("span",divisions[r.division],"browser-division");d.dataset.division=({Open:"オープン",Junior:"ジュニア",Senior:"シニア",Master:"マスター"})[r.division]||"";
   head.append(d,el("span",r.region,"event-location"),el("span","定員"+(r.capacity??"未知")+"人","event-size event-size-compact"));
   const season=String(r.title||"").match(/(?:Season|賽季)\s*(\d(?:-\d)?)/i)?.[1],title=leagues[r.league]+"聯盟賽"+(season?" 第 "+season+" 季":"");
   card.append(eventDateHeader(date,leagues[r.league]+"聯盟賽"),head,el("strong",title,"browser-event-title"),el("span",r.venue,"browser-shop"),el("span","TOP "+topLimitForDivision(r.division)+"｜"+r.visibleRows.length+" 副上位牌組","browser-original"));
   const foot=eventSetTheme(el("div",undefined,"browser-foot event-theme-foot"),eventEnv);foot.append(el("span",eventEnv?researchEnvironmentLabel(eventEnv):"尚未設定環境","browser-env"),el("span","已收錄","browser-complete"));card.append(foot);if(typeof visitDecorate==="function")visitDecorate(card,"TW",r.event_id);card.onclick=()=>openDetail(r.event_id);root.append(card);
  }
  if(archived.length){
   const section=el("div",undefined,"browser-section-label event-env-section");section.append(el("strong","排名站複賽對戰樹封存｜上位牌組"),el("span","依複賽最終名次整理；點選卡片查看 TOP 8／TOP 16 與牌組卡表。","muted"));root.append(section);
   for(const r of archived){
    const date=eventDateInfo(r.event_date),limit=Number(r.top_limit)||topLimitForDivision(r.division),card=el("button",undefined,"browser-event-card event-themed-card tw-archive-top-card tw-archive-top-card-clickable");
    card.type="button";card.title="查看 "+r.title+" 複賽上位名次";
    const head=el("div",undefined,"browser-card-head browser-compact-head");
    head.append(el("span",divisions[r.division]||"組別未確認","browser-division"),el("span","TID "+r.tid,"event-location"));
    const leagueLabel=(leagues[r.league]||"聯盟")+"聯盟賽"+(r.league==="Ultra"?"（UBL）":"");
    const deckCount=r.top_rows.filter(row=>row.deck_image_available).length;
    card.append(eventDateHeader(date,leagueLabel),head,el("strong",leagueLabel,"browser-event-title"),el("span",r.title,"browser-shop"),el("span","複賽 TOP "+limit+"｜"+r.top_rows.length+" 位選手・"+deckCount+" 副可預覽牌組","browser-original"));
    const foot=el("div",undefined,"browser-foot event-theme-foot");foot.append(el("span","TID "+r.tid,"browser-env"),el("span","查看名次與卡表　›","browser-complete"));card.append(foot);
    card.onclick=()=>openArchiveDetail(r.tid);root.append(card);
   }
  }
  if(typeof visitRefreshList==="function")visitRefreshList("TW");
 }
 function envOptions(){const s=E("twEnv"),old=s.value;const all=researchEnvs.filter(x=>x.market_code==="TW"&&x.effective_from<=today()).sort((a,b)=>b.effective_from.localeCompare(a.effective_from));const dates=[...new Set(all.map(e=>e.effective_from))].slice(0,2),env=all.filter(e=>dates.includes(e.effective_from));s.replaceChildren(new Option("全部台灣環境",""),...env.map(e=>new Option(researchEnvironmentLabel(e)+"（"+e.effective_from+" 起）",e.id)),new Option("尚未設定環境","unassigned"));s.value=loadedEnv&&[...s.options].some(o=>o.value===old)?old:(env[0]?.id||"");loadedEnv=true;}
 async function load(page,force=false){if(!canResearch()||!["tw","twAnalysis"].includes(page))return;const id=page==="tw"?"twReportListStatus":"twAnalysisStatus",league=E(page==="tw"?"twReportLeague":"twLeague").value,mine=++ticket,epoch=sessionEpoch;txt(id,"正在讀取已收錄戰報…");if(!loadData||loadLeague!==league||force){loadData=null;loadLeague=league;if(page==="tw")E("twReportList").replaceChildren();else{E("twTierRows").replaceChildren();E("twTrendRows").replaceChildren();tierSnapshot=null;trendSnapshot=null;E("twTierExport").disabled=E("twTrendExport").disabled=true;}}
  try{const data=loadData||await call("list",{league,start:shift(today(),-730),end:today()});if(mine!==ticket||epoch!==sessionEpoch||activePage!==page)return;loadData=data;loadLeague=league;if(page==="tw"){await loadResearchEnvs();if(mine!==ticket||epoch!==sessionEpoch||activePage!==page)return;listEnvOptions();listReports(data);return;}await loadResearchEnvs();if(mine!==ticket||epoch!==sessionEpoch||activePage!==page)return;envOptions();syncAnalysisMode();render();}
  catch(e){if(mine===ticket&&epoch===sessionEpoch)txt(id,"讀取失敗："+e.message);}
 }
 function classification(label,data,level){const matches=data.decks.filter(x=>twDeckLabelKey(x.label)===twDeckLabelKey(label));if(matches.length!==1)return {group_key:"raw:"+norm(label),label,image:null,secondary_image:null,raw:true};const leaf=matches[0],parent=level==="group"&&leaf.parent_key?data.decks.find(x=>x.key===leaf.parent_key)||leaf:leaf,member=level==="group"?data.members.find(x=>x.group_key===parent.key):null,family=member?data.families.find(x=>x.key===member.family_key):null,item=family||parent;return {group_key:item.key,label:item.label,image:item.image_url,secondary_image:item.secondary_image_url,raw:false};}
 function selectedSingleEvent(){const value=String(E("twSingleEvent")?.value||""),split=value.indexOf("|");return split>0?{tid:value.slice(0,split),division:value.slice(split+1)}:null;}
 function currentAnalysisFilters(range){
  const single=analysisMode==="single",selected=single?selectedSingleEvent():null;
  return {league:loadLeague,division:single?"":E("twDivision").value,eventDivision:selected?.division||"",tid:selected?.tid||"",requireTid:single,environment:single?"":E("twEnv").value,top:16,start:single?"":range?.start||"",end:single?"":range?.end||""};
 }
 function filtered(data,range){return twAnalysisSourceReports(data,currentAnalysisFilters(range),date=>researchEnvironmentFor("TW",date));}
 function summary(data,range){
  const filters=currentAnalysisFilters(range),fieldEvents=twAnalysisFieldEvents(data,filters,date=>researchEnvironmentFor("TW",date)),field=twAnalysisFieldAggregate(fieldEvents),map=new Map(),level=E("twLevel").value;
  const ensure=(c)=>{let g=map.get(c.group_key);if(!g){g={...c,n:0,placement_n:0,first_places:0,second_places:0,top4:0,top8:0,records:[],sources:{}};map.set(c.group_key,g);}return g;};
  for(const deck of field.groups){const c=classification(deck.deck_name,data,level),g=ensure(c);g.n+=deck.players;g.dropped_players=(g.dropped_players||0)+deck.dropped_players;for(const [source,count] of Object.entries(deck.sources||{}))g.sources[source]=(g.sources[source]||0)+count;}
  const fieldTids=new Set(fieldEvents.map(event=>String(event.tid||"")));
  const reports=filtered(data,range).filter(event=>event.archive&&fieldTids.has(String(event.tid||"")));
  for(const r of reports)for(const row of r.rows){const c=classification(row.archetype,data,level),g=ensure(c);g.placement_n++;if(row.band===1)g.first_places++;if(row.band===2)g.second_places++;if(row.band<=4)g.top4++;if(row.band<=8)g.top8++;g.records.push({event_id:r.event_id,tid:r.tid||"",archive:!!r.archive,source_event_id:r.source_event_id||"",title:r.title||"",event_date:r.event_date,venue:r.venue,region:r.region,band:row.band,archetype:row.archetype});}
  const dates=fieldEvents.map(r=>String(r.event_date||"").slice(0,10)).sort();
  return {groups:[...map.values()],events:field.events,total:field.total,identified:field.identified,missing:field.missing,ranked:field.ranked,dropped:field.dropped,start:range?.start||"",end:range?.end||"",first_date:dates[0]||"",last_date:dates.at(-1)||""};
 }
 function singleEventOptions(){
  const select=E("twSingleEvent");if(!select||!loadData)return;
  const old=select.value,events=twAnalysisFieldEvents(loadData,{league:loadLeague},()=>null).slice().sort((a,b)=>String(b.event_date).localeCompare(String(a.event_date))||String(a.title).localeCompare(String(b.title),"zh-Hant")||String(a.division).localeCompare(String(b.division)));
  select.replaceChildren(new Option("請選擇單場賽事",""),...events.map(event=>new Option(String(event.event_date||"")+"｜"+String(event.title||event.tid)+"｜"+(divisions[event.division]||event.division),String(event.tid)+"|"+String(event.division))));
  if(events.some(event=>String(event.tid)+"|"+String(event.division)===old))select.value=old;else select.value=events.length?String(events[0].tid)+"|"+String(events[0].division):"";
 }
 function syncAnalysisMode(){
  const acrossAllowed=loadLeague==="Ultra";
  if(!acrossAllowed)analysisMode="single";else if(lastAnalysisLeague!=="Ultra")analysisMode="across";
  lastAnalysisLeague=loadLeague;
  E("twAcross").hidden=!acrossAllowed;
  E("twAcross").classList.toggle("active",analysisMode==="across");
  E("twSingle").classList.toggle("active",analysisMode==="single");
  E("twAcross").setAttribute("aria-pressed",String(analysisMode==="across"));
  E("twSingle").setAttribute("aria-pressed",String(analysisMode==="single"));
  E("twSingleEventField").hidden=analysisMode!=="single";
  E("twEnvField").hidden=analysisMode==="single";
  E("twDivisionField").hidden=analysisMode==="single";
  E("twDaysField").hidden=analysisMode!=="across";
  E("twCustomDates").hidden=analysisMode!=="across"||E("twDays").value!=="custom";
  E("twTrendTab").hidden=analysisMode==="single";
  E("twModeNote").textContent=acrossAllowed?"高級球可跨賽事統計，也可選擇單場賽事；使用率以整場參賽紀錄為分母。":(loadLeague==="Premier"||loadLeague==="Master"?"紀念球與大師球目前僅提供單場賽事分析。":"目前賽事類型不支援全場牌組使用率分析。");
  singleEventOptions();
  if(analysisMode==="single"&&tab==="trend")setTab("tier");
 }
 function setAnalysisMode(value){
  if(value==="across"&&loadLeague!=="Ultra")return;
  analysisMode=value==="single"?"single":"across";
  if(analysisMode==="single"&&tab==="trend")tab="tier";
  syncAnalysisMode();setTab("tier");
 }
 function tierRange(){if(analysisMode==="single"){E("twCustomDates").hidden=true;return null;}const days=E("twDays").value;E("twCustomDates").hidden=days!=="custom";if(days==="0")return null;if(days==="custom"){const start=E("twStart").value,end=E("twEnd").value;if(!validRange(start,end))throw Error("請確認統計日期（最多 731 天）");return {start,end};}return {start:shift(today(),1-Number(days)),end:today()};}
 function showTierDetail(g){E("twTierRows").hidden=true;E("twTierDetail").hidden=false;txt("twTierDetailTitle",g.label+"｜入賞紀錄");const root=E("twTierDetailRows");root.replaceChildren();for(const r of g.records){const div=el("div",undefined,"tw-report-card");const go=el("button","查看賽事詳情");go.type="button";go.onclick=()=>r.archive?openArchiveDetail(r.tid):openDetail(r.event_id);div.append(el("strong",r.event_date+"｜"+(r.region?r.region+" ":"")+(r.venue||r.title||"排名站封存賽事")),el("p",ranks[r.band]+"｜"+r.archetype),go);if(!r.archive&&/^\d{3,12}$/.test(String(r.event_id||"")))div.append(officialLink(r.event_id));root.append(div);}}
 function closeTierDetail(){E("twTierRows").hidden=false;E("twTierDetail").hidden=true;E("twTierDetailRows").replaceChildren();}
 function tierCardTW(g,d){const b=el("button",undefined,"tier-card");b.type="button";const info=el("div",undefined,"tier-card-info"),pct=tierPercent(g,d,mode);info.append(el("strong",g.label),el("span",pct.toFixed(2)+"%","tier-share"),el("span",g.n+(analysisMode==="single"?" 人使用":" 人次使用")+" · "+weightScore(g)+" 入賞加權分","muted"),el("span","冠軍 "+g.first_places+" · 亞軍 "+g.second_places+" · TOP8 "+g.top8,"muted"));if(g.raw)info.append(el("small","尚未對應既有牌型分類","muted"));const line=el("div",undefined,"browser-share-bar"),bar=el("div");bar.style.width=Math.min(100,pct)+"%";line.append(bar);info.append(line);if(mode==="weighted")info.append(el("span","平均 "+(weightAverage(g)?.toFixed(2)??"—")+" 分／副","muted"));b.append(info);const art=browserGroupArt(g.image,g.secondary_image,g.label);if(art)b.append(art);if(mode==="weighted"){b.classList.add("tier-card-weighted");const v=weightBar(g);if(v)b.append(v);}b.onclick=()=>showTierDetail(g);return b;}
 function renderTier(){closeTierDetail();const d=summary(loadData,tierRange()),root=E("twTierRows");tierSnapshot=d;root.replaceChildren();txt("twTierEvents",d.events);txt("twTierDecks",d.total);txt("twTierFinal",d.identified+"/"+d.total);txt("twTierPoints",d.groups.length);E("twTierExport").disabled=!tierExportGroups(d,mode).length;if(!d.total||!d.identified||!d.groups.length){root.append(el("p",analysisMode==="single"?"這場賽事尚無可辨識的全場牌組紀錄，請先匯入排名站封存資料。":"所選環境尚無可辨識的全場牌組紀錄；只有入賞戰報的場次不會被當成全場使用率。","muted"));return;}if(mode==="weighted")root.append(weightLegend());const leader=tierLeader(d,mode),groups=d.groups.slice().sort((a,b)=>tierMetric(b,mode)-tierMetric(a,mode)||b.n-a.n||a.label.localeCompare(b.label,"zh-Hant"));for(const level of [1,2,3,4,0]){const items=groups.filter(g=>tierLevel(g,leader,mode)===level);if(!items.length)continue;const band=el("div",undefined,"tier-band");band.dataset.tier=String(level);const label=el("div",undefined,"tier-band-label"),cards=el("div",undefined,"tier-items");label.append(el("strong",level?"Tier "+level:"其他"));for(const g of items)cards.append(tierCardTW(g,d));band.append(label,cards);root.append(band);}}
 function preset(type){const t=today();let a,b;if(type==="day"){a={start:shift(t,-1),end:shift(t,-1)};b={start:t,end:t};}else if(type==="weekend"){const day=new Date(t+"T00:00:00Z").getUTCDay(),sun=shift(t,-day);b={start:shift(sun,-1),end:sun};a={start:shift(sun,-8),end:shift(sun,-7)};}else{a={start:shift(t,-13),end:shift(t,-7)};b={start:shift(t,-6),end:t};}E("twAStart").value=a.start;E("twAEnd").value=a.end;E("twBStart").value=b.start;E("twBEnd").value=b.end;E("twWeeks").value="0";if(loadData&&activePage==="twAnalysis")render();}
 function trendPeriods(){const a={start:E("twAStart").value,end:E("twAEnd").value},b={start:E("twBStart").value,end:E("twBEnd").value};if(!validRange(a.start,a.end)||!validRange(b.start,b.end))throw Error("請選擇有效的兩期日期");const n=Number(E("twWeeks").value),weeks=Array.from({length:n},(_,i)=>{const end=shift(b.end,-7*(n-1-i));return {start:shift(end,-6),end};});return [a,b,...weeks];}
 function trendBox(r){const card=el("button",undefined,"trend-card");card.type="button";const info=el("div");info.append(el("strong",r.label),el("div",trendDelta(r.delta)+" 百分點","trend-delta "+trendDirection(r)));const scale=Math.max(r.pa||0,r.pb||0,.01);info.append(trendBar("前期",r.pa,scale),trendBar("後期",r.pb,scale),el("small","使用 "+(r.a?.n??0)+" → "+(r.b?.n??0)+" 人次"));card.append(info);const art=browserGroupArt(r.image,r.secondary_image,r.label);if(art)card.append(art);card.onclick=()=>{E("twTrendDeck").value=r.key;drawTrend();};return card;}
 function drawTrend(){if(!trendSnapshot)return;const d=trendSnapshot,m=E("twTrendMetric").value,key=E("twTrendDeck").value,weeks=trendChartPeriods(d),series=trendChartSeries(d,key,m),canvas=E("twTrendChart"),w=Math.max(270,Math.floor(E("twTrendChartWrap").clientWidth||700)),h=w<500?245:320,scale=Math.min(2,window.devicePixelRatio||1);canvas.width=w*scale;canvas.height=h*scale;const ctx=canvas.getContext("2d");if(ctx){ctx.scale(scale,scale);trendChartDraw(ctx,0,0,w,h,weeks,series);}const legend=E("twTrendLegend");legend.replaceChildren();for(const s of series){const v=el("span",undefined,"trend-key"),dot=el("i");dot.style.background=s.color;v.append(dot,el("span",s.label));legend.append(v);}E("twTrendExport").disabled=!series.some(s=>s.values.some(v=>v!==null));}
 function renderTrend(){const d={periods:trendPeriods().map(p=>summary(loadData,p))};trendSnapshot=d;const [a,b]=d.periods,m=E("twTrendMetric").value,rows=trendComparison(a,b,m),root=E("twTrendRows");txt("twTrendStatus",(m==="weighted"?"入賞加權積分占比":"全場牌組使用率")+"｜分母為該期全部參賽紀錄；未記錄牌組仍列入分母。");const coverage=E("twCoverage");coverage.replaceChildren(...[a,b].map((p,i)=>el("div",(i===0?"第一期":"第二期")+" "+p.start+" ～ "+p.end+"｜"+p.events+" 場、"+p.total+" 人次；已辨識 "+p.identified+"（未記錄 "+p.missing+"）","tw-report-card")));for(const [id,positive] of [["twTrendUp",true],["twTrendDown",false]]){const r=E(id);r.replaceChildren();const selected=trendSortRows(rows.filter(x=>x.delta!==null&&(positive?x.delta>0:x.delta<0)),positive?"up":"down").slice(0,3);for(const x of selected)r.append(trendBox(x));if(!selected.length)r.append(el("p","沒有可比較的牌組。","muted"));}
  const select=E("twTrendDeck"),old=select.value,all=new Map(d.periods.flatMap(p=>p.groups.map(g=>[g.group_key,g.label])));select.replaceChildren(new Option("第二期前5名",""),...[...all].map(([k,v])=>new Option(v,k)));select.value=all.has(old)?old:"";
  const q=norm(E("twTrendQuery").value);root.replaceChildren();for(const r of trendSortRows(rows,E("twTrendSort").value)){if(q&&!norm(r.label).includes(q))continue;const tr=el("tr"),name=el("td"),button=el("button",r.label);button.type="button";button.onclick=()=>{select.value=r.key;drawTrend();};name.append(button);tr.append(name,el("td",trendFmt(r.pa)),el("td",trendFmt(r.pb)),el("td",trendDelta(r.delta),trendDirection(r)),el("td",trendTier(r.ta)+" → "+trendTier(r.tb)));for(const f of ["n","first_places","second_places","top8"])tr.append(el("td",(a.total?r.a?.[f]??0:"—")+" → "+(b.total?r.b?.[f]??0:"—")));tr.append(el("td",(a.total?weightScore(r.a):"—")+" → "+(b.total?weightScore(r.b):"—")),el("td",(weightAverage(r.a)?.toFixed(2)??"—")+" → "+(weightAverage(r.b)?.toFixed(2)??"—")));root.append(tr);}drawTrend();
 }
 function render(){if(!loadData||activePage!=="twAnalysis")return;try{const d=summary(loadData,tierRange()),coverage=d.total?(100*d.identified/d.total).toFixed(1):"0.0",scope=analysisMode==="single"?(E("twSingleEvent").selectedOptions[0]?.textContent||"尚未選擇賽事"):"跨賽事分析";txt("twAnalysisStatus",leagues[loadLeague]+"｜"+scope+"｜"+d.events+" 場、"+d.total+" "+(analysisMode==="single"?"位":"人次")+"參賽紀錄（排名 "+d.ranked+"／中途退出 "+d.dropped+"）；牌組已辨識 "+d.identified+"/"+d.total+"（"+coverage+"%），未記錄 "+d.missing+"。");if(tab==="tier")renderTier();else if(tab==="trend")renderTrend();}catch(e){txt("twAnalysisStatus",e.message);if(tab==="tier"){tierSnapshot=null;E("twTierRows").replaceChildren();E("twTierExport").disabled=true;}else if(tab==="trend"){trendSnapshot=null;E("twTrendRows").replaceChildren();E("twTrendExport").disabled=true;}}}
 function setTab(v){if(v==="trend"&&analysisMode==="single")v="tier";tab=v;for(const [k,id] of [["tier","twTier"],["cross","twCross"],["trend","twTrend"]]){E(id+"Tab").setAttribute("aria-selected",String(k===v));E(id+"Pane").hidden=k!==v;}if(v==="trend"&&!E("twAStart").value)preset("week");render();}
 function setMode(v){mode=v;E("twShare").classList.toggle("active",v==="share");E("twWeighted").classList.toggle("active",v==="weighted");E("twShare").setAttribute("aria-pressed",String(v==="share"));E("twWeighted").setAttribute("aria-pressed",String(v==="weighted"));E("twWeights").hidden=v!=="weighted";syncWeights();render();}
 function syncWeights(){for(let i=0;i<5;i++)E("twWeight"+i).value=weightValues[i];txt("twWeightStatus","目前權重："+weightText());}
 function downloadCanvas(canvas,name){canvas.toBlob(blob=>{if(!blob)return;const u=URL.createObjectURL(blob),a=el("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);},"image/png");}
 function tierExportTW(){
  const d=tierSnapshot;if(!d?.total||activePage!=="twAnalysis"||tab!=="tier")return;
  const selectedMode=mode,league=loadLeague,revision=weightRevision,epoch=sessionEpoch,top=Number(E("twTop").value)||16;
  const selectedEvent=selectedSingleEvent();const s={market:"TW",league:leagues[league]+"聯盟賽",groups:tierExportGroups(d,selectedMode),mode:selectedMode,environment:analysisMode==="single"?(E("twSingleEvent").selectedOptions[0]?.textContent||"單場賽事"):E("twEnv").selectedOptions[0]?.textContent||"全部台灣環境",division:analysisMode==="single"?(divisions[selectedEvent?.division]||selectedEvent?.division||""):E("twDivision").selectedOptions[0]?.textContent||"全部組別",scope:"全場牌組使用率",top,actualFrom:d.first_date||"無資料",actualTo:d.last_date||"無資料",total:d.total,identified:d.identified,missing:d.missing,ranked:d.ranked,dropped:d.dropped,events:d.events,weighted:weightTotal(d),weights:weightText(),weightArray:weightValues.slice(),weightRevision:revision,epoch};
  tierExportOpenTaiwan(s,()=>tierSnapshot===d&&mode===selectedMode&&loadLeague===league&&weightRevision===revision&&sessionEpoch===epoch&&activePage==="twAnalysis"&&tab==="tier");
 }
 E("twReportRaw").oninput=clearPreview;E("twReportClear").onclick=()=>{E("twReportRaw").value="";clearPreview();txt("twReportStatus","");};E("twReportPreview").onclick=previewReports;E("twReportSave").onclick=saveReports;E("twReportReload").onclick=()=>load("tw",true);E("twReportLeague").onchange=()=>load("tw");E("twAnalysisReload").onclick=()=>load("twAnalysis",true);E("twLeague").onchange=()=>load("twAnalysis");E("twAcross").onclick=()=>setAnalysisMode("across");E("twSingle").onclick=()=>setAnalysisMode("single");E("twSingleEvent").onchange=render;for(const id of ["twEnv","twDivision","twLevel","twTop","twDays","twTrendMetric","twWeeks","twTrendSort","twTrendQuery"])E(id).onchange=()=>render();E("twDays").addEventListener("change",()=>{if(E("twDays").value==="custom"){if(!E("twStart").value)E("twStart").value=shift(today(),-29);if(!E("twEnd").value)E("twEnd").value=today();render();}});E("twDatesApply").onclick=render;E("twTrendRun").onclick=render;E("twTrendDeck").onchange=drawTrend;E("twTierTab").onclick=()=>setTab("tier");E("twCrossTab").onclick=()=>setTab("cross");E("twTrendTab").onclick=()=>setTab("trend");E("twShare").onclick=()=>setMode("share");E("twWeighted").onclick=()=>setMode("weighted");E("twTierBack").onclick=closeTierDetail;E("twPresetWeek").onclick=()=>preset("week");E("twPresetWeekend").onclick=()=>preset("weekend");E("twPresetDay").onclick=()=>preset("day");E("twWeightApply").onclick=()=>{const w=Array.from({length:5},(_,i)=>E("twWeight"+i).value.trim()===""?NaN:Number(E("twWeight"+i).value));if(!weightSet(w)){txt("twWeightStatus","請輸入合理的非遞增加權（0–100 整數）。");return;}syncWeights();render();};E("twWeightReset").onclick=()=>{weightSet(weightDefault);syncWeights();render();};E("twTierExport").onclick=tierExportTW;E("twTrendExport").onclick=()=>downloadCanvas(E("twTrendChart"),"taiwan-trend.png");window.addEventListener("resize",()=>{if(activePage==="twAnalysis"&&tab==="trend"&&analysisMode==="across")drawTrend();});

 let detailId="",detailMode="report",detailTicket=0,detailData=null,detailBusy=false,imageTicket=0,imageTarget=null,imageDraft=null,imageUrl="",imageBusy=false;
 let thumbGeneration=0,thumbQueue=[],thumbActive=0;
 const thumbCache=new Map(),thumbPending=new Map(),thumbUrls=new Set();
 function resetThumbs(){
  thumbGeneration++;thumbQueue=[];thumbCache.clear();thumbPending.clear();
  for(const url of thumbUrls)URL.revokeObjectURL(url);thumbUrls.clear();
 }
 function thumbCurrent(g,id,epoch){return g===thumbGeneration&&id===detailId&&epoch===sessionEpoch&&activePage==="twDetail";}
 function pumpThumbs(){
  while(thumbActive<2&&thumbQueue.length){
   const task=thumbQueue.shift();if(!thumbCurrent(task.g,task.id,task.epoch))continue;
   thumbActive++;runThumb(task).finally(()=>{thumbActive--;pumpThumbs();});
  }
 }
 async function runThumb(t){
  const {g,id,epoch,slot,button,img,status}=t;
  const key=id+":"+slot;
  try{
   const p=imageCall("read",{event_id:id,slot},true);thumbPending.set(key,p);
   const blob=await p;if(!thumbCurrent(g,id,epoch)||!button.isConnected)return;
   if(!blob.size||blob.type!=="image/jpeg")throw Error("圖片格式異常");
   thumbCache.set(key,blob);const url=URL.createObjectURL(blob);thumbUrls.add(url);
   img.onload=()=>{if(thumbCurrent(g,id,epoch)){img.hidden=false;status.hidden=true;}};
   img.onerror=()=>{if(thumbCurrent(g,id,epoch)){img.hidden=true;status.hidden=false;status.textContent="縮圖無法顯示，點此查看";}};
   img.src=url;
  }catch(e){if(thumbCurrent(g,id,epoch)&&button.isConnected)status.textContent="縮圖暫時無法讀取，點此查看";}
  finally{if(thumbCurrent(g,id,epoch))thumbPending.delete(key);}
 }
 function addThumb(card,id,slot,name){
  const button=el("button",undefined,"tw-deck-thumb");button.type="button";button.setAttribute("aria-label","放大查看 "+name+" 卡表");button.onclick=()=>openImage(slot,false);
  const img=el("img");img.alt=name+" 卡表縮圖";img.hidden=true;img.decoding="async";
  const status=el("span","載入卡表縮圖…","muted");button.append(img,status);card.append(button);
  thumbQueue.push({g:thumbGeneration,id,epoch:sessionEpoch,slot,button,img,status});
 }
 async function imageCall(action,payload={},binary=false){
  await refreshCredential();if(!canResearch()||!credential?.Authorization)throw Error("需授權會員登入");
  const res=await fetch(BASE+"/functions/v1/tw-report-images",{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json",...credential},body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(60000)});
  if(!res.ok){let error;try{error=(await res.json()).error;}catch{}throw Error(error||"HTTP "+res.status);}
  return binary?res.blob():res.json();
 }
 async function archiveCall(action,payload={}){
  await refreshCredential();if(!canResearch()||!credential?.Authorization)throw Error("需授權會員登入");
  const res=await fetch(BASE+"/functions/v1/tw-match-archive",{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json",...credential},body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(60000)});
  const data=await res.json().catch(()=>({}));
  if(!res.ok||data.error)throw Error(data.error||"HTTP "+res.status);
  return data.data??data;
 }
 let detailVisitIntent=false;
 function openDetail(id){if(!/^\d{3,12}$/.test(String(id)))return;detailId=String(id);detailMode="report";detailVisitIntent=true;showPage("twDetail");detailVisitIntent=false;}
 function openArchiveDetail(tid){if(!/^\d{3,12}$/.test(String(tid)))return;detailId="archive:"+String(tid);detailMode="archive";showPage("twDetail");}
 function resetImage(){imageTicket++;imageTarget=null;imageDraft=null;imageBusy=false;if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl="";E("twImagePreview").removeAttribute("src");E("twImagePreview").hidden=true;E("twImageFile").value="";E("twImageFile").disabled=false;E("twImageSave").disabled=true;E("twImageControls").hidden=true;txt("twImageStatus","");if(E("twImageDialog").open)E("twImageDialog").close();}
 function closeDetail(){detailTicket++;detailData=null;detailMode="report";resetThumbs();resetImage();}
 async function loadDetail(markVisit=false){if(typeof visitDetailClear==="function")visitDetailClear();const id=detailId,mine=++detailTicket,epoch=sessionEpoch,isArchive=id.startsWith("archive:"),tid=isArchive?id.slice(8):"";resetThumbs();if(!id||!canResearch())return;detailData=null;E("twDetailRows").replaceChildren();E("twDetailOfficial").replaceChildren();txt("twDetailTitle","台灣賽事詳情");txt("twDetailMeta","");txt("twDetailStatus","正在讀取賽事…");for(const i of ["twDetailCount","twDetailImages","twDetailAttendance"])txt(i,"—");
  try{const v=isArchive?await archiveCall("archive_event_detail",{tid}):await imageCall("detail",{event_id:id});if(mine!==detailTicket||epoch!==sessionEpoch||activePage!=="twDetail"||id!==detailId)return;detailData=isArchive?v:v;renderDetailTW();if(!isArchive&&typeof visitDetail==="function")visitDetail("TW",id,"",markVisit);}
  catch(e){if(mine===detailTicket&&epoch===sessionEpoch&&activePage==="twDetail")txt("twDetailStatus","讀取失敗："+e.message+"；可按右上重新讀取。");}
 }
 function validSourceLink(value){try{const u=new URL(value);return u.protocol==="https:"&&["www.facebook.com","facebook.com"].includes(u.hostname)&&!u.username&&!u.password&&!u.port&&u.pathname!=="/"?u.href:null;}catch{return null;}}
 function renderSourceLink(){
  const root=E("twDetailOfficial"),url=validSourceLink(detailData.facebook_url);
  if(url){const link=el("a","金球 FB 戰報 ↗");link.href=url;link.target="_blank";link.rel="noopener noreferrer";root.append(link);}
  if(detailData.source_error){root.append(el("span",detailData.source_error,"muted"));return;}
  if(role!=="admin")return;
  const btn=el("button",url?"修改 FB 連結":"新增 FB 連結");btn.type="button";btn.onclick=async()=>{
   if(detailBusy||activePage!=="twDetail"||role!=="admin")return;
   const val=prompt("貼上金球戰車 Facebook 戰報網址（清空可移除）",url||"");if(val===null)return;
   const next=val.trim(),safe=next?validSourceLink(next):null;
   if(next&&!safe){alert("請輸入有效的 Facebook HTTPS 貼文網址。");return;}
   if(!next&&(!url||!confirm("確定移除這場賽事的 FB 戰報連結？")))return;
   const id=detailId,epoch=sessionEpoch;detailBusy=true;btn.disabled=true;
   try{await imageCall("source",{event_id:id,url:safe,confirm:true});if(epoch===sessionEpoch&&detailId===id&&activePage==="twDetail")await loadDetail();}
   catch(e){if(epoch===sessionEpoch&&detailId===id)txt("twDetailStatus","連結儲存失敗："+e.message);}
   finally{detailBusy=false;btn.disabled=false;}
  };root.append(btn);
 }
 function renderDetailTW(){
  if(!detailData||activePage!=="twDetail")return;
  if(detailMode==="archive"){renderArchiveDetailTW();return;}
  const r=detailData.event,images=new Map(detailData.images.map(x=>[x.slot,x])),visibleRows=topRowsForEvent(r),visibleImageCount=visibleRows.filter(item=>images.has(item.slot)).length,root=E("twDetailRows");root.replaceChildren();
  const topLimit=topLimitForDivision(r.division);txt("twDetailTitle",r.venue+"｜"+leagues[r.league]+"聯盟賽");txt("twDetailMeta",r.event_date+"｜"+r.region+"｜"+divisions[r.division]+"｜活動 ID "+r.event_id);txt("twDetailStatus","僅顯示前 "+topLimit+" 名｜已收錄 "+visibleRows.length+" 副上位牌組。"+(detailData.image_error?"｜圖片功能暫時無法讀取："+detailData.image_error+"；請重新讀取。":""));txt("twDetailCount",visibleRows.length);txt("twDetailImages",detailData.image_error?"暫時無法讀取":visibleImageCount+" / "+visibleRows.length);txt("twDetailAttendance",(r.attendance??"未知")+" / "+(r.capacity??"未知"));E("twDetailOfficial").replaceChildren(officialLink(r.event_id));renderSourceLink();
  const seen={};for(const {slot,row} of visibleRows){seen[row.band]=(seen[row.band]||0)+1;const count=visibleRows.filter(x=>Number(x.row.band)===Number(row.band)).length,rank=ranks[row.band]+(count>1?"（"+seen[row.band]+"/"+count+"）":""),has=images.has(slot),card=el("article",undefined,"browser-deck-card tw-detail-deck"),head=el("div",undefined,"browser-card-head");
   head.append(el("span",rank,"browser-division"),el("span",detailData.image_error?"圖片狀態未知":has?"已有卡表圖片":"尚無卡表圖片",has?"browser-complete":"muted"));card.append(head,el("strong",row.archetype,"browser-event-title"));
   if(has&&!detailData.image_error)addThumb(card,r.event_id,slot,row.archetype);
   const actions=el("div",undefined,"row");
   if(has){const view=el("button","查看卡表");view.type="button";view.onclick=()=>openImage(slot,false);actions.append(view);}
   if(role==="admin"&&!detailData.image_error){const upload=el("button",has?"更換圖片":"匯入圖片");upload.type="button";upload.onclick=()=>openImage(slot,true);actions.append(upload);if(has){const remove=el("button","移除圖片");remove.type="button";remove.onclick=()=>removeImage(slot);actions.append(remove);}}
   if(role==="admin"){
    const rename=el("button","修改牌組名稱");rename.type="button";rename.onclick=()=>editName(card,actions,slot,row);actions.append(rename);
   }
   card.append(actions);root.append(card);
  }
  pumpThumbs();
 }
 function archiveDeckImage(row){
  const official=row?.official_deck||{},manual=row?.manual_deck||{};
  for(const value of [official.preview_url,official.image_url,manual.picture,manual.preview_url]){
   if(typeof value==="string"&&(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)||/^https:\/\//i.test(value)))return value;
  }
  const code=String(official.code||manual.code||"");
  return /^[A-Za-z0-9]{6}-[A-Za-z0-9]{6}-[A-Za-z0-9]{6}$/.test(code)?"https://asia.pokemon-card.com/tw/deck-img/"+code+".png":"";
 }
 function editArchiveDeckName(card,actions,row){
  if(role!=="admin"||activePage!=="twDetail"||detailMode!=="archive"||detailBusy||card.querySelector(".tw-name-editor"))return;
  const panel=el("form",undefined,"tw-name-editor"),label=el("label","牌組名稱"),input=el("input");
  input.type="text";input.maxLength=80;input.required=true;input.value=String(row.deck_name||"");input.setAttribute("aria-label","修改牌組名稱");
  label.append(input);panel.append(label,el("small","來源牌組名稱："+(row.deck_name_original||"尚無原始名稱"),"muted"));
  const buttons=el("div",undefined,"row"),save=el("button","儲存"),cancel=el("button","取消"),status=el("p","","muted");
  save.type="submit";save.className="primary";cancel.type="button";cancel.onclick=()=>{panel.remove();actions.hidden=false;};
  buttons.append(save,cancel);
  let reset=null;
  if(row.deck_name_override){
   reset=el("button","還原原名");reset.type="button";
   reset.onclick=()=>{if(confirm("還原為官方／原始牌組名稱？"))apply(null);};
   buttons.append(reset);
  }
  panel.append(buttons,status);actions.hidden=true;card.append(panel);input.focus();input.select();
  async function apply(name){
   if(detailBusy||role!=="admin"||activePage!=="twDetail"||detailMode!=="archive")return;
   if(name!==null&&(!name.trim()||name.trim().length>80||/[\x00-\x1f\x7f-\x9f<>]/.test(name))){
    status.textContent="牌組名稱需為 1–80 字，且不可包含控制字元或尖括號。";return;
   }
   const id=detailId,tid=String(detailData?.event?.tid||""),epoch=sessionEpoch;
   if(!/^[0-9]{3,12}$/.test(tid)||!/^tw[0-9]{8}$/.test(String(row.player_id||"")))return;
   detailBusy=true;save.disabled=cancel.disabled=input.disabled=true;if(reset)reset.disabled=true;status.textContent="儲存中…";
   try{
    await archiveCall("archive_deck_name_update",{tid,player_id:row.player_id,name:name===null?null:name.trim(),confirm:true});
    if(epoch!==sessionEpoch||detailId!==id)return;
    if(activePage==="twDetail"&&detailMode==="archive")await loadDetail();
   }catch(e){
    if(epoch===sessionEpoch)status.textContent="修改失敗："+e.message;
   }finally{
    detailBusy=false;save.disabled=cancel.disabled=input.disabled=false;if(reset)reset.disabled=false;
   }
  }
  panel.onsubmit=e=>{e.preventDefault();apply(input.value);};
 }
 function renderArchiveDetailTW(){
  const r=detailData.event||{},rows=Array.isArray(detailData.top_rows)?detailData.top_rows:[],root=E("twDetailRows");
  root.replaceChildren();
  const limit=Number(detailData.top_limit)||topLimitForDivision(r.division),imageCount=rows.filter(row=>!!archiveDeckImage(row)).length;
  const league=leagues[r.league]||"聯盟",division=divisions[r.division]||"組別未確認";
  txt("twDetailTitle",league+"聯盟賽｜"+division+"｜"+r.title);
  txt("twDetailMeta",String(r.event_date||"")+"｜"+league+"聯盟賽"+(r.league==="Ultra"?"（UBL）":"")+"｜"+division+"｜TID "+String(r.tid||""));
  txt("twDetailStatus","依複賽最終名次排序｜TOP "+limit+"｜已收錄 "+rows.length+" 位選手、"+imageCount+" 副有牌組代碼／圖片。");
  txt("twDetailCount",rows.length);
  txt("twDetailImages",imageCount+" / "+rows.length);
  txt("twDetailAttendance",Number(r.player_count||0)+" 人");
  const official=E("twDetailOfficial");official.replaceChildren();
  if(r.source_url){try{const u=new URL(r.source_url);if(u.protocol==="https:"&&u.hostname==="tcg.sfc-jpn.jp"){const a=el("a","查看 TCG Meister 封存 ↗");a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";official.append(a);}}catch{}}
  const labels={1:"冠軍",2:"亞軍",3:"四強",5:"八強",9:"十六強"};
  for(const row of rows){
   const card=el("article",undefined,"browser-deck-card tw-detail-deck tw-archive-detail-deck");
   const officialDeck=row.official_deck||{},manualDeck=row.manual_deck||{};
   const deckCode=String(officialDeck.code||manualDeck.code||"");
   const src=archiveDeckImage(row);
   const hasSavedImage=[officialDeck.preview_url,officialDeck.image_url,manualDeck.picture,manualDeck.preview_url]
    .some(value=>typeof value==="string"&&(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)||/^https:\/\//i.test(value)));
   const head=el("div",undefined,"browser-card-head");
   const state=el("span",hasSavedImage?"已有牌組卡表":deckCode?"已有牌組代碼":"僅有牌組名稱",hasSavedImage?"browser-complete":"muted");
   head.append(el("span",row.finish||labels[row.rank]||("第 "+row.rank+" 名"),"browser-division"),state);
   card.append(head,el("strong",row.deck_name||"尚未記錄牌組","browser-event-title"));
   if(row.player_name)card.append(el("span",row.player_name+(row.player_id?"｜"+row.player_id:""),"muted"));
   if(src){
    const img=el("img");img.src=src;img.alt=(row.deck_name||"牌組")+"卡表預覽";img.loading="lazy";img.referrerPolicy="no-referrer";img.className="tw-archive-deck-image";
    img.onload=()=>{if(img.isConnected){state.textContent="已有牌組卡表";state.className="browser-complete";}};
    img.onerror=()=>{img.remove();state.textContent=deckCode?"已有牌組代碼":"僅有牌組名稱";state.className="muted";};
    card.append(img);
   }
   const actions=el("div",undefined,"row event-deck-actions");
   if(deckCode){
    const copy=el("button","複製代碼");copy.type="button";
    copy.onclick=async()=>{
     try{
      await navigator.clipboard.writeText(deckCode);
      copy.textContent="已複製";
      window.setTimeout(()=>{if(copy.isConnected)copy.textContent="複製代碼";},1500);
     }catch{window.prompt("請複製牌組代碼",deckCode);}
    };
    actions.append(copy);
   }
   if(role==="admin"){
    const rename=el("button","修改牌組名稱");rename.type="button";
    rename.onclick=()=>editArchiveDeckName(card,actions,row);actions.append(rename);
   }
   if(actions.childNodes.length)card.append(actions);
   root.append(card);
  }
 }
 function showImageBlob(blob){if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl=URL.createObjectURL(blob);E("twImagePreview").src=imageUrl;E("twImagePreview").hidden=false;}
 function editName(card,actions,slot,row){
  if(role!=="admin"||activePage!=="twDetail"||detailBusy||card.querySelector(".tw-name-editor"))return;
  const panel=el("form",undefined,"tw-name-editor"),label=el("label","牌組名稱"),input=el("input");input.type="text";input.maxLength=80;input.required=true;input.value=row.archetype;input.setAttribute("aria-label","修改牌組名稱");label.append(input);panel.append(label);
  const options=el("datalist"),optId="twNameOptions"+slot;options.id=optId;input.setAttribute("list",optId);
  for(const name of [...new Set((loadData?.decks||[]).map(x=>x.label).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"zh-Hant")))options.append(new Option(name,name));panel.append(options);
  panel.append(el("small","原始戰報："+(row.original_archetype??row.archetype),"muted"));
  const buttons=el("div",undefined,"row"),save=el("button","儲存"),cancel=el("button","取消"),status=el("p","","muted");save.type="submit";save.className="primary";cancel.type="button";cancel.onclick=()=>{panel.remove();actions.hidden=false;};buttons.append(save,cancel);
  let reset=null;if(row.original_archetype!==undefined){reset=el("button","還原原名");reset.type="button";reset.onclick=()=>{if(confirm("還原為原始戰報名稱？"))apply(null);};buttons.append(reset);}
  panel.append(buttons,status);actions.hidden=true;card.append(panel);input.focus();input.select();
  async function apply(name){
   if(detailBusy||role!=="admin"||activePage!=="twDetail")return;
   if(name!==null&&(!name.trim()||/[\x00-\x1f\x7f-\x9f<>]/.test(name))){status.textContent="請輸入有效的牌組名稱。";return;}
   const id=detailId,epoch=sessionEpoch;detailBusy=true;save.disabled=cancel.disabled=input.disabled=true;if(reset)reset.disabled=true;status.textContent="儲存中…";
   try{await imageCall("rename",{event_id:id,slot,name:name===null?null:name.trim(),confirm:true});if(epoch!==sessionEpoch)return;ticket++;loadData=null;loadLeague="";tierSnapshot=trendSnapshot=null;if(activePage==="twDetail"&&detailId===id)await loadDetail();else if(["tw","twAnalysis"].includes(activePage))await load(activePage,true);}
   catch(e){if(epoch===sessionEpoch)status.textContent="修改失敗："+e.message;}
   finally{detailBusy=false;save.disabled=cancel.disabled=input.disabled=false;if(reset)reset.disabled=false;}
  }
  panel.onsubmit=e=>{e.preventDefault();apply(input.value);};
 }
 async function openImage(slot,edit){if(!detailData||detailData.image_error||detailBusy||activePage!=="twDetail"||edit&&role!=="admin")return;const row=detailData.event.rows[slot];if(!row)return;resetImage();const id=detailId,replace=detailData.images.some(x=>x.slot===slot),mine=++imageTicket,epoch=sessionEpoch;imageTarget={id,slot,replace,edit};txt("twImageTitle",ranks[row.band]+"｜"+row.archetype);E("twImageControls").hidden=!edit;E("twImageDialog").showModal();
  if(!edit||replace){txt("twImageStatus","正在讀取圖片…");try{const key=id+":"+slot;const blob=thumbCache.get(key)||await (thumbPending.get(key)||imageCall("read",{event_id:id,slot},true));if(mine!==imageTicket||epoch!==sessionEpoch||imageDraft||!E("twImageDialog").open)return;showImageBlob(blob);txt("twImageStatus",edit?"目前圖片；選擇新圖後才會更換。":"");}catch(e){if(mine===imageTicket&&epoch===sessionEpoch&&!imageDraft)txt("twImageStatus",e.message);}}
  else txt("twImageStatus","請選擇或貼上卡表圖片。");
 }
 async function prepareImage(file){const target=imageTarget;if(!target?.edit||role!=="admin"||imageBusy||!E("twImageDialog").open)return;const mine=++imageTicket,epoch=sessionEpoch;imageDraft=null;E("twImageSave").disabled=true;txt("twImageStatus","正在處理圖片…");if(!file||!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>20*1024*1024){txt("twImageStatus","請選擇 20 MB 以內的 PNG、JPEG 或 WebP。");return;}
  const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>60000000)throw Error("圖片尺寸過大");
   const canvas=el("canvas"),scale=Math.min(1,2400/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   let blob=null;for(const quality of [.94,.88,.8,.7,.6]){blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));if(blob&&blob.size<=2*1024*1024)break;}if(!blob||blob.size>2*1024*1024)throw Error("圖片壓縮後仍超過 2 MB");
   if(mine!==imageTicket||epoch!==sessionEpoch||!E("twImageDialog").open)return;imageDraft=blob;showImageBlob(blob);E("twImageSave").disabled=false;txt("twImageStatus","預覽｜"+canvas.width+" × "+canvas.height+" px｜"+Math.round(blob.size/1024)+" KB，確認後儲存。");
  }catch(e){if(mine===imageTicket&&epoch===sessionEpoch)txt("twImageStatus",e.message);}finally{URL.revokeObjectURL(url);}
 }
 function asBase64(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(Error("圖片讀取失敗"));reader.readAsDataURL(blob);});}
 async function saveImage(){const t=imageTarget,draft=imageDraft;if(!t?.edit||!draft||imageBusy||role!=="admin"||detailId!==t.id)return;if(!confirm(t.replace?"確定更換這筆入賞牌組的卡表圖片？":"確認將圖片儲存至這筆入賞牌組？"))return;const mine=imageTicket,epoch=sessionEpoch;imageBusy=true;E("twImageSave").disabled=E("twImageFile").disabled=true;txt("twImageStatus","正在儲存圖片…");
  try{const image=await asBase64(draft);if(mine!==imageTicket||epoch!==sessionEpoch)return;await imageCall("save",{event_id:t.id,slot:t.slot,replace:t.replace,confirm:true,image});if(mine!==imageTicket||epoch!==sessionEpoch)return;resetImage();await loadDetail();}
  catch(e){if(mine===imageTicket&&epoch===sessionEpoch)txt("twImageStatus","儲存失敗："+e.message);}
  finally{if(mine===imageTicket&&epoch===sessionEpoch){imageBusy=false;E("twImageFile").disabled=false;E("twImageSave").disabled=!imageDraft;}}
 }
 async function removeImage(slot){if(role!=="admin"||detailBusy||!detailData?.images.some(x=>x.slot===slot)||!confirm("確定移除這筆卡表圖片？入賞牌型不會刪除。"))return;detailBusy=true;const id=detailId,epoch=sessionEpoch;try{await imageCall("remove",{event_id:id,slot,confirm:true});if(epoch===sessionEpoch&&detailId===id&&activePage==="twDetail")await loadDetail();}catch(e){if(epoch===sessionEpoch&&detailId===id)txt("twDetailStatus",e.message);}finally{detailBusy=false;}}
 E("twImageFile").onchange=()=>prepareImage(E("twImageFile").files[0]);E("twImageSave").onclick=saveImage;E("twImageClose").onclick=()=>{if(!imageBusy)resetImage();};
 E("twImageDialog").addEventListener("cancel",e=>{if(imageBusy)e.preventDefault();else resetImage();});
 E("twImageDialog").addEventListener("paste",e=>{if(!imageTarget?.edit||imageBusy)return;const file=[...e.clipboardData.items].find(x=>x.kind==="file"&&x.type.startsWith("image/"))?.getAsFile();if(file){e.preventDefault();prepareImage(file);}});
 E("twDetailBack").onclick=()=>{if(typeof navBackTo==="function")navBackTo(s=>s.page==="tw"||s.page==="twAnalysis",()=>showPage("tw"));else showPage("tw");};
 E("twGoImport").onclick=()=>{syncRegionSelect("TW");showPage("sync");};
 E("twReportSearch").oninput=()=>{if(loadData&&activePage==="tw")listReports(loadData);};for(const id of ["twReportEnv","twReportDivision"])E(id).onchange=()=>{if(loadData&&activePage==="tw")listReports(loadData);};
 window.twReportDetailTarget=()=>detailId;window.twReportSetDetailTarget=id=>{detailId=String(id||"");detailMode=detailId.startsWith("archive:")?"archive":"report";};
 let twListReady=null;window.twReportWaitList=()=>twListReady;window.twReportOnPage=page=>{if(page==="twDetail"){const mark=detailVisitIntent;detailVisitIntent=false;loadDetail(mark);return;}closeDetail();if(["tw","twAnalysis"].includes(page)&&canResearch()){if(page==="twAnalysis"){syncWeights();if(!E("twAStart").value)preset("week");}const pending=load(page);if(page==="tw"){twListReady=pending;}}};window.twReportReload=page=>{if(page==="twDetail"){loadDetail();return true;}if(!["tw","twAnalysis"].includes(page))return false;load(page,true);return true;};window.twReportReset=()=>{closeDetail();detailId="";detailBusy=false;for(const id of ["twReportSearch","twReportEnv","twReportDivision"])E(id).value="";ticket++;impTicket++;loadData=null;loadLeague="";loadedEnv=false;tierSnapshot=trendSnapshot=null;E("twReportRaw").value="";clearPreview();importControls(false);for(const id of ["twReportList","twTierRows","twTrendRows","twTrendUp","twTrendDown","twCoverage","twTrendLegend"])E(id).replaceChildren();for(const id of ["twReportStatus","twReportListStatus","twAnalysisStatus","twTrendStatus"])txt(id,"");E("twLeague").value="Great";E("twReportLeague").value="";E("twEnv").value=E("twDivision").value="";E("twDays").value="0";E("twTop").value="16";E("twLevel").value="group";closeTierDetail();E("twTierExport").disabled=E("twTrendExport").disabled=true;setTab("tier");setMode("share");};
})();
