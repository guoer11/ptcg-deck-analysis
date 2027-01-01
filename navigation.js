"use strict";
// Session-only history. Private data stays in memory; history.state contains opaque IDs only.
let navToken="",navId=0,navCurrent=null,navRestoring=false,navDepth=0,navPending=false,navSerial=0;
const navEntries=new Map(),navSeen=new Set();
let navDialogs=[];
const navBaseShow=showPage,navBaseEvent=openEventDetail,navBaseTier=tierOpenDetail,navBaseCross=crossFromTier,navBaseBrowser=browserSwitch;
const navBaseAnalysis=analysisSelectTab,navBaseResearchMode=researchSetMode;
const navInputs=ids=>Object.fromEntries(ids.map(id=>[id,$(id).value]));
function navInputsRestore(values){for(const [id,value] of Object.entries(values||{})){const el=$(id);if(el&&el.tagName==="SELECT"&&value&&!Array.from(el.options).some(o=>o.value===value)){if(["filterEnv","crossEnv","tierEnv","scanEnv","trendEnv"].includes(id)){el.value="";continue;}el.append(new Option(value,value));}if(el){el.value=value;if(["filterEnv","crossEnv","tierEnv","trendEnv"].includes(id)&&typeof researchApplyEnvTone==="function")researchApplyEnvTone(el);}}}
const navNodes=id=>Array.from($(id).childNodes);
const navOptions=id=>Array.from($(id).options,o=>[o.value,o.textContent]);
function navRestoreOptions(id,options){$(id).replaceChildren(...options.map(([value,label])=>new Option(label,value)));}
const navTexts=ids=>Object.fromEntries(ids.map(id=>[id,$(id).textContent]));
function navTextsRestore(values){for(const [id,value] of Object.entries(values||{}))$(id).textContent=value;}
const navBrowserInputs=["filter","filterEnv","filterType","filterDivision","filterRank"];
const navTierInputs=["tierEnv","tierDays","tierDivision","tierTop","tierStart","tierEnd"];
const navCrossInputs=["crossEnv","crossDays","crossStart","crossEnd","crossDivision","crossType","crossDeck","crossPrint","crossQuery","crossCategory"];
const navTierTexts=["tierEvents","tierDecks","tierPoints","tierDP","tierStatus","tierDetailTitle","tierDetailStatus","tierPage"];
const navCrossTexts=["crossEvents","crossDecks","crossAverage","crossNote"];
const navCardInputs=["researchMarket","researchSeries","researchQuery","researchCategory"];
function navCapture(){
 const s={page:activePage,scroll:window.scrollY,international:typeof intNavCapture==="function"?intNavCapture():null,dialogs:navDialogs.filter(x=>$(x.id).open).map(x=>({...x,scroll:$(x.id).scrollTop}))};
 if(typeof prCapture==="function")s.player=prCapture();
 if(s.page==="twDetail"&&typeof twReportDetailTarget==="function")s.twEvent=twReportDetailTarget();
 if(s.page==="jp")s.browser={mode:browserMode,group:browserGroup,sub:browserSubgroup,offset:browserOffset,data:browserData,key:browserKey,inputs:navInputs(navBrowserInputs)};
 if(s.page==="eventDetail")s.event={target:eventDetailTarget,current:current&&Number(current.event.event_id)===Number(eventDetailTarget?.event_id)?current:null,search:$("deckSearch").value,byId:new Map(catalogById),byName:new Map(catalogByName),manual:new Map(manualNames)};
 if(s.page==="analysis"&&canResearch()){
  s.analysis={tab:analysisTab,group:tierGroup,leaf:tierLeaf,rank:tierRank,leafOptions:navOptions("tierLeaf"),leafHidden:$("tierLeaf").hidden,mode:tierMode,offset:tierOffset,count:tierCount,data:tierData,filter:tierFilterSnapshot,inputs:navInputs(navTierInputs),texts:navTexts(navTierTexts),detail:navNodes("tierDetailRows"),detailReady:!!$("tierDetailRows").childNodes.length,prev:$("tierPrev").disabled,next:$("tierNext").disabled};
  if(analysisTab==="trend"&&typeof trendCapture==="function")s.analysis.trend=trendCapture();
  if(analysisTab==="cross")s.analysis.cross={data:crossData,filter:crossFilterSnapshot,view:crossView,inputs:navInputs(navCrossInputs),options:navOptions("crossDeck"),rows:navNodes("crossRows"),texts:navTexts(navCrossTexts),cardTrend:typeof ctCapture==="function"?ctCapture():null};
 }
 if(s.page==="cards")s.cards={inputs:navInputs(navCardInputs),mode:researchMode,family:researchFamily,offset:researchOffset,total:researchTotal,rows:navNodes("researchGrid"),products:navNodes("researchProducts"),texts:navTexts(["researchStatus","researchPageText"]),series:navOptions("researchSeries"),prev:$("researchPrev").disabled,next:$("researchNext").disabled,raw:$("researchQuery").dataset.rawName};
 return s;
}
function navRouteKey(s){return JSON.stringify([s.page,s.twEvent,s.event?.target?.event_id,s.browser?.mode,s.browser?.group,s.analysis?.tab,s.analysis?.tab==="tier"?s.analysis.group:"",s.cards?.mode,s.international?.event,s.international?.division,s.international?.mode,s.international?.deckKey,s.player?.key]);}
function navKey(s){return JSON.stringify([navRouteKey(s),s.dialogs.map(x=>x.id)]);}
function navHistoryState(entry){return {ptcgNav:navToken,id:entry.id,depth:entry.depth};}
let navDockTarget=null,navReturnFrame=0;
function navPageReturns(){
 return Array.from(document.querySelectorAll("button.page-return")).filter(b=>!b.closest("[hidden]")&&b.getClientRects().length>0);
}
function navReturnTop(){
 const header=document.querySelector("header.topbar");
 let top=Math.max(0,header?.getBoundingClientRect().bottom||0);
 // Do not cover the existing sticky analysis tab bar.
 const tabs=$("analysisTabs");
 if(tabs&&!tabs.closest("[hidden]")&&tabs.getClientRects().length){
  const r=tabs.getBoundingClientRect();
  if(r.top<=top+8&&r.bottom>top)top=r.bottom;
 }
 return top;
}
function navReturnVisible(button,top,height){
 const r=button.getBoundingClientRect();
 return r.top>=top-1&&r.bottom<=height+1&&r.right>0&&r.left<window.innerWidth;
}
function navSyncBack(){
 const entry=navEntries.get(navCurrent),dock=$("siteReturnDock"),fallback=$("siteBack");
 const blocked=!role||$("app").hidden||navDialogs.some(x=>$(x.id).open);
 const returns=blocked?[]:navPageReturns(),top=navReturnTop();
 const target=returns.find(b=>!b.disabled)||returns[0]||null;
 const inView=returns.some(b=>!b.disabled&&navReturnVisible(b,top,window.innerHeight))||(!returns.some(b=>!b.disabled)&&returns.some(b=>navReturnVisible(b,top,window.innerHeight)));
 fallback.hidden=blocked||!entry||!navEntries.has(entry.parent)||returns.length>0;
 navDockTarget=!blocked&&target&&!inView?target:null;
 if(navDockTarget){
  const label=navDockTarget.textContent.trim().replace(/^←\s*/,"");
  const content=document.querySelector(".page-content"),rect=content?.getBoundingClientRect();
  const inset=content?parseFloat(getComputedStyle(content).paddingLeft)||0:0;
  dock.style.top=(Math.max(0,Math.min(top,window.innerHeight-60))+8)+"px";
  dock.style.left=Math.max(8,Math.min(window.innerWidth-100,(rect?.left||0)+inset))+"px";
  $("siteReturnDockLabel").textContent=label||"返回";
  dock.disabled=navDockTarget.disabled;
 }
 dock.hidden=!navDockTarget;
}
function navScheduleReturn(){
 if(navReturnFrame)return;
 navReturnFrame=requestAnimationFrame(()=>{navReturnFrame=0;navSyncBack();});
}
$("siteReturnDock").onclick=()=>{const target=navDockTarget;if(target&&!target.disabled&&navPageReturns().includes(target))target.click();};
window.addEventListener("scroll",navScheduleReturn,{passive:true});
window.addEventListener("resize",navScheduleReturn,{passive:true});
// Existing panels can reveal/hide their return controls after async rendering.
const navReturnObserver=new MutationObserver(records=>{
 if(records.some(({target})=>target instanceof Element&&target.id!=="siteBack"&&target.id!=="siteReturnDock"&&(target.matches("button.page-return")||target.querySelector("button.page-return"))))navScheduleReturn();
});
navReturnObserver.observe(document.body,{subtree:true,attributes:true,attributeFilter:["hidden","disabled"]});
function navRoot(){
 navToken=String(Date.now())+"-"+Math.random().toString(36).slice(2);navId=0;navEntries.clear();navSeen.clear();
 const s=navCapture(),entry={id:++navId,depth:0,parent:null,s};navCurrent=entry.id;navEntries.set(entry.id,entry);navSeen.add(s.page);
 history.replaceState(navHistoryState(entry),"");if("scrollRestoration" in history)history.scrollRestoration="manual";navSyncBack();
}
function navReset(){
 navSerial++;navCurrent=null;navToken="";navEntries.clear();navSeen.clear();navDialogs=[];navPending=false;navRestoring=false;
 if($("cardPreview").open)$("cardPreview").close();
 $("siteBack").hidden=true;$("siteReturnDock").hidden=true;navDockTarget=null;if(history.state?.ptcgNav)history.replaceState(null,"");
}
function navTransition(fn){
 if(navRestoring||navDepth||!role)return fn();
 if(!navCurrent){navDepth++;try{return fn();}finally{navDepth--;navRoot();}}
 const entry=navEntries.get(navCurrent);if(!entry)return fn();const before=navCapture();entry.s=before;
 navDepth++;let result;try{result=fn();}finally{
  navDepth--;const after=navCapture();navSeen.add(after.page);
  if(navKey(before)!==navKey(after)){
   const next={id:++navId,depth:entry.depth+1,parent:entry.id,s:after};
   history.pushState(navHistoryState(next),"");navEntries.set(next.id,next);navCurrent=next.id;
   // Limit retained private DOM/data snapshots; old browser entries fall back to the home view.
   while(navEntries.size>100)navEntries.delete(navEntries.keys().next().value);
  }else entry.s=after;
  navSyncBack();
 }
 return result;
}
function navBackTo(predicate,fallback){
 if(navPending)return;const here=navEntries.get(navCurrent);let p=here&&navEntries.get(here.parent);
 while(p){if(predicate(p.s)){navPending=true;history.go(p.depth-here.depth);return;}p=navEntries.get(p.parent);}
 fallback();
}
function navBack(){const here=navEntries.get(navCurrent);if(navPending||!here||!navEntries.has(here.parent))return;navPending=true;history.back();}
$("siteBack").onclick=navBack;
function navDialog(id,open){
 const d=$(id);if(d.open)return open();
 return navTransition(()=>{const result=open();if(d.open){navDialogs=navDialogs.filter(x=>x.id!==id&&$(x.id).open);navDialogs.push({id,open});}return result;});
}
function navDialogClosed(id){
 const d=$(id);if(d.open)return;
 navDialogs=navDialogs.filter(x=>x.id!==id&&$(x.id).open);
 if(navRestoring||navDepth||navPending||!role){navSyncBack();return;}
 const here=navEntries.get(navCurrent),last=here?.s.dialogs.at(-1);
 if(last?.id===id){const parent=navEntries.get(here.parent),now=navCapture();
  if(parent&&navKey(parent.s)===navKey(now)){navBack();return;}
  here.s=now;
 }
 navSyncBack();
}
for(const id of ["modal","researchModal","crossUsageDialog","cardPreview","intDeckZoom"])$(id).addEventListener("close",()=>navDialogClosed(id));
// Existing functions are still the source of authorization, requests and rendering.
showPage=function(page,options){return navTransition(()=>navBaseShow(page,options));};
openEventDetail=function(e,markVisit=false){return navTransition(()=>navBaseEvent(e,markVisit));};
tierOpenDetail=function(g){return navTransition(()=>{const result=navBaseTier(g);window.scrollTo({top:0,behavior:"auto"});return result;});};
crossFromTier=function(key,filter){return navTransition(()=>navBaseCross(key,filter));};
browserSwitch=function(mode){return navTransition(()=>navBaseBrowser(mode));};
researchSetMode=function(mode){return navTransition(()=>navBaseResearchMode(mode));};
const navOpenDeck=openDeck,navOpenBrowserDeck=openBrowserDeck,navOpenResearchCard=openResearchCard,navOpenUsage=crossUsageOpen;
openDeck=function(...args){return navDialog("modal",()=>navOpenDeck(...args));};
openBrowserDeck=function(...args){return navDialog("modal",()=>navOpenBrowserDeck(...args));};
openResearchCard=function(...args){return navDialog("researchModal",()=>navOpenResearchCard(...args));};
crossUsageOpen=function(...args){return navDialog("crossUsageDialog",()=>navOpenUsage(...args));};
async function navRestorePage(s){
 const visited=navSeen.has(s.page);
 if(s.page==="twDetail"&&typeof twReportSetDetailTarget==="function")twReportSetDetailTarget(s.twEvent);
 if(s.page==="eventDetail"&&s.event?.target){
  const e=s.event;
  if(e.current){eventLoadTicket++;eventMappingTicket++;eventDetailTarget=e.target;current=e.current;catalogById=new Map(e.byId);catalogByName=new Map(e.byName);manualNames=new Map(e.manual);$("deckSearch").value=e.search;navBaseShow(s.page,{restore:true});renderDetail();renderAnalysisEvents();if(typeof visitDetail==="function")visitDetail("JP",e.target.event_id);$("eventDetailStatus").textContent="已載入 "+current.results.length+" 筆排名｜"+current.decks.length+" 副完整牌組";$("eventDetailRetry").hidden=true;$("eventMappingStatus").textContent="";if(current.deckLabelState==="loading")loadEventDeckLabels(current).catch(()=>{});}
  else{await navBaseEvent(e.target);$("deckSearch").value=e.search;renderDecks();}
  return;
 }
 navBaseShow(s.page,{restore:visited||!!s.player});if(s.page==="tw"&&typeof twReportWaitList==="function")await twReportWaitList();if(s.player&&typeof prRestore==="function")await prRestore(s.player);if(s.international&&typeof intNavRestore==="function")await intNavRestore(s.international);
 if(s.page==="jp"&&s.browser){const b=s.browser;browserTicket++;browserPending=false;browserMode=b.mode;browserGroup=b.group;browserSubgroup=b.sub;browserOffset=b.offset;browserData=b.data;browserKey=b.key;navInputsRestore(b.inputs);await renderEventBrowser();}
 if(s.page==="analysis"&&s.analysis&&canResearch()){
  const a=s.analysis;tierTicket++;tierDetailTicket++;tierData=a.data;tierFilterSnapshot=a.filter;tierMode=a.mode;tierGroup=a.group;tierLeaf=a.leaf||"";tierRank=a.rank||"";$("tierRank").value=tierRank;navRestoreOptions("tierLeaf",a.leafOptions||[["","全部構築"]]);$("tierLeaf").value=tierLeaf;$("tierLeaf").hidden=a.leafHidden??true;tierOffset=a.offset;tierCount=a.count;
  navInputsRestore(a.inputs);tierDateUI();$("tierWeightSettings").hidden=tierMode!=="weighted";$("tierWeightTotalBox").hidden=tierMode!=="weighted";for(const [id,mode] of [["tierCsp","csp"],["tierShare","share"],["tierWeighted","weighted"]]){$(id).classList.toggle("active",mode===tierMode);$(id).setAttribute("aria-pressed",String(mode===tierMode));}
  navTextsRestore(a.texts);$("tierRefresh").disabled=false;$("tierApplyDates").disabled=false;
  $("tierRows").hidden=!!a.group;$("tierDetail").hidden=!a.group;$("tierDetailRows").replaceChildren(...a.detail);$("tierPrev").disabled=a.prev;$("tierNext").disabled=a.next;
  navBaseAnalysis(a.tab,{load:false});analysisTopbarOffset();
  if(tierData)tierRender();else{$("tierRows").replaceChildren();tierExportSync();}
  if(a.tab==="tier"){if(!tierData){await tierLoad();}else if(a.group&&(!a.detailReady||tierMode==="weighted"))await tierLoadDetail();}
  else if(a.tab==="trend"){await trendRestore(a.trend);}
  else if(a.cross){const c=a.cross;researchCrossLoading++;crossData=c.data;crossFilterSnapshot=c.filter;crossView=c.view;navRestoreOptions("crossDeck",c.options);navInputsRestore(c.inputs);crossDateUI();crossSetView(c.view);navTextsRestore(c.texts);$("crossRows").replaceChildren(...c.rows);$("crossRun").disabled=false;$("crossApply").disabled=false;if(!crossData)await loadResearchCross();else if(c.view==="trend")await ctRestore(c.cardTrend);else ctClear();}
 }
 if(s.page==="cards"&&s.cards&&!researchCardsDirty){const c=s.cards;researchLoading++;researchFamily=c.family;researchOffset=c.offset;researchTotal=c.total;navRestoreOptions("researchSeries",c.series);navInputsRestore(c.inputs);if(c.raw)$("researchQuery").dataset.rawName=c.raw;else delete $("researchQuery").dataset.rawName;updateFamilyUI();researchSetMode(c.mode);$("researchGrid").replaceChildren(...c.rows);$("researchProducts").replaceChildren(...c.products);navTextsRestore(c.texts);$("researchPrev").disabled=c.prev;$("researchNext").disabled=c.next;$("researchGo").disabled=false;if(c.mode==="cards"&&!c.rows.length)await searchResearchCards();}
}
let navBounce=false;
window.addEventListener("popstate",async e=>{
 if(!role)return;const target=e.state?.ptcgNav===navToken?navEntries.get(e.state.id):null;
 if(navBounce){navBounce=false;navPending=false;navSyncBack();return;}
 const here=navEntries.get(navCurrent);
 if(!target||!here){navPending=false;if(e.state?.ptcgNav){navRestoring=true;try{navBaseShow("jp");}finally{navRestoring=false;navRoot();}}return;}
 // Editing dialogs keep their existing cancel/dirty checks. Never silently discard a draft.
 const protectedId=["editorPicker","editorImportDialog","rulePicker","tierExportDialog","trendExportDialog","tierFamilyEditDialog","tierFamilyDialog","editorPanel"].find(id=>$(id).open);
 const currentTop=here.s.dialogs.at(-1);
 if(protectedId&&!currentTop&&target.depth<here.depth){navBounce=true;history.go(here.depth-target.depth);const d=$(protectedId);if(protectedId==="editorPanel"){edClosePanel();}else if(!d.dispatchEvent(new Event("cancel",{cancelable:true}))){}else d.close();return;}
 const before=navCapture();
 // A close button may have already closed the modal before history.back(). Keep its original descriptor for Forward.
 if(navKey(before)===navKey(here.s))here.s=before;else{here.s.scroll=before.scroll;for(const x of before.dialogs){const old=here.s.dialogs.find(y=>y.id===x.id);if(old)old.scroll=x.scroll;}}
 const serial=++navSerial;navCurrent=target.id;navRestoring=true;navPending=true;
 try{
  const s=target.s;
  for(const x of [...navDialogs].reverse())if($(x.id).open&&!s.dialogs.some(y=>y.id===x.id&&y.open===x.open))$(x.id).close();
  navDialogs=navDialogs.filter(x=>$(x.id).open);
  if(navRouteKey(before)!==navRouteKey(s))await navRestorePage(s);
  if(serial!==navSerial||!role)return;
  for(const x of s.dialogs){const d=$(x.id);if(!d.open)x.open();if(d.open&&!navDialogs.some(y=>y.id===x.id))navDialogs.push(x);}
  requestAnimationFrame(()=>{if(serial!==navSerial||!role)return;window.scrollTo({top:s.scroll,behavior:"auto"});for(const x of s.dialogs)if($(x.id).open)$(x.id).scrollTop=x.scroll||0;});
 }catch(err){console.warn("站內返回恢復失敗",err);}
 finally{if(serial===navSerial){navRestoring=false;navPending=false;navSyncBack();}}
});
if(role&&!navCurrent)navRoot();

