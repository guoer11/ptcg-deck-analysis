"use strict";
// Read-only comparison of saved drafts.
let edCmpDecks=[],edCmpResult=null,edCmpTicket=0,edCmpExportBusy=false;
const edCmpEnergy={Grass:"草",Fire:"火",Water:"水",Lightning:"雷",Psychic:"超",Fighting:"鬥",Darkness:"惡",Metal:"鋼",Fairy:"妖"};
function edCompareIdentity(c){
 const type=c.market==="EN"?edCmpEnergy[liveBasicType(c.name)]:"";
 const energy=edBasicName(c.name)||(type?"基本【"+type+"】能量":"");
 return energy?"basic:"+energy:edKey(c);
}
function edCompareCandidates(a,b){
 const cards=[...new Map([...a,...b].map(c=>[edKey(c),c])).values()].filter(c=>["JP","TW"].includes(c.market)&&!edCompareIdentity(c).startsWith("basic:"));
 const names=c=>[c.name,c.zh].map(v=>String(v||"").normalize("NFKC").replace(/\s+/g,"").toLowerCase()).filter(Boolean),out=new Set();
 for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++){
  const x=cards[i],y=cards[j],overlap=names(x).some(n=>names(y).includes(n));
  if(overlap){out.add(edKey(x));out.add(edKey(y));}
  else if(x.market!==y.market){const jp=x.market==="JP"?x:y;if(!jp.zh)out.add(edKey(jp));}
 }
 return cards.filter(c=>out.has(edKey(c)));
}
function edCompareDiff(a,b,links=[]){
 const keys=new Set([...a,...b].map(edCompareIdentity)),parent=new Map([...keys].map(k=>[k,k]));
 const find=k=>{let root=k;while(parent.get(root)!==root)root=parent.get(root);while(parent.get(k)!==k){const next=parent.get(k);parent.set(k,root);k=next;}return root;};
 for(const [x,y] of links)if(keys.has(x)&&keys.has(y)&&!x.startsWith("basic:")&&!y.startsWith("basic:")){const u=find(x),v=find(y);if(u!==v)parent.set(v,u);}
 const map=new Map();
 for(const [i,deck] of [a,b].entries())for(const c of deck){const k=find(edCompareIdentity(c)),r=map.get(k)||{key:k,counts:[0,0],cards:[null,null],versions:new Set()};r.counts[i]+=c.count;r.cards[i]??=c;r.versions.add(edKey(c));map.set(k,r);}
 return [...map.values()].map(r=>({...r,delta:r.counts[1]-r.counts[0]})).sort((x,y)=>{const a=x.cards[1]||x.cards[0],b=y.cards[1]||y.cards[0];return edCategoryRank(a)-edCategoryRank(b)||edName(a).localeCompare(edName(b),"zh-Hant")||x.key.localeCompare(y.key);});
}
function edCompareTotals(rows){return {added:rows.reduce((n,r)=>n+Math.max(0,r.delta),0),removed:rows.reduce((n,r)=>n+Math.max(0,-r.delta),0),changed:rows.filter(r=>r.delta!==0).length,same:rows.reduce((n,r)=>n+Math.min(...r.counts),0),a:rows.reduce((n,r)=>n+r.counts[0],0),b:rows.reduce((n,r)=>n+r.counts[1],0)};}
async function edCompareEvidence(a,b,valid){
 const candidates=edCompareCandidates(a,b),known=new Set([...a,...b].map(edKey)),links=[];let next=0,failed=0;
 await Promise.all(Array.from({length:Math.min(4,candidates.length)},async()=>{while(valid()&&next<candidates.length){
  const c=candidates[next++];try{const v=await researchCall("effect_versions",{market:c.market,card_id:c.card_id});if(!valid())return;
   if(!v?.ready||!Array.isArray(v.rows)){failed++;continue;}
   for(const x of v.rows){const k=x.market+":"+String(x.card_id);if(known.has(k)&&["same_language","exact","effect","energy","basic_energy"].includes(x.match_method))links.push([edKey(c),k]);}
  }catch{failed++;}
 }}));return {links,failed};
}
function edCompareReset(){
 edCmpTicket++;edCmpDecks=[];edCmpResult=null;edCmpExportBusy=false;
 for(const id of ["myCompareA","myCompareB","myCompareRows","myCompareMetrics"])$(id).replaceChildren();
 $("myCompareStatus").textContent="";$("myCompareRun").disabled=$("myCompareSwap").disabled=$("myCompareExport").disabled=true;
 if($("myCompareDialog").open)$("myCompareDialog").close();
}
function edCompareClear(){
 edCmpTicket++;edCmpResult=null;edCmpExportBusy=false;$("myCompareRows").replaceChildren();$("myCompareMetrics").replaceChildren();$("myCompareExport").disabled=true;
 $("myCompareRun").disabled=$("myCompareSwap").disabled=!$("myCompareA").value||!$("myCompareB").value||$("myCompareA").value===$("myCompareB").value;
 $("myCompareStatus").textContent=$("myCompareRun").disabled?"請選擇兩副不同的牌組。":"選擇完成，按比較牌組開始。";
}
async function edCompareOpen(){
 if(!canResearch()||edBusy)return;
 edCompareReset();$("myCompareOnly").checked=true;$("myCompareDialog").showModal();
 const ticket=++edCmpTicket,epoch=sessionEpoch,valid=()=>ticket===edCmpTicket&&epoch===sessionEpoch&&$("myCompareDialog").open&&canResearch();
 $("myCompareStatus").textContent="正在讀取已儲存牌組…";
 try{const rows=await edRest("GET","?select=id,name,cards,updated_at&order=updated_at.desc&limit=100");if(!valid())return;
  edCmpDecks=Array.isArray(rows)?rows.filter(d=>d.id&&Array.isArray(d.cards)):[];
  for(const id of ["myCompareA","myCompareB"])$(id).replaceChildren(new Option("請選擇牌組",""),...edCmpDecks.map(d=>new Option(d.name+"（"+d.cards.reduce((n,c)=>n+Number(c.count||0),0)+" 張）",String(d.id))));
  if(edCmpDecks.length<2){$("myCompareStatus").textContent="請先儲存至少兩副牌組。";return;}
  $("myCompareA").value=String(edCmpDecks[1].id);$("myCompareB").value=String(edCmpDecks[0].id);edCompareClear();
 }catch(e){if(valid())$("myCompareStatus").textContent="讀取失敗："+e.message;}
}
function edCompareRender(){
 if(!edCmpResult)return;
 const {rows,totals:t}=edCmpResult,root=$("myCompareRows"),metrics=$("myCompareMetrics");metrics.replaceChildren();root.replaceChildren();
 for(const [name,n,style] of [["增加張數","+"+t.added,"plus"],["減少張數","−"+t.removed,"minus"],["異動卡種",t.changed,""],["相同張數",t.same,""]]){const box=elem("div",undefined,"my-compare-metric "+style);box.append(elem("span",name),elem("strong",String(n)));metrics.append(box);}
 const visible=rows.filter(r=>!$("myCompareOnly").checked||r.delta!==0);
 if(!visible.length){const tr=elem("tr"),td=elem("td","兩副牌組沒有卡牌差異。","muted");td.colSpan=4;tr.append(td);root.append(tr);}
 for(const r of visible){
  const c=r.cards[1]||r.cards[0],tr=elem("tr",undefined,r.delta>0?"my-compare-plus":r.delta<0?"my-compare-minus":""),td=elem("td"),info=elem("div",undefined,"my-compare-card"),label=elem("div");
  label.append(elem("strong",edName(c)),elem("small",[c.market,c.set_code,c.collector_number||c.card_id].filter(Boolean).join(" · "),"muted"));
  if(r.versions.size>1)label.append(elem("small","已合併同效果版本","muted"));
  info.append(edImg(c),label);td.append(info);tr.append(td,elem("td",String(r.counts[0])),elem("td",String(r.counts[1])),elem("td",r.delta>0?"+"+r.delta:r.delta<0?String(r.delta):"—","my-compare-delta"));root.append(tr);
 }
 $("myCompareExport").disabled=edCmpExportBusy||!visible.length;
}
async function edCompareRun(){
 if(!canResearch()||!$("myCompareDialog").open)return;
 const items=[$("myCompareA").value,$("myCompareB").value].map(id=>edCmpDecks.find(d=>String(d.id)===id));
 if(!items[0]||!items[1]||items[0].id===items[1].id){edCompareClear();return;}
 edCompareClear();const ticket=++edCmpTicket,epoch=sessionEpoch,valid=()=>ticket===edCmpTicket&&epoch===sessionEpoch&&$("myCompareDialog").open&&canResearch();
 $("myCompareRun").disabled=true;$("myCompareStatus").textContent="正在核對不同版本卡牌效果…";
 try{const [a,b]=items.map(d=>edMerge(d.cards));if(!a.length&&!b.length)throw Error("兩副牌組都沒有卡牌");
  const {links,failed}=await edCompareEvidence(a,b,valid);if(!valid())return;
  const rows=edCompareDiff(a,b,links),totals=edCompareTotals(rows);edCmpResult={items,rows,totals};
  $("myCompareStatus").textContent="A："+totals.a+" 張｜B："+totals.b+" 張；"+(totals.changed?"共 "+totals.changed+" 種卡牌有差異。":"依已確認的卡牌對照，構築相同。")+(failed?" "+failed+" 種卡片效果未能核對，保留印刷版區別。":"");edCompareRender();
 }catch(e){if(valid())$("myCompareStatus").textContent="比較失敗："+e.message;}
 finally{if(valid())$("myCompareRun").disabled=false;}
}
async function edCompareExport(){
 if(!edCmpResult||edCmpExportBusy||!canResearch())return;
 const result=edCmpResult,rows=result.rows.filter(r=>!$("myCompareOnly").checked||r.delta!==0),ticket=edCmpTicket,epoch=sessionEpoch,valid=()=>ticket===edCmpTicket&&epoch===sessionEpoch&&$("myCompareDialog").open&&edCmpResult===result&&canResearch();
 if(!rows.length)return;
 const images=new Map(),urls=[...new Set(rows.map(r=>(r.cards[1]||r.cards[0]).image_url).filter(safeCardImage))];
 let next=0;edCmpExportBusy=true;$("myCompareExport").disabled=true;$("myCompareStatus").textContent="正在準備比較圖片…";
 try{
  await Promise.all(Array.from({length:Math.min(4,urls.length)},async()=>{while(valid()&&next<urls.length){const url=urls[next++];images.set(url,await tierExportFetch(url,valid));}}));if(!valid())return;
  const cols=Math.ceil(rows.length/28),per=Math.ceil(rows.length/cols),cw=660,w=cols*cw,h=156+per*102,canvas=document.createElement("canvas"),scale=Math.min(1,4096/Math.max(w,h));canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("圖片無法產生");ctx.scale(scale,scale);ctx.fillStyle="#f5f7fb";ctx.fillRect(0,0,w,h);ctx.fillStyle="#142d49";ctx.fillRect(0,0,w,136);
  const text=(v,x,y,max,size=25,color="#142d49")=>tierExportFitText(ctx,v,x,y,max,size,14,600,color);
  const {items,totals:t}=result;text("牌組比較｜A → B",20,25,w-40,27,"#ffffff");text("A："+items[0].name+"（"+t.a+" 張）",20,56,w-40,24,"#ffffff");text("B："+items[1].name+"（"+t.b+" 張）",20,85,w-40,24,"#ffffff");text("增加 +"+t.added+"｜減少 −"+t.removed+"｜異動 "+t.changed+" 種",20,115,w-40,22,"#ffffff");
  for(const [i,r] of rows.entries()){const c=r.cards[1]||r.cards[0],x=Math.floor(i/per)*cw+10,y=145+(i%per)*102,color=r.delta>0?"#18633e":r.delta<0?"#a12c31":"#526477";
   ctx.fillStyle=r.delta>0?"#e5f3eb":r.delta<0?"#f9e8e8":"#ffffff";ctx.fillRect(x,y,cw-20,95);tierExportArt(ctx,images.get(c.image_url),x+6,y+4,62,87);
   text(edName(c),x+78,y+28,cw-100,25);text([c.market,c.set_code,c.collector_number||c.card_id].filter(Boolean).join(" · "),x+78,y+53,cw-100,17,"#526477");
   text(r.counts[0]+" → "+r.counts[1]+"　"+(r.delta>0?"+"+r.delta:r.delta<0?String(r.delta):"不變"),x+78,y+77,cw-100,23,color);
  }
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG 產生失敗")),"image/png"));if(!valid())return;
  const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download=("牌組比較-"+items[0].name+"-"+items[1].name).replace(/[\\/:*?"<>|]/g,"_").slice(0,150)+".png";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  const missing=rows.filter(r=>!images.get((r.cards[1]||r.cards[0]).image_url)).length;$("myCompareStatus").textContent="比較圖片已產生"+(missing?"；"+missing+" 種卡圖無法讀取，已保留卡名及張數。":"。");
 }catch(e){if(valid())$("myCompareStatus").textContent="匯出失敗："+e.message;}
 finally{for(const img of images.values())img?.close?.();if(valid()){edCmpExportBusy=false;edCompareRender();}}
}
$("myDeckCompare").onclick=edCompareOpen;
$("myCompareClose").onclick=edCompareReset;
$("myCompareDialog").addEventListener("cancel",e=>{e.preventDefault();edCompareReset();});
$("myCompareA").onchange=$("myCompareB").onchange=edCompareClear;
$("myCompareRun").onclick=edCompareRun;
$("myCompareSwap").onclick=()=>{const a=$("myCompareA"),b=$("myCompareB");[a.value,b.value]=[b.value,a.value];edCompareRun();};
$("myCompareOnly").onchange=edCompareRender;
$("myCompareExport").onclick=edCompareExport;
