"use strict";
let autoState=null,autoTicket=0,autoFlight=false,autoTimer=null;
const autoFormat=v=>{const t=typeof v==="number"?v:Date.parse(v);return Number.isFinite(t)&&t>0?new Date(t).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",hour12:false}):"—";};
function autoName(x){
 const name=String(x?.name||x?.city||"");let label=name;
 for(const [city,zh] of Object.entries(INT_CITIES).sort((a,b)=>b[0].length-a[0].length))label=label.replace(city,zh);
 return label.replace(/^Regional (.+)$/,"$1 區域賽").replace(/^Special Event (.+)$/,"$1 特別賽").replace(/^EUIC (.+)$/,"歐洲國際賽 $1").replace(/^NAIC (.+)$/,"北美國際賽 $1");
}
function autoRender(s){
 autoState=s;const rt=s.runtime||{},now=Date.now(),calendar=Array.isArray(rt.calendar)?rt.calendar:[],groups=Object.values(rt.groups||{}),events=rt.events||{},future=calendar.filter(x=>Number(x.start)>now).sort((a,b)=>a.start-b.start),next=future[0];
 $("intlAutoEnabled").textContent=s.enabled?"啟用中":"已暫停";$("intlAutoEnabled").dataset.enabled=String(s.enabled);
 $("intlAutoToggle").textContent=s.enabled?"暫停自動更新":"啟用自動更新";
 if(next){
  $("intlAutoNextName").textContent=autoName(next);$("intlAutoNextDate").textContent=next.date+"｜"+(INT_COUNTRIES[next.country]||next.country);
  $("intlAutoNextState").textContent=(s.enabled?"等待開賽":"自動更新已暫停")+"｜預定首次查詢："+autoFormat(next.start)+"（台灣時間；"+(next.exact?"Labs 提供開始時間":next.zone?"當地早上 8 點估算":"UTC 日期備援") +"）";
 }else{$("intlAutoNextName").textContent="目前沒有已確認的未來賽程";$("intlAutoNextDate").textContent="";$("intlAutoNextState").textContent="每週確認賽程，或手動更新。";}
 $("intlAutoNextRun").textContent=s.enabled||s.calendar_requested||s.run_requested?autoFormat(s.next_run_at):"已暫停";
 $("intlAutoCalendarAt").textContent=autoFormat(rt.calendarAt);$("intlAutoLastRun").textContent=autoFormat(rt.lastRun);
 const working=Date.parse(s.dispatched_at||"")>Number(rt.lastRun||0)&&now-Date.parse(s.dispatched_at||"")<180000;
 $("intlAutoStatus").textContent=(working?"雲端正在執行／等待回應":s.calendar_requested||s.run_requested?"已排入雲端更新":rt.lastStatus||"尚未執行")+(rt.lastError?"｜"+rt.lastError:"");
 const gRoot=$("intlAutoGroups");gRoot.replaceChildren();for(const g of groups.sort((a,b)=>b.id-a.id||a.division.localeCompare(b.division))){
  const e=events[g.id],status=g.done?"收錄完整":g.error?"待補查："+g.error:e?.completed?"賽後補抓":"賽事進行中";
  intRow(gRoot,[autoName(e),INT_DIVISIONS[g.division]||g.division,status,g.division==="MA"?"按需讀取":g.lastMeta?String(g.pending?.length??0):"尚未確認",g.done?"已完成":autoFormat(Math.min(Number(g.nextMeta)||Infinity,g.pending?.length?Number(g.nextDeck)||Infinity:Infinity))]);
 }
 if(!groups.length)intRow(gRoot,["目前無進行中或賽後補抓的賽事","—","—","—","—"]);
 const cRoot=$("intlAutoSchedule");cRoot.replaceChildren();for(const x of future)intRow(cRoot,[autoName(x),x.date,autoFormat(x.start),x.exact?"Labs 開始時間":x.zone?"當地 08:00（估算）":"UTC 日期備援"]);
 if(!future.length)intRow(cRoot,["尚無已確認的未來賽程","—","—","—"]);
 const lRoot=$("intlAutoLogs");lRoot.replaceChildren();for(const x of (rt.logs||[]).slice(0,50))intRow(lRoot,[autoFormat(x.at),String(x.message||"")]);
 if(!rt.logs?.length)intRow(lRoot,["—","尚無更新紀錄"]);
}
function autoButtons(b){for(const id of ["intlAutoCalendar","intlAutoRun","intlAutoReload","intlAutoToggle"])$(id).disabled=b||(id==="intlAutoToggle"&&!autoState);}
async function autoLoad(op=""){
 if(role!=="admin"||activePage!=="sync"||autoFlight)return;
 const token=++autoTicket,epoch=sessionEpoch,ok=()=>token===autoTicket&&epoch===sessionEpoch&&role==="admin"&&activePage==="sync";autoFlight=true;autoButtons(true);
 try{const v=op?await intCall("auto_control",{op}):await intCall("auto_status");if(ok()){autoRender(v.data);if(op==="calendar"||op==="run")$("intlAutoStatus").textContent="已排入雲端更新；請查看後續執行紀錄。";}}
 catch(e){if(ok())$("intlAutoStatus").textContent="自動更新狀態讀取／操作失敗："+e.message;}
 finally{if(token===autoTicket){autoFlight=false;autoButtons(false);}}
}
function autoOnPage(page){if(autoTimer){clearInterval(autoTimer);autoTimer=null;}if(page!=="sync"||role!=="admin")return;autoLoad();autoTimer=setInterval(()=>{if(document.visibilityState==="visible")autoLoad();},30000);}
function autoReset(){autoTicket++;autoFlight=false;autoState=null;if(autoTimer)clearInterval(autoTimer);autoTimer=null;$("intlAutoEnabled").textContent="尚未讀取";delete $("intlAutoEnabled").dataset.enabled;$("intlAutoNextName").textContent="尚未讀取";$("intlAutoNextDate").textContent="";$("intlAutoNextState").textContent="";for(const id of ["intlAutoGroups","intlAutoSchedule","intlAutoLogs"])$(id).replaceChildren();for(const id of ["intlAutoNextRun","intlAutoCalendarAt","intlAutoLastRun"])$(id).textContent="—";$("intlAutoStatus").textContent="";autoButtons(false);}
$("intlAutoCalendar").onclick=()=>autoLoad("calendar");$("intlAutoRun").onclick=()=>autoLoad("run");$("intlAutoReload").onclick=()=>autoLoad();
$("intlAutoToggle").onclick=()=>{if(autoState)autoLoad(autoState.enabled?"disable":"enable");};
