"use strict";
let jpprMarket="intl",jpprOffset=0,jpprTotal=0,jpprTicket=0,jpprProfileTicket=0,jpprKey=null,jpprHistoryOffset=0,jpprHistoryTotal=0,jpprRunning=false,jpprStopRequested=false;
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
function jpprClose(){jpprSetStar(false,false);jpprProfileTicket++;jpprKey=null;$("jpprHistory").replaceChildren();$("jpprName").textContent="";}
function jpprReset(){jpprFavoriteOnly=false;jpprFavoriteDirty=false;jpprFavoritePending.clear();jpprFavoriteTabs();$("jpprMaintenance").open=false;jpprClearReview();$("jpprReviewRows").replaceChildren();$("jpprReviewPanel").hidden=true;jpprTicket++;jpprStopRequested=true;jpprOffset=0;jpprTotal=0;jpprClose();jpprMarket="intl";$("prIntlPanel").hidden=false;$("prJpPanel").hidden=true;$("prMarketIntl").classList.add("active");$("prMarketJp").classList.remove("active");$("prMarketIntl").setAttribute("aria-pressed","true");$("prMarketJp").setAttribute("aria-pressed","false");$("jpprRows").replaceChildren();$("jpprQuery").value="";$("jpprDivision").value="";$("jpprType").value="0";$("jpprStatus").textContent="";$("jpprImportStatus").textContent="";$("jpprQueueStatus").textContent="";}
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
 try{const v=await edge("jp_player_search",{query:$("jpprQuery").value,division:$("jpprDivision").value,event_type:Number($("jpprType").value),favorite:jpprFavoriteOnly,offset:jpprOffset});if(!ok())return;
  jpprTotal=v.total;if(jpprOffset>0&&jpprOffset>=v.total){jpprOffset=Math.max(0,Math.floor((v.total-1)/50)*50);return jpprSearch(false);}
  jpprFavoriteDirty=false;$("jpprRows").replaceChildren();const labels=[];
  for(const r of v.rows){const tr=elem("tr"),td=elem("td"),deck=elem("td",jpprDeckName(r)),fav=elem("td");td.append(prButton(r.nickname,()=>jpprOpen(r.player_key,r.nickname),"intl-deck-link"));fav.append(jpprFavoriteButton(r));tr.append(td,deck,elem("td",String(r.entries)),elem("td",String(r.latest||"—")),fav);$("jpprRows").append(tr);labels.push({row:r,node:deck});}
  void jpprLoadLabels(labels,ok);
  $("jpprStatus").textContent=v.total?"符合 "+v.total+" 個帳號（僅已收錄公開成績）":"尚無符合條件的已收錄履歷；不代表沒有參賽。";
  $("jpprPage").textContent="第 "+(Math.floor(jpprOffset/50)+1)+"／"+Math.max(1,Math.ceil(v.total/50))+" 頁";$("jpprPrev").disabled=jpprOffset===0;$("jpprNext").disabled=jpprOffset+50>=v.total;
 }catch(err){if(ok())$("jpprStatus").textContent="查詢失敗："+err.message;}
 if(role==="admin"&&ok()&&!jpprRunning){try{const q=await edge("jp_player_queue");if(ok()&&!jpprRunning)jpprRenderQueue(q);}catch(err){if(ok())$("jpprQueueStatus").textContent="補齊狀態讀取失敗："+err.message;}}
}
function jpprOpen(key,nickname){
 if(!jpprActive()||typeof key!=="string"||!(/^[0-9a-f]{64}$/).test(key))return;
 return navTransition(()=>{jpprClose();jpprKey=key;jpprHistoryOffset=0;jpprHistoryTotal=0;$("jpprName").textContent=nickname;$("jpprProfileStatus").textContent="讀取跨組別公開成績…";$("jpprHistoryPage").textContent="";$("jpprHistoryPrev").disabled=true;$("jpprHistoryNext").disabled=true;showPage("jpPlayerProfile");});
}
function jpprBack(){if(!jpprProfileActive())return;navBackTo(s=>s.page==="players"&&s.player?.market==="jp",()=>{jpprSetMarket("jp");showPage("players");});}
function jpprCapture(){
 if(activePage==="jpPlayerProfile")return {market:"jp",key:jpprKey,favorite:jpprProfileFavorite,name:$("jpprName").textContent,historyOffset:jpprHistoryOffset,historyTotal:jpprHistoryTotal,historyRows:Array.from($("jpprHistory").childNodes),status:$("jpprProfileStatus").textContent,page:$("jpprHistoryPage").textContent};
 if(!jpprActive())return null;
 return {market:"jp",key:"jp-list",favoriteOnly:jpprFavoriteOnly,offset:jpprOffset,total:jpprTotal,inputs:[$("jpprQuery").value,$("jpprDivision").value,$("jpprType").value],rows:Array.from($("jpprRows").childNodes),status:$("jpprStatus").textContent,page:$("jpprPage").textContent};
}
async function jpprRestore(s){
 jpprTicket++;jpprProfileTicket++;jpprSetMarket("jp");
 if(activePage==="players"){
  jpprFavoriteOnly=!!s.favoriteOnly;jpprFavoriteTabs();jpprOffset=s.offset;jpprTotal=s.total;[$("jpprQuery").value,$("jpprDivision").value,$("jpprType").value]=s.inputs;
  $("jpprRows").replaceChildren(...s.rows);$("jpprStatus").textContent=s.status;$("jpprPage").textContent=s.page;$("jpprPrev").disabled=jpprOffset===0;$("jpprNext").disabled=jpprOffset+50>=jpprTotal;
  if(!s.page||jpprFavoriteDirty||s.rows.some(row=>row.textContent.includes("辨識結果載入中…")))await jpprSearch(false);
 }else if(jpprProfileActive()){
  jpprKey=s.key;jpprSetStar(s.favorite,true);jpprHistoryOffset=s.historyOffset;jpprHistoryTotal=s.historyTotal;$("jpprName").textContent=s.name;
  $("jpprHistory").replaceChildren(...s.historyRows);$("jpprProfileStatus").textContent=s.status;$("jpprHistoryPage").textContent=s.page;
  $("jpprHistoryPrev").disabled=jpprHistoryOffset===0;$("jpprHistoryNext").disabled=jpprHistoryOffset+100>=jpprHistoryTotal;
  if(!s.page||s.historyRows.some(row=>row.textContent.includes("辨識結果載入中…")))await jpprLoadHistory();
 }
}
async function jpprLoadHistory(){
 const key=jpprKey,t=++jpprProfileTicket,e=sessionEpoch,ok=()=>jpprProfileActive()&&t===jpprProfileTicket&&e===sessionEpoch&&key===jpprKey;if(!key)return;
 $("jpprProfileStatus").textContent="讀取跨組別公開成績…";
 try{const v=await edge("jp_player_profile",{key,offset:jpprHistoryOffset});if(!ok())return;jpprHistoryTotal=v.total;jpprSetStar(v.favorite,v.total>0);$("jpprHistory").replaceChildren();const labels=[];
  for(const r of v.rows){const tr=elem("tr"),first=elem("td"),link=elem("a",jpprEventTitle(r));link.title=r.title||"";link.href="https://players.pokemon-card.com/event/detail/"+Number(r.event_id)+"/result";link.target="_blank";link.rel="noopener noreferrer";first.append(elem("div",r.event_date+"｜"+(r.event_type===1?"CL":"城市賽")),link);const deck=elem("td"),name=elem("div",jpprDeckName(r),"jppr-deck-name");deck.append(name);labels.push({row:r,node:name});if(r.deck_ready&&codeOK(r.deck_code))deck.append(prButton("查看牌組",()=>openBrowserDeck(r)));tr.append(first,elem("td",jpprDivs[r.division]||r.division),elem("td",String(r.rank)),elem("td",r.points==null?"未提供":String(r.points)),deck);$("jpprHistory").append(tr);}
  $("jpprProfileStatus").textContent="共 "+v.total+" 筆公開成績；不限原搜尋組別，無逐輪勝負資料。";$("jpprHistoryPage").textContent="第 "+(Math.floor(jpprHistoryOffset/100)+1)+"／"+Math.max(1,Math.ceil(v.total/100))+" 頁";$("jpprHistoryPrev").disabled=jpprHistoryOffset===0;$("jpprHistoryNext").disabled=jpprHistoryOffset+100>=v.total;void jpprLoadLabels(labels,ok);
 }catch(err){if(ok())$("jpprProfileStatus").textContent="讀取失敗："+err.message;}
}

