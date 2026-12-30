"use strict";
let jpprMarket="intl",jpprOffset=0,jpprTotal=0,jpprTicket=0,jpprProfileTicket=0,jpprKey=null,jpprHistoryOffset=0,jpprHistoryTotal=0,jpprRunning=false,jpprStopRequested=false;
let jpprRankPollPending=0;
let jpprRankRunning=false,jpprRankStopRequested=false,jpprRankSnapshot=null,jpprRankManageSnapshot=null,jpprRankManageTicket=0;
let jpprFavoriteOnly=false,jpprFavoriteDirty=false,jpprProfileFavorite=false,jpprFavoritePending=new Set();
const jpprDivs={"ジュニア":"孩童組","シニア":"少年組","オープン":"公開組","マスター":"大師組"};
const jpprActive=()=>activePage==="players"&&jpprMarket==="jp"&&canResearch();
const jpprProfileActive=()=>activePage==="jpPlayerProfile"&&canResearch();
function jpprEventTitle(e){
 return browserEventTitle(e)
  .replace(/(城市聯盟賽|冠軍聯盟賽)\s*(\d{4})/g,"$1 $2")
  .replace(/(\d{4})\s*(第\s*\d+\s*季)/g,"$1 $2")
  .replace(/(季|千葉|東京|大阪|愛知|京都|福岡|橫濱|横浜)\s*(孩童組|少年組|公開組|大師組)/g,"$1 $2")
  .replace(/(孩童組|少年組|公開組|大師組)\s*(第\s*\d+\s*天)/g,"$1 $2")
  .replace(/\s+/g," ").trim();
}
function jpprClose(){jpprCompareReset();$("jpprWcsProfile").replaceChildren();$("jpprWcsProfile").hidden=true;$("jpprCspProfile").replaceChildren();$("jpprCspProfile").hidden=true;jpprSetStar(false,false);jpprProfileTicket++;jpprKey=null;$("jpprHistory").replaceChildren();$("jpprName").textContent="";}
function jpprReset(){if(typeof twprReset==="function")twprReset();jpprRankStopRequested=true;jpprRankSnapshot=null;$("jpprRankLeague").value="master";$("jpprRankSort").value="rank";$("jpprWcsFilter").value="";jpprWcsManageTicket++;jpprWcsMissing=[];$("jpprWcsImportAll").disabled=true;$("jpprWcsImportStatus").textContent="";$("jpprWcsManageRows").replaceChildren();$("jpprWcsManageStatus").textContent="尚未讀取資格賽事";$("jpprRankScope").value="10";$("jpprRankMode").value="continue";$("jpprRankProgress").max=1;$("jpprRankProgress").value=0;$("jpprRankNextBatch").textContent="尚未讀取接續進度";$("jpprRankStatus").textContent="";$("jpprRankUpdateStatus").textContent="";$("jpprRankUpdateLeague").value="master";$("jpprRankManageStatus").textContent="尚未讀取更新狀態";$("jpprRankCloudText").textContent="尚未讀取資料庫進度";$("jpprRankCloudProgress").max=1;$("jpprRankCloudProgress").value=0;$("jpprRankPollNote").textContent="每 15 秒讀取已儲存批次；非 Worker 即時狀態。";jpprRankManageSnapshot=null;jpprRankManageTicket++;jpprQueueTicket++;jpprFavoriteOnly=false;jpprFavoriteDirty=false;jpprFavoritePending.clear();jpprFavoriteTabs();$("jpprMaintenance").open=false;jpprClearReview();$("jpprReviewRows").replaceChildren();$("jpprReviewPanel").hidden=true;jpprTicket++;jpprStopRequested=true;jpprOffset=0;jpprTotal=0;jpprClose();jpprMarket="intl";$("prIntlPanel").hidden=false;$("prJpPanel").hidden=true;$("prTwPanel").hidden=true;$("prMarketIntl").classList.add("active");$("prMarketJp").classList.remove("active");$("prMarketTw").classList.remove("active");$("prMarketIntl").setAttribute("aria-pressed","true");$("prMarketJp").setAttribute("aria-pressed","false");$("prMarketTw").setAttribute("aria-pressed","false");$("prMarketIntl").setAttribute("aria-pressed","true");$("prMarketJp").setAttribute("aria-pressed","false");$("jpprRows").replaceChildren();$("jpprQuery").value="";$("jpprDivision").value="";$("jpprType").value="0";$("jpprStatus").textContent="";$("jpprImportStatus").textContent="";$("jpprQueueStatus").textContent="";}
function jpprSetMarket(m){jpprMarket=["intl","jp","tw"].includes(m)?m:"intl";$("prIntlPanel").hidden=jpprMarket!=="intl";$("prJpPanel").hidden=jpprMarket!=="jp";$("prTwPanel").hidden=jpprMarket!=="tw";$("prMarketIntl").classList.toggle("active",jpprMarket==="intl");$("prMarketJp").classList.toggle("active",jpprMarket==="jp");$("prMarketTw").classList.toggle("active",jpprMarket==="tw");$("prMarketIntl").setAttribute("aria-pressed",String(jpprMarket==="intl"));$("prMarketJp").setAttribute("aria-pressed",String(jpprMarket==="jp"));$("prMarketTw").setAttribute("aria-pressed",String(jpprMarket==="tw"));}
function jpprSwitch(m){jpprTicket++;prListToken++;jpprClose();if(typeof twprClose==="function")twprClose();jpprSetMarket(m);prSearch();}
function jpprFavoriteTabs(){
 for(const [id,on] of [["jpprAll",!jpprFavoriteOnly],["jpprFav",jpprFavoriteOnly]]){$(id).classList.toggle("active",on);$(id).setAttribute("aria-pressed",String(on));}
}
function jpprSetStar(favorite,enabled=true){jpprProfileFavorite=!!favorite;const b=$("jpprStar");b.textContent=favorite?"★ 已收藏":"☆ 收藏";b.setAttribute("aria-pressed",String(!!favorite));b.disabled=!enabled;}
function jpprDeckName(r){
 if(r.results_only)return r.archived_deck_label?deckTypeDisplayLabel(r.archived_deck_label)+"（歷史）":"僅收錄賽果";
 if(!r.deck_code)return "未公開";
 if(!r.deck_ready)return "牌組待補";
 return "辨識結果載入中…";
}
async function jpprLoadLabels(items,ok){
 const codes=[...new Set(items.filter(x=>x.row.deck_ready&&codeOK(x.row.deck_code)).map(x=>x.row.deck_code))];
 if(!codes.length)return;
 try{
  const labels=new Map();
  for(let i=0;i<codes.length;i+=64){const v=await researchCall("event_deck_labels",{codes:codes.slice(i,i+64)});if(!ok())return;for(const r of v.rows||[])labels.set(r.deck_code,r);}
  if(!ok())return;
  for(const {row,node} of items){if(!row.deck_ready||!row.deck_code)continue;const r=labels.get(row.deck_code);node.textContent=r?deckTypeDisplayLabel(r.leaf_label||r.group_label||"其他"):"尚未分類";}
 }catch(err){if(ok())for(const {row,node} of items)if(row.deck_ready&&row.deck_code)node.textContent="分類暫時無法讀取";}
}
async function jpprFavoriteWrite(key,save,button){
 if(!canResearch()||(!jpprActive()&&!jpprProfileActive())||jpprFavoritePending.has(key))return;
 const epoch=sessionEpoch;const pending=jpprFavoritePending;pending.add(key);button.disabled=true;
 try{
  const r=await edge("jp_player_favorite",{key,save});
  if(epoch!==sessionEpoch||r.favorite!==save)return;
  jpprFavoriteDirty=true;
  if(jpprProfileActive()&&jpprKey===key)jpprSetStar(save,true);
  else if(jpprActive())await jpprSearch(false);
 }catch(err){if(epoch===sessionEpoch){const id=jpprProfileActive()?"jpprProfileStatus":"jpprStatus";$(id).textContent="收藏更新失敗："+err.message;}}
 finally{pending.delete(key);if(epoch===sessionEpoch&&button.isConnected)button.disabled=false;}
}
function jpprFavoriteButton(r){const b=prButton(r.favorite?"★ 已收藏":"☆ 收藏",()=>jpprFavoriteWrite(r.player_key,!r.favorite,b),"jppr-favorite");b.setAttribute("aria-pressed",String(!!r.favorite));return b;}
async function jpprSearch(reset=true){
 if(!jpprActive())return;jpprFavoriteTabs();if(reset){jpprOffset=0;jpprClose();}const t=++jpprTicket,e=sessionEpoch,ok=()=>jpprActive()&&t===jpprTicket&&e===sessionEpoch;
 $("jpprStatus").textContent="查詢公開賽事履歷…";
 try{const v=await edge("jp_player_search",{query:$("jpprQuery").value,division:$("jpprDivision").value,event_type:Number($("jpprType").value),favorite:jpprFavoriteOnly,offset:jpprOffset,league:$("jpprRankLeague").value,sort:$("jpprRankSort").value,wcs:$("jpprWcsFilter").value});if(!ok())return;
  jpprRankSnapshot=v.snapshot||null;jpprRenderRankStatus();jpprTotal=v.total;if(jpprOffset>0&&jpprOffset>=v.total){jpprOffset=Math.max(0,Math.floor((v.total-1)/50)*50);return jpprSearch(false);}
  jpprFavoriteDirty=false;$("jpprRows").replaceChildren();const labels=[];let wcsLine=false,priorIn=false;
  for(const r of v.rows){if(!wcsLine&&jpprWcsLineNeeded(r,priorIn,jpprOffset,$("jpprRankSort").value,$("jpprWcsFilter").value)){jpprAppendWcsLine();wcsLine=true;}priorIn=r.official_rank!=null&&Number(r.official_rank)<=40;const tr=elem("tr"),td=elem("td"),deck=elem("td",jpprDeckName(r)),fav=elem("td");td.append(prButton(r.nickname,()=>jpprOpen(r.player_key,r.nickname),"intl-deck-link"));jpprWcsBadges(td,r);fav.append(jpprFavoriteButton(r));const rank=elem("td",r.official_rank==null?"—":String(r.official_rank),"jp-rank-number");if(r.official_rank===1)rank.classList.add("jp-rank-first");if(r.rank_observed_at)rank.title="排名核對時間："+new Date(r.rank_observed_at).toLocaleString("zh-TW");tr.append(rank,td,elem("td",r.player_id||"—","jp-player-id"),deck,elem("td",String(r.entries)),elem("td",String(r.latest||"—")),fav);$("jpprRows").append(tr);labels.push({row:r,node:deck});}
  if(!wcsLine&&priorIn&&jpprOffset+v.rows.length>=v.total&&$("jpprRankSort").value==="rank"&&$("jpprWcsFilter").value!=="cl")jpprAppendWcsLine();
  void jpprLoadLabels(labels,ok);
  $("jpprStatus").textContent=v.total?"符合 "+v.total+" 個帳號（僅已收錄公開成績）":"尚無符合條件的已收錄履歷；不代表沒有參賽。";
  $("jpprPage").textContent="第 "+(Math.floor(jpprOffset/50)+1)+"／"+Math.max(1,Math.ceil(v.total/50))+" 頁";$("jpprPrev").disabled=jpprOffset===0;$("jpprNext").disabled=jpprOffset+50>=v.total;
 }catch(err){if(ok())$("jpprStatus").textContent="查詢失敗："+err.message;}

}
function jpprOpen(key,nickname){
 if(!jpprActive()||typeof key!=="string"||!(/^[0-9a-f]{64}$/).test(key))return;
 return navTransition(()=>{jpprClose();jpprKey=key;jpprHistoryOffset=0;jpprHistoryTotal=0;$("jpprName").textContent=nickname;$("jpprProfileStatus").textContent="讀取跨組別公開成績…";$("jpprHistoryPage").textContent="";$("jpprHistoryPrev").disabled=true;$("jpprHistoryNext").disabled=true;showPage("jpPlayerProfile");});
}
function jpprBack(){if(!jpprProfileActive())return;navBackTo(s=>s.page==="players"&&s.player?.market==="jp",()=>{jpprSetMarket("jp");showPage("players");});}
function jpprCapture(){
 if(activePage==="jpPlayerProfile")return {market:"jp",key:jpprKey,favorite:jpprProfileFavorite,name:$("jpprName").textContent,historyOffset:jpprHistoryOffset,historyTotal:jpprHistoryTotal,historyRows:Array.from($("jpprHistory").childNodes),compare:jpprCompareCapture(),status:$("jpprProfileStatus").textContent,page:$("jpprHistoryPage").textContent};
 if(!jpprActive())return null;
 return {market:"jp",key:"jp-list",rankInputs:[$("jpprRankLeague").value,$("jpprRankSort").value,$("jpprWcsFilter").value],rankSnapshot:jpprRankSnapshot,favoriteOnly:jpprFavoriteOnly,offset:jpprOffset,total:jpprTotal,inputs:[$("jpprQuery").value,$("jpprDivision").value,$("jpprType").value],rows:Array.from($("jpprRows").childNodes),status:$("jpprStatus").textContent,page:$("jpprPage").textContent};
}
async function jpprRestore(s){
 jpprTicket++;jpprProfileTicket++;jpprSetMarket("jp");
 if(activePage==="players"){
  if(s.rankInputs){[$("jpprRankLeague").value,$("jpprRankSort").value]=s.rankInputs;$("jpprWcsFilter").value=s.rankInputs[2]||"";}jpprRankSnapshot=s.rankSnapshot||null;jpprRenderRankStatus();
  jpprFavoriteOnly=!!s.favoriteOnly;jpprFavoriteTabs();jpprOffset=s.offset;jpprTotal=s.total;[$("jpprQuery").value,$("jpprDivision").value,$("jpprType").value]=s.inputs;
  $("jpprRows").replaceChildren(...s.rows);$("jpprStatus").textContent=s.status;$("jpprPage").textContent=s.page;$("jpprPrev").disabled=jpprOffset===0;$("jpprNext").disabled=jpprOffset+50>=jpprTotal;
  if(!s.page||jpprFavoriteDirty||s.rows.some(row=>row.textContent.includes("辨識結果載入中…")))await jpprSearch(false);
 }else if(jpprProfileActive()){
  jpprKey=s.key;jpprSetStar(s.favorite,true);jpprHistoryOffset=s.historyOffset;jpprHistoryTotal=s.historyTotal;$("jpprName").textContent=s.name;
  $("jpprHistory").replaceChildren(...s.historyRows);jpprCompareRestore(s.compare);$("jpprProfileStatus").textContent=s.status;$("jpprHistoryPage").textContent=s.page;
  $("jpprHistoryPrev").disabled=jpprHistoryOffset===0;$("jpprHistoryNext").disabled=jpprHistoryOffset+100>=jpprHistoryTotal;
  if(!s.page||s.historyRows.some(row=>row.textContent.includes("辨識結果載入中…")))await jpprLoadHistory();else {const epoch=sessionEpoch,t=jpprProfileTicket;void jpprLoadRankProfile(s.key,()=>jpprProfileActive()&&jpprKey===s.key&&sessionEpoch===epoch&&jpprProfileTicket===t);}
 }
}
async function jpprLoadHistory(){
 const key=jpprKey,t=++jpprProfileTicket,e=sessionEpoch,ok=()=>jpprProfileActive()&&t===jpprProfileTicket&&e===sessionEpoch&&key===jpprKey;if(!key)return;
 $("jpprProfileStatus").textContent="讀取跨組別公開成績…";void jpprLoadRankProfile(key,ok);
 try{const v=await edge("jp_player_profile",{key,offset:jpprHistoryOffset});if(!ok())return;jpprHistoryTotal=v.total;jpprSetStar(v.favorite,v.total>0);jpprCompareSetRows(v.rows);$("jpprHistory").replaceChildren();const labels=[];
  for(const r of v.rows){const tr=elem("tr"),first=elem("td"),link=elem("a",jpprEventTitle(r));link.title=r.title||"";link.href="https://players.pokemon-card.com/event/detail/"+Number(r.event_id)+"/result";link.target="_blank";link.rel="noopener noreferrer";first.append(elem("div",r.event_date+"｜"+(r.event_type===1?"CL":"城市賽")),link);const deck=elem("td"),name=elem("div",jpprDeckName(r),"jppr-deck-name");deck.append(name);labels.push({row:r,node:name});if(r.deck_ready&&codeOK(r.deck_code))deck.append(prButton("查看牌組",()=>openBrowserDeck(r)));tr.append(first,elem("td",jpprDivs[r.division]||r.division),elem("td",String(r.rank)),elem("td",r.points==null?"未提供":String(r.points)),deck);$("jpprHistory").append(tr);}
  $("jpprProfileStatus").textContent="共 "+v.total+" 筆公開成績；不限原搜尋組別，無逐輪勝負資料。";$("jpprHistoryPage").textContent="第 "+(Math.floor(jpprHistoryOffset/100)+1)+"／"+Math.max(1,Math.ceil(v.total/100))+" 頁";$("jpprHistoryPrev").disabled=jpprHistoryOffset===0;$("jpprHistoryNext").disabled=jpprHistoryOffset+100>=v.total;void jpprLoadLabels(labels,ok);
 }catch(err){if(ok())$("jpprProfileStatus").textContent="讀取失敗："+err.message;}
}

