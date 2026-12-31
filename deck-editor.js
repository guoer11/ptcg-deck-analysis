"use strict";
// Personal drafts are independent from archived results. No official deck codes are fabricated.
let ed=null,edDirty=false,edBusy=false,edTicket=0,edListTicket=0,edPickTicket=0,edPickOffset=0,edPickTotal=0,edReplace=-1,edSeriesTicket=0;
const edCategories=["pke","gds","sup","tool","sta","trn","ene","unknown"],edEnergy={草:"草",炎:"火",水:"水",雷:"雷",超:"超",闘:"鬥",悪:"惡",鋼:"鋼",フェアリー:"妖"};
const edBasicName=name=>{const v=String(name||"").replace(/[【】［］\s]/g,"");const m=v.match(/^基本(.+?)エネルギー$/);return m&&edEnergy[m[1]]?"基本【"+edEnergy[m[1]]+"】能量":/^基本[草火水雷超鬥惡鋼妖]能量$/.test(v)?"基本【"+v.slice(2,3)+"】能量":"";};
const edKey=c=>c.market+":"+c.card_id;
function edName(c){return displayCardText(c.market!=="TW"?(c.zh||c.name):c.name);}
function edCard(c){const count=Number(c.count);if(!["JP","TW","EN"].includes(c.market)||!(c.market==="EN"?/^[A-Z0-9]{2,15}:[A-Za-z0-9]{1,12}$/:/^\d{1,10}$/).test(String(c.card_id))||typeof c.name!=="string"||!c.name.trim()||!Number.isInteger(count)||count<1||count>60)throw Error("牌組卡牌資料異常");return {market:c.market,card_id:String(c.card_id),name:c.name.slice(0,200),zh:typeof c.zh==="string"?c.zh.slice(0,200):"",category:edCategories.includes(c.category)?c.category:"unknown",image_url:safeCardImage(c.image_url)?c.image_url:null,set_code:String(c.set_code||"").slice(0,40),collector_number:String(c.collector_number||"").slice(0,40),count,ace:!!c.ace||/ACE\s*SPEC/i.test(c.name),hint:typeof c.hint==="string"?c.hint.slice(0,200):"",match_method:["effect","exact","energy","exact_unverified","same_language"].includes(c.match_method)?c.match_method:"",standard_seen_at:typeof c.standard_seen_at==="string"?c.standard_seen_at.slice(0,40):""};}
const edCategoryRank=c=>{const i=edCategories.indexOf(c.category);return i<0?edCategories.length-1:i;};
function edOrdered(cards){return cards.slice().sort((a,b)=>edCategoryRank(a)-edCategoryRank(b));}
function edMoveCards(cards,from,to){if(!Number.isInteger(from)||!Number.isInteger(to)||from===to||!cards[from]||!cards[to]||cards[from].category!==cards[to].category)return null;const next=cards.slice();const [card]=next.splice(from,1);next.splice(to,0,card);return next;}
function edMove(from,to){if(!ed||edBusy)return;const next=edMoveCards(ed.cards,from,to);if(!next)return;ed.cards=next;edChanged();const tile=$("editorCards").querySelector("[data-ed-index=\""+to+"\"]");tile?.querySelector(".ed-card-image-action")?.focus({preventScroll:true});}
function edMerge(cards){const map=new Map();for(const raw of cards){const c=edCard(raw),k=edKey(c),old=map.get(k);if(old){old.count+=c.count;if(old.count>60)throw Error("單張卡牌數量超過60");old.ace=old.ace||c.ace;}else map.set(k,c);}return edOrdered([...map.values()]);}
function edTotal(){return ed?.cards.reduce((n,c)=>n+c.count,0)||0;}
// Same printed card name, not illustration or printing ID, determines the four-copy limit.
function edCopyName(value){return String(displayCardText(value||"")).normalize("NFKC").replace(/\s*[（(]ACE\s*SPEC[）)]\s*/gi,"").replace(/\s+/g,"").toLowerCase();}
function edIsBasicEnergy(c){return !!edBasicName(c.name)||(c.market==="EN"&&!!liveBasicType(c.name));}
function edCopyKeys(c){const keys=new Set(),native=edCopyName(c.name),translated=edCopyName(c.market==="TW"?c.name:c.zh);if(native)keys.add(c.market+":"+native);if(translated)keys.add("TW:"+translated);return keys;}
function edCopyGroups(cards){
 const groups=[];
 for(const c of cards){
  if(edIsBasicEnergy(c))continue;
  const keys=edCopyKeys(c),group={keys,count:c.count,name:edName(c)};
  for(let i=groups.length-1;i>=0;i--){const other=groups[i];if([...other.keys].some(k=>keys.has(k))){for(const k of other.keys)keys.add(k);group.count+=other.count;groups.splice(i,1);}}
  groups.push(group);
 }
 return groups;
}
function edCopyLimitOK(cards,c,amount,exclude=-1){
 if(edIsBasicEnergy(c))return true;
 const probe={...c,count:amount},keys=edCopyKeys(probe);
 const group=edCopyGroups([...cards.filter((_,i)=>i!==exclude),probe]).find(g=>[...keys].some(k=>g.keys.has(k)));
 return !!group&&group.count<=4;
}
function edCopyLimitMessage(c){return edName(c)+"：同名卡牌最多4張（不同版本合計）。";}
function edCheck(cards){let total=0,tw=0,ace=0;for(const c of cards){total+=c.count;if(c.market==="TW")tw+=c.count;if(c.ace)ace+=c.count;}return {total,tw,ace,over:edCopyGroups(cards).filter(g=>g.count>4).map(g=>[g.name,g.count])};}
function edStandardOK(c){const t=Date.parse(c.standard_seen_at||"");return c.market==="TW"&&["exact","effect","energy"].includes(c.match_method)&&Number.isFinite(t)&&t<=Date.now()+60000&&Date.now()-t<86400000;}
function edApplyMapping(cards,v){
 const m=new Map((v.rows||[]).map(x=>[x.source_market+":"+x.source_id,x])),cats=new Map((v.categories||[]).map(x=>[x.market+":"+x.card_id,x.category]));
 return edMerge(cards.map(c=>{const x=m.get(edKey(c));if(!x||!x.standard_seen_at||! /^\d{1,10}$/.test(String(x.tw_card_id)))return {...c,category:cats.get(edKey(c))||c.category,standard_seen_at:"",match_method:""};return {...c,category:edCategories.includes(x.category)?x.category:cats.get(edKey(c))||c.category,market:"TW",card_id:String(x.tw_card_id),name:x.zh_name,zh:"",image_url:x.tw_image_url,set_code:x.set_code,collector_number:x.collector_number,hint:"",match_method:x.match_method,standard_seen_at:x.standard_seen_at};}));
}
function edFromSource(v){const m=new Map((v.exact||[]).map(x=>[String(x.jp_card_id),x])),n=new Map((v.officialNames||[]).map(x=>[x.jp_name,x.zh_name]));if(v.deck?.total_cards!==60||!Array.isArray(v.deck.cards))throw Error("尚未收錄完整60張牌表");const cards=edMerge(v.deck.cards.map(c=>({market:"JP",card_id:String(c.card_id),name:c.name_jp,zh:m.get(String(c.card_id))?.zh_name||n.get(c.name_jp)||"",category:c.category,image_url:c.image_url,count:c.count,ace:/ACE\s*SPEC/i.test(c.name_jp)})));if(cards.reduce((n,c)=>n+c.count,0)!==60)throw Error("原始牌組張數不符");return cards;}
function edConfirmReplace(){return !edDirty||confirm("目前牌組尚未儲存，要放棄這次修改嗎？");}
function edSetBusy(b){edBusy=b;for(const id of ["myDeckImport","myDeckImportLive","editorImport","editorImportLive","editorImportAutoTw","editorImportGo","editorImportClose","editorImportCode","editorImportMarket","editorName","editorAdd","editorConvert","editorIssue","editorIssueReview","editorSave","editorRestore","editorCopy","editorCopyLive","editorPng","editorTouchSort","editorClose","myDeckNew","myDeckReload"])$(id).disabled=b;edRender();}
function edBegin(deck){edResetIssue();$("editorLiveResult").hidden=true;ed={...deck,cards:edOrdered(deck.cards),source_cards:Array.isArray(deck.source_cards)?deck.source_cards.map(edCard):null};edDirty=!deck.id;$("editorName").value=deck.name;$("editorStatus").textContent="";edRender();const panel=$("editorPanel");if(!panel.open)panel.showModal();panel.scrollTop=0;edQueueFitPreview();}
function edChanged(){$("editorLiveResult").hidden=true;if(ed)ed.cards=edOrdered(ed.cards);edClearIssueResult();edDirty=true;edRender();}
function edImg(c){const img=elem("img");img.alt=edName(c);img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";if(safeCardImage(c.image_url))img.src=c.image_url;else img.alt="卡圖暫無："+edName(c);img.onerror=()=>{img.removeAttribute("src");img.alt="卡圖暫無："+edName(c);};return img;}
// Fit the full card name on one line when space permits; keep a readable minimum.
function edFitNameSize(base,available,needed){return Math.max(Math.min(base,9),Math.min(base,Math.floor(base*available/Math.max(1,needed)*10)/10));}
function edFitNames(){
 const names=[...$("editorCards").querySelectorAll(".ed-card-name-row strong")];
 for(const n of names)n.style.fontSize="";
 const sizes=names.map(n=>({n,available:n.clientWidth,needed:n.scrollWidth,base:parseFloat(getComputedStyle(n).fontSize)}));
 for(const {n,available,needed,base} of sizes)if(available>0&&needed>available&&Number.isFinite(base))n.style.fontSize=edFitNameSize(base,available,needed)+"px";
}
let edNameFitFrame=0;
function edQueueFitNames(){cancelAnimationFrame(edNameFitFrame);edNameFitFrame=requestAnimationFrame(edFitNames);}
function edRender(){edDragStop();if(!ed)return;const check=edCheck(ed.cards),root=$("editorCards");edSyncTouchSort();$("editorTotal").textContent=check.total+" / 60 張";$("editorTotal").classList.toggle("editor-complete",check.total===60);const verified=ed.cards.filter(edStandardOK).reduce((n,c)=>n+c.count,0);$("editorMapped").textContent="標準清單已確認 "+verified+" / "+check.total+" 張";$("editorDirty").textContent=edDirty?"尚未儲存":"已儲存";$("editorSource").textContent=ed.source_market==="EN"?"來源：國際／英文牌組（保留原始印刷）":ed.source_code?"來源"+(ed.source_market==="TW"?"台灣":"日本")+"牌組："+ed.source_code:"自建牌組";$("editorRestore").disabled=edBusy||(!ed.source_code&&!ed.source_cards);$("editorCopyLive").disabled=edBusy||check.total!==60;$("editorCopy").disabled=edBusy||!ed.cards.length;$("editorPng").disabled=edBusy||!ed.cards.length;$("editorConvert").disabled=edBusy||!ed.cards.length;$("editorIssue").disabled=edBusy||check.total!==60;$("editorPreference").disabled=edBusy;
 $("editorWarnings").textContent=[check.total!==60?"正式牌組需60張":null,check.tw<check.total?"仍有 "+(check.total-check.tw)+" 張非台灣版本，可逐張選擇台灣替代卡":null,...check.over.map(([n,k])=>n+" 共 "+k+" 張（同名上限需確認）"),check.ace>1?"已辨識的 ACE SPEC 超過1張":null,"完整賽制、例外張數及發售狀態仍須以台灣官網確認"].filter(Boolean).join("；");
 root.replaceChildren();for(const [title,cats] of [["寶可夢",["pke"]],["物品",["gds"]],["支援者",["sup"]],["寶可夢道具",["tool"]],["競技場",["sta"]],["訓練家（英文原始）",["trn"]],["能量",["ene"]],["其他／待確認",["unknown"]]]){const list=ed.cards.map((c,i)=>({c,i})).filter(x=>cats.includes(x.c.category));if(!list.length)continue;root.append(elem("h3",title+"（"+list.reduce((n,x)=>n+x.c.count,0)+" 張）"));const grid=elem("div",undefined,"editor-card-grid");for(const {c,i} of list){const tile=elem("article",undefined,"editor-card"),art=elem("button",undefined,"editor-art ed-card-image-action");tile.dataset.edIndex=String(i);tile.dataset.edCategory=c.category;art.type="button";art.disabled=edBusy;art.dataset.sortable=String(list.length>1);const image=edImg(c);image.draggable=false;art.append(image,elem("span","×"+c.count,"editor-count"));art.title=list.length>1?"點擊查看卡牌效果；拖曳圖片調整同類順序":"點擊查看卡牌效果";art.setAttribute("aria-label","查看 "+edName(c)+" 卡牌效果；可用方向鍵調整同類順序");art.onpointerdown=e=>edDragStart(e,i,art,tile);art.onclick=e=>{if(edBusy||edDrag|| (e.detail!==0&&art.dataset.suppressClick==="1"))return;if(c.market==="EN"){window.open("https://limitlesstcg.com/cards/"+encodeURIComponent(c.set_code)+"/"+encodeURIComponent(c.collector_number),"_blank","noopener,noreferrer");}else openResearchCard({...c,other_name:c.zh});};art.oncontextmenu=e=>e.preventDefault();art.onkeydown=e=>{if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)){e.preventDefault();const pos=list.findIndex(x=>x.i===i);edMove(i,list[pos+(["ArrowLeft","ArrowUp"].includes(e.key)?-1:1)]?.i);}};const nameRow=elem("div",undefined,"ed-card-name-row"),remove=btn("×",()=>{if(edBusy||edDrag||ed?.cards[i]!==c)return;ed.cards.splice(i,1);edChanged();});remove.type="button";remove.className="ed-card-remove";remove.disabled=edBusy;remove.title="移除 "+edName(c)+"（全部 "+c.count+" 張）";remove.setAttribute("aria-label",remove.title);const name=elem("strong",edName(c));name.title=edName(c)+(edStandardOK(c)?"｜標準清單已確認":"｜標準待確認");nameRow.append(name,remove);tile.append(art,nameRow);if(c.market!=="TW"){if(c.market==="EN")tile.append(elem("small","EN｜"+c.set_code+" "+c.collector_number,"muted"));else tile.append(elem("small","日本原卡｜待確認台灣版本","muted"));const replace=btn("選擇台灣替代卡",()=>edOpenPicker(i));replace.type="button";replace.disabled=edBusy;tile.append(replace);}const qty=elem("div",undefined,"editor-qty");const minus=btn("−",()=>edAdjust(i,-1)),plus=btn("＋",()=>edAdjust(i,1));minus.disabled=edBusy||c.count<=1;const limitReached=!edCopyLimitOK(ed.cards,c,1);plus.disabled=edBusy||edTotal()>=120||c.count>=60||limitReached;if(limitReached)plus.title=edCopyLimitMessage(c);qty.append(minus,elem("b",c.count),plus);tile.append(qty);grid.append(tile);}root.append(grid);}if(!ed.cards.length)root.append(elem("p","請按「加入卡牌」開始組牌。","muted"));edQueueFitNames();edRenderPreview(ed.cards);
}
// Claim a sortable card's touch gesture before pointerdown; Safari cannot switch touch-action mid-gesture.
// Touch browsing can be restored without affecting desktop mouse dragging or tap-to-view.
let edDrag=null,edTouchSort=true;
function edSyncTouchSort(){
 $("editorCards").dataset.touchSort=edTouchSort?"on":"off";
 const b=$("editorTouchSort");b.setAttribute("aria-pressed",String(edTouchSort));
 b.textContent=edTouchSort?"卡牌拖曳：開":"卡牌拖曳：關";
}
function edToggleTouchSort(){if(edBusy)return;edDragStop();edTouchSort=!edTouchSort;edSyncTouchSort();}
$("editorTouchSort").onclick=edToggleTouchSort;
function edDragTarget(){
 const d=edDrag;if(!d)return;
 const target=document.elementFromPoint(d.x,d.y)?.closest("#editorCards [data-ed-index]");
 const next=target&&target.dataset.edCategory===d.category?Number(target.dataset.edIndex):null;
 d.target?.classList.remove("ed-drop-target");d.target=next!==null&&next!==d.from?target:null;d.to=next;d.target?.classList.add("ed-drop-target");
}
function edDragFrame(){
 const d=edDrag;if(!d||!d.moved)return;
 const panel=$("editorPanel"),r=panel.getBoundingClientRect(),sticky=panel.querySelector(".editor-sticky"),top=Math.min(r.bottom-65,Math.max(r.top,sticky?.getBoundingClientRect().bottom||r.top)),edge=65;let step=0;
 if(d.y>r.bottom-edge&&d.y<r.bottom+20)step=Math.min(18,Math.ceil((d.y-r.bottom+edge)/4));
 else if(d.y<top+edge&&d.y>r.top-20)step=-Math.min(18,Math.ceil((top+edge-d.y)/4));
 if(step){panel.scrollTop+=step;edDragTarget();}
 d.frame=requestAnimationFrame(edDragFrame);
}
function edDragActivate(d){
 if(edDrag!==d||d.moved||d.cancelled)return;
 d.moved=true;d.handle.dataset.suppressClick="1";d.tile.classList.add("ed-dragging");edDragTarget();d.frame=requestAnimationFrame(edDragFrame);
}
function edDragStop(){
 const d=edDrag;if(!d)return;edDrag=null;cancelAnimationFrame(d.frame);d.tile.classList.remove("ed-dragging");d.target?.classList.remove("ed-drop-target");
 d.handle.removeEventListener("pointermove",edDragMove);d.handle.removeEventListener("pointerup",edDragEnd);d.handle.removeEventListener("pointercancel",edDragCancel);d.handle.removeEventListener("lostpointercapture",edDragCancel);
 if(d.handle.hasPointerCapture(d.id))d.handle.releasePointerCapture(d.id);
}
function edDragStart(e,from,handle,tile){
 if(edBusy||!ed?.cards[from]||e.button!==0||e.isPrimary===false)return;
 edDragStop();delete handle.dataset.suppressClick;
 const touch=e.pointerType==="touch",sortable=ed.cards.filter(c=>c.category===ed.cards[from].category).length>1;
 if(touch&&(!edTouchSort||!sortable))return;
 const d={id:e.pointerId,from,category:ed.cards[from].category,handle,tile,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,to:null,target:null,moved:false,cancelled:false,touch,frame:0,sortable};
 edDrag=d;
 try{handle.setPointerCapture(e.pointerId);}catch{edDrag=null;return;}
 handle.addEventListener("pointermove",edDragMove);handle.addEventListener("pointerup",edDragEnd);handle.addEventListener("pointercancel",edDragCancel);handle.addEventListener("lostpointercapture",edDragCancel);
}
function edDragMove(e){
 const d=edDrag;if(!d||d.id!==e.pointerId)return;d.x=e.clientX;d.y=e.clientY;
 const distance=Math.hypot(d.x-d.startX,d.y-d.startY);
 if(!d.moved&&distance>(d.touch?6:8)){
  if(!d.sortable){d.cancelled=true;d.handle.dataset.suppressClick="1";}
  else edDragActivate(d);
 }
 if(d.moved){if(e.cancelable)e.preventDefault();edDragTarget();}
}
function edDragEnd(e){
 const d=edDrag;if(!d||d.id!==e.pointerId)return;edDragMove(e);
 const from=d.from,to=d.to,moved=d.moved;
 if(d.cancelled||moved)d.handle.dataset.suppressClick="1";
 edDragStop();if(moved&&to!==null&&to!==from)edMove(from,to);
}
function edDragCancel(e){if(edDrag?.id===e.pointerId){edDrag.handle.dataset.suppressClick="1";edDragStop();}}
function edAdjust(i,delta){if(edBusy||!ed?.cards[i])return;const c=ed.cards[i],n=c.count+delta;if(n<1||n>60||edTotal()+delta>120)return;if(delta>0&&!edCopyLimitOK(ed.cards,c,delta)){$("editorStatus").textContent=edCopyLimitMessage(c);return;}c.count=n;edChanged();}

