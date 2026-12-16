"use strict";
let jpprMarket="intl",jpprOffset=0,jpprTotal=0,jpprTicket=0,jpprProfileTicket=0,jpprKey=null,jpprHistoryOffset=0,jpprHistoryTotal=0,jpprRunning=false,jpprStopRequested=false;
const jpprDivs={"ジュニア":"孩童組","シニア":"少年組","オープン":"公開組","マスター":"大師組"};
const jpprActive=()=>activePage==="players"&&jpprMarket==="jp"&&canResearch();
function jpprClose(){jpprProfileTicket++;jpprKey=null;$("jpprProfile").hidden=true;$("jpprHistory").replaceChildren();$("jpprName").textContent="";}
function jpprReset(){$("jpprMaintenance").open=false;jpprClearReview();$("jpprReviewRows").replaceChildren();$("jpprReviewPanel").hidden=true;jpprTicket++;jpprStopRequested=true;jpprOffset=0;jpprTotal=0;jpprClose();jpprMarket="intl";$("prIntlPanel").hidden=false;$("prJpPanel").hidden=true;$("prMarketIntl").classList.add("active");$("prMarketJp").classList.remove("active");$("prMarketIntl").setAttribute("aria-pressed","true");$("prMarketJp").setAttribute("aria-pressed","false");$("jpprRows").replaceChildren();$("jpprQuery").value="";$("jpprDivision").value="";$("jpprType").value="0";$("jpprStatus").textContent="";$("jpprImportStatus").textContent="";$("jpprQueueStatus").textContent="";}
function jpprSwitch(m){jpprMarket=m;jpprTicket++;prListToken++;jpprClose();$("prIntlPanel").hidden=m!=="intl";$("prJpPanel").hidden=m!=="jp";$("prMarketIntl").classList.toggle("active",m==="intl");$("prMarketJp").classList.toggle("active",m==="jp");$("prMarketIntl").setAttribute("aria-pressed",String(m==="intl"));$("prMarketJp").setAttribute("aria-pressed",String(m==="jp"));prSearch();}
async function jpprSearch(reset=true){
 if(!jpprActive())return;if(reset){jpprOffset=0;jpprClose();}const t=++jpprTicket,e=sessionEpoch,ok=()=>jpprActive()&&t===jpprTicket&&e===sessionEpoch;
 $("jpprStatus").textContent="查詢公開賽事履歷…";
 try{const v=await edge("jp_player_search",{query:$("jpprQuery").value,division:$("jpprDivision").value,event_type:Number($("jpprType").value),offset:jpprOffset});if(!ok())return;
  jpprTotal=v.total;$("jpprRows").replaceChildren();for(const r of v.rows){const tr=elem("tr"),td=elem("td");td.append(prButton(r.nickname,()=>jpprOpen(r.player_key,r.nickname),"intl-deck-link"));tr.append(td,elem("td",String(r.entries)),elem("td",String(r.latest||"—")));$("jpprRows").append(tr);}
  $("jpprStatus").textContent=v.total?"符合 "+v.total+" 個帳號（僅已收錄公開成績）":"尚無符合條件的已收錄履歷；不代表沒有參賽。";
  $("jpprPage").textContent="第 "+(Math.floor(jpprOffset/50)+1)+"／"+Math.max(1,Math.ceil(v.total/50))+" 頁";$("jpprPrev").disabled=jpprOffset===0;$("jpprNext").disabled=jpprOffset+50>=v.total;
 }catch(err){if(ok())$("jpprStatus").textContent="查詢失敗："+err.message;}
 if(role==="admin"&&ok()&&!jpprRunning){try{const q=await edge("jp_player_queue");if(ok()&&!jpprRunning)jpprRenderQueue(q);}catch(err){if(ok())$("jpprQueueStatus").textContent="補齊狀態讀取失敗："+err.message;}}
}
function jpprOpen(key,nickname){jpprKey=key;jpprHistoryOffset=0;$("jpprName").textContent=nickname;$("jpprProfile").hidden=false;jpprLoadHistory();}
async function jpprLoadHistory(){
 const key=jpprKey,t=++jpprProfileTicket,e=sessionEpoch,ok=()=>jpprActive()&&t===jpprProfileTicket&&e===sessionEpoch&&key===jpprKey;if(!key)return;
 $("jpprProfileStatus").textContent="讀取跨組別公開成績…";
 try{const v=await edge("jp_player_profile",{key,offset:jpprHistoryOffset});if(!ok())return;jpprHistoryTotal=v.total;$("jpprHistory").replaceChildren();
  for(const r of v.rows){const tr=elem("tr"),first=elem("td"),link=elem("a",r.title);link.href="https://players.pokemon-card.com/event/detail/"+Number(r.event_id)+"/result";link.target="_blank";link.rel="noopener noreferrer";first.append(elem("div",r.event_date+"｜"+(r.event_type===1?"CL":"城市賽")),link);const deck=elem("td");if(r.deck_ready&&codeOK(r.deck_code))deck.append(prButton("查看牌組",()=>openBrowserDeck(r)));else deck.textContent=r.deck_code?"牌組待補":"未公開";tr.append(first,elem("td",jpprDivs[r.division]||r.division),elem("td",String(r.rank)),elem("td",r.points==null?"未提供":String(r.points)),deck);$("jpprHistory").append(tr);}
  $("jpprProfileStatus").textContent="共 "+v.total+" 筆公開成績；不限原搜尋組別，無逐輪勝負資料。";$("jpprHistoryPage").textContent="第 "+(Math.floor(jpprHistoryOffset/100)+1)+"／"+Math.max(1,Math.ceil(v.total/100))+" 頁";$("jpprHistoryPrev").disabled=jpprHistoryOffset===0;$("jpprHistoryNext").disabled=jpprHistoryOffset+100>=v.total;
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
  const tr=elem("tr"),first=elem("td"),link=elem("a",r.title||String(r.event_id));link.href="https://players.pokemon-card.com/event/detail/"+Number(r.event_id)+"/result";link.target="_blank";link.rel="noopener noreferrer";first.append(elem("div",r.event_date||""),link);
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
   $("jpprReviewTitle").textContent=r.title||String(r.event_id);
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
$("jpprReviewApply").onclick=jpprReviewApply;$("jpprReviewCancel").onclick=jpprClearReview;
$("prMarketIntl").onclick=()=>jpprSwitch("intl");$("prMarketJp").onclick=()=>jpprSwitch("jp");$("jpprRefresh").onclick=()=>jpprSearch(false);$("jpprSearch").onclick=()=>jpprSearch();$("jpprQuery").onkeydown=e=>{if(e.key==="Enter")jpprSearch();};$("jpprDivision").onchange=$("jpprType").onchange=()=>jpprSearch();$("jpprPrev").onclick=()=>{jpprOffset=Math.max(0,jpprOffset-50);jpprSearch(false);};$("jpprNext").onclick=()=>{if(jpprOffset+50<jpprTotal){jpprOffset+=50;jpprSearch(false);}};$("jpprClose").onclick=jpprClose;$("jpprHistoryPrev").onclick=()=>{jpprHistoryOffset=Math.max(0,jpprHistoryOffset-100);jpprLoadHistory();};$("jpprHistoryNext").onclick=()=>{if(jpprHistoryOffset+100<jpprHistoryTotal){jpprHistoryOffset+=100;jpprLoadHistory();}};$("jpprImport").onclick=jpprImport;$("jpprStop").onclick=()=>{jpprStopRequested=true;$("jpprStop").disabled=true;};
