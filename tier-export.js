"use strict";
let tierExportBusy=false,tierExportUrl=null,tierExportRun=0,tierExportExternal=null;
function tierExportGroups(data,mode){
 const leader=tierLeader(data,mode);
 return (data?.groups||[]).map(g=>({...g,percent:tierPercent(g,data,mode),weighted:weightScore(g),level:tierLevel(g,leader,mode)})).filter(g=>g.level>=1&&g.level<=4).sort((a,b)=>a.level-b.level||b.percent-a.percent||Number(b.n)-Number(a.n)||a.label.localeCompare(b.label,"zh-Hant"));
}
function tierExportSync(){$("tierExport").disabled=tierExportBusy||!canResearch()||!tierFilterSnapshot||!tierExportGroups(tierData,tierMode).length;}
function tierExportRelease(){if(tierExportUrl)URL.revokeObjectURL(tierExportUrl);tierExportUrl=null;$("tierExportPreview").removeAttribute("src");$("tierExportPreview").hidden=true;$("tierExportDownload").removeAttribute("href");$("tierExportDownload").hidden=true;}
function tierExportReset(){tierExportExternal=null;tierExportRun++;tierExportBusy=false;tierExportRelease();if($("tierExportDialog").open)$("tierExportDialog").close();}
function tierExportLayout(groups,mode){
 const width=1920,margin=32,labelW=128,cols=4,gap=16,cellW=(width-2*margin-labelW-2*gap-(cols-1)*gap)/cols,cellH=mode==="weighted"?300:220,header=mode==="weighted"?254:182,footer=76;
 let y=header;const bands=[];
 for(let level=1;level<=4;level++){const items=groups.filter(g=>g.level===level);if(!items.length)continue;const rows=Math.ceil(items.length/cols),height=rows*cellH+(rows-1)*gap+24;bands.push({level,items,y,height});y+=height+gap;}
 return {width,height:y+footer,margin,labelW,cols,gap,cellW,cellH,bands};
}
function tierExportSnapshot(){
 const data=tierData,mode=tierMode,filter={...tierFilterSnapshot};
 const env=researchEnvs.find(e=>e.id===filter.environment);
 return {groups:tierExportGroups(data,mode),mode,environment:env?researchEnvironmentLabel(env):filter.environment==="unassigned"?"尚未設定環境":"全部日本環境",division:$("tierDivision").selectedOptions[0]?.textContent||"全部組別",scope:tierScopeLabel(filter.top),top:filter.top||16,actualFrom:data.first_date||"無資料",actualTo:data.last_date||"無資料",total:Number(data.total),events:Number(data.events),points:Number(data.total_csp),weighted:weightTotal(data),weights:weightText(),weightArray:weightValues.slice(),weightRevision,epoch:sessionEpoch,ticket:tierTicket};
}
// Reuse only canvas-safe loaded art; displayed cross-origin images can taint a canvas.
function tierExportLoadedArt(){
 const map=new Map();
 for(const img of document.querySelectorAll(".tier-card .browser-art-stack img")){
  if(!img.complete||!img.naturalWidth||!img.naturalHeight)continue;
  const url=img.currentSrc||img.src;if(!safeCardImage(url)||map.has(url))continue;
  try{const c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");ctx.drawImage(img,0,0,1,1);ctx.getImageData(0,0,1,1);map.set(url,img);}catch{}
 }
 return map;
}
async function tierExportDecode(blob){
 if(!blob||!["image/png","image/jpeg","image/jpg"].includes(blob.type.split(";")[0].toLowerCase())||blob.size>2*1024*1024||!blob.size)return null;
 try{const b=await createImageBitmap(blob);if(b.width&&b.height)return b;b.close();}catch{}
 const local=URL.createObjectURL(blob);
 try{return await new Promise(resolve=>{const img=new Image();let settled=false;const finish=v=>{if(settled)return;settled=true;clearTimeout(timer);img.onload=img.onerror=null;resolve(v);};const timer=setTimeout(()=>finish(null),5000);img.onload=()=>finish(img.naturalWidth&&img.naturalHeight?img:null);img.onerror=()=>finish(null);img.src=local;});}finally{URL.revokeObjectURL(local);}
}
async function tierExportFetch(url,valid=()=>true,retry=false){
 if(!safeCardImage(url)||!valid())return null;
 const proxy=async()=>{
  await refreshCredential();if(!valid()||!canResearch()||!credential?.Authorization)return null;
  const r=await fetch(BASE+"/functions/v1/jp-research",{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json",...credential},body:JSON.stringify({action:"tier_export_art",url}),signal:AbortSignal.timeout(18000)});
  return r.ok?await tierExportDecode(await r.blob()):null;
 };
 const direct=async()=>{
  const r=await fetch(url,{mode:"cors",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",cache:retry?"reload":"default",signal:AbortSignal.timeout(retry?12000:8000)});
  return r.ok?await tierExportDecode(await r.blob()):null;
 };
 for(const load of retry?[proxy,direct]:[direct,proxy]){
  if(!valid())return null;
  try{const img=await load();if(img){if(valid())return img;img.close?.();return null;}}catch{}
 }
 return null;
}
function tierExportFitText(ctx,text,x,y,max,fontSize=24,min=14,weight=600,color="#14243a",align="left"){
 text=String(text??"");ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillStyle=color;
 const font=n=>weight==="bold"?'bold '+n+'px "Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei","PingFang TC",sans-serif':weight+" "+n+'px "Noto Sans TC","Microsoft JhengHei","PingFang TC","Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';let size=fontSize;ctx.font=font(size);while(size>min&&ctx.measureText(text).width>max)ctx.font=font(--size);
 if(ctx.measureText(text).width>max){const chars=Array.from(text);while(chars.length&&ctx.measureText(chars.join("")+"…").width>max)chars.pop();text=chars.join("")+"…";}ctx.fillText(text,x,y);
}
function tierExportArt(ctx,img,x,y,w,h){if(!img)return;const iw0=img.naturalWidth||img.width,ih0=img.naturalHeight||img.height,scale=Math.min(w/iw0,h/ih0),iw=iw0*scale,ih=ih0*scale;ctx.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);}
// Landscape tiles share the website's information hierarchy and full-width score breakdown.
function tierExportRect(ctx,x,y,w,h,fill,r=12,stroke=null){
 ctx.beginPath();if(typeof ctx.roundRect==="function")ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function tierExportCardStack(ctx,main,secondary,x,top,w,h,distinct=true){
 if(main&&secondary&&distinct){
  const mw=w*.77,mh=h*.88,sw=w*.49,sh=h*.62;
  tierExportArt(ctx,main,x,top,mw,mh);
  ctx.save();ctx.shadowColor="rgba(20,43,72,.25)";ctx.shadowBlur=5;ctx.shadowOffsetY=2;tierExportArt(ctx,secondary,x+w-sw,top+h-sh,sw,sh);ctx.restore();
 }else if(main||secondary)tierExportArt(ctx,main||secondary,x,top,w,h);
 else{tierExportRect(ctx,x+8,top+8,w-16,h-16,"#eef2f6",8);tierExportFitText(ctx,"卡圖暫無",x+w/2,top+h/2,w-20,17,12,500,"#657489","center");}
}
function tierExportWeightBar(ctx,g,s,x,y,w){
 const p=weightParts(g,s.weightArray),active=weightActiveIndices(s.weightArray);if(!p||!active.length)return;
 const total=p.reduce((a,b)=>a+b,0),barH=14;let pos=x;
 ctx.save();ctx.beginPath();if(typeof ctx.roundRect==="function")ctx.roundRect(x,y,w,barH,5);else ctx.rect(x,y,w,barH);ctx.clip();ctx.fillStyle="#e9edf2";ctx.fillRect(x,y,w,barH);
 if(total>0)p.forEach((n,i)=>{const sw=w*n/total;if(sw>0){ctx.fillStyle=weightColors[i];ctx.fillRect(pos,y,sw,barH);pos+=sw;}});ctx.restore();
 const gap=5,boxW=(w-gap*(active.length-1))/active.length,labels=["冠軍","亞軍","3–4名","5–8名","9–16名"];
 active.forEach((i,j)=>{const n=p[i],left=x+j*(boxW+gap);tierExportRect(ctx,left,y+20,boxW,53,"#f1f4f8",5);ctx.fillStyle=weightColors[i];ctx.fillRect(left+2,y+20,boxW-4,4);tierExportFitText(ctx,labels[i],left+boxW/2,y+35,boxW-5,15,12,500,"#526477","center");tierExportFitText(ctx,n.toLocaleString("zh-TW"),left+boxW/2,y+57,boxW-5,22,14,700,"#26374a","center");});
}
function tierExportDraw(ctx,s,layout,art){
 const {width,height,margin,labelW,gap,cellW,cellH,cols,bands}=layout;
 ctx.fillStyle="#f4f6fa";ctx.fillRect(0,0,width,height);ctx.fillStyle="#10243c";ctx.fillRect(0,0,width,158);
 tierExportFitText(ctx,s.market==="TW"?"台灣 "+s.league+"｜牌組使用率排行":"日本 PTCG 環境 Tier 排行榜",margin,42,width-2*margin,40,28,750,"#ffffff");
 tierExportFitText(ctx,s.environment+" ｜ "+s.division+" ｜ "+s.scope+" ｜ "+(s.mode==="weighted"?(s.market==="TW"?"入賞加權排行 ｜ ":"加權積分排行 ｜ ")+s.weights:s.mode==="csp"?"CSP 積分排行":s.market==="TW"?"全場使用率排行":"入賞占比排行"),margin,94,width-2*margin,28,18,650,"#e6edf7");
 tierExportFitText(ctx,"實際資料 "+s.actualFrom+" ～ "+s.actualTo+"　｜　"+s.events.toLocaleString("zh-TW")+" 場　｜　"+s.total.toLocaleString("zh-TW")+(s.market==="TW"?" 人次參賽":" 副完整牌組")+(s.mode==="weighted"?"　｜　"+s.weighted.toLocaleString("zh-TW")+" 加權分":s.mode==="csp"?"　｜　"+s.points.toLocaleString("zh-TW")+" CSP":""),margin,131,width-2*margin,22,15,500,"#d4e2f5");
 if(s.mode==="weighted"){
  tierExportRect(ctx,margin,174,width-2*margin,66,"#fff",10,"#dbe4ed");
  tierExportFitText(ctx,"加權分數圖例",margin+14,193,210,20,16,700);
  tierExportFitText(ctx,"長條比例為各名次貢獻分數；權重為 0 的名次不顯示。",margin+220,193,width-2*margin-240,18,14,500,"#526477");
  const active=weightActiveIndices(s.weightArray),iw=(width-2*margin-28)/Math.max(1,active.length);active.forEach((i,j)=>{const label=weightLabels[i],x=margin+14+j*iw;tierExportRect(ctx,x,214,16,16,weightColors[i],3);tierExportFitText(ctx,label+" × "+s.weightArray[i]+" 分／副",x+24,222,iw-30,19,14,600,"#26374a");});
 }
 const pales=["#f6c3bf","#f6d6b2","#f5e8b4","#cde5c4"];
 for(const band of bands){
  const {level,items,y,height:bh}=band;tierExportRect(ctx,margin,y,labelW,bh,pales[level-1],12);
  tierExportFitText(ctx,"Tier "+level,margin+labelW/2,y+bh/2,labelW-12,30,23,750,"#27364a","center");
  items.forEach((g,i)=>{
   const x=margin+labelW+gap+(i%cols)*(cellW+gap),top=y+12+Math.floor(i/cols)*(cellH+gap),name=deckTypeDisplayLabel(g.label),pad=16,artW=134,infoW=cellW-2*pad-artW-12;
   tierExportRect(ctx,x,top,cellW,cellH,"#fff",12,"#d8e1eb");
   const tx=x+pad,main=art.get(g.image),secondary=art.get(g.secondary_image);
   tierExportFitText(ctx,name,tx,top+25,cellW-2*pad,25,17,700);
   tierExportFitText(ctx,g.percent.toFixed(2)+"%",tx,top+65,infoW,33,23,750,"#205a98");
   const metric=s.mode==="weighted"?g.weighted.toLocaleString("zh-TW")+" 加權分":s.market==="TW"?g.n.toLocaleString("zh-TW")+" 人次使用":Number(g.csp).toLocaleString("zh-TW")+" CSP";
   tierExportFitText(ctx,metric+(s.mode==="weighted"||s.market!=="TW"?" · "+(g.placement_n??g.n)+" 副入賞":""),tx,top+99,infoW,18,13,500,"#526477");
   tierExportFitText(ctx,s.market==="TW"?"平均加權分："+(weightAverage(g,s.weightArray)?.toFixed(2)??"—"): "DP（平均 CSP）："+deckPowerText(g),tx,top+128,infoW,18,13,650,"#526477");
   tierExportFitText(ctx,"冠軍 "+g.first_places+" · 亞軍 "+g.second_places+" · TOP8 "+g.top8,tx,top+155,infoW,16,12,500,"#526477");
   tierExportRect(ctx,tx,top+173,infoW,5,"#e2e8f0",2);if(g.percent>0)tierExportRect(ctx,tx,top+173,infoW*Math.min(100,g.percent)/100,5,"#537eb1",2);
   if(s.mode==="weighted"&&s.market!=="TW"){const avg=weightAverage(g,s.weightArray);tierExportFitText(ctx,avg===null?"平均 —":"平均 "+avg.toFixed(2)+" 分／副",tx,top+194,infoW,16,12,500,"#526477");}
   tierExportCardStack(ctx,main,secondary,x+cellW-pad-artW,top+43,artW,s.mode==="weighted"?157:157,g.image!==g.secondary_image);
   if(s.mode==="weighted")tierExportWeightBar(ctx,g,s,tx,top+211,cellW-2*pad);
  });
 }
 tierExportFitText(ctx,s.market==="TW"?"全場使用率以參賽人次為分母；未記錄牌組仍列入分母。入賞加權另依已收錄上位名次計算。":"僅呈現 Tier 1–4；其他與待確認仍納入占比分母。統計為已收錄牌組，非全場使用率。",margin,height-38,width-2*margin,20,14,500,"#52637a");
}

// Share the same ranked groups, denominator and DP as the full export.
function tierShareLayout(groups){
 const levels=[1,2,3,4].map(level=>groups.filter(g=>g.level===level));
 const cols=Math.min(8,Math.max(5,...levels.map(items=>items.length)));
 const bands=[];let y=174;
 levels.forEach((items,i)=>{
  if(!items.length)return;
  const height=Math.ceil(items.length/cols)*318+12;
  bands.push({items,level:i+1,y,height});y+=height+8;
 });
 return {bands,cols,width:166+cols*208,height:y+64};
}
function tierShareArt(ctx,img,x,y,w,h){
 const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
 const sw=Math.min(iw*.92,ih*w/h),sh=sw*h/w;
 // Focus on the illustration above the card's attack text.
 ctx.drawImage(img,(iw-sw)/2,Math.max(0,ih*.31-sh/2),sw,sh,x,y,w,h);
}
function tierShareDraw(ctx,s,layout,art,icon){
 const {width,height,bands,cols}=layout;
 const text=(str,x,y,max,size,color="#172c46",align="center",min=20)=>
  tierExportFitText(ctx,str,x,y,max,size,min,"bold",color,align);
 const rect=(x,y,w,h,c,r=0)=>tierExportRect(ctx,x,y,w,h,c,r);
 const mode=s.mode==="weighted"?(s.market==="TW"?"入賞加權積分占比":"加權積分占比"):s.mode==="csp"?"CSP 占比":s.market==="TW"?"全場牌組使用率":"入賞牌組占比";
 rect(0,0,width,height,"#fff");rect(0,0,width,164,"#102844");
 if(icon)ctx.drawImage(icon,22,20,86,86);
 const start=icon?128:30;
 text(s.market==="TW"?"台灣 "+s.league+" 環境分析":"日本 PTCG 環境分析",start,44,width-start-505,43,"#fff","left");
 text(s.environment+"  /  "+s.division+"  /  "+s.scope,start,94,width-start-490,30,"#b9dcff","left");
 text(s.actualFrom+" ～ "+s.actualTo,width-28,44,460,32,"#fff","right");
 text(s.events+" 場  ·  "+s.total.toLocaleString("zh-TW")+(s.market==="TW"?" 人次參賽":" 副牌組"),width-28,94,460,31,"#fff","right");
 text("百分比＝"+mode+(s.market==="TW"?(s.mode==="weighted"?"     /     均分＝平均加權分":"     /     使用人次＝已記錄牌型"):"     /     DP＝平均 CSP"),30,137,width-60,27,"#ffda86","left");
 const colors=[["#ffecec","#ad374c"],["#fff1dd","#a64a12"],["#fff8d9","#865d00"],["#e3f6ef","#126959"]];
 for(const {items,level,y,height:h} of bands){
  const [pale,ink]=colors[level-1];
  rect(12,y,width-24,h,pale,16);rect(12,y,130,h,ink,16);
  text("SABC"[level-1],77,y+h/2-21,110,78,"white");
  text("Tier "+level,77,y+h/2+43,116,29,"white");
  items.forEach((g,i)=>{
   const x=158+i%cols*208,t=y+12+Math.floor(i/cols)*318,c=x+98;
   const pics=[...new Set([art.get(g.image),art.get(g.secondary_image)].filter(Boolean))];
   const label=deckTypeDisplayLabel(g.label).replace(/\s+/g," ").trim();
   rect(x,t,196,306,"white",12);
   ctx.save();ctx.beginPath();ctx.rect(x,t+42,196,168);ctx.clip();
   if(pics.length===2){
    tierShareArt(ctx,pics[0],x,t+42,196,83);
    tierShareArt(ctx,pics[1],x,t+127,196,83);
   }else if(pics.length)tierShareArt(ctx,pics[0],x,t+42,196,168);
   else {rect(x,t+42,196,168,"#e6edf5");text("無卡圖",c,t+126,180,26,"#526477");}
   ctx.restore();
   text(label,c,t+22,186,29,"#102844","center",17);
   rect(x,t+210,196,96,"#182c42",10);rect(x,t+210,196,52,"#0069b5");
   text(g.percent.toFixed(1)+"%",c,t+237,184,44,"white");
   text(s.market==="TW"?(s.mode==="weighted"?"均分 "+(weightAverage(g,s.weightArray)?.toFixed(1)??"—"):g.n.toLocaleString("zh-TW")+" 人次使用"):"DP "+deckPowerText(g),c,t+284,184,33,"#ffdb83");
  });
 }
 text(s.market==="TW"?"全場使用率以參賽人次為分母；未記錄牌組仍計入分母。入賞加權另依上位名次計算。":"僅列 Tier 1–4，其他與待確認仍計入分母。統計依已收錄入賞牌組，非全場使用率。",width/2,height-34,width-48,24,"#465e77");
}

let tierShareMode=false;
function tierExportOpenTaiwan(snapshot,valid){if(tierExportBusy||!canResearch()||!snapshot.groups.length||!valid())return;tierExportExternal={snapshot,valid};tierChooseFormat(false);}
function tierChooseFormat(share){
 if(tierExportBusy)return;
 tierShareMode=share;
 for(const [id,on] of [["tierFull",!share],["tierExportShare",share]]){
  $(id).classList.toggle("primary",on);
  $(id).setAttribute("aria-pressed",String(on));
 }
 tierExportMake();
}
async function tierExportMake(){
 const share=tierShareMode;
 if(tierExportBusy||!canResearch())return;const external=tierExportExternal;if(!external&&(!tierData||!tierFilterSnapshot))return;const s=external?external.snapshot:tierExportSnapshot();if(!s.groups.length||external&&!external.valid())return;
 const run=++tierExportRun,valid=()=>run===tierExportRun&&s.epoch===sessionEpoch&&s.weightRevision===weightRevision&&canResearch()&&(external?tierExportExternal===external&&external.valid():!tierExportExternal&&s.ticket===tierTicket&&s.mode===tierMode);
 $("tierFull").disabled=$("tierExportShare").disabled=true;
 tierExportBusy=true;tierExportSync();tierExportRelease();$("tierExportNote").textContent="正在準備官方卡圖…";if(!$("tierExportDialog").open)$("tierExportDialog").showModal();$("tierExportRetry").disabled=true;const images=new Map();
 try{const urls=[...new Set(s.groups.flatMap(g=>[g.image,g.secondary_image]).filter(safeCardImage))],loaded=tierExportLoadedArt();for(const url of urls)if(loaded.has(url))images.set(url,loaded.get(url));
 async function batch(queue,retry=false){let next=0,done=0;const already=urls.length-queue.length;async function worker(){while(valid()&&next<queue.length){const url=queue[next++],img=await tierExportFetch(url,valid,retry);if(!valid()){img?.close?.();return;}images.set(url,img);done++;$("tierExportNote").textContent=(retry?"補讀缺少卡圖 ":"讀取卡圖 ")+(retry?done:already+done)+" / "+(retry?queue.length:urls.length)+"…";}}await Promise.all(Array.from({length:Math.min(retry?1:3,queue.length)},()=>worker()));}
 await batch(urls.filter(u=>!images.has(u)));if(!valid())return;
 for(let attempt=0;attempt<2;attempt++){const pending=urls.filter(u=>!images.get(u));if(!pending.length)break;$("tierExportNote").textContent="有 "+pending.length+" 張卡圖尚未取得，自動補讀（"+(attempt+1)+"/2）…";await new Promise(r=>setTimeout(r,900*(attempt+1)));if(!valid())return;await batch(pending,true);if(!valid())return;}
 if(document.fonts?.ready)await document.fonts.ready;if(!valid())return;let icon=null;
 if(share){
  const img=new Image();img.src="./analysis-icon-v401.png";
  try{await img.decode();icon=img;}catch{}
  if(!valid())return;
 }
 const layout=share?tierShareLayout(s.groups):tierExportLayout(s.groups,s.mode),canvas=document.createElement("canvas"),scale=Math.min(1,4096/layout.height,Math.sqrt(15000000/(layout.width*layout.height)));
 canvas.width=Math.floor(layout.width*scale);canvas.height=Math.floor(layout.height*scale);const ctx=canvas.getContext("2d");if(!ctx)throw Error("瀏覽器無法建立圖片");ctx.scale(scale,scale);if(share)tierShareDraw(ctx,s,layout,images,icon);else tierExportDraw(ctx,s,layout,images);
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG 產生失敗")),"image/png"));if(!valid())return;
 const failed=urls.filter(u=>!images.get(u)).length,missing=s.groups.filter(g=>!safeCardImage(g.image)&&!safeCardImage(g.secondary_image)).length,affected=s.groups.filter(g=>[g.image,g.secondary_image].some(u=>safeCardImage(u)&&!images.get(u))).map(g=>deckTypeDisplayLabel(g.label));
 tierExportUrl=URL.createObjectURL(blob);const preview=$("tierExportPreview"),download=$("tierExportDownload");preview.src=tierExportUrl;preview.hidden=false;download.href=tierExportUrl;download.download=(s.market==="TW"?"taiwan-"+s.league+"-":"")+(share?"tier-share-":"tier-")+s.mode+"-top"+s.top+"-"+s.actualFrom+"-"+s.actualTo+".png";download.hidden=false;
 $("tierExportNote").textContent="Tier 1–4，共 "+s.groups.length+" 種牌組｜"+canvas.width+" × "+canvas.height+" PNG"+(failed||missing?"；"+failed+" 張卡圖補讀後仍失敗、"+missing+" 種牌組未設定卡圖（以文字保留）"+(affected.length?"。缺圖牌組："+affected.join("、")+"。可按「重新匯出」再次嘗試。":""):"。全部已設定卡圖讀取完成。");
 }catch(e){if(run===tierExportRun)$("tierExportNote").textContent="匯出失敗："+e.message;}
 finally{for(const img of images.values())img?.close?.();if(run===tierExportRun){tierExportBusy=false;$("tierFull").disabled=$("tierExportShare").disabled=false;$("tierExportRetry").disabled=false;if(!valid())$("tierExportNote").textContent="分析條件已變更，請關閉後重新匯出。";tierExportSync();}}
}
$("tierFull").onclick=()=>tierChooseFormat(false);
$("tierExportShare").onclick=()=>tierChooseFormat(true);
$("tierExport").onclick=()=>{if(tierExportBusy)return;tierExportExternal=null;tierChooseFormat(false);};$("tierExportRetry").onclick=tierExportMake;$("tierExportClose").onclick=()=>$("tierExportDialog").close();$("tierExportDialog").addEventListener("close",()=>{tierExportExternal=null;tierExportRun++;tierExportBusy=false;tierExportRelease();tierExportSync();});tierExportSync();