let jpprReviewDraft=null;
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
 if(role!=="admin"||jpprRunning||busy||!jpprAuthorized())return;
 jpprClearReview();jpprRunning=true;jpprStopRequested=false;$("jpprImport").disabled=true;$("jpprStop").disabled=false;const epoch=sessionEpoch,valid=()=>!jpprStopRequested&&sessionEpoch===epoch&&role==="admin";
 try{await guarded(async()=>{
  let saved=0,skipped=0;
  try{
   const q=await edge("jp_player_queue"),pending=q.pending;if(!Array.isArray(pending)||pending.length>500||pending.some(id=>!Number.isSafeInteger(id)||id<=0))throw Error("缺漏清單異常");
   jpprRenderQueue(q);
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
   if(sessionEpoch===epoch){
    const after=await edge("jp_player_queue");jpprRenderQueue(after);
    if(after.review?.length)$("jpprReviewPanel").open=true;
    $("jpprImportStatus").textContent=(jpprStopRequested?"已暫停":"本批補齊結束")+"｜新增 "+saved+" 場、待處理差異 "+skipped+" 場。差異已保留於清單，不會阻擋其他賽事。";
   }
  }catch(err){if(sessionEpoch===epoch)$("jpprImportStatus").textContent="已停止，不自動重試："+err.message+"；已完成 "+saved+" 場，既有牌組不變。";}
 });}finally{jpprRunning=false;$("jpprImport").disabled=false;$("jpprStop").disabled=true;if(jpprActive()&&sessionEpoch===epoch)jpprSearch(false);}
}
async function jpprReviewOne(r){
 if(role!=="admin"||jpprRunning||busy||!jpprAuthorized())return;
 jpprClearReview();jpprRunning=true;$("jpprImport").disabled=true;const epoch=sessionEpoch,valid=()=>sessionEpoch===epoch&&role==="admin"&&jpprActive();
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
 });}finally{jpprRunning=false;$("jpprImport").disabled=false;if(valid())jpprSearch(false);}
}
async function jpprReviewApply(){
 const d=jpprReviewDraft;if(!d||d.epoch!==sessionEpoch||role!=="admin"||jpprRunning||busy||!jpprActive())return;
 if(!confirm("確認使用畫面上已核對的完整官方賽果更新本站成績？原先儲存的完整牌組不會刪除。"))return;
 jpprRunning=true;$("jpprImport").disabled=true;$("jpprReviewApply").disabled=true;
 try{await guarded(async()=>{
  try{
   const v=await edge("jp_player_save",{...d.payload,confirm:d.signature});
   if(d.epoch!==sessionEpoch||!jpprActive())return;
   if(v.review||v.saved!==d.payload.source_count)throw Error("確認未完成");
   jpprClearReview();$("jpprImportStatus").textContent="已更新官方成績並補齊履歷。"+(v.missing_decks?"新增公開牌組尚未收錄，可由原賽事更新功能補齊。":"既有完整牌組已沿用。");
   jpprRenderQueue(await edge("jp_player_queue"));
  }catch(err){if(d.epoch===sessionEpoch){jpprClearReview();$("jpprImportStatus").textContent="更新失敗，請重新核對差異："+err.message;}}
 });}finally{jpprRunning=false;$("jpprImport").disabled=false;if(jpprActive()&&d.epoch===sessionEpoch)jpprSearch(false);}
}
$("jpprAll").onclick=()=>{jpprFavoriteOnly=false;jpprSearch();};$("jpprFav").onclick=()=>{jpprFavoriteOnly=true;jpprSearch();};
$("jpprStar").onclick=()=>{if(jpprKey)jpprFavoriteWrite(jpprKey,!jpprProfileFavorite,$("jpprStar"));};
$("jpprReviewApply").onclick=jpprReviewApply;$("jpprReviewCancel").onclick=jpprClearReview;
$("prMarketIntl").onclick=()=>jpprSwitch("intl");$("prMarketJp").onclick=()=>jpprSwitch("jp");$("jpprRefresh").onclick=()=>jpprSearch(false);$("jpprSearch").onclick=()=>jpprSearch();$("jpprQuery").onkeydown=e=>{if(e.key==="Enter")jpprSearch();};$("jpprDivision").onchange=$("jpprType").onchange=()=>jpprSearch();$("jpprPrev").onclick=()=>{jpprOffset=Math.max(0,jpprOffset-50);jpprSearch(false);};$("jpprNext").onclick=()=>{if(jpprOffset+50<jpprTotal){jpprOffset+=50;jpprSearch(false);}};$("jpprClose").onclick=jpprBack;$("jpprHistoryPrev").onclick=()=>{jpprHistoryOffset=Math.max(0,jpprHistoryOffset-100);jpprLoadHistory();};$("jpprHistoryNext").onclick=()=>{if(jpprHistoryOffset+100<jpprHistoryTotal){jpprHistoryOffset+=100;jpprLoadHistory();}};$("jpprImport").onclick=jpprImport;$("jpprStop").onclick=()=>{jpprStopRequested=true;$("jpprStop").disabled=true;};
