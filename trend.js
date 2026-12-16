"use strict";
// Current recognition rules are applied consistently to all periods.
const trendInputs=["trendEnv","trendDivision","trendLevel","trendMetric","trendAStart","trendAEnd","trendBStart","trendBEnd","trendWeeks","trendChartDeck","trendQuery","trendSort","insightDeck","insightPeriod"];
const trendColors=["#245c9b","#24836c","#ad6d24","#8c5da5","#b84d65"];
let trendData=null,trendFilter=null,trendTicket=0,trendExportTicket=0,trendExportUrl=null,trendExportBusy=false;
const trendNum=n=>Number.isFinite(Number(n))?Number(n):0;
const trendFmt=n=>n==null?"—":Number(n).toFixed(2)+"%";
const trendDelta=n=>n==null?"—":(n>0?"+":"")+n.toFixed(2);
const trendInteger=n=>n==null?"—":Number(n).toLocaleString("zh-TW");
const trendLabel=g=>deckTypeDisplayLabel(g.label);
function trendShare(g,p,mode){const den=mode==="weighted"?weightTotal(p):Number(mode==="csp"?p.total_csp:p.total),num=mode==="weighted"?weightScore(g):trendNum(g?.[mode==="csp"?"csp":"n"]);return den>0&&num!==null?100*num/den:null;}
function trendComparison(a,b,mode){
 const am=new Map(a.groups.map(g=>[g.group_key,g])),bm=new Map(b.groups.map(g=>[g.group_key,g]));
 const keys=new Set([...am.keys(),...bm.keys()]),la=tierLeader(a,mode),lb=tierLeader(b,mode);
 return [...keys].map(key=>{
  const x=am.get(key),y=bm.get(key),pa=trendShare(x,a,mode),pb=trendShare(y,b,mode);
  const ta=x&&pa!==null?tierLevel(x,la,mode):null,tb=y&&pb!==null?tierLevel(y,lb,mode):null;
  return {key,label:(y||x).label,image:(y||x).image,secondary_image:(y||x).secondary_image,a:x,b:y,pa,pb,delta:pa===null||pb===null?null:pb-pa,ta,tb,newly:!!a.total&&!!b.total&&!x&&!!y,missing:!!a.total&&!!b.total&&!!x&&!y};
 });
}
function trendSortRows(rows,sort){
 const cmp=(a,b)=> (b.pb??-1)-(a.pb??-1)||(b.pa??-1)-(a.pa??-1)||a.label.localeCompare(b.label,"zh-Hant");
 const value=r=>r.delta==null?-Infinity:sort==="up"?r.delta:sort==="down"?-r.delta:Math.abs(r.delta);
 return rows.slice().sort(sort==="second"?cmp:(a,b)=>value(b)-value(a)||cmp(a,b));
}
function trendWeekPeriods(end,count){return Array.from({length:count},(_,i)=>{const last=scanShiftDate(end,-7*(count-1-i));return {start:scanShiftDate(last,-6),end:last};});}
function trendDateRange(start,end,today){if(!scanValidDate(start)||!scanValidDate(end)||start>end||end>today||start<"2000-01-01"||(Date.parse(end)-Date.parse(start))/86400000>366)throw Error("請確認日期：起日不得晚於迄日、迄日不得超過日本今日，單期最多 367 天。");return {start,end};}
function trendDates(a,b){$("trendWeeks").value="0";$("trendAStart").value=a.start;$("trendAEnd").value=a.end;$("trendBStart").value=b.start;$("trendBEnd").value=b.end;}
function trendPreset(mode,load=true){
 const today=scanJapanToday();let a,b;
 if(mode==="day"){const yesterday=scanShiftDate(today,-1);a={start:yesterday,end:yesterday};b={start:today,end:today};}
 else if(mode==="weekend"){const day=new Date(today+"T00:00:00Z").getUTCDay(),end=scanShiftDate(today,-day);b={start:scanShiftDate(end,-1),end};a={start:scanShiftDate(end,-8),end:scanShiftDate(end,-7)};}
 else{a={start:scanShiftDate(today,-13),end:scanShiftDate(today,-7)};b={start:scanShiftDate(today,-6),end:today};}
 trendDates(a,b);if(load)trendLoad();
}
function trendGetFilter(){
 const today=scanJapanToday();for(const id of ["trendAStart","trendAEnd","trendBStart","trendBEnd"])$(id).max=today;
 if(!$("trendAStart").value&&!$("trendBStart").value)trendPreset("week",false);
 const a=trendDateRange($("trendAStart").value,$("trendAEnd").value,today),b=trendDateRange($("trendBStart").value,$("trendBEnd").value,today),weeks=Number($("trendWeeks").value);
 if(![0,4,6,8].includes(weeks))throw Error("請選擇有效週數");
 return {environment:$("trendEnv").value,division:$("trendDivision").value,level:$("trendLevel").value,periods:[a,b,...trendWeekPeriods(b.end,weeks)],envLabel:$("trendEnv").selectedOptions[0]?.textContent||"全部環境",divisionLabel:$("trendDivision").selectedOptions[0]?.textContent||"全部組別"};
}
function trendInvalidate(clearHistory=false){
 trendTicket++;trendData=null;trendFilter=null;$("trendRun").disabled=false;$("trendExport").disabled=true;$("trendResults").hidden=true;
 for(const id of ["trendCoverage","trendUp","trendDown","trendRows","trendLegend","trendWeekHead","trendWeekRows"])$(id).replaceChildren();
 $("trendStatus").textContent="";trendExportReset();if(typeof insightInvalidate==="function")insightInvalidate();
 if(clearHistory&&typeof navEntries!=="undefined")for(const e of navEntries.values())if(e.s?.analysis?.trend)e.s.analysis.trend.data=null;
}
function trendReset(){trendInvalidate();for(const id of ["trendAStart","trendAEnd","trendBStart","trendBEnd","trendQuery"])$(id).value="";$("insightDeck").replaceChildren();$("insightPeriod").value="b";$("trendDivision").value="";$("trendLevel").value="group";$("trendMetric").value="share";$("trendWeightSettings").hidden=true;$("trendWeeks").value="0";$("trendSort").value="second";$("trendChartDeck").replaceChildren(researchOption("","第二期前 5 名"));}
function trendChanged(event){if(/^trend[AB](Start|End)$/.test(event?.target?.id||""))$("trendWeeks").value="0";trendInvalidate();$("trendStatus").textContent="條件已變更，請按重新分析。";}
async function trendLoad(){
 if(!canResearch())return;const chosen=$("trendChartDeck").value;
 trendInvalidate();const ticket=++trendTicket,epoch=sessionEpoch;const valid=()=>ticket===trendTicket&&epoch===sessionEpoch&&canResearch();
 $("trendRun").disabled=true;$("trendStatus").textContent="正在比較入賞及 CSP 走勢…";
 try{
  await loadResearchEnvs();if(!valid())return;
  researchRetainedOptions($("trendEnv"),"全部日本環境");const filter=trendGetFilter();
  const d=await researchCall("environment_trend",{environment:filter.environment,division:filter.division,level:filter.level,periods:filter.periods});
  if(!valid())return;if(!Array.isArray(d.periods)||d.periods.length!==filter.periods.length||d.periods.some(p=>!Array.isArray(p.groups)))throw Error("趨勢資料格式異常");
  trendData=d;trendFilter=filter;trendPopulateDecks(chosen);trendRender();
 }catch(e){if(valid())$("trendStatus").textContent="趨勢分析失敗："+e.message;}
 finally{if(valid())$("trendRun").disabled=false;}
}
function trendPeriodLabel(p){return p.start+" ～ "+p.end;}
function trendPopulateDecks(chosen=""){
 if(!trendData)return;const groups=new Map();
 for(const p of trendData.periods)for(const g of p.groups)groups.set(g.group_key,g);
 const s=$("trendChartDeck");s.replaceChildren(researchOption("",trendData.periods[1].groups.length?"第二期前 5 名":"第一期前 5 名"),...[...groups.values()].sort((a,b)=>a.label.localeCompare(b.label,"zh-Hant")).map(g=>researchOption(g.group_key,trendLabel(g))));
 s.value=groups.has(chosen)?chosen:"";
}
function trendCoverage(){
 const root=$("trendCoverage"),[a,b]=trendData.periods;root.replaceChildren();
 for(const [i,p] of [a,b].entries()){
  const box=elem("div",undefined,"trend-sample");box.append(elem("strong","第"+(i===0?"一":"二")+"期"),elem("p",trendPeriodLabel(p)),elem("p",trendInteger(p.events)+" 場賽事 · "+trendInteger(p.total)+" 副完整入賞"),elem("p",trendInteger(p.total_csp)+" CSP · "+trendInteger(p.rankings)+" 筆排名"),elem("p",p.first_date?"實際收錄 "+p.first_date+" ～ "+p.last_date:"此期間尚無收錄資料","muted"));
  if($("trendMetric").value==="weighted")box.append(elem("p",(weightTotal(p)?.toLocaleString("zh-TW")??"—")+" 加權分"));root.append(box);
 }
 const warnings=[];if($("trendMetric").value==="weighted"&&[a,b].some(p=>p.total&&weightTotal(p)===null))warnings.push("名次統計不完整，請重新分析。");if($("trendMetric").value==="weighted"&&[a,b].some(p=>p.total&&weightTotal(p)===0))warnings.push("至少一期依目前權重計算為 0 分，無法比較該期加權占比。");if(!a.total||!b.total)warnings.push("至少一期沒有完整入賞樣本，無法計算升降。");else if($("trendMetric").value==="csp"&&(!a.total_csp||!b.total_csp))warnings.push("至少一期沒有正值 CSP，無法比較 CSP 占比。");
 if(a.start<=b.end&&b.start<=a.end)warnings.push("兩段日期有重疊，請留意不是完全獨立樣本。");
 const cutoff=researchRetentionCutoff();if(cutoff&&[a,b].some(p=>p.start<cutoff))warnings.push("日期涵蓋已清理的舊環境，僅統計仍保留的資料。");
 if([a,b].some(p=>p.first_date&&(p.first_date>p.start||p.last_date<p.end)))warnings.push("實際收錄日期未涵蓋整段指定期間；可能尚未更新或期間內未舉辦賽事。");
 if([a,b].some(p=>Number(p.rankings)>Number(p.total)))warnings.push("部分排名缺完整牌表，未計入占比分母。");
 if(warnings.length)root.append(elem("p",warnings.join(" "), "trend-warning"));
}
function trendDirection(r){return r.delta==null||Math.abs(r.delta)<0.000001?"trend-neutral":r.delta>0?"trend-rise":"trend-fall";}
function trendTier(t){return t==null?"—":t?"T"+t:"其他";}
function trendBar(label,value,scale){const row=elem("div",undefined,"trend-bar-row"),track=elem("div",undefined,"trend-bar-track"),bar=elem("div");bar.style.width=value==null?"0%":Math.min(100,100*value/scale)+"%";track.append(bar);row.append(elem("span",label),track,elem("span",trendFmt(value)));return row;}
function trendSelect(key){$("trendChartDeck").value=key;if([...$("insightDeck").options].some(o=>o.value===key))$("insightDeck").value=key;trendRender();$("trendChartWrap").scrollIntoView({block:"nearest",behavior:"smooth"});}
function trendCard(r){
 const box=elem("button",undefined,"trend-card");box.type="button";const info=elem("div");
 info.append(elem("strong",trendLabel(r)),elem("div",trendDelta(r.delta)+" 百分點","trend-delta "+trendDirection(r)));
 const scale=Math.max(r.pa||0,r.pb||0,0.01);
 info.append(trendBar("前期",r.pa,scale),trendBar("後期",r.pb,scale),elem("small","入賞 "+trendInteger(r.a?.n??0)+" → "+trendInteger(r.b?.n??0)+" 副 · "+trendTier(r.ta)+" → "+trendTier(r.tb)));
 if($("trendMetric").value==="weighted"&&r.delta!==null)info.append(elem("small","加權 "+weightScore(r.a)+" → "+weightScore(r.b)+" 分"));info.append(elem("small","🔥 DP（平均 CSP） "+deckPowerText(r.a)+" → "+deckPowerText(r.b)));box.append(info);const art=browserGroupArt(r.image,r.secondary_image,trendLabel(r));if(art)box.append(art);box.onclick=()=>trendSelect(r.key);return box;
}
function trendRender(){
 if(!trendData||!trendFilter)return;const [a,b]=trendData.periods,mode=$("trendMetric").value,rows=trendComparison(a,b,mode);
 $("trendWeightSettings").hidden=mode!=="weighted";$("trendStatus").textContent=weightModeLabel(mode)+(mode==="weighted"?"（"+weightText()+"）":"")+"｜"+(trendFilter.level==="group"?"主分類":"細部分類")+"｜占比差以百分點表示。";
 $("trendResults").hidden=false;trendCoverage();
 for(const [id,positive] of [["trendUp",true],["trendDown",false]]){
  const root=$(id);root.replaceChildren();const list=trendSortRows(rows.filter(r=>r.delta!==null&&(positive?r.delta>0.000001:r.delta< -0.000001)),positive?"up":"down").slice(0,3);
  for(const r of list)root.append(trendCard(r));if(!list.length)root.append(elem("p","沒有可比較的"+(positive?"上升":"下降")+"牌組。","muted"));
 }
 trendRenderRows(rows);trendRenderChart();$("trendExport").disabled=trendExportBusy||!rows.length;if(typeof insightRender==="function"){try{insightRender();}catch(e){console.error("Insight rendering:",e);$("insightSection").hidden=true;}}
}
function trendRenderRows(rows){
 const [a,b]=trendData.periods,mode=$("trendMetric").value,q=$("trendQuery").value.trim().toLowerCase(),root=$("trendRows");root.replaceChildren();const selected=$("trendChartDeck").value;
 for(const r of trendSortRows(rows,$("trendSort").value)){
  if(q&&!trendLabel(r).toLowerCase().includes(q)&&!r.label.toLowerCase().includes(q))continue;
  const tr=elem("tr");tr.dataset.selected=String(selected===r.key);const name=elem("td"),button=btn(trendLabel(r),()=>trendSelect(r.key));name.append(button);
  if(r.newly||r.missing)name.append(elem("span",r.newly?"本期新入賞":"本期無入賞","trend-tag"));tr.append(name,elem("td",trendFmt(r.pa)),elem("td",trendFmt(r.pb)),elem("td",trendDelta(r.delta),trendDirection(r)),elem("td",trendTier(r.ta)+" → "+trendTier(r.tb)));
  for(const field of ["n","csp","first_places","second_places","top8"])tr.append(elem("td",trendInteger(a.total?r.a?.[field]??0:null)+" → "+trendInteger(b.total?r.b?.[field]??0:null)));tr.append(elem("td",trendInteger(a.total?weightScore(r.a):null)+" → "+trendInteger(b.total?weightScore(r.b):null)),elem("td",(weightAverage(r.a)?.toFixed(2)??"—")+" → "+(weightAverage(r.b)?.toFixed(2)??"—")),elem("td",deckPowerText(r.a)+" → "+deckPowerText(r.b)));
  root.append(tr);
 }
 if(!root.children.length){const tr=elem("tr"),td=elem("td","沒有符合的牌組。","muted");td.colSpan=13;tr.append(td);root.append(tr);}
}
function trendChartPeriods(data){return data.periods.length===2?data.periods:data.periods.slice(2);}
function trendAxisDate(p,paired){
 const md=d=>d.slice(5).replace("-","/");
 return paired&&p.start!==p.end?md(p.start)+"～"+md(p.end):md(p.end);
}
function trendChartSeries(data,key,mode){
 const [a,b]=data.periods,weeks=trendChartPeriods(data),all=new Map();for(const p of data.periods)for(const g of p.groups)all.set(g.group_key,g);
 const keys=key&&all.has(key)?[key]:(b.groups.length?b.groups:a.groups).filter(tierEligible).slice().sort((x,y)=>tierMetric(y,mode)-tierMetric(x,mode)).slice(0,5).map(g=>g.group_key);
 return keys.map((k,i)=>({key:k,label:trendLabel(all.get(k)),color:trendColors[i%trendColors.length],values:weeks.map(p=>trendShare(p.groups.find(g=>g.group_key===k),p,mode))}));
}
function trendChartDraw(ctx,x,y,w,h,weeks,series){
 const padL=weeks.length===2?56:45,padR=weeks.length===2?56:24,padT=18,padB=39,plotW=Math.max(1,w-padL-padR),plotH=Math.max(1,h-padT-padB),max=Math.max(0,...series.flatMap(s=>s.values.filter(v=>v!==null))),ceiling=Math.max(1,Math.ceil(max/4)*4);
 const xx=i=>x+padL+(weeks.length===1?plotW/2:i*plotW/Math.max(1,weeks.length-1)),yy=v=>y+padT+plotH-v/ceiling*plotH;
 ctx.save();ctx.fillStyle="#fff";ctx.fillRect(x,y,w,h);ctx.font='12px "Noto Sans TC",sans-serif';ctx.textAlign="right";ctx.textBaseline="middle";
 for(let i=0;i<=4;i++){const v=ceiling*i/4,py=yy(v);ctx.strokeStyle="#dce4ed";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x+padL,py);ctx.lineTo(x+w-padR,py);ctx.stroke();ctx.fillStyle="#63758b";ctx.fillText(Number(v.toFixed(1))+"%",x+padL-5,py);}
 ctx.textAlign="center";ctx.textBaseline="top";weeks.forEach((p,i)=>{if(weeks.length>4&&w<520&&i%2&&i!==weeks.length-1)return;ctx.fillStyle="#63758b";ctx.fillText(trendAxisDate(p,weeks.length===2),xx(i),y+h-padB+8,105);});
 for(const s of series){ctx.strokeStyle=s.color;ctx.fillStyle=s.color;ctx.lineWidth=2.5;let open=false;ctx.beginPath();s.values.forEach((v,i)=>{if(v==null){open=false;return;}if(open)ctx.lineTo(xx(i),yy(v));else{ctx.moveTo(xx(i),yy(v));open=true;}});ctx.stroke();s.values.forEach((v,i)=>{if(v==null)return;ctx.beginPath();ctx.arc(xx(i),yy(v),3.8,0,Math.PI*2);ctx.fill();});}
 if(!series.some(s=>s.values.some(v=>v!==null))){ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#63758b";ctx.fillText("所選週期尚無有效資料",x+w/2,y+h/2);}
 ctx.restore();
}
function trendRenderChart(){
 if(!trendData)return;const weeks=trendChartPeriods(trendData),mode=$("trendMetric").value,key=$("trendChartDeck").value,series=trendChartSeries(trendData,key,mode),canvas=$("trendChart"),width=Math.max(270,Math.floor($("trendChartWrap").clientWidth||700)),height=width<500?245:320,scale=Math.min(2,window.devicePixelRatio||1);
 canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);const ctx=canvas.getContext("2d");if(ctx){ctx.scale(scale,scale);trendChartDraw(ctx,0,0,width,height,weeks,series);}
 const legend=$("trendLegend"),head=$("trendWeekHead"),body=$("trendWeekRows");legend.replaceChildren();head.replaceChildren();body.replaceChildren();
 const tr=elem("tr");tr.append(elem("th","牌組"));for(const p of weeks)tr.append(elem("th",p.start.slice(5)+"～"+p.end.slice(5)));head.append(tr);
 for(const s of series){const item=elem("span",undefined,"trend-key"),dot=elem("i");dot.style.background=s.color;item.append(dot,elem("span",s.label));legend.append(item);const row=elem("tr");row.append(elem("td",s.label));for(const v of s.values)row.append(elem("td",trendFmt(v)));body.append(row);}
}
function trendCapture(){return {data:trendData,filter:trendFilter,inputs:Object.fromEntries(trendInputs.map(id=>[id,$(id).value])),status:$("trendStatus").textContent};}
async function trendRestore(s){
 trendInvalidate();if(!s){await trendLoad();return;}
 trendData=s.data;trendFilter=s.filter;for(const [id,v] of Object.entries(s.inputs||{}))if(id!=="trendChartDeck"&&id!=="insightDeck")$(id).value=v;
 if(trendData&&trendFilter){trendPopulateDecks(s.inputs?.trendChartDeck||"");trendRender();if(s.inputs?.insightDeck&&[...$("insightDeck").options].some(o=>o.value===s.inputs.insightDeck)){$("insightDeck").value=s.inputs.insightDeck;insightRender();}}else if(s.status&&s.status.includes("條件已變更")){$("trendStatus").textContent=s.status;}else await trendLoad();
}
function trendExportReset(){
 trendExportTicket++;trendExportBusy=false;if(trendExportUrl)URL.revokeObjectURL(trendExportUrl);trendExportUrl=null;
 $("trendExportPreview").hidden=true;$("trendExportPreview").removeAttribute("src");$("trendExportDownload").hidden=true;$("trendExportDownload").removeAttribute("href");if($("trendExportDialog").open)$("trendExportDialog").close();
}
async function trendExportMake(){
 if(!trendData||!trendFilter||trendExportBusy||!canResearch())return;
 const data=trendData,filter=trendFilter,mode=$("trendMetric").value,key=$("trendChartDeck").value,[a,b]=data.periods,weeks=trendChartPeriods(data),rows=trendSortRows(trendComparison(a,b,mode),"second"),selected=key?rows.find(r=>r.key===key):null,series=trendChartSeries(data,key,mode);
 if(key&&!selected){$("trendStatus").textContent="所選牌組在兩期皆無入賞，請選擇其他牌組匯出。";return;}
 trendExportReset();const run=++trendExportTicket,epoch=sessionEpoch,revision=weightRevision,valid=()=>run===trendExportTicket&&epoch===sessionEpoch&&canResearch()&&trendData===data&&revision===weightRevision;
 trendExportBusy=true;$("trendExport").disabled=true;$("trendExportNote").textContent="正在製作 PNG…";$("trendExportDialog").showModal();
 let image=null;try{
  if(selected&&safeCardImage(selected.image))image=await tierExportFetch(selected.image);
  if(document.fonts?.ready)await document.fonts.ready;if(!valid())return;
  const width=1200,height=selected?1000:1110,canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;const ctx=canvas.getContext("2d");if(!ctx)throw Error("無法建立圖片");
  ctx.fillStyle="#eef3f9";ctx.fillRect(0,0,width,height);ctx.fillStyle="#142b48";ctx.fillRect(0,0,width,160);
  const text=(s,x,y,w,size=26,color="#142b48",weight=600,align="left")=>tierExportFitText(ctx,s,x,y,w,size,12,weight,color,align);
  text("PTCG 牌組分析｜環境趨勢",36,42,1128,34,"#fff",700);text(weightModeLabel(mode)+(mode==="weighted"?" "+weightText():"")+" · "+(filter.level==="group"?"主分類":"細部分類")+" · "+filter.divisionLabel,36,88,1128,23,"#e0e9f4");text(filter.envLabel,36,127,1128,21,"#e0e9f4");
  text("第一期 "+trendPeriodLabel(a)+"｜"+a.total+" 副 / "+a.events+" 場",36,192,1128,24);
  text("第二期 "+trendPeriodLabel(b)+"｜"+b.total+" 副 / "+b.events+" 場",36,230,1128,24);
  if(selected){
   ctx.fillStyle="#fff";ctx.fillRect(36,262,1128,358);text(trendLabel(selected),56,302,820,36);text("占比變化 "+trendDelta(selected.delta)+" 百分點",56,350,820,40,selected.delta==null?"#63758b":selected.delta>0?"#19764f":selected.delta<0?"#aa4051":"#63758b",700);
   text("占比 "+trendFmt(selected.pa)+" → "+trendFmt(selected.pb),56,408,820,29);
   text("入賞 "+trendInteger(a.total?selected.a?.n??0:null)+" → "+trendInteger(b.total?selected.b?.n??0:null)+" 副 · "+trendTier(selected.ta)+" → "+trendTier(selected.tb),56,456,820,26);
   text((mode==="weighted"?"加權 "+trendInteger(a.total?weightScore(selected.a):null)+" → "+trendInteger(b.total?weightScore(selected.b):null):"CSP "+trendInteger(a.total?selected.a?.csp??0:null)+" → "+trendInteger(b.total?selected.b?.csp??0:null))+" · TOP8 "+trendInteger(a.total?selected.a?.top8??0:null)+" → "+trendInteger(b.total?selected.b?.top8??0:null),56,505,820,24);
   text("冠軍 "+trendInteger(a.total?selected.a?.first_places??0:null)+" → "+trendInteger(b.total?selected.b?.first_places??0:null)+" · 亞軍 "+trendInteger(a.total?selected.a?.second_places??0:null)+" → "+trendInteger(b.total?selected.b?.second_places??0:null),56,550,820,24);
   text("🔥 DP（平均 CSP） "+deckPowerText(selected.a)+" → "+deckPowerText(selected.b)+"　DP 變化 "+trendDPChangeText(trendDPChange(selected)),56,590,820,24);if(image)tierExportArt(ctx,image,890,282,250,310);
   else text("卡圖未設定／無法載入",900,420,240,18,"#63758b");
  }else{
   trendExportTable(ctx,text,rows,b.groups.length>0);
  }
  const chartY=selected?648:755;text(weeks.length===2?"兩期走勢｜依所選日期":"多週走勢｜每 7 天",36,chartY,1128,24);trendChartDraw(ctx,36,chartY+25,1128,220,weeks,series);let lx=50,ly=chartY+265;
  for(const s of series){const w=Math.min(220,Math.max(120,Array.from(s.label).length*16+28));if(lx+w>1160){lx=50;ly+=22;}ctx.fillStyle=s.color;ctx.fillRect(lx,ly-6,12,12);text(s.label,lx+18,ly,w-18,17);lx+=w;}
  text("依已收錄完整 TOP16 牌組；非全體參賽者使用率。無資料期間顯示 —。",36,height-25,1128,19,"#52637a");
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG 產生失敗")),"image/png"));if(!valid())return;
  trendExportUrl=URL.createObjectURL(blob);$("trendExportPreview").src=trendExportUrl;$("trendExportPreview").hidden=false;$("trendExportDownload").href=trendExportUrl;$("trendExportDownload").download="ptcg-trend-"+mode+"-"+b.end+".png";$("trendExportDownload").hidden=false;$("trendExportNote").textContent="PNG 已產生｜"+width+" × "+height+(selected&&safeCardImage(selected.image)&&!image?"；卡圖未能載入，數據仍完整。":"");
 }catch(e){if(valid())$("trendExportNote").textContent="匯出失敗："+e.message;}
 finally{image?.close?.();if(run===trendExportTicket){trendExportBusy=false;$("trendExport").disabled=!trendData;}}
}
$("trendRun").onclick=trendLoad;$("trendPresetWeek").onclick=()=>trendPreset("week");$("trendPresetWeekend").onclick=()=>trendPreset("weekend");$("trendPresetDay").onclick=()=>trendPreset("day");
for(const id of ["trendEnv","trendDivision","trendLevel","trendAStart","trendAEnd","trendBStart","trendBEnd","trendWeeks"])$(id).onchange=trendChanged;
$("trendMetric").onchange=()=>{$("trendWeightSettings").hidden=$("trendMetric").value!=="weighted";trendRender();};$("trendChartDeck").onchange=trendRender;$("trendQuery").oninput=()=>{if(trendData)trendRenderRows(trendComparison(...trendData.periods.slice(0,2),$("trendMetric").value));};$("trendSort").onchange=$("trendQuery").oninput;
$("trendExport").onclick=trendExportMake;$("trendExportClose").onclick=()=>$("trendExportDialog").close();
$("trendExportDialog").addEventListener("close",()=>{if($("trendExportDialog").open)return;trendExportReset();$("trendExport").disabled=!trendData;});
let trendChartFrame=0;window.addEventListener("resize",()=>{cancelAnimationFrame(trendChartFrame);trendChartFrame=requestAnimationFrame(()=>{if(trendData&&!$("trendPanel").hidden&&activePage==="analysis")trendRenderChart();});});

