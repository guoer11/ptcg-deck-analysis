"use strict";
let tierExportBusy=false,tierExportUrl=null,tierExportRun=0;
function tierExportGroups(data,mode){
 return (data?.groups||[]).map(g=>({...g,percent:tierPercent(g,data,mode),level:tierLevel(g,tierPercent(g,data,mode))})).filter(g=>g.level>=1&&g.level<=4).sort((a,b)=>a.level-b.level||b.percent-a.percent||Number(b.n)-Number(a.n)||a.label.localeCompare(b.label,"zh-Hant"));
}
function tierExportSync(){$("tierExport").disabled=tierExportBusy||role!=="admin"||!tierFilterSnapshot||!tierExportGroups(tierData,tierMode).length;}
function tierExportRelease(){if(tierExportUrl)URL.revokeObjectURL(tierExportUrl);tierExportUrl=null;$("tierExportPreview").removeAttribute("src");$("tierExportPreview").hidden=true;$("tierExportDownload").removeAttribute("href");$("tierExportDownload").hidden=true;}
function tierExportReset(){tierExportRun++;tierExportBusy=false;tierExportRelease();if($("tierExportDialog").open)$("tierExportDialog").close();}
function tierExportLayout(groups){
 const width=1600,margin=28,labelW=148,cols=8,gap=12,cellW=(width-2*margin-labelW-2*gap-(cols-1)*gap)/cols,cellH=282,header=210,footer=80;
 let y=header;const bands=[];
 for(let level=1;level<=4;level++){const items=groups.filter(g=>g.level===level),rows=Math.ceil(items.length/cols),height=rows?rows*cellH+(rows-1)*gap+24:92;bands.push({level,items,y,height});y+=height+gap;}
 return {width,height:y+footer,margin,labelW,cols,gap,cellW,cellH,bands};
}
function tierExportSnapshot(){
 const data=tierData,mode=tierMode,filter={...tierFilterSnapshot},today=scanJapanToday();
 const env=researchEnvs.find(e=>e.id===filter.environment);
 const from=filter.start_date||(filter.days?scanShiftDate(today,1-filter.days):null),to=filter.end_date||today;
 const period=filter.start_date?"自訂日期 "+from+" ～ "+to:filter.days?"最近 "+filter.days+" 天 "+from+" ～ "+to:"完整環境";
 return {groups:tierExportGroups(data,mode),mode,environment:env?researchEnvironmentLabel(env):filter.environment==="unassigned"?"尚未設定環境":"全部日本環境",division:$("tierDivision").selectedOptions[0]?.textContent||"全部組別",period,actualFrom:data.first_date||"無資料",actualTo:data.last_date||"無資料",total:Number(data.total),events:Number(data.events),points:Number(data.total_csp),epoch:sessionEpoch,ticket:tierTicket};
}
async function tierExportFetch(url){
 if(!safeCardImage(url))return null;let blob;
 try{const res=await fetch(url,{mode:"cors",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(6000)});if(!res.ok)return null;blob=await res.blob();}
 catch(e){try{await refreshCredential();if(role!=="admin"||!credential?.Authorization)return null;const res=await fetch(BASE+"/functions/v1/jp-research",{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json",...credential},body:JSON.stringify({action:"tier_export_art",url}),signal:AbortSignal.timeout(14000)});if(!res.ok)return null;blob=await res.blob();}catch{return null;}}
 if(!blob||!["image/png","image/jpeg","image/jpg"].includes(blob.type)||blob.size>2*1024*1024)return null;
 try{return await createImageBitmap(blob);}catch{const local=URL.createObjectURL(blob);try{return await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=local;});}catch{return null;}finally{URL.revokeObjectURL(local);}}
}
function tierExportFitText(ctx,text,x,y,max,fontSize=24,min=14,weight=600,color="#14243a",align="left"){
 text=String(text??"");ctx.textAlign=align;ctx.textBaseline="middle";ctx.fillStyle=color;
 const font=n=>weight+" "+n+'px "Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';let size=fontSize;ctx.font=font(size);while(size>min&&ctx.measureText(text).width>max)ctx.font=font(--size);
 if(ctx.measureText(text).width>max){const chars=Array.from(text);while(chars.length&&ctx.measureText(chars.join("")+"…").width>max)chars.pop();text=chars.join("")+"…";}ctx.fillText(text,x,y);
}
function tierExportArt(ctx,img,x,y,w,h){if(!img)return;const scale=Math.min(w/img.width,h/img.height),iw=img.width*scale,ih=img.height*scale;ctx.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);}
function tierExportDraw(ctx,s,layout,art){
 const {width,height,margin,labelW,gap,cellW,cellH,cols,bands}=layout;
 ctx.fillStyle="#f4f6fa";ctx.fillRect(0,0,width,height);ctx.fillStyle="#10243c";ctx.fillRect(0,0,width,190);
 tierExportFitText(ctx,"日本 PTCG 環境 Tier 排行榜",margin,42,width-2*margin,40,28,750,"#ffffff");
 tierExportFitText(ctx,s.environment+" ｜ "+s.division+" ｜ "+(s.mode==="csp"?"CSP 積分排行":"入賞占比排行"),margin,94,width-2*margin,28,18,650,"#e6edf7");
 tierExportFitText(ctx,s.period,margin,132,width-2*margin,23,16,500,"#e6edf7");
 tierExportFitText(ctx,"實際資料 "+s.actualFrom+" ～ "+s.actualTo+"　｜　"+s.events.toLocaleString("zh-TW")+" 場　｜　"+s.total.toLocaleString("zh-TW")+" 副完整牌組"+(s.mode==="csp"?"　｜　"+s.points.toLocaleString("zh-TW")+" CSP":""),margin,163,width-2*margin,22,15,500,"#d4e2f5");
 const colors=["#b5443b","#b36a26","#947818","#4c7950"],pales=["#fae8e6","#f9ecdc","#f8f3d9","#e8f2e7"];
 for(const band of bands){const {level,items,y,height:bh}=band;ctx.fillStyle=pales[level-1];ctx.fillRect(margin,y,width-2*margin,bh);ctx.fillStyle=colors[level-1];ctx.fillRect(margin,y,labelW,bh);
 tierExportFitText(ctx,"Tier "+level,margin+labelW/2,y+bh/2-13,labelW-12,35,23,750,"#fff","center");tierExportFitText(ctx,tierRange(level),margin+labelW/2,y+bh/2+23,labelW-12,17,13,600,"#fff","center");
 if(!items.length)tierExportFitText(ctx,"此級無牌組",margin+labelW+28,y+bh/2,width-margin*2-labelW-40,23,18,500,"#657489");
 items.forEach((g,i)=>{const x=margin+labelW+gap+(i%cols)*(cellW+gap),top=y+12+Math.floor(i/cols)*(cellH+gap),name=deckTypeDisplayLabel(g.label);ctx.fillStyle="#fff";ctx.fillRect(x,top,cellW,cellH);
 const main=art.get(g.image),secondary=art.get(g.secondary_image),ih=190;
 if(main&&secondary&&g.image!==g.secondary_image){tierExportArt(ctx,secondary,x+cellW*.34,top+22,cellW*.64,ih*.82);tierExportArt(ctx,main,x+5,top+9,cellW*.73,ih);}else if(main||secondary){tierExportArt(ctx,main||secondary,x+6,top+9,cellW-12,ih);}else{ctx.fillStyle="#e8edf4";ctx.fillRect(x+8,top+10,cellW-16,ih);tierExportFitText(ctx,"卡圖暫無",x+cellW/2,top+100,cellW-20,17,13,500,"#657489","center");}
 tierExportFitText(ctx,name,x+cellW/2,top+213,cellW-10,20,14,650,"#14243a","center");tierExportFitText(ctx,g.percent.toFixed(2)+"%",x+cellW/2,top+248,cellW-10,33,22,750,colors[level-1],"center");});}
 tierExportFitText(ctx,"僅呈現 Tier 1–4；其他與待確認仍納入占比分母。統計為已收錄入賞牌組，非全場使用率。",margin,height-40,width-2*margin,20,14,500,"#52637a");
}
async function tierExportMake(){
 if(tierExportBusy||!tierData||!tierFilterSnapshot||role!=="admin")return;const s=tierExportSnapshot();if(!s.groups.length)return;
 const run=++tierExportRun,valid=()=>run===tierExportRun&&s.epoch===sessionEpoch&&s.ticket===tierTicket&&s.mode===tierMode&&role==="admin";
 tierExportBusy=true;tierExportSync();tierExportRelease();$("tierExportNote").textContent="正在準備官方卡圖…";$("tierExportDialog").showModal();const images=new Map();
 try{const urls=[...new Set(s.groups.flatMap(g=>[g.image,g.secondary_image]).filter(safeCardImage))];let next=0,done=0;
 async function worker(){while(valid()&&next<urls.length){const url=urls[next++],img=await tierExportFetch(url);if(!valid()){img?.close?.();return;}images.set(url,img);$("tierExportNote").textContent="讀取卡圖 "+(++done)+" / "+urls.length+"…";}}
 await Promise.all(Array.from({length:Math.min(4,urls.length)},()=>worker()));if(!valid())throw Error("排行榜條件已變更，請重新匯出");
 if(document.fonts?.ready)await document.fonts.ready;if(!valid())return;const layout=tierExportLayout(s.groups),canvas=document.createElement("canvas"),scale=Math.min(1,4096/layout.height,Math.sqrt(15000000/(layout.width*layout.height)));
 canvas.width=Math.floor(layout.width*scale);canvas.height=Math.floor(layout.height*scale);const ctx=canvas.getContext("2d");if(!ctx)throw Error("瀏覽器無法建立圖片");ctx.scale(scale,scale);tierExportDraw(ctx,s,layout,images);
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG 產生失敗")),"image/png"));if(!valid())return;
 const failed=urls.filter(u=>!images.get(u)).length,missing=s.groups.filter(g=>!safeCardImage(g.image)&&!safeCardImage(g.secondary_image)).length;
 tierExportUrl=URL.createObjectURL(blob);const preview=$("tierExportPreview"),download=$("tierExportDownload");preview.src=tierExportUrl;preview.hidden=false;download.href=tierExportUrl;download.download="tier-"+s.mode+"-"+s.actualFrom+"-"+s.actualTo+".png";download.hidden=false;
 $("tierExportNote").textContent="Tier 1–4，共 "+s.groups.length+" 種牌組｜"+canvas.width+" × "+canvas.height+" PNG"+(failed||missing?"；"+failed+" 張卡圖讀取失敗、"+missing+" 種牌組未設定卡圖（以文字保留）":"。");
 }catch(e){if(run===tierExportRun)$("tierExportNote").textContent="匯出失敗："+e.message;}
 finally{for(const img of images.values())img?.close?.();if(run===tierExportRun){tierExportBusy=false;tierExportSync();}}
}
$("tierExport").onclick=tierExportMake;$("tierExportClose").onclick=()=>$("tierExportDialog").close();$("tierExportDialog").addEventListener("close",()=>{tierExportRun++;tierExportBusy=false;tierExportRelease();tierExportSync();});tierExportSync();