let jpprReviewDraft=null,jpprQueueTicket=0;
async function jpprLoadQueue(){
 if(!jpprRankManageActive()||jpprRunning)return;
 const ticket=++jpprQueueTicket,epoch=sessionEpoch,ok=()=>jpprRankManageActive()&&!jpprRunning&&ticket===jpprQueueTicket&&epoch===sessionEpoch;
 $("jpprQueueStatus").textContent="讀取補齊狀態…";
 try{const q=await edge("jp_player_queue");if(ok())jpprRenderQueue(q);}catch(err){if(ok())$("jpprQueueStatus").textContent="補齊狀態讀取失敗："+err.message;}
}
const jpprReasons={snapshot_mismatch:"官方賽果有差異",incomplete_snapshot:"公開筆數不完整／超過上限",invalid_fields:"官方欄位格式異常"};
function jpprClearReview(){jpprReviewDraft=null;$("jpprReviewPreview").hidden=true;$("jpprReviewDiffRows").replaceChildren();$("jpprReviewApply").disabled=true;}
function jpprRenderQueue(q){
 const reviews=Array.isArray(q.review)?q.review:[];
 $("jpprQueueStatus").textContent="已收錄 "+q.indexed+"／"+q.total+" 場｜待處理差異 "+reviews.length+" 場｜未檢查 "+Math.max(0,q.total-q.indexed-reviews.length)+" 場";
 $("jpprReviewPanel").hidden=!reviews.length;$("jpprReviewSummary").textContent="待處理差異賽事（"+reviews.length+"）";
 $("jpprReviewRows").replaceChildren();
 for(const r of reviews){
  const tr=elem("tr"),first=elem("td"),link=elem("a",r.title?jpprEventTitle(r):String(r.event_id));link.title=r.title||"";link.href="https://players.pokemon-card.com/event/detail/"+Number(r.event_id)+"/result";link.target="_blank";link.rel="noopener noreferrer";first.append(elem("div",r.event_date||""),link);
  const action=elem("td");action.append(prButton("核對差異",()=>jpprReviewOne(r)));
  tr.append(first,elem("td",jpprReasons[r.reason]||"待確認"),elem("td",String(r.old_count??"—")+"／"+String(r.new_count??"—")),action);$("jpprReviewRows").append(tr);
 }
}
function jpprAuthorized(){return confirm("僅在已確認官方資料使用規約允許本站收錄、整理及授權會員查閱公開賽果時，才可繼續；未確認請取消。只補賽果、不重抓牌組，遇官方拒絕存取立即停止。");}
async function jpprSnapshot(id,valid){
 const v=await api("event_result_detail_search",{event_holding_id:String(id),offset:"0",per_page:"64"});
 return jpprPayloadFromSnapshot(id,v,valid);
}
async function jpprPayloadFromSnapshot(id,v,valid){
 if(!valid())return null;
 const mark=async reason=>{await edge("jp_player_review_mark",{event_id:id,reason,count:Number.isInteger(v.count)&&v.count>=0&&v.count<=100000?v.count:null,authorized_source:true});return null;};
 if(!Number.isInteger(v.count)||v.count<1||v.count>64||!Array.isArray(v.results)||v.results.length!==v.count)return mark("incomplete_snapshot");
 if(v.results.some(x=>!x||typeof x!=="object"))return mark("invalid_fields");
 const rows=v.results.map(x=>({player_id:x.player_id,name:x.name,rank:x.rank,point:x.point??null,deck_id:x.deck_id||null}));
 if(rows.some(x=>typeof x.player_id!=="string"||!/^[0-9]{10}$/.test(x.player_id)||typeof x.name!=="string"||!x.name.trim()||x.name.length>120||!Number.isInteger(x.rank)||x.rank<1||x.rank>100000||x.point!==null&&(!Number.isInteger(x.point)||x.point<0||x.point>999999999)||x.deck_id!==null&&!codeOK(x.deck_id))||new Set(rows.map(x=>x.player_id)).size!==rows.length)return mark("invalid_fields");
 return {event_id:id,source_count:v.count,results:rows,authorized_source:true};
}
// Reuse the complete event response already fetched by importOneEvent. No extra official request.
async function jpprSyncFromEvent(id,v){
 const epoch=sessionEpoch,valid=()=>sessionEpoch===epoch&&role==="admin"&&!eventStopRequested&&$("consent").checked;
 if(!valid())return;
 try{
  const payload=await jpprPayloadFromSnapshot(id,v,valid);
  if(!valid())return;
  if(!payload){log("玩家履歷：官方欄位待確認，已列入差異清單。");return;}
  const result=await edge("jp_player_save",payload);
  if(!valid())return;
  if(result.review===true){log("玩家履歷：賽果有差異，已列入待處理清單。");return;}
  if(result.saved!==payload.source_count)throw Error("履歷寫入筆數不完整");
  log("玩家履歷：同步收錄 "+result.saved+" 筆。");
 }catch(err){
  if(!valid())return;
  if([401,403,429].includes(err?.status))throw err;
  log("玩家履歷暫未完成："+err.message+"；保留已儲存賽果，可從歷史補齊功能重試。");
 }
}
async function jpprImport(){
 if(!jpprRankManageActive()||jpprRunning||busy||!jpprAuthorized())return;
 jpprClearReview();jpprQueueTicket++;jpprRunning=true;jpprStopRequested=false;$("jpprImport").disabled=true;$("jpprStop").disabled=false;const epoch=sessionEpoch,valid=()=>!jpprStopRequested&&sessionEpoch===epoch&&jpprRankManageActive();
 try{await guarded(async()=>{
  let saved=0,skipped=0;
  try{
   const q=await edge("jp_player_queue"),pending=q.pending;if(!Array.isArray(pending)||pending.length>500||pending.some(id=>!Number.isSafeInteger(id)||id<=0))throw Error("缺漏清單異常");
   if(!valid())return;jpprRenderQueue(q);
   for(const id of pending){
    if(!valid())break;
    await pause();if(!valid())break;
    $("jpprImportStatus").textContent="核對賽事 "+id+"｜完成 "+saved+"、待處理差異 "+skipped+"／"+pending.length;
    const payload=await jpprSnapshot(id,valid);if(!valid())break;
    if(!payload){skipped++;continue;}
    const result=await edge("jp_player_save",payload);
    if(result.review===true){skipped++;continue;}
    if(!Number.isInteger(result.saved)||result.saved!==payload.source_count)throw Error("寫入結果不完整");
    saved++;
   }
   if(sessionEpoch===epoch&&jpprRankManageActive()){
    const after=await edge("jp_player_queue");if(sessionEpoch!==epoch||!jpprRankManageActive())return;jpprRenderQueue(after);
    if(after.review?.length)$("jpprReviewPanel").open=true;
    $("jpprImportStatus").textContent=(jpprStopRequested?"已暫停":"本批補齊結束")+"｜新增 "+saved+" 場、待處理差異 "+skipped+" 場。差異已保留於清單，不會阻擋其他賽事。";
   }
  }catch(err){if(sessionEpoch===epoch)$("jpprImportStatus").textContent="已停止，不自動重試："+err.message+"；已完成 "+saved+" 場，既有牌組不變。";}
 });}finally{jpprRunning=false;$("jpprImport").disabled=false;$("jpprStop").disabled=true;if(sessionEpoch===epoch){jpprFavoriteDirty=true;if(jpprRankManageActive())void jpprLoadQueue();else if(jpprActive())void jpprSearch(false);}}
}
async function jpprReviewOne(r){
 if(!jpprRankManageActive()||jpprRunning||busy||!jpprAuthorized())return;
 jpprClearReview();jpprQueueTicket++;jpprRunning=true;jpprStopRequested=false;$("jpprImport").disabled=true;const epoch=sessionEpoch,valid=()=>sessionEpoch===epoch&&jpprRankManageActive()&&!jpprStopRequested;
 try{await guarded(async()=>{
  try{
   $("jpprImportStatus").textContent="重新核對賽事 "+r.event_id;
   await pause();if(!valid())return;
   const payload=await jpprSnapshot(Number(r.event_id),valid);if(!valid())return;
   if(!payload){$("jpprImportStatus").textContent="官方資料仍不完整或格式異常；保留原始資料。";jpprRenderQueue(await edge("jp_player_queue"));return;}
   const v=await edge("jp_player_save",payload);if(!valid())return;
   if(!v.review){$("jpprImportStatus").textContent="最新賽果已一致，履歷已補齊。";jpprRenderQueue(await edge("jp_player_queue"));return;}
   $("jpprReviewTitle").textContent=r.title?jpprEventTitle(r):String(r.event_id);
   $("jpprReviewNote").textContent="既有 "+v.old_count+" 筆／官方 "+v.new_count+" 筆。"+(v.can_apply?"下方只列不同的成績；確認才會更新。":"官方筆數少於原紀錄，不允許自動覆寫。");
   for(const [label,rows] of [["既有",v.old_only||[]],["官方",v.new_only||[]]])for(const x of rows){const tr=elem("tr");tr.append(elem("td",label),elem("td",String(x.rank)),elem("td",String(x.points??"未提供")),elem("td",x.deck_code||"未公開"));$("jpprReviewDiffRows").append(tr);}
   if(v.can_apply&&typeof v.signature==="string")jpprReviewDraft={payload,signature:v.signature,epoch};
   $("jpprReviewApply").disabled=!jpprReviewDraft;$("jpprReviewPreview").hidden=false;$("jpprReviewPanel").open=true;
   $("jpprImportStatus").textContent="已列出差異，尚未更動原始成績。";
  }catch(err){if(valid())$("jpprImportStatus").textContent="已停止："+err.message;}
 });}finally{jpprRunning=false;$("jpprImport").disabled=false;if(sessionEpoch===epoch){jpprFavoriteDirty=true;if(jpprRankManageActive())void jpprLoadQueue();else if(jpprActive())void jpprSearch(false);}}
}
async function jpprReviewApply(){
 const d=jpprReviewDraft;if(!d||d.epoch!==sessionEpoch||!jpprRankManageActive()||jpprRunning||busy)return;
 if(!confirm("確認使用畫面上已核對的完整官方賽果更新本站成績？原先儲存的完整牌組不會刪除。"))return;
 jpprQueueTicket++;jpprRunning=true;$("jpprImport").disabled=true;$("jpprReviewApply").disabled=true;
 try{await guarded(async()=>{
  try{
   const v=await edge("jp_player_save",{...d.payload,confirm:d.signature});
   if(d.epoch!==sessionEpoch||!jpprRankManageActive())return;
   if(v.review||v.saved!==d.payload.source_count)throw Error("確認未完成");
   jpprClearReview();$("jpprImportStatus").textContent="已更新官方成績並補齊履歷。"+(v.missing_decks?"新增公開牌組尚未收錄，可由原賽事更新功能補齊。":"既有完整牌組已沿用。");
   jpprRenderQueue(await edge("jp_player_queue"));
  }catch(err){if(d.epoch===sessionEpoch){jpprClearReview();$("jpprImportStatus").textContent="更新失敗，請重新核對差異："+err.message;}}
 });}finally{jpprRunning=false;$("jpprImport").disabled=false;if(d.epoch===sessionEpoch){jpprFavoriteDirty=true;if(jpprRankManageActive())void jpprLoadQueue();else if(jpprActive())void jpprSearch(false);}}
}
$("jpprAll").onclick=()=>{jpprFavoriteOnly=false;jpprSearch();};$("jpprFav").onclick=()=>{jpprFavoriteOnly=true;jpprSearch();};
$("jpprStar").onclick=()=>{if(jpprKey)jpprFavoriteWrite(jpprKey,!jpprProfileFavorite,$("jpprStar"));};
$("jpprReviewApply").onclick=jpprReviewApply;$("jpprReviewCancel").onclick=jpprClearReview;
$("prMarketIntl").onclick=()=>jpprSwitch("intl");$("prMarketJp").onclick=()=>jpprSwitch("jp");$("prMarketTw").onclick=()=>jpprSwitch("tw");$("jpprRefresh").onclick=()=>jpprSearch(false);$("jpprSearch").onclick=()=>jpprSearch();$("jpprQuery").onkeydown=e=>{if(e.key==="Enter")jpprSearch();};$("jpprDivision").onchange=$("jpprType").onchange=()=>jpprSearch();$("jpprPrev").onclick=()=>{jpprOffset=Math.max(0,jpprOffset-50);jpprSearch(false);};$("jpprNext").onclick=()=>{if(jpprOffset+50<jpprTotal){jpprOffset+=50;jpprSearch(false);}};$("jpprClose").onclick=jpprBack;$("jpprHistoryPrev").onclick=()=>{jpprHistoryOffset=Math.max(0,jpprHistoryOffset-100);jpprLoadHistory();};$("jpprHistoryNext").onclick=()=>{if(jpprHistoryOffset+100<jpprHistoryTotal){jpprHistoryOffset+=100;jpprLoadHistory();}};$("jpprImport").onclick=jpprImport;$("jpprStop").onclick=()=>{jpprStopRequested=true;$("jpprStop").disabled=true;};


