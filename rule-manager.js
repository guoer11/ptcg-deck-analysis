"use strict";
let ruleShowDeleted=false,ruleRetireBusy=false;let ruleData=null,ruleTab="rules",ruleDraft=null,ruleSourceDeck=null,rulePendingOffset=0,rulePendingTotal=0,rulePickerMode="",rulePickerOffset=0,rulePickerTotal=0,ruleTestData=null,ruleEpoch=0,rulePickerTicket=0,rulePendingTicket=0,ruleTestTicket=0;
const ruleMethod={manual:"手動指定",custom:"自訂規則",builtin:"系統預設",tie:"同優先度衝突",unknown:"未符合規則"};
function ruleError(e){$("ruleStatus").textContent=e.message||String(e);}
const ruleType=key=>ruleData?.types.find(x=>x.key===key);
function ruleTypeLabel(t){return t.parent_key?(ruleType(t.parent_key)?.label||t.parent_key)+" ／ "+t.label:t.label;}
function ruleCategorySearch(select,save){
 const box=elem("div"),input=elem("input"),results=elem("div",undefined,"row"),note=elem("small",undefined,"muted");
 input.type="search";input.autocomplete="off";input.placeholder="搜尋分類，例如多龍、BOX";
 input.setAttribute("aria-label","搜尋要指定的牌組分類");
 input.style.cssText="width:100%;max-width:420px";
 results.style.cssText="max-height:190px;overflow:auto;margin:6px 0;flex-wrap:wrap";
 note.setAttribute("role","status");
 const norm=value=>value.normalize("NFKC").toLowerCase().replace(/\s+/g,"");
 function filter(){
  const query=norm(input.value);
  results.replaceChildren();save.disabled=!!query;
  results.hidden=!query;note.textContent="";
  if(!query)return;
  const matches=Array.from(select.options).filter(o=>o.value&&norm(o.textContent).includes(query));
  note.textContent=matches.length?"找到 "+matches.length+" 個分類，請點選後再按「手動指定」。":"找不到符合的分類，請換個關鍵字。";
  for(const option of matches){
   const choice=elem("button",option.textContent);choice.type="button";
   choice.onclick=()=>{select.value=option.value;reset();select.focus();};
   results.append(choice);
  }
 }
 function reset(){input.value="";filter();}
 input.oninput=filter;
 input.onkeydown=e=>{if(e.isComposing)return;if(e.key==="Enter")e.preventDefault();if(e.key==="Escape"&&input.value){e.preventDefault();e.stopPropagation();reset();}};
 select.addEventListener("change",reset);
 box.append(input,note,results);filter();return box;
}
function ruleOptions(select,empty,rootOnly=false){select.replaceChildren(researchOption("",empty));for(const t of ruleData?.types||[])if(!t.retired&&(!rootOnly||!t.parent_key))select.append(researchOption(t.key,ruleTypeLabel(t)));}
let ruleNames={byName:new Map(),byId:new Map(),manual:new Map()},ruleLoadPending=null,ruleNamesIncomplete=false;
async function ruleLookupNames(data){
 const names=new Set(),ids=new Set();
 for(const r of data.rules||[])for(const c of [...(r.required||[]),...(r.excluded||[])]){if(c.kind==="name"&&typeof c.value==="string"&&c.value.length<=200)names.add(c.value);if(c.kind==="print"&&/^\d{1,10}$/.test(c.value))ids.add(String(c.value));}
 if(ruleDraft)for(const c of [...ruleDraft.required,...ruleDraft.excluded]){if(c.kind==="name"&&typeof c.value==="string"&&c.value.length<=200)names.add(c.value);if(c.kind==="print"&&/^\d{1,10}$/.test(c.value))ids.add(String(c.value));}
 for(const c of ruleSourceDeck?.cards||[]){if(typeof c.name_jp==="string"&&c.name_jp.length<=200)names.add(c.name_jp);if(/^\d{1,10}$/.test(c.card_id))ids.add(String(c.card_id));}
 for(const b of data.builtin||[])for(const jp of [b.jp,b.base,b.stage])if(jp)names.add(jp);
 const n=[...names],i=[...ids],tasks=[];
 for(let k=0;k<Math.max(Math.ceil(n.length/40),Math.ceil(i.length/200));k++)tasks.push({names:n.slice(k*40,(k+1)*40),ids:i.slice(k*200,(k+1)*200)});
 const result={byName:new Map(),byId:new Map(),manual:new Map()};let next=0,failed=false;
 async function worker(){while(next<tasks.length){const t=tasks[next++];try{const v=await catalog("lookup",t);for(const x of v.officialNames||[])result.byName.set(x.jp_name,{zh:x.zh_name});for(const x of v.exact||[])result.byId.set(String(x.jp_card_id),x);for(const x of v.manual||[])result.manual.set(x.jp_name,x.zh_name);}catch(e){failed=true;}}}
 await Promise.all(Array.from({length:Math.min(2,tasks.length)},()=>worker()));return {mapping:result,failed};
}
async function ruleLoad(force=false){
 if(ruleLoadPending&&!force)return ruleLoadPending;
 if(ruleData&&!force&&!ruleNamesIncomplete)return;
 const epoch=sessionEpoch,ticket=++ruleEpoch;
 const pending=(async()=>{const data=await researchCall("rule_list");if(epoch!==sessionEpoch||role!=="admin"||ticket!==ruleEpoch)return;const v=await ruleLookupNames(data);if(epoch!==sessionEpoch||role!=="admin"||ticket!==ruleEpoch)return;ruleData=data;ruleNames=v.mapping;if(ruleSourceDeck)ruleSourceDeck.mapping=ruleMappingSnapshot(v.mapping);ruleNamesIncomplete=v.failed;if(v.failed)$("ruleStatus").textContent="部分規則卡名讀取失敗，可重新整理重試。";})();
 ruleLoadPending=pending;try{await pending;}finally{if(ruleLoadPending===pending)ruleLoadPending=null;}
}
function ruleSetTab(tab){ruleTab=tab;for(const [id,key] of [["ruleTabRules","rules"],["ruleTabPending","pending"],["ruleTabTest","test"]])$(id).classList.toggle("active",tab===key);$("ruleListPanel").hidden=tab!=="rules"||!!ruleDraft;$("ruleEditor").hidden=tab!=="rules"||!ruleDraft;$("rulePendingPanel").hidden=tab!=="pending";$("ruleTestPanel").hidden=tab!=="test";}
function ruleRenderList(){
 const root=$("ruleList");root.replaceChildren();const q=$("ruleFilter").value.trim().toLowerCase();
 const all=ruleData?.types||[];const toggle=$("ruleDeletedToggle");toggle.textContent=(ruleShowDeleted?"返回辨識規則":"已刪除")+"（"+all.filter(t=>t.retired).length+"）";toggle.setAttribute("aria-pressed",String(ruleShowDeleted));$("ruleNew").hidden=ruleShowDeleted;
 const types=all.filter(t=>Boolean(t.retired)===ruleShowDeleted).sort((a,b)=>(ruleTypeLabel(a)).localeCompare(ruleTypeLabel(b),"zh-Hant"));
 for(const t of types){const custom=ruleData.rules.find(r=>r.key===t.key),built=ruleData.builtin.find(r=>r.key===t.key);if(q&&![ruleTypeLabel(t),built?.jp].join(" ").toLowerCase().includes(q))continue;
 const row=elem("div",undefined,"rule-list-item");const art=browserGroupArt(t.image_url,t.secondary_image_url,t.label);if(art)row.append(art);const content=elem("div",undefined,"grow");content.append(elem("strong",ruleTypeLabel(t)),elem("p",custom?(custom.enabled?"已啟用":"已停用")+" · 自訂優先度 "+custom.priority:built?"系統預設 · 尚未自訂":"尚無自訂規則","muted"));
 if(custom)content.append(elem("small","必要："+custom.required.map(c=>ruleConditionLabel(c)+" ×"+c.min).join("、")+(custom.excluded.length?"｜排除："+custom.excluded.map(c=>ruleConditionLabel(c)+" ×"+c.min).join("、"):""),"muted"));else if(built)content.append(elem("small","預設："+ruleConditionLabel({kind:"name",value:built.jp})+" ×"+built.min_copies+(built.base?" ＋ "+ruleConditionLabel({kind:"name",value:built.base}):""),"muted"));
 const actions=elem("div",undefined,"rule-list-actions");if(t.retired){actions.append(btn("還原",()=>ruleRetire(t,false)));content.append(elem("p","已刪除 · 不參與辨識","muted"));}else{actions.append(btn("編輯",()=>ruleEdit(t.key)));const del=btn("刪除",()=>ruleRetire(t,true));del.classList.add("rule-delete");actions.append(del);}row.append(content,actions);root.append(row);}
 if(!root.children.length)root.append(elem("p",ruleShowDeleted?"沒有已刪除的分類":"沒有符合的分類","muted"));
}
async function ruleRetire(t,retired){
 if(role!=="admin"||ruleRetireBusy)return;
 if(retired&&ruleData?.types.some(x=>x.parent_key===t.key&&!x.retired)){$("ruleStatus").textContent="此主類型仍有啟用的子類型，請先刪除子類型。";return;}
 if(!confirm(retired?"刪除「"+ruleTypeLabel(t)+"」？此分類的自訂及系統預設規則均停止辨識，相關牌組將重新分類，原始牌表不會刪除。可從已刪除清單還原。":"還原「"+ruleTypeLabel(t)+"」？原辨識規則及手動指定將恢復。"))return;
 const epoch=sessionEpoch;ruleRetireBusy=true;
 try{await researchCall("rule_retire",{key:t.key,retired});if(epoch!==sessionEpoch)return;browserInvalidate();browserGroup="";browserSubgroup="";browserOffset=0;rulePendingOffset=0;await ruleLoad(true);ruleRenderList();$("ruleStatus").textContent=retired?"已刪除分類，歷史牌組將重新辨識；可從已刪除清單還原。":"分類已還原，歷史牌組將重新辨識。";}catch(e){if(epoch===sessionEpoch)ruleError(e);}finally{ruleRetireBusy=false;}
}
$("ruleDeletedToggle").onclick=()=>{ruleShowDeleted=!ruleShowDeleted;ruleRenderList();};
function ruleNameZh(jp){
 const source=ruleSourceDeck?.mapping;
 const e=ruleNames.byName.get(jp)||source?.byName.get(jp)||catalogByName.get(jp)||(Object.hasOwn(CARD_NAMES_ZH,jp)?CARD_NAMES_ZH[jp]:null);
 if(e?.zh)return localizedCardName(jp,e.zh);
 const manual=ruleNames.manual.get(jp)||source?.manual.get(jp)||manualNames.get(jp);
 return manual?localizedCardName(jp,manual)+"（暫譯）":"";
}
function ruleConditionLabel(c){
 const stored=typeof c.label==="string"&&c.label!==c.value&&!c.label.includes("待對照")?c.label:"";
 if(c.kind==="name")return ruleNameZh(c.value)||stored||c.value+"（待對照）";
 const id=String(c.value),exact=ruleNames.byId.get(id)||ruleSourceDeck?.mapping?.byId.get(id)||catalogById.get(id);
 if(exact?.zh_name)return localizedCardName(exact.jp_name,exact.zh_name)+"（指定版本 ID "+id+"）";
 return stored||"指定日本卡片 ID "+id;
}
function ruleMappingSnapshot(mapping=null){return {byId:new Map(mapping?.byId||catalogById),byName:new Map(mapping?.byName||catalogByName),manual:new Map(mapping?.manual||manualNames),incomplete:!!mapping?.incomplete};}
function ruleEdit(key="",source=null){
 const t=ruleType(key),r=ruleData?.rules.find(x=>x.key===key),built=ruleData?.builtin.find(x=>x.key===key);
 const fallback=built?[{kind:"name",value:built.jp,min:built.min_copies},...(built.base?[{kind:"name",value:built.base,min:1}]:[])]:[];
 ruleDraft={key,label:t?.label||"",parent:t?.parent_key||"",imageMarket:"KEEP",imageId:null,image:t?.image_url||null,secondaryMarket:"KEEP",secondaryId:null,secondary:t?.secondary_image_url||null,required:(r?.required||fallback).map(x=>({...x})),excluded:(r?.excluded||[]).map(x=>({...x})),priority:r?.priority??100,enabled:r?.enabled??true};
 ruleSourceDeck=source?{...source,mapping:ruleMappingSnapshot(source.mapping)}:null;ruleSetTab("rules");$("ruleEditorTitle").textContent=key?"編輯辨識規則":"新增辨識規則";$("ruleLabel").value=ruleDraft.label;ruleOptions($("ruleParent"),"獨立主類型",true);$("ruleParent").value=ruleDraft.parent;$("ruleParent").disabled=!!key;$("rulePriority").value=ruleDraft.priority;$("ruleEnabled").checked=ruleDraft.enabled;$("ruleSaveStatus").textContent="";ruleRenderEditor();
}
function ruleRenderEditor(){
 if(!ruleDraft)return;
 const image=$("ruleImagePreview");image.replaceChildren();if(safeCardImage(ruleDraft.image)){const img=elem("img");img.src=ruleDraft.image;img.alt="代表卡圖";image.append(img);}else image.append(elem("span","預設卡圖","muted"));
 const secondary=$("ruleSecondaryPreview");secondary.replaceChildren();if(safeCardImage(ruleDraft.secondary)){const img=elem("img");img.src=ruleDraft.secondary;img.alt="副圖";secondary.append(img);}else secondary.append(elem("span","未設定","muted"));
 for(const [field,id] of [["required","ruleRequired"],["excluded","ruleExcluded"]]){
 const root=$(id);root.replaceChildren();for(const [i,c] of ruleDraft[field].entries()){const row=elem("div",undefined,"rule-condition");row.append(elem("span",ruleConditionLabel(c),"grow"));const input=elem("input");input.type="number";input.min=1;input.max=60;input.value=c.min;input.setAttribute("aria-label","最低張數");input.oninput=()=>{c.min=Number(input.value);};row.append(input,elem("span","張"),btn("移除",()=>{ruleDraft[field].splice(i,1);ruleRenderEditor();}));root.append(row);}if(!root.children.length)root.append(elem("p",field==="required"?"尚未設定必要卡牌":"無排除條件","muted"));}
 $("ruleSource").hidden=!ruleSourceDeck;const source=$("ruleSourceCards");source.replaceChildren();if(ruleSourceDeck)for(const c of ruleSourceDeck.cards||[]){const box=elem("div",undefined,"rule-source-card");const label=cardNameOf(c,ruleSourceDeck.mapping);box.append(elem("strong",label+" ×"+c.count),btn("必要",()=>ruleAddCondition("required",{kind:"name",value:c.name_jp,min:1,label})),btn("排除",()=>ruleAddCondition("excluded",{kind:"name",value:c.name_jp,min:1,label})));source.append(box);}
}
function ruleAddCondition(field,condition){if(!ruleDraft)return;const list=ruleDraft[field];if(list.length>=20){$("ruleSaveStatus").textContent="每種條件最多20項";return;}if(!list.some(x=>x.kind===condition.kind&&x.value===condition.value))list.push(condition);ruleRenderEditor();}
function ruleOpenPicker(mode){if(!ruleDraft)return;rulePickerMode=mode;rulePickerOffset=0;rulePickerTotal=0;$("rulePickerTitle").textContent=mode==="image"?"選擇主圖":mode==="secondary"?"選擇副圖":mode==="required"?"選擇必要卡牌":"選擇排除卡牌";$("rulePickerMarket").value=["image","secondary"].includes(mode)?"TW":"JP";$("rulePickerMarket").disabled=!["image","secondary"].includes(mode);$("rulePickerExactLabel").hidden=["image","secondary"].includes(mode);$("rulePickerExact").checked=false;$("rulePickerQuery").value="";$("rulePickerRows").replaceChildren();$("rulePickerStatus").textContent="請輸入卡名或編號搜尋。";$("rulePickerPage").textContent="";$("rulePickerPrev").disabled=true;$("rulePickerNext").disabled=true;$("rulePicker").showModal();}
async function ruleSearchPicker(){
 const q=$("rulePickerQuery").value.trim();if(!q){$("rulePickerStatus").textContent="請先輸入卡名或編號";return;}const ticket=++rulePickerTicket,epoch=sessionEpoch;const market=$("rulePickerMarket").value,mode=rulePickerMode;$("rulePickerStatus").textContent="搜尋中…";$("rulePickerSearch").disabled=true;
 try{const v=await researchCall("search",{market,query:q,series:"",category:"",family:null,offset:rulePickerOffset});if(ticket!==rulePickerTicket||epoch!==sessionEpoch||!$("rulePicker").open)return;rulePickerTotal=v.total;const root=$("rulePickerRows");root.replaceChildren();
 for(const card of v.rows){const b=elem("button",undefined,"rule-picker-card");b.type="button";if(safeCardImage(card.image_url)){const img=elem("img");img.src=card.image_url;img.alt=displayCardText(card.name);img.loading="lazy";img.referrerPolicy="no-referrer";b.append(img);}b.append(elem("strong",market==="JP"?card.other_name||card.name:card.name),elem("small",card.name+" "+(card.set_code||"")+" "+(card.collector_number||""),"muted"));b.onclick=()=>{if(!ruleDraft)return;if(mode==="image"){ruleDraft.image=card.image_url;ruleDraft.imageMarket=card.market;ruleDraft.imageId=card.card_id;ruleRenderEditor();}else if(mode==="secondary"){if(!safeCardImage(card.image_url)){$("rulePickerStatus").textContent="此卡無可用官方圖片，請選擇其他版本。";return;}ruleDraft.secondary=card.image_url;ruleDraft.secondaryMarket=card.market;ruleDraft.secondaryId=card.card_id;ruleRenderEditor();}else ruleAddCondition(mode,{kind:$("rulePickerExact").checked?"print":"name",value:$("rulePickerExact").checked?card.card_id:card.name,min:1,label:(card.other_name||card.name)+($("rulePickerExact").checked?" "+card.set_code+" "+card.collector_number:"")});$("rulePicker").close();};root.append(b);}
 $("rulePickerStatus").textContent="找到 "+v.total+" 張；點選一張卡片加入。";$("rulePickerPage").textContent="第 "+(Math.floor(rulePickerOffset/48)+1)+" / "+Math.max(1,Math.ceil(v.total/48))+" 頁";$("rulePickerPrev").disabled=rulePickerOffset===0;$("rulePickerNext").disabled=rulePickerOffset+48>=v.total;
 }catch(e){if(ticket===rulePickerTicket)$("rulePickerStatus").textContent=e.message;}finally{if(ticket===rulePickerTicket)$("rulePickerSearch").disabled=false;}
}
$("rulePickerSearch").onclick=()=>{rulePickerOffset=0;ruleSearchPicker();};$("rulePickerQuery").onkeydown=e=>{if(e.key==="Enter")$("rulePickerSearch").click();};$("rulePickerMarket").onchange=()=>{if($("rulePickerQuery").value.trim())$("rulePickerSearch").click();};$("rulePickerClose").onclick=()=>$("rulePicker").close();$("rulePicker").addEventListener("close",()=>{rulePickerTicket++;$("rulePickerSearch").disabled=false;});$("rulePickerPrev").onclick=()=>{rulePickerOffset=Math.max(0,rulePickerOffset-48);ruleSearchPicker();};$("rulePickerNext").onclick=()=>{if(rulePickerOffset+48<rulePickerTotal){rulePickerOffset+=48;ruleSearchPicker();}};
$("ruleAddRequired").onclick=()=>ruleOpenPicker("required");$("ruleAddExcluded").onclick=()=>ruleOpenPicker("excluded");$("ruleImagePick").onclick=()=>ruleOpenPicker("image");$("ruleImageClear").onclick=()=>{if(ruleDraft){ruleDraft.image=null;ruleDraft.imageMarket="NONE";ruleDraft.imageId=null;ruleRenderEditor();}};
$("ruleSecondaryPick").onclick=()=>ruleOpenPicker("secondary");$("ruleSecondaryClear").onclick=()=>{if(ruleDraft){ruleDraft.secondary=null;ruleDraft.secondaryMarket="NONE";ruleDraft.secondaryId=null;ruleRenderEditor();}};
$("ruleSave").onclick=async()=>{if(!ruleDraft||role!=="admin")return;const d=ruleDraft,epoch=sessionEpoch;const payload={key:d.key,label:$("ruleLabel").value.trim(),parent:$("ruleParent").value||null,image_market:d.imageMarket,image_id:d.imageId,secondary_market:d.secondaryMarket,secondary_id:d.secondaryId,priority:Number($("rulePriority").value),enabled:$("ruleEnabled").checked,required:d.required,excluded:d.excluded};
 if(!payload.label||!d.required.length||!Number.isInteger(payload.priority)||payload.priority<0||payload.priority>10000||[...d.required,...d.excluded].some(x=>!Number.isInteger(x.min)||x.min<1||x.min>60)){$("ruleSaveStatus").textContent="請填寫名稱、優先度及有效的必要卡牌張數。";return;}
 $("ruleSave").disabled=true;try{await researchCall("rule_save",payload);if(epoch!==sessionEpoch)return;ruleDraft=null;ruleSourceDeck=null;browserInvalidate();await ruleLoad(true);ruleSetTab("rules");ruleRenderList();$("ruleStatus").textContent="規則已儲存，所有歷史牌組會自動依新規則重新辨識。";}catch(e){if(epoch===sessionEpoch)$("ruleSaveStatus").textContent=e.message;}finally{$("ruleSave").disabled=false;}};