function trendDPChange(r){
 const a=deckPower(r.a),b=deckPower(r.b);
 return a==null||b==null?null:Number((b-a).toFixed(1));
}
function trendChangeInk(n){return n>0?"#117151":n<0?"#af3450":"#536980";}
function trendDPChangeText(n){return n==null?"—":(n>0?"+":"")+n.toFixed(1);}
function trendExportTable(ctx,text,rows,second){
 ctx.fillStyle="#fff";ctx.fillRect(36,262,1128,462);
 text(second?"第二期前 8 名":"第一期前 8 名",54,287,310,26,"#142b48","bold");
 text("占比變化單位為百分點　｜　DP＝平均 CSP　｜　差值先相減再四捨五入",1146,287,758,21,"#455f79","bold","right");
 const columns=[["牌組",54,294],["前期占比",426,131],["後期占比",562,131],["占比變化",700,135],["前期 DP",837,116],["後期 DP",962,116],["DP 變化",1093,128]];
 const cell=(i,value,y,color,size)=>text(value,columns[i][1],y,columns[i][2],size,color,"bold",i?"center":"left");
 ctx.fillStyle="#1b3c60";ctx.fillRect(36,312,1128,44);
 columns.forEach(([name],i)=>cell(i,name,334,"#fff",22));
 rows.slice(0,8).forEach((r,i)=>{
  const y=379+i*46,dp=trendDPChange(r),delta=r.delta==null?null:Number(r.delta.toFixed(2));
  ctx.fillStyle=i%2?"#eef4fa":"#fff";ctx.fillRect(36,y-23,1128,46);
  ctx.fillStyle="#c8d6e5";ctx.fillRect(772,y-23,2,46);
  [trendLabel(r),trendFmt(r.pa),trendFmt(r.pb),trendDelta(delta),deckPowerText(r.a),deckPowerText(r.b),trendDPChangeText(dp)].forEach((v,k)=>
   cell(k,v,y,k===3?trendChangeInk(delta):k===6?trendChangeInk(dp):"#142b48",k===0?24:23));
 });
}

