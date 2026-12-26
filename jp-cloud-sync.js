"use strict";
(()=>{
 const el=id=>document.getElementById(id),endpoint=BASE+"/functions/v1/jp-cloud-admin";
 const day=n=>new Date(Date.now()+8*3600000+n*86400000).toISOString().slice(0,10);
 const active=new Set(["list","compare","detail","submit","monitor","alarm_test"]);
 const names={list:"讀取官方清單",compare:"比對資料庫",detail:"收集新賽果",submit:"即時匯入",monitor:"確認完整卡表",alarm_test:"雲端排程自測",done:"完成",stopped:"停止"};
 let timer=null,busyCloud=false,generation=0,loaded=false,latest=null,lineLoaded=false,quotaBusy=false,quotaAt=0;
 const allowed=()=>role==="admin"&&!!credential?.Authorization&&activePage==="sync"&&!el("app").hidden;
 const rangeHelp="手動最多查詢 31 天，每 7 天自動分段；同日期檢查完成後 1 小時內更新可沿用清單。";
 function actionHint(v=rangeHelp,error=false){text("jpCloudActionHint",v);el("jpCloudActionHint").style.color=error?"#b42318":"";}
 function validManualRange(from,to,today){
  const valid=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+"T00:00:00Z").toISOString().slice(0,10)===d;
  return valid(from)&&valid(to)&&from<=to&&to<=today&&Date.parse(to)-Date.parse(from)<=30*86400000;
 }
 function range(days){el("jpCloudFrom").value=day(1-days);el("jpCloudTo").value=day(0);actionHint();}
 function matchingJob(j){return !!j&&j.from===el("jpCloudFrom").value&&j.to===el("jpCloudTo").value;}
 function showActionProgress(j){
  if(!matchingJob(j)||el("jpCloudActionHint").style.color==="rgb(180, 35, 24)"||el("jpCloudActionHint").style.color==="#b42318")return;
  if(j.phase==="list"&&j.scan_from&&j.scan_to)actionHint("正在分段掃描："+j.scan_from+" ～ "+j.scan_to+"｜已取得 "+j.discovered+" 場");
  else if(j.mode==="preview"&&j.phase==="done")actionHint("檢查完成：待補 "+j.new_events+" 場｜同日期 1 小時內可直接按「立即更新賽事」，不重掃官網清單。");
  else if(j.phase==="stopped")actionHint(j.reason||"更新停止",true);
  else if(j.reused_preview)actionHint("已沿用檢查清單；"+(j.phase==="compare"?"正在重新比對資料庫":j.phase==="done"?"更新完成":"只處理仍缺少的賽事，不重掃官網清單")+"。");
  else if(j.mode==="live"&&j.phase==="done")actionHint("更新完成｜新增 "+j.imported+" 場");
 }
 const scheduleTypes={daily:"每日",weekday:"星期一～五",weekend:"星期六、日",holiday:"日本國定假日",weekend_holiday:"六、日及日本國定假日"};
 function timeRow(time,days,type="daily"){
  const row=document.createElement("div");row.className="row";row.style.margin="8px 0";
  const t=document.createElement("input");t.type="time";t.value=time;t.className="jp-cloud-time";t.setAttribute("aria-label","更新時間（台灣時間）");
  const n=document.createElement("input");n.type="number";n.min="1";n.max="7";n.value=days;n.style.width="82px";n.className="jp-cloud-days";n.setAttribute("aria-label","查詢天數");
  const sel=document.createElement("select");sel.className="jp-cloud-day-type";sel.setAttribute("aria-label","執行日期");sel.style.maxWidth="100%";
  for(const [value,label] of Object.entries(scheduleTypes)){const o=document.createElement("option");o.value=value;o.textContent=label;sel.append(o);}sel.value=Object.hasOwn(scheduleTypes,type)?type:"daily";
  const x=document.createElement("button");x.type="button";x.textContent="刪除";x.onclick=()=>{if(el("jpCloudTimes").children.length>1)row.remove();};
  row.append(t,document.createTextNode(" 查詢 "),n,document.createTextNode(" 天 "),x,sel);el("jpCloudTimes").append(row);
 }
 function defaults(){range(2);el("jpCloudTimes").replaceChildren();timeRow("06:00",7);timeRow("15:00",1,"weekend_holiday");timeRow("20:00",2);el("jpCloudAuto").checked=false;}
 function text(id,v){el(id).textContent=String(v);}
 const time=v=>v&&Number.isFinite(new Date(v).getTime())?new Date(v).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",hour12:false}):"—";
 const source=j=>j?.mode==="preview"?"唯讀檢查":j?.mode==="test"?"排程自測":j?.origin==="schedule"?"自動排程":"手動更新";
 const outcome=j=>j?.phase==="stopped"?"異常／停止":j?.phase==="done"?(j.mode==="preview"?"檢查完成":j.mode==="test"?"自測完成":j.new_events===0?"無新賽事":"更新完成"):"更新中";
 function colorFor(j){return j?.phase==="stopped"?"#b42318":j?.phase==="done"?"#16803d":"#1474d4";}
 const lineLabel=x=>!x?"—":x.state==="accepted"?"LINE 已受理":x.state==="failed"?"失敗（HTTP "+x.http_status+"）":x.state==="uncertain"?"傳送結果不明":x.state==="pending"?"傳送中／未確認":"—";
 function drawLine(d,force){const l=d.line;if(!l)return;text("jpCloudLineState",!l.configured?"尚未設定 LINE 憑證":l.enabled?"通知已啟用":l.test_passed?"測試通過，通知未啟用":"已設定憑證，請先測試通知");if(force||!lineLoaded){el("jpCloudLineEnabled").checked=l.enabled;lineLoaded=true;}text("jpCloudLineLast","測試："+lineLabel(l.test)+(l.test?.at?"｜"+time(l.test.at):"")+"；最近正式通知："+lineLabel(l.last)+(l.last?.at?"｜"+time(l.last.at):""));}
 function historyEventGroups(x){
  const events=x?.imported_events;
  if(!Array.isArray(events)||events.length!==x.imported||!events.every(e=>Number.isSafeInteger(e.event_id)&&e.event_id>0&&typeof e.event_date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(e.event_date))||new Set(events.map(e=>e.event_id)).size!==events.length)return null;
  const groups=new Map();for(const e of events){if(!groups.has(e.event_date))groups.set(e.event_date,[]);groups.get(e.event_date).push(e);}
  return [...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
 }
 function drawHistoryEvents(history){
  const root=el("jpCloudHistoryEvents"),expanded=new Set([...root.querySelectorAll("details[data-job-id][open]")].map(d=>d.dataset.jobId));
  const eligible=history.filter(x=>x.mode==="live"&&Number.isInteger(x.imported)&&x.imported>0);
  const stamp=JSON.stringify(eligible.map(x=>[x.id,x.updated,x.origin,x.imported,x.imported_events]));
  if(root.dataset.stamp===stamp)return;root.dataset.stamp=stamp;root.replaceChildren();
  if(!eligible.length)return;
  const heading=document.createElement("h3");heading.textContent="新增賽事明細";root.append(heading);
  const line=(tag,value,cls)=>{const n=document.createElement(tag);if(cls)n.className=cls;n.textContent=value;return n;};
  for(const x of eligible){
   const details=document.createElement("details");details.dataset.jobId=String(x.id);details.open=expanded.has(String(x.id));details.style.margin="10px 0";
   const groups=historyEventGroups(x),dates=groups?groups.map(([d,es])=>d.slice(5).replace("-","/")+"（"+es.length+" 場）").join("、"):"舊紀錄未保存明細";
   details.append(line("summary",time(x.updated)+"｜"+source(x)+"｜新增 "+x.imported+" 場"));
   details.append(line("p",dates,"muted"));
   if(groups===null){details.append(line("p","此批次沒有保存逐場入庫紀錄，無法確認明細。","muted"));}
   else for(const [date,events] of groups){
    const section=document.createElement("div");section.style.margin="12px 0";
    section.append(line("strong",date+"（"+events.length+" 場）"));
    for(const e of events){
     const item=document.createElement("div");item.style.padding="8px 0";item.style.borderBottom="1px solid var(--line,#dce2ea)";
     item.append(line("div",[e.prefecture,e.division].filter(Boolean).join("｜")||"城市賽"));
     item.append(line("div",e.shop_name||e.title||("賽事 "+e.event_id)));
     const metrics=[];if(Number.isInteger(e.results)&&e.results>=0)metrics.push("賽果 "+e.results+" 筆");
     if(Number.isInteger(e.deck_total)&&e.deck_total>=0){metrics.push(Number.isInteger(e.deck_complete)&&e.deck_complete>=0&&e.deck_complete<=e.deck_total?"完整卡表 "+e.deck_complete+" / "+e.deck_total+" 副":"牌組代碼 "+e.deck_total+" 副");}
     if(metrics.length)item.append(line("div",metrics.join("｜"),"muted"));
     else item.append(line("div","舊批次未保存逐場統計","muted"));
     const link=document.createElement("a");link.href="https://players.pokemon-card.com/event/detail/"+e.event_id+"/result";link.target="_blank";link.rel="noopener noreferrer";link.textContent="查看官方賽事";item.append(link);section.append(item);
    }
    details.append(section);
   }
   root.append(details);
  }
 }
 function drawHistory(history){drawHistoryEvents(history);const rows=el("jpCloudHistoryRows");rows.replaceChildren();text("jpCloudHistoryCount",history.length+" 筆");if(!history.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=9;td.textContent="目前無已保存的更新紀錄";tr.append(td);rows.append(tr);return;}for(const x of history){const tr=document.createElement("tr");const vals=[time(x.updated),source(x),x.from+" ～ "+x.to,outcome(x),x.mode==="preview"?"不寫入":x.imported+" / "+x.submitted,x.mode==="preview"?"—":x.deck_complete+" / "+x.deck_total,(x.measured_ms/1000).toFixed(3)+" 秒",lineLabel(x.line_notice),x.reason||"—"];vals.forEach((v,i)=>{const td=document.createElement("td");td.textContent=v;if(i===3){td.style.color=colorFor(x);td.style.fontWeight="600";}tr.append(td);});rows.append(tr);}}
 function draw(d,force){
  latest=d;const j=d.batch,c=d.schedule;showActionProgress(j);const running=!!j&&active.has(j.phase);const last=d.last_update||(j?.mode==="live"&&!running?j:null);
  text("jpCloudState",running?(j.mode==="preview"?"檢查中":j.mode==="test"?"自測中":"更新中"):j?.phase==="stopped"?"異常／停止":j?.phase==="done"?"閒置（"+outcome(j)+"）":"閒置");
  el("jpCloudState").style.color=j?colorFor(j):"";
  text("jpCloudLast",last?time(last.updated):"—");
  text("jpCloudSource",last?source(last)+"／"+outcome(last):"—");
  text("jpCloudNextTime",c?.enabled&&c.next_at?time(c.next_at.at):"未啟用");
  text("jpCloudProgressTitle",running?"本次執行進度":"上次執行結果（非執行中）");
  el("jpCloudPanel").style.setProperty("--jp-progress-color",colorFor(j));
  drawHistory(Array.isArray(d.history)?d.history:[]);drawLine(d,force);
  text("jpCloudJson",JSON.stringify(d,null,2));
  text("jpCloudStatus",j?(running?"進行中":"上次紀錄")+"｜"+(names[j.phase]||j.phase)+"｜"+(j.mode==="preview"?"唯讀檢查":j.mode==="test"?"排程自測":"正式更新")+"｜"+j.from+" ～ "+j.to+"｜"+source(j)+"｜"+time(j.updated)+(j.reason?"｜"+j.reason:""):"尚無批次工作");
  text("jpCloudList",j?j.discovered+" / "+(j.list_total??"未知"):"—");
  text("jpCloudExisting",j?j.existing+" / "+j.pending:"—");
  text("jpCloudCollected",j?j.collected+" / "+j.new_events:"—");
  text("jpCloudImported",j?j.imported+" / "+j.submitted:"—");
  text("jpCloudDecks",j?j.deck_complete+" / "+j.deck_total:"—");
  text("jpCloudMs",j?(j.measured_ms/1000).toFixed(3)+" 秒":"—");
  el("jpCloudProgress").value=j?.new_events?100*j.collected/j.new_events:j?.phase==="done"&&j.mode==="live"?100:0;
  el("jpCloudDeckProgress").value=j?.deck_total?100*j.deck_complete/j.deck_total:j?.phase==="done"&&j.mode==="live"?100:0;
  renderSafetyQuota("jpCloud",d,{used:d.rolling_browser_ms,requests:d.rolling_live_requests,limit:d.budget_ms||540000,cap:d.request_cap||500});
  const holiday=d.holidays;
  if(holiday){const years=Array.isArray(holiday.years)?holiday.years.join("、"):"—";text("jpCloudHolidayStatus","日本國定假日："+years+" 年｜"+(holiday.source==="official_csv"?"官方清單":"官方預載清單")+(holiday.checked_at?"｜上次同步："+time(holiday.checked_at):"｜尚未實際同步")+(holiday.error?"｜同步失敗，沿用有效清單":"")+(holiday.next_check_at?"｜下次檢查："+time(holiday.next_check_at):"｜每七天檢查"));}
  else text("jpCloudHolidayStatus","日本國定假日：Worker 尚未提供假日清單");
  if(c){if(force||!loaded){el("jpCloudAuto").checked=c.enabled;el("jpCloudTimes").replaceChildren();c.times.forEach(x=>timeRow(x.time,x.days,x.type));loaded=true;}
   text("jpCloudEnabled",c.enabled?"自動更新已啟用":"自動更新已停用");
   text("jpCloudNext","下次更新："+(c.next_at?new Date(c.next_at.at).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",hour12:false}):"未設定")+"｜排程自測："+(d.alarm_test_passed?"通過":"未完成")+"｜清單比對："+(d.preview_passed?"通過":"未完成"));
  }
 }
 function controls(){const running=!!latest?.batch&&active.has(latest.batch.phase);
  for(const id of ["jpCloudPreview","jpCloudRun","jpCloudAlarm"])el(id).disabled=busyCloud||running||!loaded;
  for(const id of ["jpCloudSave","jpCloudStop","jpCloudAdd"])el(id).disabled=busyCloud||!loaded;
  el("jpCloudReload").disabled=busyCloud;
  el("jpCloudLineEnabled").disabled=busyCloud||!latest?.line?.test_passed;
  el("jpCloudLineTest").disabled=busyCloud||!latest?.line?.configured||running;
  el("jpCloudLineSave").disabled=busyCloud||!latest?.line?.configured||(!latest?.line?.test_passed&& !latest?.line?.enabled);
 }
 async function loadQuota(force=false){
  if(!allowed()||quotaBusy||(!force&&Date.now()-quotaAt<30000))return;
  const gen=generation,epoch=sessionEpoch;quotaBusy=true;quotaAt=Date.now();
  const current=()=>gen===generation&&epoch===sessionEpoch&&allowed();
  const failure=reason=>({status:"unavailable",reason,checked_at:new Date().toISOString(),next_reset_at:new Date(Math.floor(Date.now()/86400000)*86400000+86400000).toISOString()});
  try{
   const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json",Authorization:credential.Authorization},body:JSON.stringify({action:"status",quota_only:true}),signal:AbortSignal.timeout(50000),cache:"no-store"});
   const d=await r.json();if(!current())return;
   const q=r.ok&&d?.official_quota&&typeof d.official_quota.status==="string"?d.official_quota:failure(r.status===401||r.status===403?"quota_route_auth":r.ok?"missing_status_field":"quota_proxy_http_"+r.status);
   renderOfficialQuota("jpCloud",q);
   if(latest){latest.official_quota=q;text("jpCloudJson",JSON.stringify(latest,null,2));}
  }catch(e){if(current())renderOfficialQuota("jpCloud",failure(e?.name==="TimeoutError"||e?.name==="AbortError"?"quota_route_timeout":"quota_route_network"));}
  finally{if(gen===generation)quotaBusy=false;}
 }
 function arm(){clearTimeout(timer);if(allowed())timer=setTimeout(()=>request("status",{},false,true),latest?.batch&&active.has(latest.batch.phase)?10000:30000);}
 async function request(action,body={},force=false,quiet=false){
  if(!allowed())return;if(busyCloud){if(quiet)arm();return;}
  const gen=generation,epoch=sessionEpoch;busyCloud=true;controls();if(!quiet)text("jpCloudStatus","處理中…");
  try{await refreshCredential();if(gen!==generation||epoch!==sessionEpoch||!allowed())return;
   const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json",Authorization:credential.Authorization},body:JSON.stringify({action,...body}),signal:AbortSignal.timeout(55000),cache:"no-store"});
   const d=await r.json();if(gen!==generation||epoch!==sessionEpoch||!allowed())return;
   if(!r.ok||d.error){if(!(quiet&&r.status===409)){text("jpCloudStatus",d.error||"HTTP "+r.status);if(action==="start")actionHint(d.error||"HTTP "+r.status,true);}if([401,403].includes(r.status)){latest=null;loaded=false;clearTimeout(timer);return;}return;}
   draw(d,force);
   if(action==="status")void loadQuota(force);
  }catch{if(gen===generation&&epoch===sessionEpoch&&allowed()&&!quiet){const msg="雲端管理連線異常；可重新查詢，已啟動的雲端工作不受頁面影響。";text("jpCloudStatus",msg);if(action==="start")actionHint(msg,true);}}
  finally{if(gen===generation){busyCloud=false;controls();if(allowed())arm();}}
 }
 function start(mode){
  const from=el("jpCloudFrom").value,to=el("jpCloudTo").value;
  if(!validManualRange(from,to,day(0))){const msg="請選擇最多 31 天且不含未來的日期";actionHint(msg,true);text("jpCloudStatus",msg);return;}
  if(mode==="live"&&!confirm("正式收集並匯入尚未收錄的城市賽？同日期 1 小時內的完整檢查清單會自動沿用。"))return;
  actionHint(mode==="preview"?"正在啟動分段檢查…":"正在啟動更新；如有有效檢查清單將直接沿用…");
  request("start",{mode,from,to,confirm:mode==="live"});
 }
 window.jpCloudLoad=force=>request("status",{},!!force);
 window.jpCloudOnPage=page=>{clearTimeout(timer);if(page==="sync"&&allowed()){if(!loaded)request("status",{},true);else request("status",{},false,true);}};
 window.jpCloudReset=()=>{generation++;clearTimeout(timer);quotaBusy=false;quotaAt=0;busyCloud=false;loaded=false;latest=null;lineLoaded=false;el("jpCloudLineEnabled").checked=false;text("jpCloudLineState","尚未讀取");text("jpCloudLineLast","");defaults();for(const id of ["jpCloudList","jpCloudExisting","jpCloudCollected","jpCloudImported","jpCloudDecks","jpCloudMs"])text(id,"—");text("jpCloudJson","尚未查詢");text("jpCloudStatus","尚未查詢");text("jpCloudEnabled","尚未讀取");text("jpCloudNext","時間以台灣時間為準");text("jpCloudHolidayStatus","日本國定假日：尚未讀取");text("jpCloudUsage","尚未讀取");renderOfficialQuota("jpCloud",null);el("jpCloudUsageBar").max=540000;el("jpCloudUsageBar").value=0;text("jpCloudState","尚未查詢");el("jpCloudState").style.color="";text("jpCloudLast","—");text("jpCloudSource","—");text("jpCloudNextTime","—");text("jpCloudProgressTitle","上次執行結果");el("jpCloudPanel").style.removeProperty("--jp-progress-color");el("jpCloudHistory").open=false;drawHistory([]);el("jpCloudProgress").value=0;el("jpCloudDeckProgress").value=0;controls();};
 el("jpCloudFrom").onchange=()=>actionHint();el("jpCloudTo").onchange=()=>actionHint();
 el("jpCloudTwo").onclick=()=>range(2);el("jpCloudSeven").onclick=()=>range(7);
 el("jpCloudPreview").onclick=()=>start("preview");el("jpCloudRun").onclick=()=>start("live");
 el("jpCloudReload").onclick=()=>window.jpCloudLoad(true);el("jpCloudAlarm").onclick=()=>request("alarm-test");
 el("jpCloudStop").onclick=()=>{if(confirm("停止批次與自動排程？已提交資料仍會由 Supabase 處理。"))request("stop",{},true);};
 el("jpCloudAdd").onclick=()=>{if(el("jpCloudTimes").children.length<6)timeRow("12:00",2);};
 el("jpCloudSave").onclick=()=>{const times=[...el("jpCloudTimes").children].map(row=>({time:row.querySelector(".jp-cloud-time").value,days:Number(row.querySelector(".jp-cloud-days").value),type:row.querySelector(".jp-cloud-day-type").value}));if(times.some(x=>!x.time||!Number.isInteger(x.days)||x.days<1||x.days>7||!Object.hasOwn(scheduleTypes,x.type))||new Set(times.map(x=>x.time)).size!==times.length){text("jpCloudStatus","請設定有效且不重複的時間及 1～7 天");return;}const enabled=el("jpCloudAuto").checked;if(enabled&&!confirm("啟用正式自動更新（依各筆執行日期）？"))return;request("config",{enabled,times},true);};
 el("jpCloudLineTest").onclick=()=>{if(confirm("發送一則 LINE 測試通知？"))request("line-test",{},true);};
 el("jpCloudLineSave").onclick=()=>request("line-config",{enabled:el("jpCloudLineEnabled").checked},true);
 defaults();controls();
})();