const jpprRankLeagues={master:"大師組",senior:"少年組",junior:"孩童組"};
function jpprRenderRankStatus(){
 const league=jpprRankLeagues[$("jpprRankLeague").value],s=jpprRankSnapshot;
 $("jpprRankStatus").textContent=league+"｜2027 賽季｜"+(s?"官方排名更新："+new Date(s.captured_at).toLocaleString("zh-TW")+"｜已核對 "+s.pages+"／"+s.total_pages+" 頁（"+s.source_rows+" 筆）；各頁可能為不同日期的排名紀錄，未對應名次顯示 —。":"尚未匯入官方名次；未取得 ID 與排名顯示 —。")+" 排名組別獨立於賽事組別。";
}
async function jpprLoadRankProfile(key,ok){
 const box=$("jpprCspProfile"),wcs=$("jpprWcsProfile");box.replaceChildren();box.hidden=true;wcs.replaceChildren();wcs.hidden=true;
 try{const v=await edge("jp_player_rank_profile",{key});if(!ok())return;
  for(const r of v.rankings||[])box.append(elem("div","2027｜"+(jpprRankLeagues[r.league]||r.league)+"｜官方第 "+r.official_rank+" 名｜玩家 ID "+r.player_id+(r.captured_at?"｜核對 "+new Date(r.captured_at).toLocaleString("zh-TW"):"")));
  box.hidden=!box.childNodes.length;jpprWcsRenderProfile(v);
 }catch(err){if(ok()){box.textContent="官方名次／世界賽門檻暫時無法讀取";box.hidden=false;}}
}
async function jpprRankKey(id){
 const bytes=new TextEncoder().encode("jp:"+id);
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
}
function jpprRankPage(v,page,total,seen,state){
 if(!v||v.code!==200||!Number.isInteger(v.count)||v.count<1||v.count>10000||(total!==null&&v.count!==total)||!Array.isArray(v.result)||!v.result.length||v.result.length>20||(page<v.count&&v.result.length!==20))throw Error("官方分頁或筆數已變動，保留舊資料");
 const rows=[];
 for(const x of v.result){
  if(!x||typeof x.playerId!=="string"||!/^[0-9]{10}$/.test(x.playerId)||!Number.isInteger(x.currentRanking)||x.currentRanking<1||x.currentRanking<state.rank||x.currentRanking>state.count+1||seen.has(x.playerId))throw Error("官方名次、ID 或分頁順序異常，保留舊資料");
  seen.add(x.playerId);state.count++;state.rank=x.currentRanking;rows.push({player_id:x.playerId,rank:x.currentRanking});
 }
 return rows;
}
function jpprRankManageActive(){return activePage==="rankSync"&&role==="admin";}
function jpprRankPlan(snapshot,mode,scope){
 const coverage=snapshot?.pages||0,total=snapshot?.total_pages||0;
 if(mode==="continue"&&coverage&&coverage>=total)return {done:true,start:coverage+1,end:coverage,kind:"append"};
 if(mode==="refresh"&&coverage)return {start:snapshot.refresh_next||1,end:Math.min(coverage,(snapshot.refresh_next||1)+scope-1),kind:"refresh"};
 if(mode==="full")return {start:1,end:scope,kind:"restart"};
 return {start:coverage+1,end:total?Math.min(total,coverage+scope):coverage+scope,kind:"append"};
}
function jpprRankCheckpoint(s,now=Date.now()){
 const total=Number(s?.total_pages)||0,coverage=Number(s?.pages)||0,next=Number(s?.refresh_next)||1;
 if(!total||!coverage)return {value:0,max:1,text:"尚未收錄排名"};
 const oldest=Date.parse(s.oldest_captured_at||""),recent=Number.isFinite(oldest)&&oldest<=now&&now-oldest<=86400000&&Number(s.legacy_pages||0)===0;
 const value=next>1?Math.min(coverage,next-1):recent?coverage:0;
 const label=next>1?"重新核對已接續至第 "+value+" 頁｜下次第 "+next+" 頁":recent?"已收錄頁面核對時間均在最近 24 小時內｜下一輪從第 1 頁開始":"重新核對接續點：第 1 頁（輪次起點）";
 return {value,max:total,text:label+(coverage<total?"｜尚待新增第 "+(coverage+1)+"～"+total+" 頁":"｜已收錄全部 "+total+" 頁")};
}
function jpprRankPaintCloud(s){const c=jpprRankCheckpoint(s);$("jpprRankCloudText").textContent=c.text;$("jpprRankCloudProgress").max=c.max;$("jpprRankCloudProgress").value=c.value;$("jpprRankPollNote").textContent="資料庫狀態讀取："+new Date().toLocaleString("zh-TW")+"｜每 15 秒刷新已儲存批次，非 Worker 即時執行狀態。";}
function jpprRankPaintManage(v){
 const league=$("jpprRankUpdateLeague").value,s=jpprRankManageSnapshot=v.snapshot||null,coverage=s?.pages||0,total=s?.total_pages||0;
 $("jpprRankManageStatus").textContent=jpprRankLeagues[league]+"｜"+(s?"已收錄 "+coverage+"／"+total+" 頁（"+(coverage/total*100).toFixed(1)+"%）｜匹配 "+v.matched+" 位玩家｜最近更新："+new Date(s.captured_at).toLocaleString("zh-TW"):"尚未匯入官方名次");
 $("jpprRankProgress").max=total||1;$("jpprRankProgress").value=coverage;
 jpprRankPaintCloud(s);jpprRankPaintPlan();
}
function jpprRankPaintPlan(){
 const mode=$("jpprRankMode").value,scope=Number($("jpprRankScope").value),s=jpprRankManageSnapshot,p=jpprRankPlan(s,mode,scope);
 $("jpprRankNextBatch").textContent=p.done?"已核對目前全部頁數；可選擇重新更新。":(mode==="full"?"從第 1 頁開始，逐批 "+scope+" 頁儲存。":"下次處理：第 "+p.start+"～"+p.end+" 頁。")+(s?.oldest_captured_at?" 最早核對時間："+new Date(s.oldest_captured_at).toLocaleString("zh-TW"):"");
}
async function jpprRankLoadManageStatus(quiet=false){
 if(!jpprRankManageActive()||jpprRankRunning)return;
 const ticket=++jpprRankManageTicket,epoch=sessionEpoch,league=$("jpprRankUpdateLeague").value;
 const ok=()=>jpprRankManageActive()&&sessionEpoch===epoch&&ticket===jpprRankManageTicket&&$("jpprRankUpdateLeague").value===league;
 if(!quiet){jpprRankManageSnapshot=null;$("jpprRankManageStatus").textContent="讀取 "+jpprRankLeagues[league]+" 更新狀態…";$("jpprRankNextBatch").textContent="尚未讀取接續進度";$("jpprRankProgress").max=1;$("jpprRankProgress").value=0;$("jpprRankCloudText").textContent="讀取資料庫進度…";$("jpprRankCloudProgress").max=1;$("jpprRankCloudProgress").value=0;}
 jpprRankPollPending++;try{const v=await edge("jp_player_rank_status",{league});if(ok())jpprRankPaintManage(v);}catch(err){if(ok()){if(!quiet)$("jpprRankManageStatus").textContent="更新狀態讀取失敗："+err.message;$("jpprRankPollNote").textContent="讀取失敗，保留上次顯示；可重新讀取。";}}finally{jpprRankPollPending--;}
}
function jpprRankOnPage(page){
 if(page!=="rankSync"){jpprRankManageTicket++;if(jpprRankRunning)jpprRankStopRequested=true;jpprWcsManageTicket++;jpprQueueTicket++;if(jpprRunning)jpprStopRequested=true;jpprClearReview();return;}
 if(!jpprRankRunning)void jpprRankLoadManageStatus();if(!jpprRunning)void jpprLoadQueue();void jpprWcsLoadManage();
}
async function jpprRankUpdate(){
 if(typeof jpRankCloudCanLegacy==="function"&&!jpRankCloudCanLegacy()){$("jpprRankUpdateStatus").textContent="請先確認雲端工作已停止，再使用備援。";return;}
 if(!jpprRankManageActive()||busy||jpprRunning||jpprRankRunning)return;
 const league=$("jpprRankUpdateLeague").value,scope=Number($("jpprRankScope").value),mode=$("jpprRankMode").value;
 if(!Object.hasOwn(jpprRankLeagues,league)||![10,50].includes(scope)||!["continue","refresh","full"].includes(mode))return;
 if(!confirm("已取得官方資料使用許可？確認更新 2027 賽季 "+jpprRankLeagues[league]+"（"+$("jpprRankMode").selectedOptions[0].textContent+"、每批 "+scope+" 頁）？如拒絕存取或格式異常，立即停止，不重試、不更換來源。"))return;
 jpprRankRunning=true;jpprRankStopRequested=false;jpprRankManageTicket++;for(const id of ["jpprRankUpdate","jpprRankUpdateLeague","jpprRankScope","jpprRankMode"])$(id).disabled=true;$("jpprRankStop").disabled=false;
 const epoch=sessionEpoch,valid=()=>jpprRankManageActive()&&sessionEpoch===epoch&&!jpprRankStopRequested;
 const check=()=>{if(!valid())throw Error("已停止，已完成批次保留");};
 const status=s=>{if(sessionEpoch===epoch)$("jpprRankUpdateStatus").textContent=s;};
 let committed=0,lastWarning="";
 try{await guarded(async()=>{
  try{
   check();status("讀取已收錄進度…");
   let v=await edge("jp_player_rank_status",{league});check();jpprRankPaintManage(v);
   let plan=jpprRankPlan(v.snapshot,mode,scope);
   if(plan.done){status("已核對目前全部頁數；請選擇重新更新已收錄排名。");return;}
   status("讀取已收錄玩家索引…");
   const k=await edge("jp_player_rank_keys",{authorized_source:true});check();
   if(!Array.isArray(k.keys)||k.keys.some(x=>typeof x!=="string"||!/^[0-9a-f]{64}$/.test(x)))throw Error("玩家索引格式異常");
   const keys=new Set(k.keys);let requested=0;
   for(;;){
    check();const start=plan.start,expected=v.snapshot?.captured_at||null;
    const seen=new Set(),matched=[],stats=[],state={count:(start-1)*20,rank:0};let total=null,finish=plan.end;
    for(let page=start;page<=finish;page++){
     check();if(requested>0){await pause();await pause();check();}
     status("核對 "+jpprRankLeagues[league]+" 第 "+page+" 頁｜本批 "+(page-start+1)+"／"+(finish-start+1)+"｜已匹配 "+matched.length+" 筆｜已儲存 "+committed+" 頁");
     const source=await api("get_player_ranking",{league,pageNo:String(page)});requested++;check();
     const rows=jpprRankPage(source,page,total,seen,state);
     if(total===null){total=source.count;if(page>total)throw Error("官方總頁數已縮減，請重新更新已收錄排名");finish=Math.min(finish,total);}
     stats.push({page,count:rows.length,first_rank:rows[0].rank,last_rank:rows.at(-1).rank});
     for(const r of rows){check();if(keys.has(await jpprRankKey(r.player_id)))matched.push({...r,page});}
    }
    check();$("jpprRankStop").disabled=true;status("正在儲存第 "+start+"～"+finish+" 頁…");
    v=await edge("jp_player_rank_batch",{authorized_source:true,season:2027,league,mode:plan.kind,start,total_pages:total,expected,stats,rows:matched});
    committed+=stats.length;lastWarning=v.moved||v.boundary_changed?"｜偵測到跨頁排名變動，已保留各筆核對時間。":"";
    if(sessionEpoch===epoch){jpprFavoriteDirty=true;if(jpprRankManageActive())jpprRankPaintManage(v);status("已儲存第 "+start+"～"+finish+" 頁｜本次完成 "+committed+" 頁｜本批匹配 "+v.saved+" 位｜累計 "+v.matched+" 位"+lastWarning);}
    if(!valid()||mode!=="full"||finish>=v.snapshot.total_pages)break;
    $("jpprRankStop").disabled=false;
    const next=finish+1;
    plan={start:next,end:next+scope-1,kind:next>v.snapshot.pages?"append":"refresh"};
   }
  }catch(err){status("已停止，不自動重試："+err.message+"｜本次確認儲存 "+committed+" 頁；先前已完成批次保留。若儲存回應逾時，請以重新讀取的進度為準。");}
 });}finally{
  jpprRankRunning=false;for(const id of ["jpprRankUpdate","jpprRankUpdateLeague","jpprRankScope","jpprRankMode"])$(id).disabled=false;$("jpprRankStop").disabled=true;
  if(sessionEpoch===epoch){if(jpprRankManageActive())await jpprRankLoadManageStatus();else if(jpprActive())await jpprSearch(false);}
 }
}
$("jpprRankLeague").onchange=()=>{jpprRankSnapshot=null;jpprSearch();};
$("jpprRankSort").onchange=$("jpprWcsFilter").onchange=()=>jpprSearch();
$("jpprRankUpdateLeague").onchange=()=>jpprRankLoadManageStatus();$("jpprRankMode").onchange=$("jpprRankScope").onchange=jpprRankPaintPlan;
$("jpprRankUpdate").onclick=jpprRankUpdate;
$("jpprRankStop").onclick=()=>{jpprRankStopRequested=true;$("jpprRankStop").disabled=true;};
$("jpprRankPollNow").onclick=()=>{if(!jpprRankPollPending)void jpprRankLoadManageStatus(true);};
setInterval(()=>{if(jpprRankManageActive()&&!document.hidden&&!jpprRankRunning&&!jpprRankPollPending&&$("jpRankLegacy").open)void jpprRankLoadManageStatus(true);},15000);


