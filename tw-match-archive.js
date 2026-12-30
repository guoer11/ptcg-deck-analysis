"use strict";
(()=>{
 const $=id=>document.getElementById(id);
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
 const endpoint=BASE+"/functions/v1/tw-match-archive";
 let events=[],selected=null,busy=false,loaded=false;
 const leagueName={Ultra:"高級球",Premier:"紀念球",Master:"大師球",Great:"超級球"};
 const divisionName={Junior:"孩童組",Senior:"少年組",Master:"大師組",Open:"公開組"};
 const dateText=v=>v?String(v).slice(0,10):"日期未標示";
 const archiveStats=payload=>{
  const rounds=Array.isArray(payload?.rounds)?payload.rounds:[];
  let records=0,pairs=0,unpaired=0,inferred=0,unknown=0,draws=0,doubleLoss=0,byeWins=0,byeDrops=0,byeUnknown=0;const droppedPlayers=new Set();
  for(const round of rounds){
   const matches=Array.isArray(round?.matches)?round.matches:[];
   records+=matches.length;
   for(const match of matches){
    for(const id of match?.inferred_result?.dropped_player_ids||[])droppedPlayers.add(String(id).toLowerCase());
    if(match?.a?.id&&match?.b?.id){
     pairs++;
     const outcome=match?.inferred_result?.outcome;
     if(outcome==="a_win"||outcome==="b_win"||outcome==="draw"||outcome==="double_loss"){
      inferred++;
      if(outcome==="draw")draws++;
      if(outcome==="double_loss")doubleLoss++;
     }else unknown++;
    }else{
     unpaired++;
     const outcome=match?.inferred_result?.outcome;
     if(outcome==="bye_win")byeWins++;
     else if(outcome==="bye_drop")byeDrops++;
     else if(match?.kind==="unpaired")byeUnknown++;
    }
   }
  }
  return {roundCount:rounds.length,records,pairs,unpaired,inferred,unknown,draws,doubleLoss,byeWins,byeDrops,byeUnknown,droppedPlayers:droppedPlayers.size};
 };
 const validDeckCode=v=>typeof v==="string"&&/^[A-Za-z0-9]{6}-[A-Za-z0-9]{6}-[A-Za-z0-9]{6}$/.test(v);
 const safeImage=v=>typeof v==="string"&&(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(v)||/^https:\/\/[A-Za-z0-9./?=_&%-]+$/i.test(v))?v:"";
 const manualDeckImageUrl=deck=>{
  const direct=safeImage(deck?.picture||deck?.preview_url);
  if(direct)return direct;
  const code=String(deck?.code||"");
  return validDeckCode(code)?safeImage("https://asia.pokemon-card.com/tw/deck-img/"+code+".png"):"";
 };
 function status(message,error=false){$("twArchiveStatus").textContent=message||"";$("twArchiveStatus").classList.toggle("tw-archive-error",!!error);}
 function importedStatus(message,error=false){const node=$("twImportedArchiveStatus");if(node){node.textContent=message||"";node.classList.toggle("tw-archive-error",!!error);}}
 function button(label,fn,cls=""){const b=el("button",label,cls);b.type="button";b.addEventListener("click",fn);return b;}
 async function call(action,extra={}){
  await refreshCredential();
  if(!canResearch()||!credential?.Authorization)throw Error("請先登入牌組分析站管理者帳號。");
  const response=await fetch(endpoint,{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json",...credential},body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(60000)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||data.error)throw Error(data.error||("HTTP "+response.status));
  return data;
 }
 function filtered(){
  const q=$("twArchiveSearch").value.trim().toLowerCase(),league=$("twArchiveLeague").value,division=$("twArchiveDivision").value,show=$("twArchiveStatusFilter").value;
  return events.filter(e=>(!league||e.league===league)&&(!division||e.division===division)&&(!show||(show==="imported"?e.imported:!e.imported))&&(!q||[e.title,e.tid,e.event_date,e.league,e.division].join(" ").toLowerCase().includes(q)));
 }
 function renderImportedArchiveList(){
  const root=$("twImportedArchiveRows");if(!root)return;root.replaceChildren();
  const rows=events.filter(e=>e.imported).sort((a,b)=>String(b.event_date||"").localeCompare(String(a.event_date||""))||String(a.tid).localeCompare(String(b.tid)));
  importedStatus(loaded?"已匯入 "+rows.length+" 場完整對戰封存。":"尚未讀取已匯入賽事。");
  if(!rows.length){root.append(el("p","目前尚無已匯入的完整對戰封存。可至資料同步的「對戰封存匯入（排名站）」選擇場次匯入。","muted tw-archive-empty"));return;}
  for(const e of rows){
   const card=el("article",undefined,"tw-archive-card"),head=el("div",undefined,"tw-archive-card-head");
   head.append(el("strong",e.title||("TID "+e.tid),"tw-archive-event-title"),el("span","已匯入","tw-archive-tag is-imported"));card.append(head);
   card.append(el("p",dateText(e.event_date)+"｜"+(leagueName[e.league]||"聯盟未標示")+"｜"+(divisionName[e.division]||"組別未標示")+"｜TID "+e.tid,"muted"));
   const stats=el("div",undefined,"tw-archive-stats"),previewCount=e.manual_preview_count??e.manual_picture_count??0;
   for(const value of [(e.player_count||0)+" 位玩家",(e.round_count||0)+" 輪","人工牌組 "+(e.manual_deck_count||0),"可預覽牌組 "+previewCount,"官方牌組 "+(e.official_deck_count||0)])stats.append(el("span",value));
   card.append(stats);
   if(e.last_imported_at)card.append(el("p","最近匯入 "+new Date(e.last_imported_at).toLocaleString("zh-TW"),"muted tw-archive-timestamp"));
   const actions=el("div",undefined,"row tw-archive-actions");
   actions.append(button("查看完整紀錄",()=>viewImported(e.tid),"secondary"));
   if(e.official_update_available)actions.append(button("更新官方牌組",()=>confirmImport(e.tid),"primary"));
   card.append(actions);root.append(card);
  }
 }
 function render(){
  renderImportedArchiveList();
  const root=$("twArchiveRows");root.replaceChildren();
  const rows=filtered();
  $("twArchiveCount").textContent="顯示 "+rows.length+" / "+events.length+" 場已封存賽事";
  if(!rows.length){root.append(el("p","沒有符合條件的封存賽事。","muted tw-archive-empty"));return;}
  for(const e of rows){
   const card=el("article",undefined,"tw-archive-card"),head=el("div",undefined,"tw-archive-card-head"),name=el("strong",e.title||("TID "+e.tid),"tw-archive-event-title");
   const tag=el("span",e.imported?"已匯入":"尚未匯入","tw-archive-tag "+(e.imported?"is-imported":""));
   head.append(name,tag);card.append(head);
   card.append(el("p",dateText(e.event_date)+"｜"+(leagueName[e.league]||"聯盟未標示")+"｜"+(divisionName[e.division]||"組別未標示")+"｜TID "+e.tid,"muted"));
   const stats=el("div",undefined,"tw-archive-stats");
   const previewCount=e.manual_preview_count??e.manual_picture_count??0;
   for(const value of [(e.player_count||0)+" 位玩家",(e.round_count||0)+" 輪","人工牌組 "+(e.manual_deck_count||0),"可預覽牌組 "+previewCount,"官方牌組 "+(e.official_deck_count||0)])stats.append(el("span",value));
   card.append(stats);
   if(e.imported)card.append(el("p","首次匯入 "+dateText(e.imported_at)+"｜最近更新 "+(e.last_imported_at?new Date(e.last_imported_at).toLocaleString("zh-TW"):"—"),"muted tw-archive-timestamp"));
   if(e.official_update_available)card.append(el("p","官方牌組數量有增加，建議重新匯入更新。","tw-archive-update-note"));
   const actions=el("div",undefined,"row tw-archive-actions");
   actions.append(button("預覽資料",()=>preview(e.tid),"secondary"));
   actions.append(button(e.imported?(e.official_update_available?"重新匯入官方更新":"重新匯入"):"匯入這場",()=>confirmImport(e.tid),"primary"));
   card.append(actions);root.append(card);
  }
 }
 async function refreshEvents(){
  const data=await call("list");events=Array.isArray(data.events)?data.events:[];loaded=true;render();return events.length;
 }
 async function load(){
  if(busy)return;busy=true;$("twArchiveReload").disabled=true;status("正在讀取排名站已封存賽事…");
  try{const count=await refreshEvents();status("已讀取 "+count+" 場已完成封存的賽事。");}
  catch(e){status("讀取失敗："+e.message,true);importedStatus("讀取失敗："+e.message,true);}
  finally{busy=false;$("twArchiveReload").disabled=false;}
 }
 function addDeckThumb(parent,deck){
  const src=manualDeckImageUrl(deck);if(!src)return;
  const img=el("img");img.src=src;img.alt="完整牌組預覽";img.loading="lazy";img.referrerPolicy="no-referrer";img.className="tw-archive-deck-image";
  img.addEventListener("error",()=>{img.remove();parent.append(el("span","官方牌組圖片暫時無法載入，牌組代碼仍已保留","muted"));},{once:true});
  parent.append(img);
 }
 function showPreview(payload,importedView=false){
  selected=payload;const event=payload.event||{},dialog=$("twArchiveDialog");
  $("twArchiveDialogTitle").textContent=(importedView?"已匯入完整對戰紀錄｜":"")+(event.title||("TID "+event.tid));
  $("twArchivePreviewMeta").textContent=dateText(payload.event_date)+"｜"+(leagueName[payload.league]||"聯盟未標示")+"｜"+(divisionName[payload.division]||"組別未標示")+"｜TID "+event.tid;
  const summary=$("twArchivePreviewSummary");summary.replaceChildren();
  const stats=archiveStats(payload);
  const manualDecks=Array.isArray(payload.manual_decks)?payload.manual_decks:[];
  const manualPreviewCount=payload.manual_preview_count!=null&&Number.isFinite(Number(payload.manual_preview_count))
   ?Number(payload.manual_preview_count):manualDecks.filter(deck=>deck.picture||validDeckCode(deck.code)).length;
  for(const value of ["玩家 "+(payload.players?.length||0)+" 人","完整輪次 "+stats.roundCount+" 輪","對戰配對 "+stats.pairs+" 組","已判定結果 "+stats.inferred+" 組","其中雙敗 "+stats.doubleLoss+" 組","中途退賽 "+stats.droppedPlayers+" 人","輪空勝利 "+stats.byeWins+" 筆","輪空後退賽 "+stats.byeDrops+" 人","未判定輪空 "+stats.byeUnknown+" 筆","未能推算 "+stats.unknown+" 組","未配對／輪空 "+stats.unpaired+" 筆","桌次紀錄 "+stats.records+" 筆","人工紀錄 "+(payload.manual_deck_count||0)+" 副","可預覽牌組 "+manualPreviewCount+" 副","官方牌組 "+(payload.official_deck_count||0)+" 副"])summary.append(el("span",value));
  $("twArchivePreviewNote").textContent=(importedView?"目前顯示的是牌組分析站已儲存的封存資料；若排名站有新資料，可重新匯入更新。":"")+ "勝負以本輪對戰前 TtlScore 與下一輪對戰前 TtlScore 的差額推算；最後一輪比對官方最終積分。差額符合 3/0、0/3、1/1 時分別標示勝負或平手；雙方皆為 0/0 時，依台灣賽事規則標示為推算雙敗。玩家若在某輪後未再出現在任何後續對戰，且不在官方最終排名，標記為中途退賽；若對手該輪增加 3 分，則推算對手獲勝。輪空紀錄若下一輪或最終積分增加 3 分，推算輪空勝利；若之後未再出賽且不在最終排名，標記為輪空後退賽。這些是依封存資料推定，並非官方逐桌公布的結果；其他情況列為未判定。牌組代碼也會用來產生官方完整牌組圖片預覽。";
  const roundRoot=$("twArchiveRoundRows");roundRoot.replaceChildren();
  const rounds=Array.isArray(payload.rounds)?payload.rounds:[];
  $("twArchiveRoundDetails").hidden=!rounds.length;
  for(const round of rounds){
   const matches=Array.isArray(round.matches)?round.matches:[];
   const pairs=matches.filter(match=>match?.a?.id&&match?.b?.id).length;
   const unpaired=matches.length-pairs;
   const row=el("div",undefined,"tw-archive-round-row");
   row.append(el("strong","Round "+round.round_no));
   const roundStats=archiveStats({rounds:[round]});
   row.append(el("span","配對 "+pairs+" 組"));
   row.append(el("span","已判定結果 "+roundStats.inferred+" 組"));
   row.append(el("span","雙敗 "+roundStats.doubleLoss+" 組"));
   row.append(el("span","中途退賽 "+roundStats.droppedPlayers+" 人"));
   row.append(el("span","輪空勝利 "+roundStats.byeWins+" 筆"));
   row.append(el("span","輪空後退賽 "+roundStats.byeDrops+" 人"));
   row.append(el("span","未判定輪空 "+roundStats.byeUnknown+" 筆"));
   row.append(el("span","未判定 "+roundStats.unknown+" 組"));
   row.append(el("span","未配對 "+unpaired+" 筆"));
   row.append(el("span","桌次紀錄 "+matches.length+" 筆"));
   roundRoot.append(row);
  }
  const root=$("twArchivePlayerRows");root.replaceChildren();
  for(const p of (Array.isArray(payload.players)?payload.players:[])){
   const row=el("div",undefined,"tw-archive-player-row"),identity=el("div",undefined,"tw-archive-player-identity");
   identity.append(el("strong",(p.rank!=null?"#"+p.rank+" ":"")+(p.real_name||p.official_name||p.player_id)));
   identity.append(el("small",p.player_id||""));
   if(p.status==="dropped")identity.append(el("span","中途退賽","tw-archive-source-manual"));
   const deck=el("div",undefined,"tw-archive-player-deck"),official=p.official_deck,manual=p.manual_deck;
   if(official?.name){deck.append(el("strong",official.name));deck.append(el("span","官方牌組","tw-archive-source-official"));if(official.preview_url)addDeckThumb(deck,official);}
   else if(manual?.name){deck.append(el("strong",manual.name));deck.append(el("span",manual.origin||"人工紀錄","tw-archive-source-manual"));if(manual.picture||validDeckCode(manual.code))addDeckThumb(deck,manual);}
   else deck.append(el("span","尚無牌組紀錄","muted"));
   row.append(identity,deck);root.append(row);
  }
  $("twArchiveImportConfirm").dataset.tid=event.tid;
  $("twArchiveImportConfirm").textContent=(importedView||events.some(e=>e.tid===event.tid&&e.imported))?"確認重新匯入／更新":"確認匯入這場";
  if(!dialog.open)dialog.showModal();
 }
 async function viewImported(tid){
  if(busy)return;busy=true;importedStatus("正在讀取已匯入的完整對戰紀錄…");
  try{const data=await call("detail",{tid});showPreview(data.payload,true);importedStatus("已載入已匯入的完整對戰紀錄。");}
  catch(e){importedStatus("讀取失敗："+e.message,true);}
  finally{busy=false;}
 }
 async function preview(tid){
  if(busy)return;busy=true;status("正在讀取單場封存內容…");
  try{const data=await call("preview",{tid});showPreview(data.payload);status("預覽完成，尚未寫入分析站。");}
  catch(e){status("預覽失敗："+e.message,true);}
  finally{busy=false;}
 }
 async function confirmImport(tid){
  if(busy)return;
  const existing=events.find(e=>e.tid===tid);
  const ok=confirm(existing?.imported
   ?"這場已經匯入。重新匯入會更新對戰封存資料；若官方已公布牌組，將以官方資料為優先。確定繼續？"
   :"確定將這一場封存賽事匯入牌組分析站？");
  if(!ok)return;
  await doImport(tid);
 }
 async function doImport(tid){
  busy=true;$("twArchiveReload").disabled=true;$("twArchiveImportConfirm").disabled=true;status("正在匯入單場資料，請稍候…");
  try{
   const result=await call("import",{tid,confirm:true}),record=result.record||{};
   if($("twArchiveDialog").open)$("twArchiveDialog").close();
   const stats=archiveStats(result.payload||{});
   const summaryText=(result.updated?"已更新既有賽事":"已完成首次匯入")+"："+(record.title||tid)+"。已匯入 "+stats.roundCount+" 輪、"+stats.pairs+" 組對戰配對；已判定結果 "+stats.inferred+" 組（含雙敗 "+stats.doubleLoss+" 組），未能判定 "+stats.unknown+" 組；另有輪空勝利 "+stats.byeWins+" 筆、輪空後退賽 "+stats.byeDrops+" 人。";
   status(summaryText);
   try{const count=await refreshEvents();status(summaryText+" 已同步更新封存清單（"+count+" 場）。");}
   catch(refreshError){status(summaryText+" 但清單刷新失敗，請稍後按「重新讀取」。",true);importedStatus("資料已匯入，但清單刷新失敗："+refreshError.message,true);}
  }catch(e){status("匯入失敗："+e.message,true);}
  finally{busy=false;$("twArchiveReload").disabled=false;$("twArchiveImportConfirm").disabled=false;}
 }
 function init(){
  if(!$("twArchivePanel"))return;
  $("twArchiveReload").addEventListener("click",load);
  if($("twImportedArchiveReload"))$("twImportedArchiveReload").addEventListener("click",load);
  ["twArchiveSearch","twArchiveLeague","twArchiveDivision","twArchiveStatusFilter"].forEach(id=>$(id).addEventListener(id==="twArchiveSearch"?"input":"change",render));
  $("twArchiveImportConfirm").addEventListener("click",()=>{const tid=$("twArchiveImportConfirm").dataset.tid;if(tid)confirmImport(tid);});
  $("twArchiveDialogClose").addEventListener("click",()=>{if($("twArchiveDialog").open)$("twArchiveDialog").close();});
  $("twArchivePanel").addEventListener("toggle",()=>{if($("twArchivePanel").open&&!loaded)load();});
 }
 window.twMatchArchiveOnPage=page=>{
  if(page!=="tw")return;
  const panel=$("twImportedArchivePanel");if(!panel||panel.hidden||!canResearch())return;
  if(!loaded&&!busy)load();else renderImportedArchiveList();
 };
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();