function ruleCancelEditor(){ruleDraft=null;ruleSourceDeck=null;ruleSetTab("rules");ruleRenderList();}
$("ruleCancel").onclick=ruleCancelEditor;$("ruleNew").onclick=()=>ruleEdit();$("ruleFilter").oninput=ruleRenderList;
async function rulePendingLoad(){const ticket=++rulePendingTicket,epoch=sessionEpoch;$("rulePendingStatus").textContent="正在讀取待分類…";try{const v=await researchCall("deck_browser",{environment:"",division:"",type:0,group:"pending",subgroup:"",offset:rulePendingOffset});if(ticket!==rulePendingTicket||epoch!==sessionEpoch)return;rulePendingTotal=v.count;const root=$("rulePendingRows");root.replaceChildren();for(const e of v.rows){const card=browserDeckCard(e);card.onclick=()=>{ruleSetTab("test");$("ruleTestCode").value=e.deck_code;ruleRunTest();};root.append(card);}if(!v.rows.length)root.append(elem("p","沒有待分類牌組","muted"));$("rulePendingStatus").textContent="共 "+v.count+" 副待確認排名牌組（同一牌組在不同賽事可能重複出現）。點選查看辨識原因及完整卡表。";$("rulePendingPage").textContent="第 "+(Math.floor(rulePendingOffset/36)+1)+" / "+Math.max(1,Math.ceil(v.count/36))+" 頁";$("rulePendingPrev").disabled=rulePendingOffset===0;$("rulePendingNext").disabled=rulePendingOffset+36>=v.count;}catch(e){if(ticket===rulePendingTicket)$("rulePendingStatus").textContent=e.message;}}
$("rulePendingPrev").onclick=()=>{rulePendingOffset=Math.max(0,rulePendingOffset-36);rulePendingLoad();};$("rulePendingNext").onclick=()=>{if(rulePendingOffset+36<rulePendingTotal){rulePendingOffset+=36;rulePendingLoad();}};
async function ruleRunTest(){const code=$("ruleTestCode").value.trim();if(!codeOK(code)){$("ruleTestResult").textContent="請輸入完整的日本官方 Deck Code";return;}const ticket=++ruleTestTicket,epoch=sessionEpoch,root=$("ruleTestResult");root.textContent="正在辨識…";$("ruleTestRun").disabled=true;
 try{await ruleLoad();const cached=quickDeckCache.get(code);const mappingTask=cached&&Date.now()-cached.at<=60000?Promise.resolve(cached.mapping):researchCall("deck_detail",{deck_code:code}).then(quickDeckMapping).catch(()=>ruleMappingSnapshot());const [v,mapping]=await Promise.all([researchCall("deck_test",{deck_code:code}),mappingTask]);if(ticket!==ruleTestTicket||epoch!==sessionEpoch)return;ruleTestData=v;const c=v.classification;root.replaceChildren();const box=elem("div",undefined,"rule-test-summary");box.append(elem("h3",deckTypeDisplayLabel(c.group_label)+(c.group_key!==c.leaf_key?" ／ "+deckTypeDisplayLabel(c.leaf_label):"")),elem("p","辨識原因："+(ruleMethod[c.method]||c.method),"muted"));if(c.candidates.length){const candidates=elem("div",undefined,"rule-match-list");for(const x of c.candidates)candidates.append(elem("p",x.label+" ｜ "+(x.method==="custom"?"自訂優先度 ":"預設分數 ")+x.score+(x.top?" ｜ 最高候選":"")));box.append(candidates);}else box.append(elem("p","沒有符合的規則","muted"));
 const line=elem("div",undefined,"row"),select=elem("select");ruleOptions(select,"選擇要指定的分類");if(ruleType(c.leaf_key)&&!ruleType(c.leaf_key).retired)select.value=c.leaf_key;const status=elem("span",undefined,"muted");const save=btn("手動指定",async()=>{if(!select.value){status.textContent="請先選擇類型";return;}await ruleSetOverride(code,select.value,status);});const clear=btn("取消手動指定",()=>ruleSetOverride(code,null,status));clear.disabled=c.method!=="manual";line.append(select,save,clear,btn("從此牌組建立規則",()=>ruleEdit("",{cards:v.cards,mapping})),status);box.append(ruleCategorySearch(select,save),line);root.append(box);
 const image=elem("img",undefined,"rule-deck-preview");image.src=deckImage(code);image.alt="官方完整牌組";image.loading="lazy";image.referrerPolicy="no-referrer";root.append(image);const table=elem("div",undefined,"rule-picker-grid");for(const card of v.cards){const item=elem("div",undefined,"rule-picker-card");const url=cardImageOf(card,mapping);if(safeCardImage(url)){const img=elem("img");img.src=url;img.alt=displayCardText(cardNameOf(card,mapping));img.loading="lazy";img.referrerPolicy="no-referrer";item.append(img);}item.append(elem("strong",cardNameOf(card,mapping)+" ×"+card.count));table.append(item);}root.append(table);
 }catch(e){if(ticket===ruleTestTicket)root.textContent=e.message;}finally{if(ticket===ruleTestTicket)$("ruleTestRun").disabled=false;}}