function edImportInput(value,market){
 const raw=String(value||"").trim();if(codeOK(raw))return {code:raw,market};
 const jp=raw.match(/^https:\/\/www\.pokemon-card\.com\/deck\/(?:confirm\.html|deck\.html)\/deckID\/([A-Za-z0-9-]+)\/?$/);
 const tw=raw.match(/^https:\/\/asia\.pokemon-card\.com\/tw\/deck-build\/recipe\/([A-Za-z0-9-]+)\/?$/)||raw.match(/^https:\/\/asia\.pokemon-card\.com\/tw\/deck-build\/(?:code\/)?\?deckCode=([A-Za-z0-9-]+)$/);
 if(jp&&codeOK(jp[1]))return {code:jp[1],market:"JP"};
 if(tw&&codeOK(tw[1]))return {code:tw[1],market:"TW"};
 throw Error("請輸入有效的台灣或日本官方牌組代碼／網址");
}
async function edReadOfficial(market,code,valid,status){
 const payload={market,deck_code:code};let v=await researchCall("editor_import_official",payload);if(!valid())return null;
 if(v.missing?.length){if(role!=="admin")throw Error("此牌組包含 "+v.missing.length+" 種尚未建檔的卡牌，請管理員補齊卡牌庫後再匯入。卡牌 ID："+v.missing.join("、"));for(const id of v.missing){if(!valid())return null;status("補讀官方卡牌 "+id+"…");await catalog("editor_source",{id,market,allow_partial:true});}if(!valid())return null;v=await researchCall("editor_import_official",payload);}
 if(!valid())return null;if(v.total!==60||!Array.isArray(v.cards)||v.market!==market||v.code!==code)throw Error("未能取得完整60張官方牌表");
 const cards=edMerge(v.cards);if(cards.reduce((n,c)=>n+c.count,0)!==60||cards.some(c=>c.market!==market))throw Error("官方牌組張數或市場不符");return cards;
}
function edImportMode(){
 const english=$("editorImportMarket").value==="EN",auto=$("editorImportAutoTw").checked;
 $("editorImportTitle").textContent=english?"匯入 LIVE／RK9 牌表":"匯入台日官方代碼";
 $("editorImportInputLabel").textContent=english?"貼上完整英文牌表（60張）":"官方牌組代碼或網址";
 $("editorImportCode").placeholder=english?"Pokémon (21) 或 Pokémon: 9\n3 Duskull PRE 35\n…\nTotal: 60":"貼上台灣或日本官方牌組代碼／網址";
 $("editorImportEnglishOptions").hidden=!english;
 $("editorImportGo").textContent=english?(auto?"匯入並轉換牌組":"匯入英文牌表"):"匯入並核對標準版本";
 $("editorImportHelp").textContent=english?"支援 LIVE／RK9 及括號張數格式。保留英文原始印刷版本供還原；無法確認對照的卡保留英文原卡，可手動替換。不會自動發行官方代碼。":"日本牌組自動轉為台灣標準版本；台灣牌組核對標準清單。匯入為新草稿，不覆蓋原本已儲存的牌組。無法對照的卡保留原版本。";
}
function edOpenImport(market="JP"){
 if(edBusy||!canResearch())return;
 $("editorImportStatus").textContent="";$("editorImportCode").value="";
 $("editorImportMarket").value=market==="EN"?"EN":market==="TW"?"TW":"JP";
 $("editorImportAutoTw").checked=true;edImportMode();$("editorImportDialog").showModal();
}
async function edImportCode(){
 if(edBusy||!canResearch())return;
 const status=t=>$("editorImportStatus").textContent=t;
 if($("editorImportMarket").value==="EN"){
  const auto=$("editorImportAutoTw").checked;
  try{
   const d=liveParse($("editorImportCode").value),cards=liveEditorCards(d);
   if(!edConfirmReplace())return;
   $("editorImportDialog").close();
   edBegin({id:null,name:"英文匯入牌組",source_market:"EN",source_code:null,cards,source_cards:cards.map(edCard)});
   $("editorStatus").textContent="已匯入60張英文牌表；未指定版本的基本能量以 MEE 版本代入，轉換或輸出時核對。";
  }catch(err){status(err.message);return;}
  if(auto)await edConvert(false);
  return;
 }
 let input;
 try{input=edImportInput($("editorImportCode").value,$("editorImportMarket").value);}catch(e){status(e.message);return;}
 if(!edConfirmReplace())return;
 const {market,code}=input,epoch=sessionEpoch,ticket=++edTicket,valid=()=>ticket===edTicket&&epoch===sessionEpoch;
 edSetBusy(true);status("正在讀取"+(market==="JP"?"日本":"台灣")+"官方牌組…");
 try{
  const cards=await edReadOfficial(market,code,valid,status);if(!valid()||!cards)return;
  status("正在核對台灣官方標準版本…");
  const v=await researchCall("editor_standard_mapping",{jp:market==="JP"?cards.map(c=>c.card_id):[],tw:market==="TW"?cards.map(c=>c.card_id):[],preference:$("editorPreference").value});
  if(!valid())return;if(!Array.isArray(v.rows))throw Error("尚未取得標準版本對照");
  const next=edApplyMapping(cards,v);if(next.reduce((n,c)=>n+c.count,0)!==60)throw Error("匯入後張數不符");
  const verified=next.filter(edStandardOK).reduce((n,c)=>n+c.count,0);
  $("editorImportDialog").close();
  edBegin({id:null,name:(market==="JP"?"日本":"台灣")+"匯入牌組－"+code,source_code:code,source_market:market,cards:next,source_cards:cards.map(edCard)});
  $("editorStatus").textContent="已匯入60張；台灣官方標準清單已核對 "+verified+" / 60 張"+(verified===60?"，可直接編輯或發行代碼。":"；其餘卡牌保留原版本，請確認替代卡。");
 }catch(e){if(valid())status("匯入失敗："+e.message+"；原編輯牌組未變更。");}finally{if(ticket===edTicket)edSetBusy(false);}
}

