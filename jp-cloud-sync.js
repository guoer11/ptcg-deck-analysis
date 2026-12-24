"use strict";
(()=>{
 const el=id=>document.getElementById(id),endpoint=BASE+"/functions/v1/jp-cloud-admin",quotaEndpoint="https://jp-cloud-collector-preview.guoer1139.workers.dev/site-quota";
 const day=n=>new Date(Date.now()+8*3600000+n*86400000).toISOString().slice(0,10);
 const active=new Set(["list","compare","detail","submit","monitor","alarm_test"]);
 const names={list:"讀取官方清單",compare:"比對資料庫",detail:"收集新賽果",submit:"即時匯入",monitor:"確認完整卡表",alarm_test:"雲端排程自測",done:"完成",stopped:"停止"};
 let timer=null,busyCloud=false,generation=0,loaded=false,latest=null,lineLoaded=false,quotaBusy=false,quotaAt=0;
 const allowed=()=>role==="admin"&&!!credential?.Authorization&&activePage==="sync"&&!el("app").hidden;
 function range(days){el("jpCloudFrom").value=day(1-days);el("jpCloudTo").value=day(0);}
 function timeRow(time,days){
  const row=document.createElement("div");row.className="row";row.style.margin="8px 0";
  const t=document.createElement("input");t.type="time";t.value=time;t.className="jp-cloud-time";t.setAttribute("aria-label","更新時間（台灣時間）");
  const n=document.createElement("input");n.type="number";n.min="1";n.max="7";n.value=days;n.style.width="82px";n.className="jp-cloud-days";n.setAttribute("aria-label","查詢天數");
  const x=document.createElement("button");x.type="button";x.textContent="刪除";x.onclick=()=>{if(el("jpCloudTimes").children.length>1)row.remove();};
  row.append(t,document.createTextNode(" 查詢 "),n,document.createTextNode(" 天 "),x);el("jpCloudTimes").append(row);
 }
 function defaults(){range(2);el("jpCloudTimes").replaceChildren();timeRow("06:00",7);timeRow("20:00",2);el("jpCloudAuto").checked=false;}
 function text(id,v){el(id).textContent=String(v);}
 const time=v=>v&&Number.isFinite(new Date(v).getTime())?new Date(v).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",hour12:false}):"—";
 const source=j=>j?.mode==="preview"?"唯讀檢查":j?.mode==="test"?"排程自測":j?.origin==="schedule"?"自動排程":"手動更新";
 const outcome=j=>j?.phase==="stopped"?"異常／停止":j?.phase==="done"?(j.mode==="preview"?"檢查完成":j.mode==="test"?"自測完成":j.new_events===0?"無新賽事":"更新完成"):"更新中";
 function colorFor(j){return j?.phase==="stopped"?"#b42318":j?.phase==="done"?"#16803d":"#1474d4";}
 const lineLabel=x=>!x?"—":x.state==="accepted"?"LINE 已受理":x.state==="failed"?"失敗（HTTP "+x.http_status+"）":x.state==="uncertain"?"傳送結果不明":x.state==="pending"?"傳送中／未確認":"—";
 function drawLine(d,force){const l=d.line;if(!l)return;text("jpCloudLineState",!l.configured?"尚未設定 LINE 憑證":l.enabled?"通知已啟用":l.test_passed?"測試通過，通知未啟用":"已設定憑證，請先測試通知");if(force||!lineLoaded){el("jpCloudLineEnabled").checked=l.enabled;lineLoaded=true;}text("jpCloudLineLast","測試："+lineLabel(l.test)+(l.test?.at?"｜"+time(l.test.at):"")+"；最近正式通知："+lineLabel(l.last)+(l.last?.at?"｜"+time(l.last.at):""));}
 function drawHistory(history){const rows=el("jpCloudHistoryRows");rows.replaceChildren();text("jpCloudHistoryCount",history.length+" 筆");if(!history.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=9;td.textContent="目前無已保存的更新紀錄";tr.append(td);rows.append(tr);return;}for(const x of history){const tr=document.createElement("tr");const vals=[time(x.updated),source(x),x.from+" ～ "+x.to,outcome(x),x.mode==="preview"?"不寫入":x.imported+" / "+x.submitted,x.mode==="preview"?"—":x.deck_complete+" / "+x.deck_total,(x.measured_ms/1000).toFixed(3)+" 秒",lineLabel(x.line_notice),x.reason||"—"];vals.forEach((v,i)=>{const td=document.createElement("td");td.textContent=v;if(i===3){td.style.color=colorFor(x);td.style.fontWeight="600";}tr.append(td);});rows.append(tr);}}
 function draw(d,force){
  latest=d;const j=d.batch,c=d.schedule;const running=!!j&&active.has(j.phase);const last=d.last_update||(j?.mode==="live"&&!running?j:null);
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
  const used=Number(d.rolling_browser_ms),limit=Number(d.budget_ms);const valid=Number.isFinite(used)&&used>=0&&Number.isFinite(limit)&&limit>0;el("jpCloudUsageBar").max=valid?limit:540000;el("jpCloudUsageBar").value=valid?Math.min(used,limit):0;text("jpCloudUsage",valid?"本程式 24 小時："+(used/1000).toFixed(3)+"／"+(limit/1000).toFixed(3)+" 秒｜請求 "+d.rolling_live_requests+"／"+d.request_cap+" 次；不含其他 Worker。":"額度資料尚未取得");
  if(c){if(force||!loaded){el("jpCloudAuto").checked=c.enabled;el("jpCloudTimes").replaceChildren();c.times.forEach(x=>timeRow(x.time,x.days));loaded=true;}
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
   const r=await fetch(quotaEndpoint,{method:"POST",headers:{"Content-Type":"application/json",Authorization:credential.Authorization},body:"{}",signal:AbortSignal.timeout(26000),cache:"no-store"});
   const d=await r.json();if(!current())return;
   const q=r.ok&&d?.official_quota&&typeof d.official_quota.status==="string"?d.official_quota:failure(r.status===401||r.status===403?"quota_route_auth":"quota_route_http_"+r.status);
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
   if(!r.ok||d.error){if(!(quiet&&r.status===409))text("jpCloudStatus",d.error||"HTTP "+r.status);if([401,403].includes(r.status)){latest=null;loaded=false;clearTimeout(timer);return;}return;}
   draw(d,force);
   if(action==="status")void loadQuota(force);
  }catch{if(gen===generation&&epoch===sessionEpoch&&allowed()&&!quiet)text("jpCloudStatus","雲端管理連線異常；可重新查詢，已啟動的雲端工作不受頁面影響。");}
  finally{if(gen===generation){busyCloud=false;controls();if(allowed())arm();}}
 }
 function start(mode){const from=el("jpCloudFrom").value,to=el("jpCloudTo").value;if(!from||!to||from>to||to>day(0)||Date.parse(to)-Date.parse(from)>6*86400000){text("jpCloudStatus","請選擇最多七天且不含未來的日期");return;}if(mode==="live"&&!confirm("正式收集並匯入尚未收錄的城市賽？"))return;request("start",{mode,from,to,confirm:mode==="live"});}
 window.jpCloudLoad=force=>request("status",{},!!force);
 window.jpCloudOnPage=page=>{clearTimeout(timer);if(page==="sync"&&allowed()){if(!loaded)request("status",{},true);else request("status",{},false,true);}};
 window.jpCloudReset=()=>{generation++;clearTimeout(timer);quotaBusy=false;quotaAt=0;busyCloud=false;loaded=false;latest=null;lineLoaded=false;el("jpCloudLineEnabled").checked=false;text("jpCloudLineState","尚未讀取");text("jpCloudLineLast","");defaults();for(const id of ["jpCloudList","jpCloudExisting","jpCloudCollected","jpCloudImported","jpCloudDecks","jpCloudMs"])text(id,"—");text("jpCloudJson","尚未查詢");text("jpCloudStatus","尚未查詢");text("jpCloudEnabled","尚未讀取");text("jpCloudNext","時間以台灣時間為準");text("jpCloudUsage","尚未讀取");renderOfficialQuota("jpCloud",null);el("jpCloudUsageBar").max=540000;el("jpCloudUsageBar").value=0;text("jpCloudState","尚未查詢");el("jpCloudState").style.color="";text("jpCloudLast","—");text("jpCloudSource","—");text("jpCloudNextTime","—");text("jpCloudProgressTitle","上次執行結果");el("jpCloudPanel").style.removeProperty("--jp-progress-color");el("jpCloudHistory").open=false;drawHistory([]);el("jpCloudProgress").value=0;el("jpCloudDeckProgress").value=0;controls();};
 el("jpCloudTwo").onclick=()=>range(2);el("jpCloudSeven").onclick=()=>range(7);
 el("jpCloudPreview").onclick=()=>start("preview");el("jpCloudRun").onclick=()=>start("live");
 el("jpCloudReload").onclick=()=>window.jpCloudLoad(true);el("jpCloudAlarm").onclick=()=>request("alarm-test");
 el("jpCloudStop").onclick=()=>{if(confirm("停止批次與自動排程？已提交資料仍會由 Supabase 處理。"))request("stop",{},true);};
 el("jpCloudAdd").onclick=()=>{if(el("jpCloudTimes").children.length<6)timeRow("12:00",2);};
 el("jpCloudSave").onclick=()=>{const times=[...el("jpCloudTimes").children].map(row=>({time:row.querySelector(".jp-cloud-time").value,days:Number(row.querySelector(".jp-cloud-days").value)}));if(times.some(x=>!x.time||!Number.isInteger(x.days)||x.days<1||x.days>7)||new Set(times.map(x=>x.time)).size!==times.length){text("jpCloudStatus","請設定有效且不重複的時間及 1～7 天");return;}const enabled=el("jpCloudAuto").checked;if(enabled&&!confirm("啟用每日正式自動更新？"))return;request("config",{enabled,times},true);};
 el("jpCloudLineTest").onclick=()=>{if(confirm("發送一則 LINE 測試通知？"))request("line-test",{},true);};
 el("jpCloudLineSave").onclick=()=>request("line-config",{enabled:el("jpCloudLineEnabled").checked},true);
 defaults();controls();
})();