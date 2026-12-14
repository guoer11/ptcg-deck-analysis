"use strict";
const ctMin=20,ctInputs=["ctAStart","ctAEnd","ctBStart","ctBEnd"],ctThreshold=10,ctCopyThreshold=.25;
let ctData=null,ctFilter=null,ctTicket=0,ctLimit=60,ctSelected="",ctExportUrl=null,ctBusy=false;
const ctKey=r=>JSON.stringify([r.name_jp,r.category,r.card_id]);
const ctPct=v=>v==null?"—":v.toFixed(1)+"%";
const ctAvg=v=>v==null?"—":v.toFixed(2);
const ctDelta=(a,b)=>a==null||b==null?null:b-a;
const ctSigned=v=>v==null?"—":(v>0?"+":"")+v.toFixed(1);
const ctPair=(a,b,fmt=ctPct)=>fmt(a)+" → "+fmt(b);
function ctFacts(r,p){
 const n=Number(p?.decks||0),s=r.stats?.[p?.idx],used=n?Number(s?.used||0):null,copies=n?Number(s?.copies||0):null;
 return {n,used,copies,share:n?100*used/n:null,mean:n?copies/n:null,conditional:used>0?copies/used:null};
}
function ctComparable(a,b){const days=p=>(Date.parse(p.end)-Date.parse(p.start))/86400000;return a.decks>=ctMin&&b.decks>=ctMin&&a.end<b.start&&days(a)===days(b);}
function ctModel(d){
 const p=new Map(d.periods.map(p=>[Number(p.idx),p])),a=p.get(1),b=p.get(2),high=p.get(7),low=p.get(8),weeks=[3,4,5,6].map(i=>p.get(i)),comparable=ctComparable(a,b),rankOK=high.decks>=ctMin&&low.decks>=ctMin;
 return {a,b,high,low,weeks,comparable,rankOK,rows:d.rows.map(r=>{
 const x=ctFacts(r,a),y=ctFacts(r,b),h=ctFacts(r,high),l=ctFacts(r,low),w=weeks.map(p=>ctFacts(r,p)),delta=ctDelta(x.share,y.share),copies=ctDelta(x.mean,y.mean),conditional=ctDelta(x.conditional,y.conditional),rank=ctDelta(l.share,h.share),tags=[];
 if(comparable){if(x.used===0&&y.used>=3)tags.push("本期新入賞採用");if(x.used>=3&&y.used===0)tags.push("本期未收錄採用");if(delta>=ctThreshold)tags.push("採用升溫");if(delta<=-ctThreshold)tags.push("採用下降");if(copies>=ctCopyThreshold)tags.push("平均投入增加");if(copies<=-ctCopyThreshold)tags.push("平均投入減少");if(x.used>=10&&y.used>=10&&conditional>=ctCopyThreshold)tags.push("採用時投入增加");if(x.used>=10&&y.used>=10&&conditional<=-ctCopyThreshold)tags.push("採用時投入減少");}
 if(w.every(v=>v.n>=ctMin&&v.share>=80))tags.push("四週核心單卡");
 if(rankOK&&rank>=ctThreshold)tags.push("TOP4 偏好");if(rankOK&&rank<=-ctThreshold)tags.push("TOP4 採用較低");
 if(!comparable)tags.push("兩期僅供觀察");
 return {r,key:ctKey(r),x,y,h,l,w,delta,copies,conditional,rank,tags};
 })};
}
function ctAdvice(m,z){
 let s=[];
 if(!m.comparable)s.push("兩期樣本不足20副、天數不同或日期重疊／順序異常，目前只能比較已收錄數字，先補齊樣本再判斷。");
 if(m.comparable){
 if(z.x.used===0&&z.y.used>=3)s.push("前期未收錄採用，本期已有 "+z.y.used+" 副投入，值得查看近期入賞卡表。");
 else if(z.x.used>=3&&z.y.used===0)s.push("本期未收錄採用，不代表所有玩家已棄用。");
 else if(z.delta>=ctThreshold)s.push("入賞構築採用率上升 "+ctSigned(z.delta)+" 個百分點，值得比較前後期構築差異。");
 else if(z.delta<=-ctThreshold)s.push("入賞構築採用率下降 "+Math.abs(z.delta).toFixed(1)+" 個百分點，建議查看近期少放或不放此卡的卡表。");
 if(z.x.used>=10&&z.y.used>=10&&Math.abs(z.conditional??0)>=ctCopyThreshold)s.push("有投入此卡的構築平均張數由 "+ctAvg(z.x.conditional)+" 變為 "+ctAvg(z.y.conditional)+"，不只是採用比例變化。");
 else if(Math.abs(z.copies??0)>=ctCopyThreshold)s.push("整體平均投入由 "+ctAvg(z.x.mean)+" 變為 "+ctAvg(z.y.mean)+" 張，包含未採用的牌組。");
 }
 if(m.rankOK&&Math.abs(z.rank??0)>=ctThreshold)s.push("本期 TOP4 採用率 "+ctPct(z.h.share)+"，第5–16名 "+ctPct(z.l.share)+"；可比較兩組卡表，但不能推論此卡造成高名次。");
 if(!s.length)s.push("目前未達明顯變動的提示門檻，可持續觀察。");
 return s.join(" ");
}
function ctResetDates(mode="weekend"){$("ctChartPeriod").value="pair";
 const end0=scanShiftDate(scanJapanToday(),-1),day=new Date(end0+"T00:00:00Z").getUTCDay(),end=mode==="weekend"?scanShiftDate(end0,-day):end0;
 const v=mode==="day"?[scanShiftDate(end,-1),scanShiftDate(end,-1),end,end]:mode==="weekend"?[scanShiftDate(end,-8),scanShiftDate(end,-7),scanShiftDate(end,-1),end]:[scanShiftDate(end,-13),scanShiftDate(end,-7),scanShiftDate(end,-6),end];
 ctInputs.forEach((id,i)=>{$(id).value=v[i];$(id).max=scanJapanToday();});
}
function ctCloseExport(){if(ctExportUrl)URL.revokeObjectURL(ctExportUrl);ctExportUrl=null;$("ctExportImage").hidden=true;$("ctExportImage").removeAttribute("src");$("ctDownload").hidden=true;$("ctDownload").removeAttribute("href");if($("ctExportDialog").open)$("ctExportDialog").close();}
function ctClear(history=false){ctTicket++;ctBusy=false;ctData=null;ctFilter=null;ctLimit=60;$("ctRun").disabled=false;$("ctResults").hidden=true;$("ctExport").disabled=true;$("ctStatus").textContent="";for(const id of ["ctSamples","ctHighlights","ctDetail","ctAce","ctRows","ctWeekValues","ctCard"])$(id).replaceChildren();ctCloseExport();if(history&&typeof navEntries!=="undefined")for(const e of navEntries.values())if(e.s?.analysis?.cross)e.s.analysis.cross.cardTrend=null;}
function ctReset(){ctClear(true);ctSelected="";ctResetDates();$("ctSort").value="rise";}
function ctCapture(){return {chartPeriod:$("ctChartPeriod").value,data:ctData,filter:ctFilter,selected:ctSelected,dates:ctInputs.map(id=>$(id).value),sort:$("ctSort").value,limit:ctLimit};}
async function ctRestore(s){ctClear();$("ctChartPeriod").value=s?.chartPeriod||"pair";if(s){ctInputs.forEach((id,i)=>$(id).value=s.dates?.[i]||"");ctData=s.data;ctFilter=s.filter;ctSelected=s.selected||"";ctLimit=s.limit||60;$("ctSort").value=s.sort||"rise";}if(ctData)ctRender();else await ctLoad();}
async function ctLoad(){
 if(!canResearch()||crossView!=="trend"||ctBusy)return;
 ctClear();const ticket=++ctTicket,epoch=sessionEpoch,valid=()=>ticket===ctTicket&&epoch===sessionEpoch&&canResearch();ctBusy=true;$("ctRun").disabled=true;$("ctStatus").textContent="正在分析單卡採用與名次差異…";
 try{
 if(!$(ctInputs[0]).value)ctResetDates();const [a,b,c,d]=ctInputs.map(id=>$(id).value),today=scanJapanToday();
 for(const [s,e] of [[a,b],[c,d]])if(!scanValidDate(s)||!scanValidDate(e)||s>e||e>today||(Date.parse(e)-Date.parse(s))/86400000>90)throw Error("請確認日期，單期最多91天，且不得晚於今日。");
 const periods=[{start:a,end:b},{start:c,end:d},...Array.from({length:4},(_,i)=>{const end=scanShiftDate(d,-7*(3-i));return {start:scanShiftDate(end,-6),end};})];
 const f={environment:$("crossEnv").value,division:$("crossDivision").value,type:Number($("crossType").value),deck:$("crossDeck").value,print:$("crossPrint").value==="print",periods};
 const v=await researchConstructionCall("card_trend",f,valid);if(!valid())return;if(!Array.isArray(v.rows)||!Array.isArray(v.periods)||v.periods.length!==8)throw Error("單卡趨勢資料格式錯誤");
 ctData=v;ctFilter={...f,label:$("crossDeck").selectedOptions[0]?.textContent||"全部牌組",env:$("crossEnv").selectedOptions[0]?.textContent||"全部環境",divisionLabel:$("crossDivision").selectedOptions[0]?.textContent||"全部組別",typeLabel:$("crossType").selectedOptions[0]?.textContent||"全部賽事"};ctRender();
 }catch(e){if(valid())$("ctStatus").textContent="單卡趨勢分析失敗："+e.message;}finally{if(valid()){ctBusy=false;$("ctRun").disabled=false;}}
}
function ctName(z){return crossLabel(z.r)+(ctFilter?.print?" "+[z.r.set_code,z.r.collector_number].filter(Boolean).join(" "):"");}
function ctImage(z){if(!safeCardImage(z.r.image_url))return elem("span","無卡圖","muted");const im=elem("img");im.src=z.r.image_url;im.alt=ctName(z);im.loading="lazy";im.referrerPolicy="no-referrer";return im;}
function ctSelect(z){ctSelected=z.key;ctRender();}
function ctSortRows(rows,mode){const metric=z=>mode==="fall"?z.delta==null?null:-z.delta:mode==="copies"?z.copies:mode==="rank"?z.rank:mode==="current"?z.y.share:z.delta;return rows.slice().sort((a,b)=>(metric(b)??-Infinity)-(metric(a)??-Infinity)||(b.y.share??-1)-(a.y.share??-1)||a.r.name_jp.localeCompare(b.r.name_jp,"ja"));}
function ctFiltered(m){const q=$("crossQuery").value.trim().toLowerCase(),cat=$("crossCategory").value;return m.rows.filter(z=>(!cat||z.r.category===cat)&&(!q||[ctName(z),z.r.name_jp].join(" ").toLowerCase().includes(q)));}
function ctAceRows(m){return m.rows.filter(z=>/ACE\s*SPEC/i.test([z.r.name_jp,z.r.zh_name,ctName(z)].join(" "))&&(z.x.used||z.y.used));}
function ctHighlights(m,rows){
 const out=[],add=(label,z,detail)=>{if(z)out.push({label,z,detail});};
 if(m.comparable){add("🔥 採用升溫",ctSortRows(rows,"rise").find(z=>z.delta>=ctThreshold),z=>ctPair(z.x.share,z.y.share)+"（"+ctSigned(z.delta)+" 百分點）");add("採用下降",ctSortRows(rows,"fall").find(z=>z.delta<=-ctThreshold),z=>ctPair(z.x.share,z.y.share)+"（"+ctSigned(z.delta)+" 百分點）");add("平均投入增加",ctSortRows(rows,"copies").find(z=>z.copies>=ctCopyThreshold),z=>ctPair(z.x.mean,z.y.mean,ctAvg)+" 張");add("本期新入賞採用",rows.filter(z=>z.x.used===0&&z.y.used>=3).sort((a,b)=>b.y.used-a.y.used)[0],z=>z.y.used+"/"+z.y.n+" 副");}
 if(m.rankOK)add("TOP4 偏好",ctSortRows(rows,"rank").find(z=>z.rank>=ctThreshold),z=>ctPct(z.h.share)+" vs "+ctPct(z.l.share));
 add("四週核心單卡",rows.filter(z=>z.tags.includes("四週核心單卡")).sort((a,b)=>b.y.share-a.y.share)[0],z=>ctPct(z.y.share));
 return out;
}
function ctRender(){
 if(!ctData||!ctFilter){$("ctResults").hidden=true;return;}
 const m=ctModel(ctData),rows=ctFiltered(m),ordered=ctSortRows(rows,$("ctSort").value),sel=rows.find(z=>z.key===ctSelected)||ordered[0];
 ctSelected=sel?.key||"";$("ctResults").hidden=false;$("ctExport").disabled=!sel;
 const warn=[];if(!m.comparable)warn.push("兩期樣本不足或期間不可直接比較，停用升降判讀。");if(!m.rankOK)warn.push("TOP4／第5–16名至少一組不足20副，僅列數字。");const cutoff=researchRetentionCutoff();if(cutoff&&[m.a,m.b,...m.weeks].some(p=>p.start<cutoff))warn.push("部分日期早於保留環境，僅統計現有資料。");
 if([m.a,m.b].some(p=>p.first_date&&(p.first_date>p.start||p.last_date<p.end)))warn.push("實際收錄日期未涵蓋完整指定區間。");
 $("ctStatus").textContent=ctFilter.label+"｜"+ctFilter.env+"｜"+(warn.join(" ")||"依已收錄資料完成比較。");
 const samples=$("ctSamples");samples.replaceChildren();for(const [name,p] of [["前期",m.a],["本期",m.b],["本期 TOP4",m.high],["本期第5–16名",m.low]]){const div=elem("div");div.append(elem("small",name),elem("strong",p.decks+" 副"),elem("small",p.start+" ～ "+p.end+"｜"+p.events+" 場"),elem("small",p.first_date?"實際 "+p.first_date+" ～ "+p.last_date:"無收錄資料"));samples.append(div);}
 const h=$("ctHighlights");h.replaceChildren();for(const item of ctHighlights(m,rows)){const b=elem("button",undefined,"ct-highlight"),info=elem("span");b.type="button";info.append(elem("small",item.label),elem("strong",ctName(item.z)),elem("small",item.detail(item.z)));b.append(ctImage(item.z),info);b.onclick=()=>ctSelect(item.z);h.append(b);}if(!h.children.length)h.append(elem("p","目前未發現符合門檻的重點單卡。","muted"));
 $("ctCard").replaceChildren(...rows.slice().sort((a,b)=>ctName(a).localeCompare(ctName(b),"zh-Hant")).map(z=>researchOption(z.key,ctName(z))));$("ctCard").value=ctSelected;
 const detail=$("ctDetail");detail.replaceChildren();if(sel){const card=elem("div",undefined,"ct-detail"),info=elem("div");info.append(elem("strong",ctName(sel)),elem("p","採用率 "+ctPair(sel.x.share,sel.y.share)+"（"+ctSigned(sel.delta)+" 百分點）"),elem("p","採用副數 "+(sel.x.used??"—")+"/"+sel.x.n+" → "+(sel.y.used??"—")+"/"+sel.y.n),elem("p","平均投入 "+ctPair(sel.x.mean,sel.y.mean,ctAvg)+" 張；有使用時平均 "+ctPair(sel.x.conditional,sel.y.conditional,ctAvg)+" 張"),elem("p","本期 TOP4 "+ctPct(sel.h.share)+"（"+(sel.h.used??"—")+"/"+sel.h.n+"）／第5–16名 "+ctPct(sel.l.share)+"（"+(sel.l.used??"—")+"/"+sel.l.n+"）"),elem("p",sel.tags.join(" · ")||"持續觀察","muted"),elem("strong","研究建議"),elem("p",ctAdvice(m,sel)));card.append(ctImage(sel),info);detail.append(card);}
 const ace=$("ctAce");ace.replaceChildren();const ar=ctSortRows(ctAceRows(m),"current");for(const z of ar){const b=btn(ctName(z)+"｜"+ctPair(z.x.share,z.y.share)+"（"+ctSigned(z.delta)+" 百分點）",()=>{ $("crossQuery").value="";$("crossCategory").value="";ctSelect(z);});ace.append(b);}if(!ar.length)ace.append(elem("p","未收錄可辨識的 ACE SPEC 採用紀錄。","muted"));
 const up=ar.find(z=>z.delta>=ctThreshold),down=ar.find(z=>z.delta<=-ctThreshold);if(m.comparable&&up&&down)ace.prepend(elem("p",ctName(up)+" 採用率上升，同期 "+ctName(down)+" 下降，值得比較 ACE SPEC 選擇方向；不能確認個別玩家換卡。"));
 const tbody=$("ctRows");tbody.replaceChildren();for(const z of ordered.slice(0,ctLimit)){const tr=elem("tr"),td=elem("td");td.append(btn(ctName(z),()=>ctSelect(z)));tr.append(td,elem("td",ctPct(z.x.share)),elem("td",ctPct(z.y.share)),elem("td",ctSigned(z.delta),z.delta>0?"ct-up":z.delta<0?"ct-down":""),elem("td",ctPair(z.x.mean,z.y.mean,ctAvg)),elem("td",ctPair(z.x.conditional,z.y.conditional,ctAvg)),elem("td",ctPct(z.h.share)),elem("td",ctPct(z.l.share)),elem("td",z.tags.join("、")||"—"));tbody.append(tr);}
 $("ctMore").hidden=ordered.length<=ctLimit;ctChartRender(m,sel);
}
function ctChartView(m,z){
 const weekly=$("ctChartPeriod").value==="weeks";
 const periods=weekly?m.weeks:[m.a,m.b],facts=z?(weekly?z.w:[z.x,z.y]):[];
 return {periods,facts,title:weekly?"最近四週採用率":"前期與本期採用率",series:z?[{label:ctName(z),color:"#245c9b",values:facts.map(v=>v.share)}]:[]};
}
function ctChartRender(m,z){
 const {periods,facts,series}=ctChartView(m,z);
 const canvas=$("ctChart"),width=Math.max(280,Math.floor(canvas.parentElement.clientWidth-24)),height=250,scale=Math.min(2,window.devicePixelRatio||1);canvas.width=width*scale;canvas.height=height*scale;const ctx=canvas.getContext("2d");if(ctx){ctx.scale(scale,scale);
 trendChartDraw(ctx,0,0,width,height,periods,series);}
 const w=$("ctWeekValues");w.replaceChildren();
 if(z)periods.forEach((p,i)=>{
  const div=elem("div"),dates=p.start===p.end?p.start:p.start+" ～ "+p.end;
  div.append(elem("small",dates),elem("strong",ctPct(facts[i].share)),elem("small",(facts[i].used??"—")+"/"+p.decks+" 副"));w.append(div);
 });
}
async function ctExport(){
 if(!ctData||!ctFilter||!canResearch())return;const m=ctModel(ctData),z=m.rows.find(r=>r.key===ctSelected);if(!z)return;ctCloseExport();const ticket=ctTicket,epoch=sessionEpoch,data=ctData,valid=()=>ticket===ctTicket&&epoch===sessionEpoch&&ctData===data&&$("ctExportDialog").open;
 $("ctExportDialog").showModal();$("ctExportNote").textContent="正在製作 PNG…";let art=null;
 try{if(safeCardImage(z.r.image_url))art=await tierExportFetch(z.r.image_url);if(document.fonts?.ready)await document.fonts.ready;if(!valid())return;const c=document.createElement("canvas");c.width=1600;c.height=1100;const ctx=c.getContext("2d");ctx.fillStyle="#142b48";ctx.fillRect(0,0,1600,1100);const tx=(s,x,y,w,size=28,color="#fff")=>tierExportFitText(ctx,s,x,y,w,size,15,600,color);const rect=(x,y,w,h)=>{ctx.fillStyle="#ffffff15";ctx.fillRect(x,y,w,h);};
 tx("PTCG 牌組分析｜單卡採用趨勢",40,45,1520,34);tx(ctFilter.label+" ｜ "+ctFilter.env+" ｜ "+ctFilter.divisionLabel+" ｜ "+ctFilter.typeLabel,40,91,1520,23,"#dce8f9");tx(ctName(z),40,150,1200,40);tx(m.a.start+"～"+m.a.end+"（"+m.a.decks+"副） → "+m.b.start+"～"+m.b.end+"（"+m.b.decks+"副）",40,198,1200,24,"#dce8f9");if(art)tierExportArt(ctx,art,1320,112,220,300);
 const metrics=[["採用率",ctPair(z.x.share,z.y.share)],["採用差距",ctSigned(z.delta)+" 百分點"],["平均投入",ctPair(z.x.mean,z.y.mean,ctAvg)+" 張"],["有使用時平均",ctPair(z.x.conditional,z.y.conditional,ctAvg)+" 張"],["TOP4（"+z.h.n+"副）",ctPct(z.h.share)],["第5–16名（"+z.l.n+"副）",ctPct(z.l.share)]];
 metrics.forEach(([label,value],i)=>{const x=40+i%3*420,y=245+Math.floor(i/3)*100;rect(x,y,405,88);tx(label,x+12,y+24,380,21,"#c9d9ee");tx(value,x+12,y+61,380,30);});
 const chart=ctChartView(m,z);tx(chart.title,40,486,1520,27);trendChartDraw(ctx,40,510,1520,250,chart.periods,chart.series);tx("研究建議",40,803,1520,27,"#a7e7df");const advice=ctAdvice(m,z);ctx.font='24px "Noto Sans TC",sans-serif';let line="",y=848;for(const ch of Array.from(advice)){if(line&&ctx.measureText(line+ch).width>1500){tx(line,40,y,1520,24);y+=34;line=ch;}else line+=ch;}if(line)tx(line,40,y,1520,24);
 tx("依完整入賞樣本｜非全體使用率或勝率｜小樣本不作因果判斷",40,1062,1520,22,"#c9d9ee");
 const blob=await new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error("PNG 產生失敗")),"image/png"));if(!valid())return;ctExportUrl=URL.createObjectURL(blob);$("ctExportImage").src=ctExportUrl;$("ctExportImage").hidden=false;$("ctDownload").href=ctExportUrl;$("ctDownload").download="ptcg-card-trend-"+m.b.end+".png";$("ctDownload").hidden=false;$("ctExportNote").textContent="PNG 已產生"+(!art?"（無卡圖，統計仍完整）":"");
 }catch(e){if(valid())$("ctExportNote").textContent="匯出失敗："+e.message;}finally{art?.close?.();}
}
$("crossTrendMode").onclick=()=>{crossSetView("trend");if(!ctData&&!ctBusy&&!$("crossRun").disabled)ctLoad();};
$("ctRun").onclick=ctLoad;$("ctWeekend").onclick=()=>{ctResetDates();ctLoad();};$("ctWeek").onclick=()=>{ctResetDates("week");ctLoad();};$("ctDay").onclick=()=>{ctResetDates("day");ctLoad();};for(const id of ctInputs)$(id).onchange=()=>{$("ctChartPeriod").value="pair";ctClear();$("ctStatus").textContent="日期已變更，請分析單卡趨勢。";};
$("ctChartPeriod").onchange=()=>{if(ctData)ctRender();};
$("ctCard").onchange=()=>{ctSelected=$("ctCard").value;ctRender();};$("ctSort").onchange=()=>{ctLimit=60;ctRender();};$("ctMore").onclick=()=>{ctLimit+=60;ctRender();};$("ctExport").onclick=ctExport;$("ctExportClose").onclick=()=>$("ctExportDialog").close();$("ctExportDialog").addEventListener("close",()=>{if(!$("ctExportDialog").open)ctCloseExport();});ctResetDates();