/* A horizontal overflow container prevents native viewport-sticky th.
   Mirror only the header, matching the actual table's column geometry. */
function trendStickyGeometry(wrap,table,head,top,viewportWidth,viewportHeight){
 const left=Math.max(0,wrap.left),right=Math.min(viewportWidth,wrap.right);
 if(head.top>=top||table.bottom<=top||right<=left||wrap.bottom<=top||top>=viewportHeight)return null;
 return {left,top,width:right-left,height:Math.min(head.height,table.bottom-top,wrap.bottom-top,viewportHeight-top),offset:table.left-left};
}
function trendInstallStickyHeader(){
 const wrap=$("trendCompareScroll"),table=wrap?.querySelector("table"),head=table?.tHead;
 if(!head||!head.rows.length)return;
 const dock=document.createElement("div");dock.id="trendCompareSticky";dock.hidden=true;dock.setAttribute("aria-hidden","true");dock.inert=true;
 const mirror=document.createElement("table");mirror.className=table.className;
 const cols=document.createElement("colgroup");
 for(const cell of head.rows[0].cells)cols.appendChild(document.createElement("col"));
 const clone=head.cloneNode(true);mirror.append(cols,clone);dock.appendChild(mirror);document.body.appendChild(dock);
 let frame=0;
 function update(){
  frame=0;
  if(!wrap.getClientRects().length||wrap.closest("[hidden]")||!head.getClientRects().length){dock.hidden=true;return;}
  const header=document.querySelector("header.topbar"),tabs=$("analysisTabs");
  let top=header?.getBoundingClientRect().bottom||0;
  if(tabs&&!tabs.closest("[hidden]")&&tabs.getClientRects().length){
   const r=tabs.getBoundingClientRect();if(r.top<=top+2&&r.bottom>top)top=r.bottom;
  }
  const tr=table.getBoundingClientRect(),hr=head.getBoundingClientRect(),wr=wrap.getBoundingClientRect();
  const g=trendStickyGeometry(wr,tr,hr,Math.max(0,top),document.documentElement.clientWidth,window.innerHeight);
  if(!g||g.height<=0){dock.hidden=true;return;}
  Array.from(head.rows[0].cells).forEach((cell,i)=>{cols.children[i].style.width=cell.getBoundingClientRect().width+"px";});
  mirror.style.width=tr.width+"px";mirror.style.transform="translateX("+g.offset+"px)";
  Object.assign(dock.style,{left:g.left+"px",top:g.top+"px",width:g.width+"px",height:g.height+"px"});dock.hidden=false;
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(update);}
 window.addEventListener("scroll",schedule,{passive:true,capture:true});
 window.addEventListener("resize",schedule,{passive:true});
 if(typeof ResizeObserver==="function"){const observer=new ResizeObserver(schedule);[wrap,table,head,document.querySelector("header.topbar"),$("analysisTabs")].filter(Boolean).forEach(el=>observer.observe(el));}
 document.fonts?.ready.then(schedule);
 schedule();
}
trendInstallStickyHeader();
