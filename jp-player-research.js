"use strict";
let jpprMarket="intl",jpprOffset=0,jpprTotal=0,jpprTicket=0,jpprProfileTicket=0,jpprKey=null,jpprHistoryOffset=0,jpprHistoryTotal=0,jpprRunning=false,jpprStopRequested=false;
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
function jpprClose(){$("jpprCspProfile").replaceChildren();$("jpprCspProfile").hidden=true;jpprSetStar(false,false);jpprProfileTicket++;jpprKey=null;$("jpprHistory").replaceChildren();$("jpprName").textContent="";}
function jpprReset(){jpprRankStopRequested=true;jpprRankSnapshot=null;$("jpprRankLeague").value="master";$("jpprRankSort").value="rank";$("jpprRankScope").value="10";$("jpprRankMode").value="continue";$("jpprRankProgress").max=1;$("jpprRankProgress").value=0;$("jpprRankNextBatch").textContent="尚未讀取接續進度";$("jpprRankStatus").textContent="";$("jpprRankUpdateStatus").textContent="";$("jpprRankUpdateLeague").value="master";$("jpprRankManageStatus").textContent="尚未讀取更新狀態";jpprRankManageSnapshot=null;jpprRankManageTicket++;jpprQueueTicket++;jpprFavoriteOnly=false;jpprFavoriteDirty=false;jpprFavoritePending.clear();jpprFavoriteTabs();$("jpprMaintenance").open=false;jpprClearReview();$("jpprReviewRows").replaceChildren();$("jpprReviewPanel").hidden=true;jpprTicket++;jpprStopRequested=true;jpprOffset=0;jpprTotal=0;jpprClose();jpprMarket="intl";$("prIntlPanel").hidden=false;$("prJpPanel").hidden=true;$("prMarketIntl").classList.add("active");$("prMarketJp").classList.remove("active");$("prMarketIntl").setAttribute("aria-pressed","true");$("prMarketJp").setAttribute("aria-pressed","false");$("jpprRows").replaceChildren();$("jpprQuery").value="";$("jpprDivision").value="";$("jpprType").value="0";$("jpprStatus").textContent="";$("jpprImportStatus").textContent="";$("jpprQueueStatus").textContent="";}
function jpprSetMarket(m){jpprMarket=m;$("prIntlPanel").hidden=m!=="intl";$("prJpPanel").hidden=m!=="jp";$("prMarketIntl").classList.toggle("active",m==="intl");$("prMarketJp").classList.toggle("active",m==="jp");$("prMarketIntl").setAttribute("aria-pressed",String(m==="intl"));$("prMarketJp").setAttribute("aria-pressed",String(m==="jp"));}
function jpprSwitch(m){jpprTicket++;prListToken++;jpprClose();jpprSetMarket(m);prSearch();}
function jpprFavoriteTabs(){
 for(const [id,on] of [["jpprAll",!jpprFavoriteOnly],["jpprFav",jpprFavoriteOnly]]){$(id).classList.toggle("active",on);$(id).setAttribute("aria-pressed",String(on));}
}
function jpprSetStar(favorite,enabled=true){jpprProfileFavorite=!!favorite;const b=$("jpprStar");b.textContent=favorite?"★ 已收藏":"☆ 收藏";b.setAttribute("aria-pressed",String(!!favorite));b.disabled=!enabled;}
function jpprDeckName(r){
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
 try{const v=await edge("jp_player_search",{query:$("jpprQuery").value,division:$("jpprDivision").value,event_type:Number($("jpprType").value),favorite:jpprFavoriteOnly,offset:jpprOffset,league:$("jpprRankLeague").value,sort:$("jpprRankSort").value});if(!ok())return;
  jpprRankSnapshot=v.snapshot||null;jpprRenderRankStatus();jpprTotal=v.total;if(jpprOffset>0&&jpprOffset>=v.total){jpprOffset=Math.max(0,Math.floor((v.total-1)/50)*50);return jpprSearch(false);}
  jpprFavoriteDirty=false;$("jpprRows").replaceChildren();const labels=[];
  for(const r of v.rows){const tr=elem("tr"),td=elem("td"),deck=elem("td",jpprDeckName(r)),fav=elem("td");td.append(prButton(r.nickname,()=>jpprOpen(r.player_key,r.nickname),"intl-deck-link"));fav.append(jpprFavoriteButton(r));const rank=elem("td",r.official_rank==null?"—":String(r.official_rank),"jp-rank-number");if(r.official_rank===1)rank.classList.add("jp-rank-first");if(r.rank_observed_at)rank.title="排名核對時間："+new Date(r.rank_observed_at).toLocaleString("zh-TW");tr.append(rank,td,elem("td",r.player_id||"—","jp-player-id"),deck,elem("td",String(r.entries)),elem("td",String(r.latest||"—")),fav);$("jpprRows").append(tr);labels.push({row:r,node:deck});}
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
 if(activePage==="jpPlayerProfile")return {market:"jp",key:jpprKey,favorite:jpprProfileFavorite,name:$("jpprName").textContent,historyOffset:jpprHistoryOffset,historyTotal:jpprHistoryTotal,historyRows:Array.from($("jpprHistory").childNodes),status:$("jpprProfileStatus").textContent,page:$("jpprHistoryPage").textContent};
 if(!jpprActive())return null;
 return {market:"jp",key:"jp-list",rankInputs:[$("jpprRankLeague").value,$("jpprRankSort").value],rankSnapshot:jpprRankSnapshot,favoriteOnly:jpprFavoriteOnly,offset:jpprOffset,total:jpprTotal,inputs:[$("jpprQuery").value,$("jpprDivision").value,$("jpprType").value],rows:Array.from($("jpprRows").childNodes),status:$("jpprStatus").textContent,page:$("jpprPage").textContent};
}
async function jpprRestore(s){
 jpprTicket++;jpprProfileTicket++;jpprSetMarket("jp");
 if(activePage==="players"){
  if(s.rankInputs)[$("jpprRankLeague").value,$("jpprRankSort").value]=s.rankInputs;jpprRankSnapshot=s.rankSnapshot||null;jpprRenderRankStatus();
  jpprFavoriteOnly=!!s.favoriteOnly;jpprFavoriteTabs();jpprOffset=s.offset;jpprTotal=s.total;[$("jpprQuery").value,$("jpprDivision").value,$("jpprType").value]=s.inputs;
  $("jpprRows").replaceChildren(...s.rows);$("jpprStatus").textContent=s.status;$("jpprPage").textContent=s.page;$("jpprPrev").disabled=jpprOffset===0;$("jpprNext").disabled=jpprOffset+50>=jpprTotal;
  if(!s.page||jpprFavoriteDirty||s.rows.some(row=>row.textContent.includes("辨識結果載入中…")))await jpprSearch(false);
 }else if(jpprProfileActive()){
  jpprKey=s.key;jpprSetStar(s.favorite,true);jpprHistoryOffset=s.historyOffset;jpprHistoryTotal=s.historyTotal;$("jpprName").textContent=s.name;
  $("jpprHistory").replaceChildren(...s.historyRows);$("jpprProfileStatus").textContent=s.status;$("jpprHistoryPage").textContent=s.page;
  $("jpprHistoryPrev").disabled=jpprHistoryOffset===0;$("jpprHistoryNext").disabled=jpprHistoryOffset+100>=jpprHistoryTotal;
  if(!s.page||s.historyRows.some(row=>row.textContent.includes("辨識結果載入中…")))await jpprLoadHistory();else {const epoch=sessionEpoch,t=jpprProfileTicket;void jpprLoadRankProfile(s.key,()=>jpprProfileActive()&&jpprKey===s.key&&sessionEpoch===epoch&&jpprProfileTicket===t);}
 }
}
async function jpprLoadHistory(){
 const key=jpprKey,t=++jpprProfileTicket,e=sessionEpoch,ok=()=>jpprProfileActive()&&t===jpprProfileTicket&&e===sessionEpoch&&key===jpprKey;if(!key)return;
 $("jpprProfileStatus").textContent="讀取跨組別公開成績…";void jpprLoadRankProfile(key,ok);
 try{const v=await edge("jp_player_profile",{key,offset:jpprHistoryOffset});if(!ok())return;jpprHistoryTotal=v.total;jpprSetStar(v.favorite,v.total>0);$("jpprHistory").replaceChildren();const labels=[];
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
$("prMarketIntl").onclick=()=>jpprSwitch("intl");$("prMarketJp").onclick=()=>jpprSwitch("jp");$("jpprRefresh").onclick=()=>jpprSearch(false);$("jpprSearch").onclick=()=>jpprSearch();$("jpprQuery").onkeydown=e=>{if(e.key==="Enter")jpprSearch();};$("jpprDivision").onchange=$("jpprType").onchange=()=>jpprSearch();$("jpprPrev").onclick=()=>{jpprOffset=Math.max(0,jpprOffset-50);jpprSearch(false);};$("jpprNext").onclick=()=>{if(jpprOffset+50<jpprTotal){jpprOffset+=50;jpprSearch(false);}};$("jpprClose").onclick=jpprBack;$("jpprHistoryPrev").onclick=()=>{jpprHistoryOffset=Math.max(0,jpprHistoryOffset-100);jpprLoadHistory();};$("jpprHistoryNext").onclick=()=>{if(jpprHistoryOffset+100<jpprHistoryTotal){jpprHistoryOffset+=100;jpprLoadHistory();}};$("jpprImport").onclick=jpprImport;$("jpprStop").onclick=()=>{jpprStopRequested=true;$("jpprStop").disabled=true;};


const jpprRankLeagues={master:"大師組",senior:"少年組",junior:"孩童組"};
function jpprRenderRankStatus(){
 const league=jpprRankLeagues[$("jpprRankLeague").value],s=jpprRankSnapshot;
 $("jpprRankStatus").textContent=league+"｜2027 賽季｜"+(s?"官方排名更新："+new Date(s.captured_at).toLocaleString("zh-TW")+"｜已核對 "+s.pages+"／"+s.total_pages+" 頁（"+s.source_rows+" 筆）；各頁可能為不同日期的排名紀錄，未對應名次顯示 —。":"尚未匯入官方名次；未取得 ID 與排名顯示 —。")+" 排名組別獨立於賽事組別。";
}
async function jpprLoadRankProfile(key,ok){
 const box=$("jpprCspProfile");box.replaceChildren();box.hidden=true;
 try{const v=await edge("jp_player_rank_profile",{key});if(!ok())return;
  for(const r of v.rankings||[])box.append(elem("div","2027｜"+(jpprRankLeagues[r.league]||r.league)+"｜官方第 "+r.official_rank+" 名｜玩家 ID "+r.player_id+(r.captured_at?"｜核對 "+new Date(r.captured_at).toLocaleString("zh-TW"):"")));
  box.hidden=!box.childNodes.length;
 }catch(err){if(ok()){box.textContent="官方名次暫時無法讀取";box.hidden=false;}}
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
function jpprRankPaintManage(v){
 const league=$("jpprRankUpdateLeague").value,s=jpprRankManageSnapshot=v.snapshot||null,coverage=s?.pages||0,total=s?.total_pages||0;
 $("jpprRankManageStatus").textContent=jpprRankLeagues[league]+"｜"+(s?"已收錄 "+coverage+"／"+total+" 頁（"+(coverage/total*100).toFixed(1)+"%）｜匹配 "+v.matched+" 位玩家｜最近更新："+new Date(s.captured_at).toLocaleString("zh-TW"):"尚未匯入官方名次");
 $("jpprRankProgress").max=total||1;$("jpprRankProgress").value=coverage;
 jpprRankPaintPlan();
}
function jpprRankPaintPlan(){
 const mode=$("jpprRankMode").value,scope=Number($("jpprRankScope").value),s=jpprRankManageSnapshot,p=jpprRankPlan(s,mode,scope);
 $("jpprRankNextBatch").textContent=p.done?"已核對目前全部頁數；可選擇重新更新。":(mode==="full"?"從第 1 頁開始，逐批 "+scope+" 頁儲存。":"下次處理：第 "+p.start+"～"+p.end+" 頁。")+(s?.oldest_captured_at?" 最早核對時間："+new Date(s.oldest_captured_at).toLocaleString("zh-TW"):"");
}
async function jpprRankLoadManageStatus(){
 if(!jpprRankManageActive()||jpprRankRunning)return;
 const ticket=++jpprRankManageTicket,epoch=sessionEpoch,league=$("jpprRankUpdateLeague").value;
 const ok=()=>jpprRankManageActive()&&sessionEpoch===epoch&&ticket===jpprRankManageTicket&&$("jpprRankUpdateLeague").value===league;
 jpprRankManageSnapshot=null;$("jpprRankManageStatus").textContent="讀取 "+jpprRankLeagues[league]+" 更新狀態…";$("jpprRankNextBatch").textContent="尚未讀取接續進度";$("jpprRankProgress").max=1;$("jpprRankProgress").value=0;
 try{const v=await edge("jp_player_rank_status",{league});if(ok())jpprRankPaintManage(v);}catch(err){if(ok())$("jpprRankManageStatus").textContent="更新狀態讀取失敗："+err.message;}
}
function jpprRankOnPage(page){
 if(page!=="rankSync"){jpprRankManageTicket++;if(jpprRankRunning)jpprRankStopRequested=true;jpprQueueTicket++;if(jpprRunning)jpprStopRequested=true;jpprClearReview();return;}
 if(!jpprRankRunning)void jpprRankLoadManageStatus();if(!jpprRunning)void jpprLoadQueue();
}
async function jpprRankUpdate(){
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
$("jpprRankSort").onchange=()=>jpprSearch();
$("jpprRankUpdateLeague").onchange=()=>jpprRankLoadManageStatus();$("jpprRankMode").onchange=$("jpprRankScope").onchange=jpprRankPaintPlan;
$("jpprRankUpdate").onclick=jpprRankUpdate;
$("jpprRankStop").onclick=()=>{jpprRankStopRequested=true;$("jpprRankStop").disabled=true;};