async function ruleSetOverride(code,key,status){if(!confirm(key?"將這副牌組（含相同 Deck Code 的歷史紀錄）指定為 "+ruleTypeLabel(ruleType(key))+"？":"取消這副牌組的手動分類，恢復自動辨識？"))return;const epoch=sessionEpoch;try{status.textContent="儲存中…";await researchCall("override_save",{deck_code:code,key});if(epoch!==sessionEpoch)return;browserInvalidate();await ruleRunTest();$("ruleStatus").textContent=key?"手動分類已儲存":"已恢復自動辨識";}catch(e){status.textContent=e.message;}}
$("ruleTestRun").onclick=ruleRunTest;$("ruleTestCode").onkeydown=e=>{if(e.key==="Enter")ruleRunTest();};
$("ruleTabRules").onclick=()=>{ruleSetTab("rules");if(!ruleDraft)ruleRenderList();};$("ruleTabPending").onclick=()=>{rulePendingOffset=0;ruleSetTab("pending");rulePendingLoad();};$("ruleTabTest").onclick=()=>ruleSetTab("test");
async function ruleRefresh(){if(role!=="admin")return;try{await ruleLoad(true);browserInvalidate();if(ruleTab==="rules"&&!ruleDraft)ruleRenderList();if(ruleTab==="pending")await rulePendingLoad();if(ruleTab==="test"&&$("ruleTestCode").value.trim())await ruleRunTest();$("ruleStatus").textContent="已重新讀取最新規則及分類。";}catch(e){ruleError(e);}}
$("ruleReload").onclick=ruleRefresh;
let ruleCatalogDirty=false;
function ruleInvalidateCatalog(){
 ruleEpoch++;ruleLoadPending=null;ruleNamesIncomplete=true;ruleCatalogDirty=true;
 ruleNames={byName:new Map(),byId:new Map(),manual:new Map()};
 if(activePage==="rules")ruleOnPage();
}
function ruleOnPage(){if(role!=="admin")return;const dirty=ruleCatalogDirty;ruleLoad().then(()=>{if(role!=="admin"||activePage!=="rules")return;ruleCatalogDirty=ruleNamesIncomplete;ruleSetTab(ruleTab);if(ruleTab==="rules"){if(ruleDraft)ruleRenderEditor();else ruleRenderList();}else if(dirty&&ruleTab==="pending")rulePendingLoad();else if(dirty&&ruleTab==="test"&&$("ruleTestCode").value.trim())ruleRunTest();}).catch(ruleError);}
function ruleFromModal(create){const source=activeDeck;if(!source||role!=="admin")return;const code=source.r.deck_code,deck={...source.d,mapping:ruleMappingSnapshot(source.mapping)};$("modal").close();showPage("rules");ruleLoad().then(()=>{if(create)ruleEdit("",deck);else{ruleSetTab("test");$("ruleTestCode").value=code;ruleRunTest();}}).catch(ruleError);}
$("ruleModalTest").onclick=()=>ruleFromModal(false);$("ruleModalCreate").onclick=()=>ruleFromModal(true);
function ruleReset(){ruleCatalogDirty=false;ruleShowDeleted=false;ruleRetireBusy=false;ruleEpoch++;rulePickerTicket++;rulePendingTicket++;ruleTestTicket++;ruleData=null;ruleNames={byName:new Map(),byId:new Map(),manual:new Map()};ruleNamesIncomplete=false;ruleLoadPending=null;ruleDraft=null;ruleSourceDeck=null;ruleTestData=null;ruleTab="rules";rulePendingOffset=0;for(const id of ["ruleList","rulePendingRows","ruleTestResult","rulePickerRows","ruleSourceCards","ruleRequired","ruleExcluded"])$(id).replaceChildren();$("ruleTestCode").value="";$("ruleStatus").textContent="";if($("rulePicker").open)$("rulePicker").close();ruleSetTab("rules");}