// Every Japanese archived-deck editing entry uses the same verified Taiwan conversion.
function edEventName(label,division,rank,date){
 const type=String(label||"").trim();
 const group=({JR:"孩童組",SR:"少年組",MA:"大師組",Junior:"孩童組",Senior:"少年組",Master:"大師組",Open:"公開組","ジュニア":"孩童組","シニア":"少年組","マスター":"大師組","オープン":"公開組"})[division]||String(division||"").trim();
 const n=Number(rank),place=Number.isSafeInteger(n)&&n>0?jpRankLabel(n).replace("16強","十六強").replace("8強","八強").replaceAll(" ",""):"";
 const m=String(date||"").match(/^\d{4}[-/](\d{1,2})[-/](\d{1,2})(?:\D|$)/);
 const suffix=[group+place,m?m[1].padStart(2,"0")+m[2].padStart(2,"0"):""].filter(Boolean).map(x=>"-"+x).join("");
 return (type||"入賞牌組").slice(0,Math.max(1,95-suffix.length))+suffix;
}
async function edJapaneseName(code,label,r,snapshot){
 if(!r)return (label&&label!=="其他"?label:"日本入賞牌組")+"－自訂";
 const e=snapshot?.event||{};
 let row=snapshot?.deckLabels?.get(code);
 if(!row){
  try{const v=await researchCall("event_deck_labels",{codes:[code]});row=v.rows?.find(x=>x.deck_code===code);}catch{}
 }
 const type=row?.leaf_label||row?.group_label||r.leaf_label||r.group_label||label;
 return edEventName(!type||["其他","尚未分類"].includes(type)?"日本入賞牌組":type,r.division||e.division,r.rank,r.event_date||e.event_date);
}
async function editorImport(code,label="",r=null){
 const snapshot=r&&typeof current!=="undefined"&&current?.results?.includes(r)?current:null;
 if(!canResearch()||!codeOK(code)||edBusy||!edConfirmReplace())return;
 const epoch=sessionEpoch,ticket=++edTicket,valid=()=>epoch===sessionEpoch&&ticket===edTicket&&canResearch(),modal=$("modal"),button=$("editorModalEdit"),fromModal=modal.open;
 edSetBusy(true);button.disabled=true;
 if(fromModal)button.textContent="正在讀取牌組…";
 try{
  showPage("myDecks");$("myDeckStatus").textContent="正在讀取日本牌組…";
  const v=await researchCall("deck_detail",{deck_code:code});
  if(!valid())return;
  const cards=edFromSource(v),name=await edJapaneseName(code,label,r,snapshot);
  if(!valid())return;
  edBegin({id:null,name,source_code:code,source_market:"JP",cards,source_cards:cards.map(edCard)});
  if(modal.open)modal.close();
  if($("crossUsageDialog").open)$("crossUsageDialog").close();
  $("myDeckStatus").textContent="已匯入原始牌組；自動核對台灣標準版本";
 }catch(e){
  if(valid()){$("myDeckStatus").textContent="讀取失敗："+e.message;if(fromModal&&modal.open)$("modalCount").textContent="編輯牌組讀取失敗："+e.message;}
  return;
 }finally{
  if(ticket===edTicket){edSetBusy(false);button.disabled=false;button.textContent="編輯牌組";}
 }
 if(valid())await edConvert(false);
}
// Issuance feedback is independent of the editor's scrollable content.
let edIssueAnchor=null,edIssuedCode="";
function edClearIssueResult(){
 edIssuedCode="";$("editorOfficialResult").hidden=true;$("editorOfficialCode").value="";
 $("editorOfficialLink").removeAttribute("href");$("editorOfficialCopyStatus").textContent="";
 $("editorIssueReview").hidden=true;
}
function edCaptureIssueAnchor(){
 const p=$("editorPanel");
 return {deck:ed,top:p.scrollTop,bottom:p.scrollHeight-p.clientHeight-p.scrollTop<24};
}
function edResetIssue(){
 edIssueAnchor=null;const d=$("editorIssueDialog");if(d.open)d.close();edClearIssueResult();
}
function edIssueState(state,message){
 const d=$("editorIssueDialog");d.dataset.state=state;
 $("editorIssueIcon").textContent=state==="success"?"✓":state==="error"?"!":"…";
 $("editorIssueTitle").textContent=state==="success"?"官方牌組編碼發行成功":state==="error"?"官方牌組編碼發行未完成":"正在發行官方牌組編碼";
 $("editorIssueStatus").textContent=message;
 $("editorIssueClose").disabled=state==="pending";
 if(state!=="success")$("editorOfficialResult").hidden=true;
}
function edIssueOpen(anchor){
 edIssueAnchor=anchor||edCaptureIssueAnchor();const d=$("editorIssueDialog");if(!d.open)d.showModal();
}
function edIssueMessage(message){
 $("editorStatus").textContent=message;
 if($("editorIssueDialog").open&&$("editorIssueDialog").dataset.state==="pending")$("editorIssueStatus").textContent=message;
}
function edIssueSuccess(code){
 if(!codeOK(code))throw Error("官方編碼格式異常");
 edIssuedCode=code;$("editorOfficialCode").value=code;
 $("editorOfficialLink").href="https://asia.pokemon-card.com/tw/deck-build/recipe/"+code+"/";
 $("editorOfficialResult").hidden=false;$("editorIssueReview").hidden=false;
 const msg="官方標準賽制檢查通過，已發行並回讀確認完整60張。";
 $("editorStatus").textContent=msg;edIssueState("success",msg);
}
function edIssueClose(){
 const d=$("editorIssueDialog");if(d.open&&d.dataset.state!=="pending")d.close();
}
function edIssueRestorePosition(){
 const anchor=edIssueAnchor;edIssueAnchor=null;
 const p=$("editorPanel");if(!anchor||!p.open||ed!==anchor.deck)return;
 const target=() => anchor.bottom?Math.max(0,p.scrollHeight-p.clientHeight):anchor.top;
 $("editorIssue").focus({preventScroll:true});p.scrollTop=target();
 requestAnimationFrame(()=>{if(p.open&&ed===anchor.deck&&!$("editorIssueDialog").open)p.scrollTop=target();});
}
async function edIssueCopy(){
 const code=edIssuedCode;if(!codeOK(code)||!$("editorIssueDialog").open)return;
 try{await navigator.clipboard.writeText(code);if(edIssuedCode===code&&$("editorIssueDialog").open)$("editorOfficialCopyStatus").textContent="✓ 已複製官方牌組編碼";}
 catch{if(edIssuedCode!==code||!$("editorIssueDialog").open)return;const field=$("editorOfficialCode");field.focus({preventScroll:true});field.select();$("editorOfficialCopyStatus").textContent="請手動複製已選取的代碼";}
}
$("editorIssueClose").onclick=edIssueClose;
$("editorIssueDialog").addEventListener("cancel",e=>{e.preventDefault();edIssueClose();});
$("editorIssueDialog").addEventListener("close",edIssueRestorePosition);
$("editorOfficialCopy").onclick=edIssueCopy;
$("editorIssueReview").onclick=()=>{if(edBusy||!ed||!codeOK(edIssuedCode))return;$("editorOfficialCopyStatus").textContent="";edIssueOpen();};
async function edConvert(issue=false){
 if(!ed||edBusy||!canResearch()||!ed.cards.length)return;
 if(issue&&edTotal()!==60){$("editorStatus").textContent="正式牌組須為60張。";edClearIssueResult();edIssueState("error","正式牌組須為60張。");edIssueOpen();return;}
 const target=ed,epoch=sessionEpoch,ticket=++edTicket,valid=()=>epoch===sessionEpoch&&ticket===edTicket&&ed===target;
 const anchor=issue?edCaptureIssueAnchor():null;
 edClearIssueResult();edSetBusy(true);
 if(issue){edIssueState("pending","正在核對台灣官網最新標準清單及同效果卡牌…");edIssueOpen(anchor);}
 edIssueMessage("正在核對台灣官網最新標準清單及同效果卡牌…");
 try{
  const original=ed.cards.map(edCard),work=await liveTaiwanWork(original,valid);if(!valid())return;const jp=work.filter(c=>c.market==="JP").map(c=>c.card_id),tw=work.filter(c=>c.market==="TW").map(c=>c.card_id),payload={jp,tw,preference:$("editorPreference").value};
  let v=await researchCall("editor_standard_mapping",payload);
  if(!valid())return;
  if(v.missing?.length){if(role!=="admin")throw Error("有 "+v.missing.length+" 種日本卡牌尚未建檔，請管理員補齊卡牌庫後再轉換；原始牌組已保留。卡牌 ID："+v.missing.join("、"));for(const id of v.missing){if(!valid())return;edIssueMessage("補讀日本官方舊印刷卡牌 "+id+"…");await catalog("editor_source",{id});}if(!valid())return;v=await researchCall("editor_standard_mapping",payload);}
  if(!valid())return;if(!Array.isArray(v.rows))throw Error("尚未取得完整的標準清單對照結果");
  const before=edTotal(),next=edMerge(work.map((c,i)=>{const mapped=edApplyMapping([c],v)[0];if(original[i].market==="JP"&&!edStandardOK(mapped)&&mapped.market!=="JP")return original[i];return edStandardOK(mapped)?mapped:original[i].market==="EN"?original[i]:mapped;}));if(next.reduce((n,c)=>n+c.count,0)!==before)throw Error("轉換張數不一致");ed.cards=next;edChanged();
  const verified=ed.cards.filter(edStandardOK).reduce((n,c)=>n+c.count,0);
  edIssueMessage("台灣官方標準清單已核對 "+verified+" / "+before+" 張"+(verified===before?"；可發行官方牌組編碼。":"；剩餘卡牌請確認替代版本。"));
  if(!issue)return;
  if(verified!==60){edIssueState("error","台灣官方標準清單已確認 "+verified+" / 60 張，尚有 "+(60-verified)+" 張需確認替代版本。請關閉視窗繼續編輯。");return;}
  edIssueMessage("正在提交台灣官網標準賽制檢查並發行編碼…");
  const result=await researchCall("editor_issue_official",{cards:ed.cards.map(c=>({card_id:c.card_id,count:c.count}))});
  if(!valid())return;
  if(!result.verified||!result.standard||result.total!==60||!codeOK(result.code))throw Error("官方未回傳已確認的完整牌組");
  edIssueSuccess(result.code);
 }catch(e){if(valid()){const msg=(issue?"發行未完成：":"轉換失敗：")+e.message;$("editorStatus").textContent=msg;if(issue)edIssueState("error",msg);}}finally{if(ticket===edTicket)edSetBusy(false);}
}
async function edRest(method,path="",body){await refreshCredential();if(!canResearch()||!credential?.Authorization)throw Error("需要授權會員登入");const res=await fetch(BASE+"/rest/v1/personal_decks"+path,{method,headers:{apikey:PUB,...credential,"Content-Type":"application/json",Prefer:"return=representation"},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error("個人牌組 HTTP "+res.status);const t=await res.text();return t?JSON.parse(t):[];}
function edOpenSavedDeck(d,cards){
 if(edBusy||!edConfirmReplace())return;
 try{edBegin({...d,cards:edMerge(cards)});}catch(e){$("myDeckStatus").textContent=e.message;}
}
function edSavedDeckCover(d,cards){
 const art=elem("button",undefined,"my-deck-art");art.type="button";
 art.title="編輯牌組："+d.name;art.setAttribute("aria-label",art.title);
 const main=cards.find(c=>c.category==="pke")||cards[0];if(main)art.append(edImg(main));else art.textContent="編輯牌組";
 art.onclick=()=>edOpenSavedDeck(d,cards);return art;
}
async function edList(){const ticket=++edListTicket,epoch=sessionEpoch;if(!edBusy)$("myDeckStatus").textContent="正在讀取個人牌組…";try{const rows=await edRest("GET","?select=id,name,source_code,source_market,cards,source_cards,updated_at&order=updated_at.desc&limit=100");if(ticket!==edListTicket||epoch!==sessionEpoch)return;const root=$("myDeckList");root.replaceChildren();for(const d of rows){const box=elem("article",undefined,"my-deck-tile");const cards=Array.isArray(d.cards)?d.cards:[],art=edSavedDeckCover(d,cards);box.append(art,elem("strong",d.name),elem("small",cards.reduce((n,c)=>n+Number(c.count||0),0)+" 張","muted"));const row=elem("div",undefined,"row");row.append(btn("開啟",()=>edOpenSavedDeck(d,cards)),btn("刪除",async()=>{if(edBusy||!confirm("刪除「"+d.name+"」？"))return;try{await edRest("DELETE","?id=eq."+d.id+"&updated_at=eq."+encodeURIComponent(d.updated_at));if(ed?.id===d.id)edClosePanel(true);await edList();}catch(e){$("myDeckStatus").textContent=e.message;}}));box.append(row);root.append(box);}if(!rows.length)root.append(elem("p","尚未儲存個人牌組。","muted"));if(!$("myDeckStatus").textContent.startsWith("正在讀取日本"))$("myDeckStatus").textContent="已儲存 "+rows.length+" 副牌組";}catch(e){if(ticket===edListTicket)$("myDeckStatus").textContent="讀取失敗："+e.message;}}
async function edSave(){if(!ed||edBusy)return;const name=$("editorName").value.trim();if(!name){$("editorStatus").textContent="請輸入牌組名稱";return;}const target=ed,ticket=++edTicket,epoch=sessionEpoch;edSetBusy(true);try{const payload={name,source_code:ed.source_code||null,source_market:["TW","EN"].includes(ed.source_market)?ed.source_market:"JP",source_cards:ed.source_cards?.map(edCard)||null,cards:ed.cards.map(edCard),updated_at:new Date().toISOString()};const rows=await edRest(ed.id?"PATCH":"POST",ed.id?"?id=eq."+ed.id+"&updated_at=eq."+encodeURIComponent(ed.updated_at):"",payload);if(ticket!==edTicket||epoch!==sessionEpoch||ed!==target)return;if(rows.length!==1)throw Error("牌組已在其他裝置變更，請重新讀取或另存");ed={...rows[0],cards:edMerge(rows[0].cards)};edDirty=false;$("editorStatus").textContent="已儲存，可在其他裝置登入繼續編輯。";await edList();}catch(e){if(ticket===edTicket)$("editorStatus").textContent="儲存失敗："+e.message;}finally{if(ticket===edTicket)edSetBusy(false);}}
async function edRestore(){if(!ed||(!ed.source_code&&!ed.source_cards)||edBusy||!confirm("還原成原始牌組？目前卡牌修改將被取代。"))return;if(ed.source_cards){ed.cards=edMerge(ed.source_cards);edChanged();$("editorStatus").textContent="已還原原始印刷版本。";return;}const t=ed,ticket=++edTicket,epoch=sessionEpoch,valid=()=>ticket===edTicket&&epoch===sessionEpoch&&ed===t;edSetBusy(true);try{let cards;const market=t.source_market==="TW"?"TW":"JP";if(market==="JP"){try{cards=edFromSource(await researchCall("deck_detail",{deck_code:t.source_code}));}catch{if(!valid())return;}}if(!cards)cards=await edReadOfficial(market,t.source_code,valid,v=>$("editorStatus").textContent=v);if(!valid()||!cards)return;ed.cards=cards;edChanged();$("editorStatus").textContent="已還原原始牌組。";}catch(e){if(ticket===edTicket)$("editorStatus").textContent=e.message;}finally{if(ticket===edTicket)edSetBusy(false);}}
function edSearchHint(c){return String(c?.hint||c?.zh||c?.name||"").replace(/\s*[（(]ACE\s*SPEC[）)]\s*/gi,"").slice(0,120);}
const edSearchCache=new Map(),edSearchPending=new Map();let edSearchGeneration=0,edSearchTimer=0;
function edClearSearchCache(){edSearchGeneration++;edSearchCache.clear();edSearchPending.clear();clearTimeout(edSearchTimer);edSearchTimer=0;}
function edSearchResult(payload){const key=JSON.stringify([sessionEpoch,edSearchGeneration,payload]),now=Date.now(),cached=edSearchCache.get(key);if(cached&&now-cached.at<120000){edSearchCache.delete(key);edSearchCache.set(key,cached);return Promise.resolve(cached.data);}if(edSearchPending.has(key))return edSearchPending.get(key);const epoch=sessionEpoch,generation=edSearchGeneration;const task=researchCall("search",payload).then(data=>{if(!Array.isArray(data.rows)||!Number.isFinite(Number(data.total)))throw Error("卡牌搜尋資料異常");if(epoch===sessionEpoch&&generation===edSearchGeneration&&data.cache_stale!==true){edSearchCache.set(key,{at:Date.now(),data});while(edSearchCache.size>50)edSearchCache.delete(edSearchCache.keys().next().value);}return data;}).finally(()=>{if(edSearchPending.get(key)===task)edSearchPending.delete(key);});edSearchPending.set(key,task);return task;}
async function edRefreshPickerSeries(){
 const ticket=++edSeriesTicket,epoch=sessionEpoch,market=$("editorPickerMarket").value,select=$("editorPickerSeries");
 if(researchSeriesRows.length){renderResearchSeries(select,market);select.disabled=false;return;}
 select.disabled=true;select.replaceChildren(researchOption("","系列載入中…"));
 try{await loadResearchSeries();if(ticket!==edSeriesTicket||epoch!==sessionEpoch||!$("editorPicker").open||$("editorPickerMarket").value!==market)return;renderResearchSeries(select,market);}
 catch(e){if(ticket===edSeriesTicket&&epoch===sessionEpoch&&$("editorPicker").open)select.replaceChildren(researchOption("","系列載入失敗，請重新開啟"));}
 finally{if(ticket===edSeriesTicket&&epoch===sessionEpoch)select.disabled=false;}
}
function edOpenPicker(i=-1){if(!ed||edBusy)return;clearTimeout(edSearchTimer);edSearchTimer=0;edReplace=i;edPickOffset=0;edPickTotal=0;const c=ed.cards[i];$("editorPickerTitle").textContent=i<0?"加入卡牌":"替換 "+edName(c)+" ×"+c.count;$("editorPickerMarket").value="TW";$("editorPickerCategory").value="";$("editorPickerQuery").value=i<0?"":edSearchHint(c);$("editorPickerRows").replaceChildren();$("editorPickerStatus").textContent="可直接選擇系列或類別瀏覽卡圖，不必輸入卡名。";$("editorPickerPage").textContent="";$("editorPickerPrev").disabled=$("editorPickerNext").disabled=true;$("editorPicker").showModal();$("editorPicker").scrollTop=0;edRefreshPickerSeries();if(typeof editorEffectSuggestions==="function")editorEffectSuggestions(i>=0&&c.market!=="EN"?c:null);if(i>=0)edSearch();}
function edFromSearch(x,count,prior){const cat=edCategories.includes(x.category)?x.category:edBasicName(x.name)?"ene":"unknown";return edCard({market:x.market,card_id:String(x.card_id),name:x.name,zh:x.market==="JP"?x.other_name||"":"",category:cat,image_url:x.image_url,set_code:x.set_code,collector_number:x.collector_number,count,match_method:x.match_method,standard_seen_at:x.standard_seen_at,ace:!!prior?.ace&&["effect","exact","same_language"].includes(x.match_method)||/ACE\s*SPEC/i.test([x.name,x.other_name].join(" "))});}
function edChoose(x){if(!ed||edBusy)return;try{const next=[...ed.cards],old=edReplace>=0?next[edReplace]:null;if(!old&&edTotal()>=120)throw Error("草稿最多120張");const c=edFromSearch(x,old?.count||1,old);if(!edCopyLimitOK(ed.cards,c,c.count,old?edReplace:-1))throw Error(edCopyLimitMessage(c));if(old){if(!confirm("將 "+edName(old)+" ×"+old.count+" 更換為 "+edName(c)+"？請確認卡牌效果。"))return;next.splice(edReplace,1,c);}else next.push(c);ed.cards=edMerge(next);edChanged();if(old)$("editorPicker").close();else $("editorPickerStatus").textContent="已加入 "+edName(c)+"；可繼續搜尋。";}catch(e){$("editorPickerStatus").textContent=e.message;}}
async function edSearch(){clearTimeout(edSearchTimer);edSearchTimer=0;if(!ed||!$("editorPicker").open)return;const ticket=++edPickTicket,epoch=sessionEpoch,q=$("editorPickerQuery").value.trim(),series=$("editorPickerSeries").value,category=$("editorPickerCategory").value;
 if(!q&&!series&&!category){edPickTotal=0;$("editorPickerRows").replaceChildren();$("editorPickerPage").textContent="";$("editorPickerPrev").disabled=$("editorPickerNext").disabled=true;$("editorPickerStatus").textContent="請選擇系列、類別或輸入卡名。";return;}
 const market=$("editorPickerMarket").value,offset=edPickOffset;$("editorPickerStatus").textContent="搜尋中…";$("editorPickerPrev").disabled=$("editorPickerNext").disabled=true;$("editorPickerRows").replaceChildren();try{const valid=()=>ticket===edPickTicket&&epoch===sessionEpoch&&$("editorPicker").open;
 const v=await researchSearchRetry(()=>edSearchResult({market,query:q,series,category,family:null,offset}),valid,()=>$("editorPickerStatus").textContent="卡牌搜尋逾時，正在重新查詢一次…");if(!valid())return;edPickTotal=Number(v.total);const fragment=document.createDocumentFragment();for(const c of v.rows){const b=elem("button",undefined,"editor-card editor-search-card");b.type="button";b.append(edImg({...c,zh:c.other_name}),elem("strong",c.name),elem("small",[c.set_code,c.collector_number].filter(Boolean).join(" "),"muted"),elem("span",edReplace>=0?"選擇此版本":"＋ 加入"));b.onclick=()=>edChoose(c);fragment.append(b);}$("editorPickerRows").append(fragment);$("editorPickerStatus").textContent="找到 "+edPickTotal+" 張卡牌；請確認卡圖及效果。"+researchSearchFreshness(v);$("editorPickerPage").textContent="第 "+(Math.floor(offset/48)+1)+" / "+Math.max(1,Math.ceil(edPickTotal/48))+" 頁";$("editorPickerPrev").disabled=offset===0;$("editorPickerNext").disabled=offset+48>=edPickTotal;}catch(e){if(ticket===edPickTicket&&epoch===sessionEpoch&&$("editorPicker").open)$("editorPickerStatus").textContent=researchSearchError(e);}}
async function edCopy(){if(!ed||!ed.cards.length)return;const text=ed.cards.map(x=>x.count+" "+edName(x)+" "+[x.set_code,x.collector_number].filter(Boolean).join(" ")+(x.market==="JP"?" [日本版本]":x.market==="EN"?" [英文版本]":"")).join("\n");try{await navigator.clipboard.writeText(text);$("editorStatus").textContent="已複製卡表";}catch{window.prompt("請複製以下卡表",text);}}
// Shared logical coordinates for the on-screen preview and the exported PNG.
function edPreviewLayout(n){
 const cols=9,cardW=128,cardH=179,gap=8,pitchY=190,pad=24,badge=48,badgeCenterY=159;
 return {cols,cardW,cardH,gap,pitchY,pad,badge,badgeCenterY,width:2*pad+cols*cardW+(cols-1)*gap,height:2*pad+Math.max(1,Math.ceil(n/cols))*pitchY};
}
function edPreviewPosition(layout,i){return {x:layout.pad+(i%layout.cols)*(layout.cardW+layout.gap),y:layout.pad+Math.floor(i/layout.cols)*layout.pitchY};}
function edPreviewFitWidth(layout,panelHeight,headHeight,toolbarHeight){
 const available=panelHeight-Math.max(60,headHeight)-toolbarHeight-28;
 return Math.min(1020,Math.max(1,Math.floor(Math.max(0,available)*layout.width/layout.height)));
}
function edFitPreview(){
 const root=$("editorDeckPreview"),panel=$("editorPanel");
 if(!ed?.cards.length||root.hidden||!panel.open||!panel.clientHeight)return;
 if(window.matchMedia("(max-width:700px)").matches){root.style.removeProperty("max-width");return;}
 const layout=edPreviewLayout(ed.cards.length),head=panel.querySelector(".editor-window-head"),toolbar=panel.querySelector(".editor-sticky");
 const width=edPreviewFitWidth(layout,panel.clientHeight,head?.offsetHeight||60,toolbar?.offsetHeight||0);
 root.style.maxWidth=width+"px";
}
let edPreviewFitFrame=0;
function edQueueFitPreview(){cancelAnimationFrame(edPreviewFitFrame);edPreviewFitFrame=requestAnimationFrame(edFitPreview);}
function edClearPreview(){const root=$("editorDeckPreview");root.replaceChildren();delete root.dataset.renderKey;root.style.removeProperty("aspect-ratio");root.style.removeProperty("max-width");$("editorDeckPreviewEmpty").hidden=false;root.hidden=true;}
function edRenderPreview(cards){
 const root=$("editorDeckPreview"),empty=$("editorDeckPreviewEmpty");
 if(!cards.length){edClearPreview();return;}
 const key=JSON.stringify(cards.map(c=>[c.market,c.card_id,c.image_url,edName(c),c.count]));
 if(root.dataset.renderKey===key){edQueueFitPreview();return;}
 const layout=edPreviewLayout(cards.length);root.replaceChildren();root.dataset.renderKey=key;
 root.style.aspectRatio=layout.width+"/"+layout.height;root.hidden=false;empty.hidden=true;
 cards.forEach((c,i)=>{
  const {x,y}=edPreviewPosition(layout,i),tile=elem("div",undefined,"ed-preview-tile"),art=elem("div",undefined,"ed-preview-art");
  tile.style.left=(100*x/layout.width)+"%";tile.style.top=(100*y/layout.height)+"%";tile.style.width=(100*layout.cardW/layout.width)+"%";tile.style.height=(100*layout.cardH/layout.height)+"%";
  const name=edName(c),fallback=elem("span",name+"｜卡圖暫無","ed-preview-missing");
  tile.title=name+"｜"+c.count+" 張";tile.setAttribute("aria-label",tile.title);
  if(safeCardImage(c.image_url)){
   const img=edImg(c);img.onerror=()=>art.replaceChildren(fallback);art.append(img);
  }else art.append(fallback);
  const count=elem("span",String(c.count),"ed-preview-count");
  count.style.width=(100*layout.badge/layout.cardW)+"%";count.style.top=(100*layout.badgeCenterY/layout.cardH)+"%";
  tile.append(art,count);root.append(tile);
 });
 edQueueFitPreview();
}
function edPaintPreview(ctx,cards,images,layout){
 ctx.fillStyle="#ffffff";ctx.fillRect(0,0,layout.width,layout.height);
 cards.forEach((c,i)=>{
  const {x,y}=edPreviewPosition(layout,i),img=images.get(c.image_url);
  if(img)tierExportArt(ctx,img,x,y,layout.cardW,layout.cardH);
  else{
   ctx.fillStyle="#f1f3f5";ctx.fillRect(x,y,layout.cardW,layout.cardH);
   tierExportFitText(ctx,edName(c),x+layout.cardW/2,y+65,layout.cardW-10,14,9,600,"#374151","center");
   tierExportFitText(ctx,"卡圖暫無",x+layout.cardW/2,y+88,layout.cardW-10,13,10,500,"#64748b","center");
  }
  const cx=x+layout.cardW/2,cy=y+layout.badgeCenterY;
  ctx.beginPath();ctx.arc(cx,cy,layout.badge/2,0,Math.PI*2);
  ctx.fillStyle="#fff";ctx.fill();ctx.strokeStyle="#333";ctx.lineWidth=.8;ctx.stroke();
  tierExportFitText(ctx,String(c.count),cx,cy,layout.badge-8,24,16,400,"#111","center");
 });
}
async function edPng(){
 if(!ed?.cards.length||edBusy)return;
 const cards=ed.cards.map(c=>({...c})),name=$("editorName").value.trim()||"我的牌組",ticket=++edTicket,epoch=sessionEpoch,images=new Map();
 const valid=()=>ticket===edTicket&&epoch===sessionEpoch;
 edSetBusy(true);
 try{
  let next=0;const urls=[...new Set(cards.map(c=>c.image_url).filter(safeCardImage))];
  $("editorStatus").textContent="正在準備牌組圖片…";
  await Promise.all(Array.from({length:Math.min(4,urls.length)},async()=>{while(valid()&&next<urls.length){const u=urls[next++];images.set(u,await tierExportFetch(u,valid));}}));
  if(!valid())return;
  const layout=edPreviewLayout(cards.length),scale=Math.min(2,4300/layout.height),canvas=document.createElement("canvas");
  canvas.width=Math.ceil(layout.width*scale);canvas.height=Math.floor(layout.height*scale);
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("牌組圖片無法產生");
  ctx.scale(canvas.width/layout.width,canvas.height/layout.height);edPaintPreview(ctx,cards,images,layout);
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG 產生失敗")),"image/png"));
  if(!valid())return;
  const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download=name.replace(/[\\/:*?"<>|]/g,"_")+".png";
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  const missing=cards.filter(c=>!images.get(c.image_url)).length;
  $("editorStatus").textContent="已產生PNG"+(missing?"；"+missing+" 種卡圖無法讀取，已保留卡名及張數。":"。");
 }catch(e){if(valid())$("editorStatus").textContent=e.message;}
 finally{for(const img of images.values())img?.close?.();if(valid())edSetBusy(false);}
}
function editorOnPage(){if(!canResearch())return;loadResearchSeries().catch(()=>{});edList();if(ed)edRender();}
function editorReset(){if(typeof edCompareReset==="function")edCompareReset();edDragStop();edClearSearchCache();edResetIssue();edTicket++;edListTicket++;edPickTicket++;edSeriesTicket++;ed=null;edDirty=false;edSetBusy(false);if($("editorPanel").open)$("editorPanel").close();$("editorCards").replaceChildren();edClearPreview();$("myDeckList").replaceChildren();$("editorName").value="";$("myDeckStatus").textContent="";if($("editorPicker").open)$("editorPicker").close();if($("editorImportDialog").open)$("editorImportDialog").close();}
$("myDeckNew").onclick=()=>{if(!edBusy&&edConfirmReplace())edBegin({id:null,name:"新牌組",source_code:null,cards:[]});};$("myDeckReload").onclick=edList;
function edClosePanel(force=false){if(!force&&(edBusy||!edConfirmReplace()))return;edResetIssue();edDragStop();clearTimeout(edSearchTimer);edSearchTimer=0;ed=null;edDirty=false;edClearPreview();edPickTicket++;edSeriesTicket++;if($("editorPicker").open)$("editorPicker").close();if($("editorImportDialog").open)$("editorImportDialog").close();if($("editorPanel").open)$("editorPanel").close();}
$("editorClose").onclick=()=>edClosePanel();
$("editorPanel").addEventListener("cancel",e=>{e.preventDefault();edClosePanel();});
$("editorName").oninput=()=>{if(ed){ed.name=$("editorName").value;edDirty=true;$("editorDirty").textContent="尚未儲存";}};
$("myDeckImport").onclick=$("editorImport").onclick=()=>edOpenImport("JP");$("myDeckImportLive").onclick=$("editorImportLive").onclick=()=>edOpenImport("EN");$("editorImportMarket").onchange=$("editorImportAutoTw").onchange=edImportMode;$("editorImportGo").onclick=edImportCode;$("editorImportClose").onclick=()=>$("editorImportDialog").close();$("editorImportCode").onkeydown=e=>{if(e.key==="Enter"&&$("editorImportMarket").value!=="EN"){e.preventDefault();edImportCode();}};$("editorImportDialog").addEventListener("cancel",e=>{if(edBusy)e.preventDefault();});
$("editorAdd").onclick=()=>edOpenPicker();$("editorConvert").onclick=()=>edConvert(false);$("editorIssue").onclick=()=>edConvert(true);$("editorSave").onclick=edSave;$("editorRestore").onclick=edRestore;$("editorCopy").onclick=()=>edCopy();$("editorCopyLive").onclick=()=>liveEditorExport();$("editorPng").onclick=edPng;
$("editorPickerGo").onclick=()=>{edPickOffset=0;edSearch();};$("editorPickerMarket").onchange=()=>{edPickOffset=0;edRefreshPickerSeries();edSearch();};$("editorPickerSeries").onchange=$("editorPickerCategory").onchange=()=>{edPickOffset=0;edSearch();};$("editorPickerQuery").addEventListener("input",e=>{edPickTicket++;clearTimeout(edSearchTimer);edPickOffset=0;edPickTotal=0;$("editorPickerRows").replaceChildren();$("editorPickerPrev").disabled=$("editorPickerNext").disabled=true;$("editorPickerPage").textContent="";if(!e.isComposing)edSearchTimer=setTimeout(edSearch,300);});$("editorPickerQuery").addEventListener("compositionend",()=>{clearTimeout(edSearchTimer);edSearchTimer=setTimeout(edSearch,300);});$("editorPickerQuery").onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();edPickOffset=0;edSearch();}};$("editorPickerClose").onclick=()=>$("editorPicker").close();$("editorPicker").addEventListener("close",()=>{clearTimeout(edSearchTimer);edSearchTimer=0;edPickTicket++;edSeriesTicket++;if(typeof clearEditorEffects==="function")clearEditorEffects();});$("editorPickerPrev").onclick=()=>{edPickOffset=Math.max(0,edPickOffset-48);edSearch();};$("editorPickerNext").onclick=()=>{if(edPickOffset+48<edPickTotal){edPickOffset+=48;edSearch();}};
$("editorModalEdit").onclick=()=>{if(activeDeck?.r)void editorImport(activeDeck.r.deck_code,activeDeck.r.leaf_label||"",activeDeck.r);};
window.addEventListener("beforeunload",e=>{if(edDirty){e.preventDefault();e.returnValue="";}});

// Refit when responsive columns change or the previously hidden editor becomes visible.
if(typeof ResizeObserver==="function"){let edLastFitWidth=-1;const edFitObserver=new ResizeObserver(entries=>{const w=entries[0]?.contentRect.width;if(w!==edLastFitWidth){edLastFitWidth=w;edQueueFitNames();}});edFitObserver.observe($("editorCards"));}window.addEventListener("resize",edQueueFitNames);

// Refit the read-only composite on viewport or sticky toolbar size changes.
if(typeof ResizeObserver==="function"){const observer=new ResizeObserver(edQueueFitPreview);const panel=$("editorPanel");observer.observe(panel);for(const selector of [".editor-window-head",".editor-sticky"]){const node=panel.querySelector(selector);if(node)observer.observe(node);}}
window.addEventListener("resize",edQueueFitPreview);