/* Japan player deck comparison: existing archived decks only, no new official fetch. */
let jpprCompareItems=[],jpprCompareData=null,jpprCompareTicket=0,jpprCompareBusy=false;
function jpprCompareEligible(rows){
 return rows.filter(r=>r.deck_ready&&codeOK(r.deck_code)).slice().sort((a,b)=>String(b.event_date).localeCompare(String(a.event_date))||Number(b.event_id)-Number(a.event_id));
}
function jpprCompareIdentity(c,verified){
 const id=String(c.card_id),name=String(c.name_jp||"").trim();
 if(/^基本(?:草|炎|水|雷|超|闘|悪|鋼|フェアリー)エネルギー$/.test(name))return "basic:"+name;
 const match=verified.get(id);
 return match?"mapped:"+name+":"+match:"jp:"+id;
}
function jpprCompareDiff(decks,verified){
 const map=new Map();
 for(const [i,d] of decks.entries()){
  if(!Array.isArray(d.deck.cards)||d.deck.total_cards!==60||!d.deck.cards.length||d.deck.cards.some(c=>!c||!/^[0-9]+$/.test(String(c.card_id))||typeof c.name_jp!=="string"||!c.name_jp.trim()||!Number.isInteger(c.count)||c.count<1||c.count>60)||d.deck.cards.reduce((s,c)=>s+c.count,0)!==60)throw Error("牌組卡表不完整或張數異常");
  for(const c of d.deck.cards){
   const key=jpprCompareIdentity(c,verified),r=map.get(key)||{key,counts:[0,0],cards:[null,null],ids:[new Set(),new Set()]};
   r.counts[i]+=c.count;r.cards[i]=r.cards[i]||c;r.ids[i].add(String(c.card_id));map.set(key,r);
  }
 }
 const rows=[...map.values()].map(r=>({...r,delta:r.counts[1]-r.counts[0],kind:r.counts[0]===0?"added":r.counts[1]===0?"removed":r.counts[0]!==r.counts[1]?"changed":"same"}));
 return rows.sort((a,b)=>String((a.cards[1]||a.cards[0]).name_jp).localeCompare(String((b.cards[1]||b.cards[0]).name_jp),"ja")||a.key.localeCompare(b.key));
}
function jpprCompareReset(){
 jpprCompareTicket++;jpprCompareBusy=false;jpprCompareItems=[];jpprCompareData=null;
 $("jpprComparePanel").open=false;$("jpprCompareAvailable").textContent="";
 for(const id of ["jpprCompareOlder","jpprCompareNewer","jpprCompareSummary","jpprCompareResults"])$(id).replaceChildren();
 $("jpprCompareStatus").textContent="";$("jpprCompareSummary").hidden=true;$("jpprCompareAllLabel").hidden=true;$("jpprCompareAll").checked=false;$("jpprCompareRun").disabled=true;
}
function jpprCompareClearResult(){
 jpprCompareTicket++;jpprCompareBusy=false;jpprCompareData=null;$("jpprCompareSummary").hidden=true;$("jpprCompareAllLabel").hidden=true;$("jpprCompareAll").checked=false;$("jpprCompareResults").replaceChildren();
}
function jpprCompareSelectOptions(older,newer){
 for(const [id,selected] of [["jpprCompareOlder",older],["jpprCompareNewer",newer]]){
  const el=$(id);el.replaceChildren();
  for(const r of jpprCompareItems){const o=elem("option",r.event_date+"｜"+jpprEventTitle(r)+"｜第 "+r.rank+" 名");o.value=String(r.event_id);el.append(o);}
  if(jpprCompareItems.some(r=>String(r.event_id)===String(selected)))el.value=String(selected);
  el.disabled=jpprCompareItems.length<2;
 }
 $("jpprCompareAvailable").textContent="（本頁 "+jpprCompareItems.length+" 副）";
 $("jpprCompareRun").disabled=jpprCompareItems.length<2;
 $("jpprCompareStatus").textContent=jpprCompareItems.length<2?"本頁至少需要兩場已收錄完整牌組的賽事才能比較。":"選擇兩場賽事進行比較。";
}
function jpprCompareSetRows(rows){
 const wasOpen=$("jpprComparePanel").open;
 jpprCompareClearResult();jpprCompareItems=jpprCompareEligible(rows);
 jpprCompareSelectOptions(jpprCompareItems[1]?.event_id,jpprCompareItems[0]?.event_id);
 if(wasOpen&&jpprCompareItems.length>=2)void jpprCompareRun();
}
function jpprCompareCapture(){
 return {items:jpprCompareItems.slice(),older:$("jpprCompareOlder").value,newer:$("jpprCompareNewer").value,open:$("jpprComparePanel").open,all:$("jpprCompareAll").checked,data:jpprCompareData};
}
function jpprCompareRestore(s){
 jpprCompareReset();if(!s)return;jpprCompareItems=s.items||[];jpprCompareSelectOptions(s.older,s.newer);jpprCompareData=s.data||null;$("jpprCompareAll").checked=!!s.all;$("jpprComparePanel").open=!!s.open;
 if(jpprCompareData)jpprCompareRender();else if(s.open&&jpprCompareItems.length>=2)void jpprCompareRun();
}
async function jpprCompareFetch(code,ok){
 let v=quickDeckCache.get(code);
 if(!v||Date.now()-v.at>60000){
  const data=await researchCall("deck_detail",{deck_code:code});
  if(!ok())return null;
  if(!data.deck||data.deck.deck_code!==code||data.deck.total_cards!==60||!Array.isArray(data.deck.cards))throw Error("尚未收錄完整牌組");
  v={at:Date.now(),deck:data.deck,mapping:quickDeckMapping(data)};
  if(!v.mapping.incomplete){quickDeckCache.delete(code);quickDeckCache.set(code,v);while(quickDeckCache.size>24)quickDeckCache.delete(quickDeckCache.keys().next().value);}
 }
 return v;
}
function jpprCompareArt(card,mapping,alternatives,name){
 const art=elem("div",undefined,"jppr-compare-art"),choice=cardDisplayChoice(card,mapping,alternatives);
 const fallback=card.image_url,url=safeCardImage(choice.url)?choice.url:safeCardImage(fallback)?fallback:null;
 if(!url){art.classList.add("jppr-compare-noart");art.textContent="無卡圖";return art;}
 const img=elem("img");img.alt=name;img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";
 img.onerror=()=>{if(safeCardImage(fallback)&&img.src!==fallback)img.src=fallback;else{art.classList.add("jppr-compare-noart");art.replaceChildren(elem("span","無卡圖"));}};
 art.append(img);img.src=url;return art;
}
function jpprCompareRender(){
 if(!jpprProfileActive()||!jpprCompareData)return;
 const {items,decks,alternatives,rows,imageLookupFailed}=jpprCompareData,changes=rows.filter(r=>r.delta!==0),inCount=changes.reduce((s,r)=>s+Math.max(0,r.delta),0),outCount=changes.reduce((s,r)=>s+Math.max(0,-r.delta),0);
 const metrics=$("jpprCompareSummary"),root=$("jpprCompareResults");metrics.replaceChildren();root.replaceChildren();
 for(const [label,value,style] of [["新增／增加",inCount,"plus"],["移除／減少",outCount,"minus"],["未變動張數",60-inCount,"neutral"]]){
  const m=elem("div",undefined,"jppr-compare-metric "+style);m.append(elem("span",label),elem("strong",String(value)+" 張"));metrics.append(m);
 }
 metrics.hidden=false;$("jpprCompareAllLabel").hidden=false;
 $("jpprCompareStatus").textContent=(changes.length?"比較完成：換動 "+inCount+" 張，"+changes.length+" 種卡牌有變化。":"依目前已確認的卡牌對照，兩副牌組構築相同。")+(imageLookupFailed?" 部分卡圖對照暫無法讀取，已保留可用圖片與文字。":"");
 const dates=elem("div",undefined,"jppr-compare-dates");
 dates.append(elem("span","較早："+items[0].event_date+"｜"+jpprEventTitle(items[0])),elem("span","較新："+items[1].event_date+"｜"+jpprEventTitle(items[1])));root.append(dates);
 const names=new Map();
 for(const r of rows){const n=(r.cards[1]||r.cards[0]).name_jp;names.set(n,(names.get(n)||0)+1);}
 for(const [kind,title] of [["added","新增卡牌"],["removed","移除卡牌"],["changed","張數調整"],["same","未變動卡牌"]]){
  if(kind==="same"&&!$("jpprCompareAll").checked)continue;
  const list=rows.filter(r=>r.kind===kind);if(!list.length)continue;
  const group=elem("section",undefined,"jppr-compare-group "+kind);group.append(elem("h4",title+"（"+list.length+" 種）"));const grid=elem("div",undefined,"jppr-compare-grid");
  for(const r of list){
   const i=r.cards[1]?1:0,card=r.cards[i],mapping=decks[i].mapping,name=cardNameOf(card,mapping);
   const tile=elem("div",undefined,"jppr-compare-tile "+kind);
   tile.append(jpprCompareArt(card,mapping,alternatives,name));
   const body=elem("div",undefined,"jppr-compare-body");body.append(elem("strong",name));
   if(names.get(card.name_jp)>1)body.append(elem("span","日版卡片 ID："+[...new Set([...r.ids[0],...r.ids[1]])].join("、"),"muted jppr-compare-id"));
   const counts=elem("div",undefined,"jppr-compare-counts");const delta=elem("span",r.delta>0?"+"+r.delta:r.delta<0?String(r.delta):"不變","jppr-compare-delta");if(r.delta<0)delta.dataset.negative="true";counts.append(elem("span",String(r.counts[0])),elem("span","→"),elem("strong",String(r.counts[1])),delta);body.append(counts);tile.append(body);grid.append(tile);
  }
  group.append(grid);root.append(group);
 }
}
async function jpprCompareRun(){
 if(!jpprProfileActive()||!jpprKey||jpprCompareBusy)return;
 const items=[$("jpprCompareOlder").value,$("jpprCompareNewer").value].map(id=>jpprCompareItems.find(r=>String(r.event_id)===id));
 if(!items[0]||!items[1]||items[0].event_id===items[1].event_id){$("jpprCompareStatus").textContent="請選擇兩場不同的賽事。";return;}
 items.sort((a,b)=>String(a.event_date).localeCompare(String(b.event_date))||Number(a.event_id)-Number(b.event_id));
 $("jpprCompareOlder").value=String(items[0].event_id);$("jpprCompareNewer").value=String(items[1].event_id);
 jpprCompareClearResult();const t=++jpprCompareTicket,epoch=sessionEpoch,profile=jpprProfileTicket,key=jpprKey;
 const ok=()=>jpprProfileActive()&&jpprKey===key&&jpprProfileTicket===profile&&sessionEpoch===epoch&&jpprCompareTicket===t;
 jpprCompareBusy=true;$("jpprCompareRun").disabled=true;$("jpprCompareStatus").textContent="讀取已收錄的兩副完整牌組…";
 try{
  const fetched=new Map(),decks=[];
  for(const r of items){if(!fetched.has(r.deck_code))fetched.set(r.deck_code,await jpprCompareFetch(r.deck_code,ok));if(!ok())return;decks.push(fetched.get(r.deck_code));}
  // Existing verified mapping; never merge cards based only on their translated names.
  const verified=new Map(),alternatives=new Map(),allIds=[...new Set(decks.flatMap(d=>d.deck.cards.map(c=>String(c.card_id))))];
  for(const d of decks)for(const [id,m] of d.mapping.byId)if(safeCardImage(m.tw_image_url)&&m.tw_image_url.startsWith("https://asia.pokemon-card.com/tw/card-img/"))verified.set(id,m.tw_image_url);
  let imageLookupFailed=false;
  const missing=allIds.filter(id=>!verified.has(id));
  for(let i=0;i<missing.length;i+=60){
   try{const m=await deckDisplayImages(missing.slice(i,i+60));if(!ok())return;for(const [id,row] of m){alternatives.set(id,row);verified.set(id,row.tw_image_url);}}
   catch(err){if(!ok())return;imageLookupFailed=true;}
  }
  if(!ok())return;
  const rows=jpprCompareDiff(decks,verified);jpprCompareData={items,decks,alternatives,rows,imageLookupFailed};jpprCompareRender();
 }catch(err){if(ok())$("jpprCompareStatus").textContent="比較失敗："+err.message+"；既有資料未變更。";}
 finally{if(ok()){jpprCompareBusy=false;$("jpprCompareRun").disabled=false;}}
}
$("jpprComparePanel").addEventListener("toggle",()=>{if($("jpprComparePanel").open&&!jpprCompareData&&!jpprCompareBusy&&jpprCompareItems.length>=2)void jpprCompareRun();});
for(const id of ["jpprCompareOlder","jpprCompareNewer"])$(id).onchange=()=>{jpprCompareClearResult();$("jpprCompareRun").disabled=jpprCompareItems.length<2;$("jpprCompareStatus").textContent="已變更選擇，請按比較牌組。";};
$("jpprCompareRun").onclick=jpprCompareRun;$("jpprCompareAll").onchange=jpprCompareRender;


