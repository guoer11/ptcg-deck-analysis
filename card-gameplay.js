"use strict";
// v2.1.0: official text, safe glyph rendering, resumable detail backfill, equivalence suggestions.
const gameplayEnergy={grass:"草",fire:"火",water:"水",lightning:"雷",psychic:"超",fighting:"鬥",darkness:"惡",metal:"鋼",dragon:"龍",fairy:"妖",colorless:"無",void:"零",plus:"＋"};
function gameplayText(node,value){
 for(const part of String(value||"").split(/(\[energy:[a-z]+\])/g)){
  const m=part.match(/^\[energy:([a-z]+)\]$/);
  if(m&&gameplayEnergy[m[1]]){const glyph=elem("span",gameplayEnergy[m[1]],"game-energy energy-"+m[1]);glyph.title=gameplayEnergy[m[1]]+"屬性能量";node.append(glyph);}
  else if(part)node.append(document.createTextNode(part));
 }
}
function gameplayVerified(date){return !!date&&Date.now()-Date.parse(date)>=0&&Date.now()-Date.parse(date)<=7*86400000;}
function gameplayConsent(){if($("catalogConsent").checked)return true;if(!confirm("請確認你有權依官方資料使用規範收錄卡牌效果，是否繼續？"))return false;$("catalogConsent").checked=true;$("catalogConsent").onchange();return true;}
async function readEffectStats(){if(role!=="admin")return null;const epoch=sessionEpoch;try{const v=await catalog("detail_status");if(epoch!==sessionEpoch)return null;$("catalogEffectStatus").textContent=[v.jp,v.tw].map(x=>(x.region==="jp"?"日本":"台灣")+"：完整 "+x.ready+" / "+x.total+" 張，尚未補齊 "+x.pending+" 張，待確認 "+x.partial+" 張").join(" ｜ ");return v;}catch(e){if(epoch===sessionEpoch)$("catalogEffectStatus").textContent="效果收錄狀態讀取失敗："+e.message;return null;}}
function runEffectBackfill(){guarded(async()=>{
 if(role!=="admin"||!gameplayConsent())return;
 const regions=$("catalogEffectMarket").value==="both"?["jp","tw"]:[$("catalogEffectMarket").value],retry=$("catalogEffectRetry").checked;
 catalogStop=false;$("catalogStop").disabled=false;$("catalogLog").textContent="卡牌效果補齊開始："+time(new Date());$("catalogRunLabel").textContent="正在檢查尚未補齊卡牌";$("catalogProgress").value=0;$("catalogPercent").textContent="0%";
 let processed=0,ready=0,partial=0,missing=0,total=0;
 try{
  const status=await catalogWithRetry("detail_status");total=regions.reduce((n,r)=>n+Number(status[r].pending)+(retry?Number(status[r].partial):0),0);$("catalogProgress").max=Math.max(1,total);
  for(const region of regions){let after="";while(!catalogStop){
   const v=await catalogWithRetry("detail_list",{region,scope:"standard",after,retry});if(!Array.isArray(v.rows))throw Error("效果清單格式異常");if(!v.rows.length)break;
   for(const item of v.rows){if(catalogStop)break;await pause();if(catalogStop)break;
    $("catalogRunLabel").textContent=(region==="jp"?"日本":"台灣")+"卡牌效果補齊中";$("catalogRunDetail").textContent="正在收錄 "+item.name+"（"+item.card_id+"）";
    try{const d=await catalogWithRetry("detail_card",{region,scope:"standard",id:item.card_id});if(d.complete)ready++;else partial++;clog(item.card_id+" "+item.name+(d.complete?"：完整":"：部分欄位待確認"));}
    catch(e){if(catalogStop)throw e;if(/官方 HTTP 404/.test(e.message)){missing++;clog(item.card_id+" "+item.name+"：官方詳情 404，保留原資料並略過");}else throw e;}
    after=item.card_id;processed++;$("catalogProgress").value=Math.min(processed,total);$("catalogPercent").textContent=(total?Math.min(100,Math.floor(processed/total*100)):100)+"%";$("catalogRunDetail").textContent="已檢查 "+processed+" / "+total+" 張；完整 "+ready+" 張、待確認 "+partial+" 張、官方缺頁 "+missing+" 張";
   }
  }}
  $("catalogRunLabel").textContent=catalogStop?"已暫停，已保存資料保留":"效果補齊完成"+(partial||missing?"（仍有待確認）":"");if(!catalogStop){$("catalogProgress").value=Math.max(1,total);$("catalogPercent").textContent="100%";}
  $("catalogRunDetail").textContent="本次處理 "+processed+" 張；完整 "+ready+" 張、待確認 "+partial+" 張、官方缺頁 "+missing+" 張。";
 }catch(e){$("catalogRunLabel").textContent=catalogStop?"已暫停，已保存資料保留":"補齊中斷："+e.message;clog(e.message+"；已保存資料保留。");}
 finally{$("catalogStop").disabled=true;await readEffectStats();try{await refreshCatalogConsumers();}catch(e){clog("對照刷新提醒："+e.message);}}
});}
$("catalogEffectBackfill").onclick=runEffectBackfill;
function gameplayImage(card){const img=elem("img");img.alt=displayCardText(card.name);img.loading="lazy";img.referrerPolicy="no-referrer";if(safeCardImage(card.image_url))img.src=card.image_url;return img;}
function gameplayTile(card,action,label){const b=elem("button",undefined,"editor-card editor-search-card");b.type="button";b.append(gameplayImage(card),elem("strong",displayCardText(card.name)),elem("small",(card.market==="TW"?"台灣":"日本")+"｜"+[card.set_code,card.collector_number].filter(Boolean).join(" "),"muted"),elem("small",label||"同效果版本","editor-tw"));b.onclick=action;return b;}
// Display-only grouping: do not change stored source text or effect fingerprints.
function gameplayLayout(g,hp){
 const lines=(g.lines||[]).map(x=>String(x).trim()).filter(Boolean),out=[];
 let type="",start=0,end=lines.length;
 const titles=/^(ワザ|招式|特性|太晶|テラスタル|グッズ|物品卡|サポート|支援者卡|スタジアム|競技場卡|ポケモンのどうぐ|寶可夢道具|寶可夢道具卡|特殊能量|特殊能量卡|特殊エネルギー|基本能量|基本能量卡|基本エネルギー|特別なルール|特殊規則)$/;
 const energyOnly=/^(?:\[energy:[a-z]+\]\s*)+$/,damageOnly=/^\d{1,4}(?:[+＋\-－×xX*＊])?$/;
 if(g.kind==="pokemon"){
  // TW commonly has a split HP / type header. JP may keep the header on one line.
  const header=lines.slice(0,7).join(" "),number=String(hp??"");
  const m=header.match(/^(?:(?:[12]\s*(?:階\s*)?進化|たね|基礎|基本寶可夢)\s*)?HP\s*(\d+)\s*\/?\s*(?:屬性|タイプ)\s*((?:\[energy:[a-z]+\]\s*)+)/i);
  if(m&&(!number||number===m[1])){
   const full=m[0].trim();let prefix="";
   for(let i=0;i<Math.min(7,lines.length);i++){prefix+=(i?" ":"")+lines[i];if(prefix.trim()===full){start=i+1;type=m[2].trim();break;}if(prefix.length>full.length)break;}
  }
  // Remove only a verified duplicated defense table; preserve any trailing special rule.
  for(let i=start;i<lines.length;i++){
   const label=lines.slice(i,i+3).join(" ");
   let j=i;
   if(/^(弱點|弱点)\s+抵抗力\s+(撤退|にげる)$/.test(label))j=i+3;
   else if(/^(弱點|弱点)\s+抵抗力\s+(撤退|にげる)$/.test(lines[i]))j=i+1;
   else continue;
   if([g.weakness,g.resistance,g.retreat].every(v=>v!==null&&v!==undefined)){
    const norm=x=>String(x).replace(/\s/g,""),expected=norm([g.weakness,g.resistance,g.retreat].join(" "));let actual="";
    for(let k=j;k<lines.length;k++){
     actual+=norm(lines[k]);if(actual===expected){lines.splice(i,k-i+1);end=lines.length;break;}if(!expected.startsWith(actual))break;
    }
   }break;
  }
 }
 let section="";
 for(let i=start;i<end;i++){
  const line=lines[i];
  if(titles.test(line)){section=line;out.push({kind:"heading",text:line});continue;}
  if(/^(ワザ|招式)$/.test(section)){
   // A short attack title followed by separate energy/damage fields.
   if(line.length<=48&&!/[。！？、；：.!?]/.test(line)&&!energyOnly.test(line)&&!damageOnly.test(line)&&energyOnly.test(lines[i+1]||"")){
    let cost=lines[++i];while(energyOnly.test(lines[i+1]||""))cost+=" "+lines[++i];
    const damage=damageOnly.test(lines[i+1]||"")?lines[++i]:"";
    out.push({kind:"attack",name:line,cost,damage});continue;
   }
   const inline=line.match(/^(.{1,48}?)\s*((?:\[energy:[a-z]+\]\s*)+)\s*(\d{1,4}(?:[+＋\-－×xX*＊])?)?\s*$/);
   if(inline&&!/[。！？、；：.!?]/.test(inline[1])){const damage=inline[3]||(damageOnly.test(lines[i+1]||"")?lines[++i]:"");out.push({kind:"attack",name:inline[1].trim(),cost:inline[2].trim(),damage});continue;}
  }
  out.push({kind:"text",text:line});
 }
 return {type,rows:out};
}
function gameplayRenderRows(block,layout){
 for(const item of layout.rows){
  if(item.kind==="attack"){const row=elem("div",undefined,"gameplay-move");const name=elem("strong",item.name),cost=elem("span",undefined,"gameplay-move-cost"),damage=elem("strong",item.damage,"gameplay-damage");gameplayText(cost,item.cost);row.append(name,cost,damage);block.append(row);}
  else{const row=elem(item.kind==="heading"?"h4":"p",undefined,item.kind==="heading"?"gameplay-heading":"gameplay-text");gameplayText(row,item.text);block.append(row);}
 }
}
function renderGameplayPanel(card,detail,valid){
 const panel=elem("section",undefined,"gameplay-panel");panel.append(elem("h3","卡牌效果"));const content=elem("div",undefined,"gameplay-content");panel.append(content);detail.append(panel);
 let loading=false;
 async function load(){
  if(loading)return;loading=true;content.replaceChildren(elem("p","正在讀取官方效果資料…","muted"));
  try{
   const data=await researchCall("card_gameplay",{market:card.market,card_id:String(card.card_id)});if(!valid())return;
   content.replaceChildren();const g=data.gameplay;
   if(g&&Array.isArray(g.lines)&&g.lines.length){
    const layout=gameplayLayout(g,data.hp??card.hp),top=elem("div",undefined,"gameplay-stats");
    if(data.hp!=null||card.hp!=null)top.append(elem("strong","HP "+(data.hp??card.hp)));
    if(layout.type){const type=elem("div",undefined,"gameplay-type");type.append(elem("span","屬性"));gameplayText(type,layout.type);top.append(type);}
    if(g.stage)top.append(elem("span",g.stage,"gameplay-stage"));if(g.regulation)top.append(elem("span","規則標記 "+g.regulation));if(g.rarity)top.append(elem("span","稀有度 "+g.rarity));if(top.children.length)content.append(top);
    const block=elem("div",undefined,"gameplay-lines");gameplayRenderRows(block,layout);content.append(block);
    if(g.weakness!==null||g.resistance!==null||g.retreat!==null){const stats=elem("div",undefined,"gameplay-defenses");for(const [label,value] of [["弱點",g.weakness],["抵抗力",g.resistance],["撤退",g.retreat]]){const col=elem("div");col.append(elem("small",label));const p=elem("p");gameplayText(p,value==null?"待確認":value||"—");col.append(p);stats.append(col);}content.append(stats);}
   }else{if(card.hp!=null){const top=elem("div",undefined,"gameplay-stats");top.append(elem("strong","HP "+card.hp));content.append(top);}content.append(elem("p","尚未收錄可呈現的效果資料。","muted"));}
   content.append(elem("p",data.ready?"已建立同語言效果比對資料；不同語言使用既有精確對照連接。":"效果尚未完整辨識，不作為同效果自動替換依據。",data.ready?"editor-tw":"warn"));
   content.append(elem("p",gameplayVerified(data.standard_seen_at)?"近 7 日曾在官方標準賽制清單確認。":"標準賽制清單尚未近期核對；以官方現行賽制為準。","muted"));
   if(!data.ready&&role==="admin"){const fill=btn("補齊此卡效果",async()=>{if(busy||loading||role!=="admin"||!gameplayConsent())return;fill.disabled=true;fill.textContent="正在收錄…";try{await catalog("detail_card",{region:card.market.toLowerCase(),scope:"standard",id:String(card.card_id)});if(valid())load();}catch(e){if(valid()){fill.textContent="重新補齊";content.append(elem("p",e.message,"warn"));fill.disabled=false;}}});content.append(fill);}
   if(data.ready){const versions=btn("查看同效果版本",async()=>{versions.disabled=true;const result=elem("div",undefined,"gameplay-versions");result.append(elem("p","正在比對…","muted"));content.append(result);try{const v=await researchCall("effect_versions",{market:card.market,card_id:String(card.card_id)});if(!valid())return;result.replaceChildren();const rows=(v.rows||[]).filter(c=>c.market!==card.market||String(c.card_id)!==String(card.card_id));if(!rows.length){result.append(elem("p","目前尚無其他已確認的同效果版本。","muted"));return;}const grid=elem("div",undefined,"editor-card-grid");for(const c of rows)grid.append(gameplayTile(c,()=>openResearchCard(c),gameplayVerified(c.standard_seen_at)?"近期標準清單已確認":"同效果｜賽制待確認"));result.append(grid);}catch(e){if(valid()){result.textContent=e.message;versions.disabled=false;}}});content.append(versions);}
  }catch(e){if(valid())content.replaceChildren(elem("p","效果讀取失敗："+e.message,"warn"));}
  finally{loading=false;}
 }load();
}
let editorEffectTicket=0;
function clearEditorEffects(){editorEffectTicket++;$("editorEffectSuggestions").hidden=true;$("editorEffectRows").replaceChildren();$("editorEffectNote").textContent="";}
async function editorEffectSuggestions(card){
 clearEditorEffects();if(!card)return;const ticket=++editorEffectTicket,epoch=sessionEpoch;
 $("editorEffectSuggestions").hidden=false;$("editorEffectNote").textContent="正在尋找已確認的同效果版本…";
 try{const v=await researchCall("effect_versions",{market:card.market,card_id:String(card.card_id)});if(ticket!==editorEffectTicket||epoch!==sessionEpoch||!$("editorPicker").open)return;
  const rows=(v.rows||[]).filter(c=>c.market!==card.market||String(c.card_id)!==String(card.card_id)).sort((a,b)=>Number(b.market==="TW")-Number(a.market==="TW")||Number(gameplayVerified(b.standard_seen_at))-Number(gameplayVerified(a.standard_seen_at)));
  $("editorEffectNote").textContent=rows.length?"優先顯示台灣版本；可點選更換，張數維持不變。":v.ready?"目前沒有其他已確認版本。":"原卡效果尚未補齊，請先收錄效果或使用下方卡名搜尋。";
  for(const c of rows)$("editorEffectRows").append(gameplayTile(c,()=>edChoose(c),gameplayVerified(c.standard_seen_at)?"近期標準清單已確認":"同效果｜賽制待確認"));
 }catch(e){if(ticket===editorEffectTicket)$("editorEffectNote").textContent=e.message;}
}
try{const pref=localStorage.getItem("jp-analysis-editor-preference");if(["normal","original","newest","rare"].includes(pref))$("editorPreference").value=pref;}catch{}
$("editorPreference").onchange=()=>{try{localStorage.setItem("jp-analysis-editor-preference",$("editorPreference").value);}catch{}};
