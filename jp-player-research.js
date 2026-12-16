"use strict";
let jpprMarket="intl",jpprOffset=0,jpprTotal=0,jpprTicket=0,jpprProfileTicket=0,jpprKey=null,jpprHistoryOffset=0,jpprHistoryTotal=0,jpprRunning=false,jpprStopRequested=false;
const jpprDivs={"ジュニア":"孩童組","シニア":"少年組","オープン":"公開組","マスター":"大師組"};
const jpprActive=()=>activePage==="players"&&jpprMarket==="jp"&&canResearch();
function jpprClose(){jpprProfileTicket++;jpprKey=null;$("jpprProfile").hidden=true;$("jpprHistory").replaceChildren();$("jpprName").textContent="";}
function jpprReset(){jpprTicket++;jpprStopRequested=true;jpprOffset=0;jpprTotal=0;jpprClose();jpprMarket="intl";$("prIntlPanel").hidden=false;$("prJpPanel").hidden=true;$("prMarketIntl").classList.add("active");$("prMarketJp").classList.remove("active");$("prMarketIntl").setAttribute("aria-pressed","true");$("prMarketJp").setAttribute("aria-pressed","false");$("jpprRows").replaceChildren();$("jpprQuery").value="";$("jpprDivision").value="";$("jpprType").value="0";$("jpprStatus").textContent="";$("jpprImportStatus").textContent="";$("jpprQueueStatus").textContent="";}
function jpprSwitch(m){jpprMarket=m;jpprTicket++;prListToken++;jpprClose();$("prIntlPanel").hidden=m!=="intl";$("prJpPanel").hidden=m!=="jp";$("prMarketIntl").classList.toggle("active",m==="intl");$("prMarketJp").classList.toggle("active",m==="jp");$("prMarketIntl").setAttribute("aria-pressed",String(m==="intl"));$("prMarketJp").setAttribute("aria-pressed",String(m==="jp"));prSearch();}
async function jpprSearch(reset=true){
 if(!jpprActive())return;if(reset){jpprOffset=0;jpprClose();}const t=++jpprTicket,e=sessionEpoch,ok=()=>jpprActive()&&t===jpprTicket&&e===sessionEpoch;
 $("jpprStatus").textContent="查詢公開賽事履歷…";
 try{const v=await edge("jp_player_search",{query:$("jpprQuery").value,division:$("jpprDivision").value,event_type:Number($("jpprType").value),offset:jpprOffset});if(!ok())return;
  jpprTotal=v.total;$("jpprRows").replaceChildren();for(const r of v.rows){const tr=elem("tr"),td=elem("td");td.append(prButton(r.nickname,()=>jpprOpen(r.player_key,r.nickname),"intl-deck-link"));tr.append(td,elem("td",String(r.entries)),elem("td",String(r.latest||"—")));$("jpprRows").append(tr);}
  $("jpprStatus").textContent=v.total?"符合 "+v.total+" 個帳號（僅已收錄公開成績）":"尚無符合條件的已收錄履歷；不代表沒有參賽。";
  $("jpprPage").textContent="第 "+(Math.floor(jpprOffset/50)+1)+"／"+Math.max(1,Math.ceil(v.total/50))+" 頁";$("jpprPrev").disabled=jpprOffset===0;$("jpprNext").disabled=jpprOffset+50>=v.total;
 }catch(err){if(ok())$("jpprStatus").textContent="查詢失敗："+err.message;}
 if(role==="admin"&&ok()&&!jpprRunning){try{const q=await edge("jp_player_queue");if(ok()&&!jpprRunning)$("jpprQueueStatus").textContent="已收錄 "+q.indexed+"／"+q.total+" 場";}catch(err){if(ok())$("jpprQueueStatus").textContent="補齊狀態讀取失敗："+err.message;}}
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
async function jpprImport(){
 if(role!=="admin"||jpprRunning||busy)return;
 if(!confirm("僅在已確認官方資料使用規約允許本站收錄、整理及授權會員查閱公開賽果時，才可繼續；未確認請取消。只補賽果、不重抓牌組，遇官方拒絕存取立即停止。"))return;
 jpprRunning=true;jpprStopRequested=false;$("jpprImport").disabled=true;$("jpprStop").disabled=false;const epoch=sessionEpoch;
 try{await guarded(async()=>{
  let saved=0,skipped=0;
  try{
   const q=await edge("jp_player_queue"),pending=q.pending;if(!Array.isArray(pending)||pending.length>500||pending.some(id=>!Number.isSafeInteger(id)||id<=0))throw Error("缺漏清單異常");
   for(const id of pending){
    if(jpprStopRequested||sessionEpoch!==epoch||role!=="admin")break;
    await pause();if(jpprStopRequested||sessionEpoch!==epoch||role!=="admin")break;
    $("jpprImportStatus").textContent="核對賽事 "+id+"｜完成 "+saved+"、待人工確認 "+skipped+"／"+pending.length;
    const v=await api("event_result_detail_search",{event_holding_id:String(id),offset:"0",per_page:"64"});
    if(jpprStopRequested||sessionEpoch!==epoch||role!=="admin")break;
    if(!Number.isInteger(v.count)||v.count<1||v.count>64||!Array.isArray(v.results)||v.results.length!==v.count){skipped++;continue;}
    const rows=v.results.map(x=>({player_id:x.player_id,name:x.name,rank:x.rank,point:x.point??null,deck_id:x.deck_id||null}));
    if(rows.some(x=>typeof x.player_id!=="string"||!/^[0-9]{10}$/.test(x.player_id)||typeof x.name!=="string"||!x.name.trim()||x.name.length>120)||new Set(rows.map(x=>x.player_id)).size!==rows.length){skipped++;continue;}
    await edge("jp_player_save",{event_id:id,source_count:v.count,results:rows,authorized_source:true});saved++;
   }
   if(sessionEpoch===epoch)$("jpprImportStatus").textContent=(jpprStopRequested?"已暫停":"本批補齊結束")+"｜新增 "+saved+" 場、待確認 "+skipped+" 場；再次補齊僅查未收錄賽事。";
  }catch(err){if(sessionEpoch===epoch)$("jpprImportStatus").textContent="已停止，不自動重試："+err.message+"；已完成 "+saved+" 場，既有牌組不變。";}
 });}finally{jpprRunning=false;$("jpprImport").disabled=false;$("jpprStop").disabled=true;if(jpprActive()&&sessionEpoch===epoch)jpprSearch(false);}
}
$("prMarketIntl").onclick=()=>jpprSwitch("intl");$("prMarketJp").onclick=()=>jpprSwitch("jp");$("jpprRefresh").onclick=()=>jpprSearch(false);$("jpprSearch").onclick=()=>jpprSearch();$("jpprQuery").onkeydown=e=>{if(e.key==="Enter")jpprSearch();};$("jpprDivision").onchange=$("jpprType").onchange=()=>jpprSearch();$("jpprPrev").onclick=()=>{jpprOffset=Math.max(0,jpprOffset-50);jpprSearch(false);};$("jpprNext").onclick=()=>{if(jpprOffset+50<jpprTotal){jpprOffset+=50;jpprSearch(false);}};$("jpprClose").onclick=jpprClose;$("jpprHistoryPrev").onclick=()=>{jpprHistoryOffset=Math.max(0,jpprHistoryOffset-100);jpprLoadHistory();};$("jpprHistoryNext").onclick=()=>{if(jpprHistoryOffset+100<jpprHistoryTotal){jpprHistoryOffset+=100;jpprLoadHistory();}};$("jpprImport").onclick=jpprImport;$("jpprStop").onclick=()=>{jpprStopRequested=true;$("jpprStop").disabled=true;};