// Image-only anchors open a shared native dialog; card selection buttons retain their own actions.
let previewItems=[],previewIndex=0,previewStart=null;
const previewPlain="#intDeckZoomCards img,#ruleImagePreview img,#ruleSecondaryPreview img,.rule-picker-card:not(button) img";
function previewCandidate(el){
 const a=el.closest("a[href]");if(a&&safeCardImage(a.href))return {node:a,url:a.href,name:a.querySelector("img")?.alt||"官方卡圖"};
 const img=el.closest("img");if(img&&img.matches(previewPlain)&&!img.closest("button,a")&&safeCardImage(img.getAttribute("src")))return {node:img,url:img.src,name:img.alt||"官方卡圖"};
 return null;
}
function previewGallery(clicked){
 const root=clicked.node.closest("#intDeckZoomCards,#cardList,#crossRows,#researchModalBody,#editorCards,#myDeckList,#ruleImagePreview,#ruleSecondaryPreview,.rule-picker-grid")||clicked.node.parentElement;
 const items=[...root.querySelectorAll("a[href],"+previewPlain)].map(previewCandidate).filter(Boolean);
 const idx=items.findIndex(x=>x.node===clicked.node);
 return idx<0?{items:[clicked],index:0}:{items,index:idx};
}
function previewRender(){
 const item=previewItems[previewIndex];if(!item)return;
 const img=$("cardPreviewImage");$("cardPreviewName").textContent=item.name;$("cardPreviewCount").textContent=(previewIndex+1)+" / "+previewItems.length;
 $("cardPreviewPrev").disabled=previewIndex===0;$("cardPreviewNext").disabled=previewIndex>=previewItems.length-1;
 $("cardPreviewError").hidden=true;img.hidden=false;img.alt=item.name;img.src=item.url;
}
function previewOpen(items,index){previewItems=items;previewIndex=index;previewRender();const d=$("cardPreview");if(!d.open)d.showModal();}
function previewMove(delta){const i=previewIndex+delta;if(i>=0&&i<previewItems.length){previewIndex=i;previewRender();const x=navDialogs.find(x=>x.id==="cardPreview");if(x){const items=previewItems.slice();x.open=()=>previewOpen(items,i);const currentEntry=navEntries.get(navCurrent),stored=currentEntry?.s.dialogs.find(y=>y.id==="cardPreview");if(stored)stored.open=x.open;}}}
$("cardPreviewImage").onerror=()=>{$("cardPreviewImage").hidden=true;$("cardPreviewError").hidden=false;};
$("cardPreviewClose").onclick=()=>$("cardPreview").close();
$("cardPreviewPrev").onclick=()=>previewMove(-1);$("cardPreviewNext").onclick=()=>previewMove(1);
$("cardPreview").addEventListener("click",e=>{if(e.target===$("cardPreview"))$("cardPreview").close();});
$("cardPreview").addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();e.stopPropagation();previewMove(e.key==="ArrowLeft"?-1:1);}});
$("cardPreview").addEventListener("touchstart",e=>{previewStart=e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null;},{passive:true});
$("cardPreview").addEventListener("touchend",e=>{if(previewStart&&e.changedTouches.length===1){const dx=e.changedTouches[0].clientX-previewStart[0],dy=e.changedTouches[0].clientY-previewStart[1];if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.5)previewMove(dx<0?1:-1);}previewStart=null;},{passive:true});
$("cardPreview").addEventListener("touchcancel",()=>{previewStart=null;});
document.addEventListener("click",e=>{
 if(!role||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||!(e.target instanceof Element))return;
 const clicked=previewCandidate(e.target);if(!clicked)return;
 e.preventDefault();e.stopPropagation();const g=previewGallery(clicked);
 navDialog("cardPreview",()=>previewOpen(g.items,g.index));
},true);