/* WCS 2027: evidence from existing authorized records, no additional source fetch. */
let jpprWcsManageTicket=0,jpprWcsBusy=false,jpprWcsMissing=[];
function jpprWcsLineNeeded(r,priorIn,offset,sort,filter){
 return sort==="rank"&&filter!=="cl"&&(r.official_rank==null||Number(r.official_rank)>40)&&(priorIn||offset===0);
}
function jpprAppendWcsLine(){
 const tr=elem("tr",undefined,"jp-wcs-line"),td=elem("td","WCS 2027 CSP 名額線｜第 40 名");
 td.colSpan=7;tr.append(td);$("jpprRows").append(tr);
}
function jpprWcsTag(text,kind,title){
 const x=elem("span",text,"jp-wcs-tag "+kind);if(title)x.title=title;return x;
}
function jpprWcsBadges(root,r){
 const group=elem("div",undefined,"jp-wcs-tags");
 if(r.wcs_csp===true)group.append(jpprWcsTag("🏆 CSP 前 40","csp","已收錄排名在第 40 名內，非最終資格"+(r.rank_observed_at?"｜核對 "+new Date(r.rank_observed_at).toLocaleString("zh-TW"):"")));
 if(Array.isArray(r.wcs_cl)&&r.wcs_cl.length)group.append(jpprWcsTag("🏆 CL 達標","cl",r.wcs_cl.map(x=>x.label+" 第 "+x.rank+" 名").join("；")+"｜依已收錄最終名次，非官方出場確認"));
 if(group.childNodes.length)root.append(group);
}
function jpprWcsRenderProfile(v){
 const root=$("jpprWcsProfile");root.replaceChildren();root.hidden=false;
 root.append(elem("strong","WCS 2027 世界賽門檻"));
 const csp=(v.rankings||[]).filter(r=>Number.isInteger(r.official_rank)&&r.official_rank<=40),cl=Array.isArray(v.wcs_cl)?v.wcs_cl:[];
 for(const r of csp){
  const row=elem("div",undefined,"jp-wcs-evidence");row.append(jpprWcsTag("🏆 CSP 前 40","csp"),elem("span",(jpprRankLeagues[r.league]||r.league)+"｜已收錄第 "+r.official_rank+" 名"+(r.captured_at?"｜核對 "+new Date(r.captured_at).toLocaleString("zh-TW"):"")));root.append(row);
 }
 for(const r of cl){
  const row=elem("div",undefined,"jp-wcs-evidence"),link=elem("a",r.label+"｜第 "+r.rank+" 名");
  link.href="https://players.pokemon-card.com/event/detail/"+Number(r.event_id)+"/result";link.target="_blank";link.rel="noopener noreferrer";row.append(jpprWcsTag("🏆 CL 達標","cl"),link,elem("span",r.event_date+"｜門檻前 "+r.threshold+" 名","muted"));root.append(row);
 }
 root.append(elem("p",csp.length||cl.length?"CSP 尚未結算，CL 為已收錄最終名次達標，非正式出場資格確認。":"目前已收錄資料尚未確認符合門檻；不代表未取得資格。","muted"));
}
async function jpprWcsLoadManage(){
 if(!jpprRankManageActive())return;
 const ticket=++jpprWcsManageTicket,epoch=sessionEpoch,ok=()=>jpprRankManageActive()&&ticket===jpprWcsManageTicket&&epoch===sessionEpoch;
 $("jpprWcsManageStatus").textContent="比對已收錄最終賽果…";
 $("jpprWcsImportAll").disabled=true;
 try{
  const v=await edge("jp_wcs_status");if(!ok())return;
  const events=Array.isArray(v.events)?v.events:[],ready=events.filter(x=>x.state==="ready").length,root=$("jpprWcsManageRows");root.replaceChildren();
  jpprWcsMissing=events.filter(x=>x.state==="missing");
  $("jpprWcsImportAll").textContent="補抓全部缺漏賽果（"+jpprWcsMissing.length+"）";
  $("jpprWcsImportAll").disabled=jpprWcsBusy||!jpprWcsMissing.length;
  $("jpprWcsManageStatus").textContent="已確認可比對 "+ready+"／"+events.length+" 場｜已收錄達標 "+v.slots+" 席｜"+v.unique_players+" 位不同玩家（非官方確認名單）";
  for(const r of events){
   const item=elem("div",undefined,"jp-wcs-event"),body=elem("div",undefined,"jp-wcs-event-body"),link=elem("a",r.label);
   link.href="https://players.pokemon-card.com/event/detail/"+Number(r.event_id)+"/result";link.target="_blank";link.rel="noopener noreferrer";
   body.append(link,elem("span",r.event_date+"｜ID "+r.event_id+"｜前 "+r.threshold+" 名","muted"));
   const label=r.state==="ready"?"已比對 "+r.qualifying+" 席":r.state==="missing"?"尚未收錄":r.state==="history_missing"?"待補玩家履歷":"待核對差異";
   item.append(body,jpprWcsTag(label,r.state==="ready"?"cl":"pending"));
   if(r.state==="missing"){const button=prButton("補抓賽果",()=>jpprWcsImport([r]));button.disabled=jpprWcsBusy;item.append(button);}
   root.append(item);
  }
 }catch(err){if(ok())$("jpprWcsManageStatus").textContent="比對失敗："+err.message;}
}
$("jpprWcsRefresh").onclick=jpprWcsLoadManage;
$("jpprWcsImportAll").onclick=()=>jpprWcsImport(jpprWcsMissing.slice());
async function jpprWcsImport(events){
 if(!jpprRankManageActive()||jpprWcsBusy||jpprRunning||jpprRankRunning||busy||!events.length||!jpprAuthorized())return;
 const epoch=sessionEpoch,valid=()=>epoch===sessionEpoch&&jpprRankManageActive();
 jpprWcsBusy=true;
 $("jpprWcsImportAll").disabled=true;$("jpprWcsRefresh").disabled=true;
 for(const b of $("jpprWcsManageRows").querySelectorAll("button"))b.disabled=true;
 const status=$("jpprWcsImportStatus");let done=0;
 try{await guarded(async()=>{
  for(const r of events){
   if(!valid())break;
   try{
    status.textContent="正在補抓 "+r.label+"（"+(done+1)+"/"+events.length+"）｜只收賽果";
    const id=Number(r.event_id),v=await api("event_result_detail_search",{event_holding_id:String(id),offset:"0",per_page:"64"});
    if(!valid())break;
    if(!Number.isInteger(v.count)||v.count<1||v.count>64||!Array.isArray(v.results)||v.results.length!==v.count)throw Error("官方公開排名不完整或超過64筆");
    const m=v.event;if(!m||typeof m.eventDate?.date!=="string"||m.eventDate.date.slice(0,10)!==r.event_date||Number(m.eventTypeId)!==1)throw Error("官方賽事資料與資格賽不符");
    const event={event_id:id,event_date:m.eventDate.date.slice(0,10),event_type:1,title:m.event_title,division:m.league,prefecture:m.prefecture_name??"",capacity:m.capacity??null,shop_name:m.shopName??""};
    const results=v.results.map(x=>({player_id:x.player_id,name:x.name,rank:x.rank,point:x.point??null,deck_id:null}));
    const saved=await edge("jp_wcs_save_results",{event,results,source_count:v.count,authorized_source:true});
    if(saved.saved!==v.count||saved.results_only!==true)throw Error("儲存驗證未通過");
    done++;
   }catch(err){if(valid())status.textContent="已完成 "+done+"／"+events.length+" 場；停止於 "+r.label+"："+err.message+"。未下載牌組。";return;}
   if(done<events.length&&valid())await pause();
  }
  if(valid())status.textContent="完成 "+done+"／"+events.length+" 場｜已收錄名次與玩家履歷，未下載牌組。";
 });}finally{
  jpprWcsBusy=false;
  $("jpprWcsRefresh").disabled=false;
  if(valid()){await jpprWcsLoadManage();void jpprLoadQueue();}
 }
}
