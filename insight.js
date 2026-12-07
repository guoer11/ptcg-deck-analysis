"use strict";
// Descriptive, deterministic analysis of the existing complete TOP16 sample.
const insightMinPeriod=30,insightMinDeck=10,insightMinDelta=.1;
const insightPct=v=>v==null?"—":v.toFixed(2)+"%";
const insightNumber=v=>v==null?"—":Number(v).toLocaleString("zh-TW");
const insightMean=v=>v==null?"—":v.toFixed(2);
const insightDP=v=>v==null?"—":v.toFixed(1);
const insightPP=v=>v==null?"—":(v>0?"+":"")+v.toFixed(2)+" 個百分點";
function insightStats(p,g,w){
 const total=Number(p.total),valid=total>0,n=valid?Number(g?.n??0):null,score=valid?weightScore(g,w):null,allScore=weightTotal(p,w),counts=valid?weightCounts(g):null;
 return {events:Number(p.events),total,n,score,counts,dp:valid?deckPower(g):null,share:valid?100*n/total:null,weighted:valid&&allScore>0&&score!==null?100*score/allScore:null,mean:n>0&&score!==null?score/n:null,champ:valid?Number(g?.first_places??0):null,top4:valid&&counts?counts[0]+counts[1]+counts[2]:null,top8:valid&&counts?counts.slice(0,4).reduce((a,b)=>a+b,0):null,csp:valid?Number(g?.csp??0):null};
}
function insightDiff(a,b){return a==null||b==null?null:b-a;}
function insightRows(a,b,w){
 const am=new Map(a.groups.filter(tierEligible).map(g=>[g.group_key,g])),bm=new Map(b.groups.filter(tierEligible).map(g=>[g.group_key,g]));
 return [...new Set([...am.keys(),...bm.keys()])].map(key=>{
 const ga=am.get(key),gb=bm.get(key),x=insightStats(a,ga,w),y=insightStats(b,gb,w);
 return {key,label:(gb||ga).label,image:(gb||ga).image,secondary_image:(gb||ga).secondary_image,x,y,delta:insightDiff(x.share,y.share),wd:insightDiff(x.weighted,y.weighted),md:insightDiff(x.mean,y.mean)};
 });
}
function insightPeriodOK(a,b){const days=p=>Math.round((Date.parse(p.end)-Date.parse(p.start))/86400000)+1;return a.end<b.start&&days(a)===days(b);}
function insightCompare(r,a,b){
 const x=r.x,y=r.y;
 if(!a.total||!b.total)return {title:"兩期資料不足",body:"至少一期沒有完整入賞樣本，不能判斷升降；可先查看有資料期間的名次拆解。"};
 if(a.start<=b.end&&b.start<=a.end)return {title:"比較期間重疊",body:"兩期含有相同日期，以下數字僅供描述，不宜據此判定趨勢。"};
 if(!insightPeriodOK(a,b))return {title:"兩期統計期間不一致",body:"日期長度不同或前後順序不一致，僅比較已收錄數字，不將差異判為升降趨勢。"};
 if(a.total<insightMinPeriod||b.total<insightMinPeriod||x.n+y.n<insightMinDeck)return {title:"樣本偏少，先觀察",body:"兩期合計入賞 "+(x.n+y.n)+" 副；少量成績可能使占比波動很大，建議累積更多賽事。"};
 if(!x.n&&y.n)return {title:"本期新入賞",body:"前期未收錄這副牌組，本期收錄 "+y.n+" 副；不代表它首次出現或首次有人使用。"};
 if(x.n&&!y.n)return {title:"本期未收錄入賞",body:"前期有 "+x.n+" 副，本期完整入賞牌組中未見；不代表沒有人使用。"};
 if(r.delta>=insightMinDelta&&y.n>x.n&&y.champ>x.champ&&r.wd!==null&&r.wd>=insightMinDelta)return {title:y.events<x.events?"場次減少，入賞與冠軍同步增加":"入賞與高名次同步上升",body:"入賞占比 "+insightPP(r.delta)+"，冠軍 "+x.champ+" → "+y.champ+"，加權占比 "+insightPP(r.wd)+"；本期上位成績全面改善。"};
 if(r.delta<=-insightMinDelta&&y.n<x.n&&y.champ<x.champ&&r.wd!==null&&r.wd<=-insightMinDelta)return {title:"入賞與高名次同步下滑",body:"入賞占比 "+insightPP(r.delta)+"，冠軍 "+x.champ+" → "+y.champ+"，加權占比 "+insightPP(r.wd)+"；本期表現較弱。"};
 if(r.delta>=insightMinDelta&&r.wd!==null&&r.wd<=-insightMinDelta)return {title:"入賞占比上升，高名次權重下降",body:"入賞占比 "+insightPP(r.delta)+"，但加權占比 "+insightPP(r.wd)+"；上位分布增加，未同步反映在加權成績。"};
 if(r.delta<=-insightMinDelta&&r.wd!==null&&r.wd>=insightMinDelta)return {title:"入賞占比下降，加權表現上升",body:"入賞占比 "+insightPP(r.delta)+"，加權占比 "+insightPP(r.wd)+"；值得留意高名次的貢獻。"};
 if(r.delta>=insightMinDelta)return {title:"入賞占比上升",body:"入賞占比 "+insightPP(r.delta)+"，副數 "+x.n+" → "+y.n+"；再搭配冠軍與加權占比確認高名次是否同步改善。"};
 if(r.delta<=-insightMinDelta)return {title:"入賞占比下降",body:"入賞占比 "+insightPP(r.delta)+"，副數 "+x.n+" → "+y.n+"；不能只憑短期下降就判定牌組變弱。"};
 return {title:"入賞占比變化有限",body:"入賞占比 "+insightPP(r.delta)+"；可再比較平均加權分與各名次組成，不宜只看副數變動。"};
}
function insightProfile(p,g,w){
 const s=insightStats(p,g,w),ranked=p.groups.filter(tierEligible).map(g=>({g,score:weightScore(g,w),mean:weightAverage(g,w)})).filter(v=>v.score!==null).sort((a,b)=>b.score-a.score);
 const all=weightTotal(p,w),envMean=all!==null&&p.total>0?all/p.total:null,envDP=deckPower({n:p.total,csp:p.total_csp});
 const rank=g&&s.score!==null?1+ranked.filter(v=>v.score>s.score).length:null,leader=ranked[0],runner=ranked[1],peer=rank===1?runner:leader;
 let title="本期名次分布",body="依各最終名次的加權分觀察上位成績。";
 if(!p.total||!g||!s.n){title="本期沒有可分析的入賞";body="未收錄該牌組完整入賞資料，不推論勝率。";}
 else if(s.score===null){title="名次資料不足";body="請重新分析以取得完整的四強與八強欄位。";}
 else if(s.n<insightMinDeck){title="入賞樣本偏少";body="只有 "+s.n+" 副完整入賞，平均加權分容易被單場高名次影響。";}
 else if(envMean!==null&&s.mean>envMean*1.1){title="入賞中的高名次表現突出";body="平均 "+insightMean(s.mean)+" 分／副，高於本期全部完整入賞的 "+insightMean(envMean)+" 分／副；不等於全體參賽勝率。";}
 else if(envMean!==null&&s.mean<envMean*.9){title="入賞平均名次分數低於環境";body="平均 "+insightMean(s.mean)+" 分／副，低於環境 "+insightMean(envMean)+"；請搭配入賞數與名次組成。";}
 else if(envMean!==null){title="入賞平均名次分數接近環境";body="平均 "+insightMean(s.mean)+" 分／副，環境平均 "+insightMean(envMean)+"；仍須搭配樣本數判讀。";}
 const parts=g?weightParts(g,w):null,partTotal=parts?.reduce((a,b)=>a+b,0)??0;
 let breakdown="沒有可拆解的加權積分。";
 if(partTotal>0){const max=Math.max(...parts),ids=parts.map((v,i)=>v===max?i:-1).filter(i=>i>=0);breakdown=ids.map(i=>weightLabels[i]).join("、")+"貢獻最高："+max+" 分（"+(100*max/partTotal).toFixed(1)+"%"+(ids.length>1?"，各項並列":"")+"）。";}
 if(s.n>=insightMinDeck&&s.dp!==null&&envDP!==null&&envDP>0){body+=" 🔥 DP（平均 CSP） "+s.dp.toFixed(1)+"，環境平均 "+envDP.toFixed(1)+"；"+(s.dp>envDP*1.1?"高於環境平均。":s.dp<envDP*.9?"低於環境平均。":"接近環境平均。");}return {s,rank,envDP,peer:peer?{label:peer.g.label,score:peer.score,gap:s.score===null?null:s.score-peer.score}:null,envMean,title,body,parts,breakdown};
}
function insightHighlights(rows,a,b,w){
 const available=rows.filter(r=>r.x.n+r.y.n>=insightMinDeck&&r.delta!==null),out=[];
 const add=(kind,r,desc)=>{if(r)out.push({kind,key:r.key,label:r.label,desc});};
 const leader=rows.filter(r=>r.y.n>0&&r.y.score!==null).sort((a,b)=>b.y.score-a.y.score)[0];
 if(leader)add("本期加權領先",leader,leader.y.score+" 分 · "+leader.y.n+" 副 · 平均 "+insightMean(leader.y.mean)+" 分／副");
 if(a.total>=insightMinPeriod&&b.total>=insightMinPeriod&&insightPeriodOK(a,b)){
 const up=available.filter(r=>r.delta>=insightMinDelta).sort((a,b)=>b.delta-a.delta)[0],down=available.filter(r=>r.delta<=-insightMinDelta).sort((a,b)=>a.delta-b.delta)[0];
 if(up)add("入賞占比上升最多",up,insightPP(up.delta)+" · "+up.x.n+" → "+up.y.n+" 副");
 if(down)add("入賞占比下降最多",down,insightPP(down.delta)+" · "+down.x.n+" → "+down.y.n+" 副");
 const wu=available.filter(r=>r.wd!==null&&r.wd>=insightMinDelta).sort((a,b)=>b.wd-a.wd)[0];
 if(wu)add("加權占比上升最多",wu,insightPP(wu.wd)+" · "+wu.x.score+" → "+wu.y.score+" 分");
 }
 const high=rows.filter(r=>r.y.n>=insightMinDeck&&r.y.mean!==null).sort((a,b)=>b.y.mean-a.y.mean)[0];
 if(high)add("入賞平均加權分最高（至少10副）",high,insightMean(high.y.mean)+" 分／副 · "+high.y.n+" 副");
 return out;
}
function insightWarnings(a,b,cutoff){
 const warnings=[];if(a.start<=b.end&&b.start<=a.end)warnings.push("兩期日期重疊");else if(!insightPeriodOK(a,b))warnings.push("兩期天數不同或前後順序不一致");
 if([a,b].some(p=>Number(p.rankings)>Number(p.total)))warnings.push("有排名缺完整牌表");
 if([a,b].some(p=>p.first_date&&(p.first_date>p.start||p.last_date<p.end)))warnings.push("實際收錄日期未涵蓋指定期間");
 if(cutoff&&[a,b].some(p=>p.start<cutoff))warnings.push("部分日期可能已清理");
 if([a,b].some(p=>Number(p.total)<insightMinPeriod))warnings.push("至少一期少於30副完整入賞");
 if([a,b].some(p=>p.total&&weightTotal(p)===null))warnings.push("部分名次統計不完整");
 return warnings;
}
let insightModel=null;
function insightMetric(label,value){const box=elem("div",undefined,"insight-metric");box.append(elem("span",label),elem("strong",value));return box;}
function insightPair(a,b,fmt=insightNumber){return fmt(a)+" → "+fmt(b);}
function insightAdvice(p,g,w,profile){
 const s=profile.s;if(!p.total||!g||!s.n||s.score===null)return "先補齊該期間的賽事及名次資料，再研究牌組。";
 if(s.n<20)return "此牌組入賞不足20副，先保留觀察，等更多賽事確認再調整選牌方向。";
 const peer=p.groups.filter(z=>tierEligible(z)&&z.group_key!==g.group_key&&Number(z.n)>s.n&&Number(z.n)>=20&&weightScore(z,w)>0&&s.score/weightScore(z,w)>=.7&&weightAverage(z,w)<s.mean).sort((x,y)=>weightScore(y,w)-weightScore(x,w))[0];
 if(peer)return "相較 "+deckTypeDisplayLabel(peer.label)+"，此牌組入賞較少，但平均加權分較高（"+insightMean(s.mean)+" vs "+insightMean(weightAverage(peer,w))+"）。建議優先比較兩者的前四強構築。";
 if(profile.envMean!==null&&s.mean>profile.envMean*1.1)return "已入賞牌組的平均名次分數高於環境。建議優先查看冠軍、亞軍與四強構築，再比較一般入賞卡表的差異。";
 if(profile.envMean!==null&&s.mean<profile.envMean*.9)return "先研究此牌組的高名次卡表與一般入賞卡表有何差異，不宜只看入賞副數或總分選牌。";
 return "建議比較冠亞軍及前四強卡表，確認哪些構築值得實際練習；再觀察下一期是否維持相同表現。";
}
function insightModelFor(a,b,rows,key,period,w){
 const r=rows.find(r=>r.key===key);if(!r)return null;const p=period==="a"?a:b,g=p.groups.find(g=>g.group_key===key);
 const profile=insightProfile(p,g,w);return {r,a,b,period,p,comparison:insightCompare(r,a,b),profile,advice:insightAdvice(p,g,w,profile),weights:w.slice(),warnings:insightWarnings(a,b,researchRetentionCutoff())};
}
function insightRender(){
 const root=$("insightSection");if(!trendData||!trendFilter){root.hidden=true;insightModel=null;return;}
 const [a,b]=trendData.periods,w=weightValues.slice(),rows=insightRows(a,b,w),select=$("insightDeck"),key=select.value;
 root.hidden=false;const highlights=$("insightHighlights");highlights.replaceChildren();
 for(const h of insightHighlights(rows,a,b,w)){const btnEl=elem("button",undefined,"insight-highlight");btnEl.type="button";btnEl.append(elem("span",h.kind),elem("strong",deckTypeDisplayLabel(h.label)),elem("small",h.desc));btnEl.onclick=()=>{select.value=h.key;insightRender();};highlights.append(btnEl);}
 if(!highlights.children.length)highlights.append(elem("p","目前沒有足夠資料產生重點。","muted"));
 const options=rows.slice().sort((a,b)=>(b.y.score??-1)-(a.y.score??-1)||(b.y.n??0)-(a.y.n??0)||a.label.localeCompare(b.label,"zh-Hant"));
 select.replaceChildren(...options.map(r=>researchOption(r.key,deckTypeDisplayLabel(r.label))));select.value=options.some(r=>r.key===key)?key:options[0]?.key||"";
 const period=$("insightPeriod").value==="a"?"a":"b",m=insightModelFor(a,b,rows,select.value,period,w);insightModel=m;
 $("insightCards").hidden=!m;$("insightExport").disabled=!m||trendExportBusy;$("insightWarning").textContent=insightWarnings(a,b,researchRetentionCutoff()).join("；");
 if(!m)return;
 const {r,comparison,profile}=m,x=r.x,y=r.y,s=profile.s;
 $("insightCompareTitle").textContent=comparison.title;$("insightCompareText").textContent=comparison.body;
 $("insightCompareMetrics").replaceChildren(...[["城市賽場次",insightPair(x.events,y.events)],["16強入賞副數",insightPair(x.n,y.n)],["冠軍數",insightPair(x.champ,y.champ)],["入賞占比",insightPair(x.share,y.share,insightPct)],["加權總分",insightPair(x.score,y.score)],["加權占比",insightPair(x.weighted,y.weighted,insightPct)],["平均加權分／副",insightPair(x.mean,y.mean,insightMean)],["TOP4",insightPair(x.top4,y.top4)],["🔥 DP（平均 CSP）",insightPair(x.dp,y.dp,insightDP)]].map(v=>insightMetric(...v)));
 $("insightProfileTitle").textContent=profile.title;$("insightProfileText").textContent=profile.body;$("insightAdvice").textContent=m.advice;$("insightProfileDate").textContent=trendPeriodLabel(m.p);
 $("insightProfileMetrics").replaceChildren(...[["加權總分",insightNumber(s.score)],["平均加權分／副",insightMean(s.mean)],["環境平均加權分",insightMean(profile.envMean)],["🔥 DP（平均 CSP）",insightDP(s.dp)],["環境 🔥 DP（平均 CSP）",insightDP(profile.envDP)],["加權排名",profile.rank==null?"—":"第 "+profile.rank+" 名"],["入賞副數",insightNumber(s.n)],["冠軍／亞軍",s.counts? s.counts[0]+" / "+s.counts[1]:"—"],["TOP4／TOP8",insightNumber(s.top4)+" / "+insightNumber(s.top8)],["CSP",insightNumber(s.csp)]].map(v=>insightMetric(...v)));
 $("insightPeer").textContent=profile.peer&&profile.rank!==null?"與 "+deckTypeDisplayLabel(profile.peer.label)+" 比較："+insightNumber(s.score)+" vs "+profile.peer.score+" 分（差 "+Math.abs(profile.peer.gap)+" 分）":"";
 const art=$("insightArt");art.replaceChildren();const g=m.p.groups.find(g=>g.group_key===r.key),im=g&&browserGroupArt(g.image,g.secondary_image,deckTypeDisplayLabel(r.label));if(im)art.append(im);
 $("insightBreakText").textContent=profile.breakdown;$("insightBreakRows").replaceChildren();
 if(profile.parts&&s.counts){const max=Math.max(1,...profile.parts);profile.parts.forEach((v,i)=>{const line=elem("div",undefined,"insight-part"),track=elem("div",undefined,"insight-track"),bar=elem("div");bar.style.width=100*v/max+"%";bar.style.background=weightColors[i];track.append(bar);line.append(elem("span",weightLabels[i]),track,elem("strong",s.counts[i]+" × "+w[i]+" = "+v+" 分"));$("insightBreakRows").append(line);});}
}
function insightInvalidate(){insightModel=null;$("insightSection").hidden=true;$("insightExport").disabled=true;$("insightHighlights").replaceChildren();$("insightCards").hidden=true;}
function insightExportDraw(ctx,m,filter,art){
 const {r,a,b,comparison,profile,weights}=m,s=profile.s,W=1600,H=1230;
 const text=(v,x,y,max,size=26,color="#eef5ff",weight=600)=>tierExportFitText(ctx,v,x,y,max,size,15,weight,color);
 const panel=(x,y,w,h)=>{ctx.fillStyle="#1c3455";ctx.fillRect(x,y,w,h);ctx.strokeStyle="#58769b";ctx.lineWidth=1;ctx.strokeRect(x,y,w,h);};
 const gradient=ctx.createLinearGradient(0,0,W,H);gradient.addColorStop(0,"#172f55");gradient.addColorStop(1,"#101e35");ctx.fillStyle=gradient;ctx.fillRect(0,0,W,H);
 text("PTCG 牌組分析 ｜ 重點分析",40,38,1500,26,"#b9cee6");text(deckTypeDisplayLabel(r.label),40,100,1500,44);
 text(comparison.title,40,160,1500,33,"#8fe3cb",700);text(comparison.body,40,207,1500,25);
 text(trendPeriodLabel(a)+"  →  "+trendPeriodLabel(b)+" ｜ "+filter.divisionLabel,40,251,1500,22,"#b9cee6");
 const items=[["城市賽場次",insightPair(r.x.events,r.y.events)],["16強入賞",insightPair(r.x.n,r.y.n)],["冠軍",insightPair(r.x.champ,r.y.champ)],["入賞占比",insightPair(r.x.share,r.y.share,insightPct)],["加權總分",insightPair(r.x.score,r.y.score)],["平均加權分／副",insightPair(r.x.mean,r.y.mean,insightMean)],["🔥 DP（平均 CSP）",insightPair(r.x.dp,r.y.dp,insightDP)],["單期 🔥 DP（平均 CSP）",insightDP(s.dp)],["單期環境 🔥 DP（平均 CSP）",insightDP(profile.envDP)]];
 items.forEach(([l,v],i)=>{const x=40+(i%3)*510,y=283+Math.floor(i/3)*105;panel(x,y,500,96);text(l,x+15,y+24,470,21,"#b9cee6");text(v,x+15,y+64,470,34,"#fff");});
 panel(40,610,1010,350);panel(1065,610,495,350);
 text("單期名次拆解 ｜ "+trendPeriodLabel(m.p),58,636,975,25);
 text("加權 "+insightNumber(s.score)+" 分 ｜ 平均 "+insightMean(s.mean)+" ｜ 排名 "+(profile.rank??"—"),58,674,975,24,"#8fe3cb");
 if(profile.parts&&s.counts){const max=Math.max(1,...profile.parts);profile.parts.forEach((v,i)=>{const y=715+i*42;text(weightLabels[i],58,y,165,20);ctx.fillStyle="#304c70";ctx.fillRect(225,y-12,460,24);ctx.fillStyle=weightColors[i];ctx.fillRect(225,y-12,460*v/max,24);text(s.counts[i]+" × "+weights[i]+" = "+v+" 分",705,y,330,21);});}
 else text("沒有可拆解的名次資料",58,756,975,24,"#b9cee6");
 text(profile.breakdown,58,935,975,20);
 if(art)tierExportArt(ctx,art,1080,623,465,323);else text("卡圖暫無",1090,785,445,26,"#b9cee6");
 text(profile.body,40,987,1520,23,"#8fe3cb");
 text("研究建議："+m.advice,40,1040,1520,23,"#eef5ff");
 text(filter.envLabel+" ｜ 權重 "+weights.join("/")+" ｜ "+(m.warnings.length?m.warnings.join("；"):"兩期完整入賞樣本 "+a.total+" → "+b.total+" 副"),40,1135,1520,20,"#b9cee6");
 text("依已收錄 TOP16 完整牌組，非全體使用率或勝率；規則式摘要，不代表未來賽果。",40,1190,1520,20,"#b9cee6");
}
async function insightExport(){
 if(!insightModel||!trendFilter||role!=="admin"||trendExportBusy)return;
 const m=insightModel,filter=trendFilter,data=trendData,revision=weightRevision,epoch=sessionEpoch;
 trendExportReset();const run=++trendExportTicket,valid=()=>run===trendExportTicket&&epoch===sessionEpoch&&revision===weightRevision&&data===trendData&&role==="admin";
 trendExportBusy=true;$("insightExport").disabled=true;$("trendExport").disabled=true;$("trendExportNote").textContent="正在產生重點分析圖…";$("trendExportDialog").showModal();
 let art=null;try{
 const g=m.p.groups.find(g=>g.group_key===m.r.key);if(g&&safeCardImage(g.image))art=await tierExportFetch(g.image);
 if(document.fonts?.ready)await document.fonts.ready;if(!valid())return;
 const canvas=document.createElement("canvas");canvas.width=1600;canvas.height=1230;const ctx=canvas.getContext("2d");if(!ctx)throw Error("無法建立圖片");insightExportDraw(ctx,m,filter,art);
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG 產生失敗")),"image/png"));if(!valid())return;
 trendExportUrl=URL.createObjectURL(blob);$("trendExportPreview").src=trendExportUrl;$("trendExportPreview").hidden=false;$("trendExportDownload").href=trendExportUrl;$("trendExportDownload").download="ptcg-insight-"+m.b.end+".png";$("trendExportDownload").hidden=false;$("trendExportNote").textContent="重點分析 PNG｜1600 × 1230"+(g&&safeCardImage(g.image)&&!art?"；卡圖未能載入，保留數據":"");
 }catch(e){if(valid())$("trendExportNote").textContent="匯出失敗："+e.message;}
 finally{art?.close?.();if(run===trendExportTicket){trendExportBusy=false;$("insightExport").disabled=!insightModel;$("trendExport").disabled=!trendData;}}
}
$("insightDeck").onchange=insightRender;$("insightPeriod").onchange=insightRender;$("insightExport").onclick=insightExport;
$("trendExportDialog").addEventListener("close",()=>{$("insightExport").disabled=!insightModel;});
