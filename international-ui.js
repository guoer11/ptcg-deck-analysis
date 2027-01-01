"use strict";
// v3.1.0 — one source workspace, three independent navigation views.
// Source archetype identifiers remain authoritative. Local rule manager is never called.
let intListMode="event",intDetailMode="all",intListPage=0,intQueuedMode="all",intListCheckedAt=0;
const INT_EVENT_PAGE_SIZE=24;
const intPages=new Set(["international","internationalDetail","internationalAnalysis"]);
const intBaseList=intList,intBaseLock=intLock,intBaseRender=intRender,intBaseReset=intReset;
function intRoute(page,restore=false){
 if(page!=="internationalDetail")intPreviewSerial++;
 if(typeof iaRoute==="function"&&iaRoute(page,restore))return;
 if(!intPages.has(page)||!canResearch())return;
 const list=page==="international",detail=page==="internationalDetail",analysis=page==="internationalAnalysis";
 $(list?"intListMount":detail?"intDetailMount":"intAnalysisMount").append($("intWorkspace"));
 $("intWorkspace").hidden=false;
 $("intPageHeading").textContent=list?"國際賽事與牌組":detail?"國際賽事詳情":"國際版環境分析";
 $("intEventBack").hidden=!detail;$("intDetailDivisionField").hidden=!detail;$("intDetailDivision").value=$("intDivision").value;if(list)$("intUnavailable").hidden=true;$("intReload").hidden=detail;$("intReload").textContent=role==="admin"?"更新賽事清單":"重新讀取賽事清單";$("intFilterBox").hidden=detail;
 $("intEventField").hidden=!analysis;$("intTypeField").hidden=!list;$("intQueryField").hidden=!list;
 $("intLoad").hidden=!analysis;$("intRefresh").hidden=list||role!=="admin";
 $("intEventList").hidden=!list;$("intTabs").hidden=!analysis;$("intDetailTabs").hidden=!detail;
 $("intResult").hidden=list||!intData;$("intCardPanel").hidden=true;
 if(list){intListCards();if(!restore&&!intBusy&&(!intEvents.length||Date.now()-intListCheckedAt>300000))intList();}
 if(detail&&intData){intShowDetail(intDetailMode,false);}
 if(analysis){$("intGroupGrid").hidden=true;intSetTab("Meta");if(intData)intMeta();if(!restore&&!intEvents.length&&!intBusy)intList();}
}
function intPageReload(page){if(typeof iaPageReload==="function"&&iaPageReload(page))return true;if(!intPages.has(page))return false;if(page==="international")intList(true);else intLoad(true);return true;}
function intTypeOptions(){
 const old=$("intType").value,types=[...new Set(intEvents.map(x=>String(x.type||"").toLowerCase()).filter(Boolean))].sort();
 $("intType").replaceChildren(new Option("全部賽事",""),...types.map(t=>new Option(INT_TYPES[t]||t,t)));
 if(types.includes(old))$("intType").value=old;
}
intList=async function(refresh=false){intListCheckedAt=Date.now();await intBaseList(refresh);if(canResearch()){intTypeOptions();intListCards();if(typeof archiveSeasonOptions==="function")archiveSeasonOptions(intEvents);}};
intLock=function(v){intBaseLock(v);for(const id of ["intEventBack","intDetailDivision","intType","intQuery","intListByEvent","intListByDeck","intDetailAll","intDetailGroups","intDetailRank","intToAnalysis"])$(id).disabled=v;for(const b of $("intEventGrid").querySelectorAll("button"))b.disabled=v;intListPager();};
function intListRows(all=false){const q=$("intQuery").value.trim().toLowerCase(),type=$("intType").value;return intEvents.filter(x=>(all||typeof visitOnly!=="function"||!visitOnly("INT")||!visitHas("INT",visitKey("INT",x.id,$("intDivision").value)))&&Number(x.season)===Number($("intSeason").value)&&(!type||String(x.type||"").toLowerCase()===type)&&(!q||[intEventLabel(x),x.city,x.country,x.date,x.type].join(" ").toLowerCase().includes(q))).sort((a,b)=>String(b.utc_start||b.date).localeCompare(String(a.utc_start||a.date)));}
function intListPager(){const max=Math.max(1,Math.ceil(intListRows().length/INT_EVENT_PAGE_SIZE));intListPage=Math.min(Math.max(0,intListPage),max-1);$("intEventPage").textContent="第 "+(intListPage+1)+"／"+max+" 頁";$("intEventPrev").disabled=intBusy||!intListPage;$("intEventNext").disabled=intBusy||intListPage>=max-1;}
function intListCards(){
 intListPager();const rows=intListRows(),root=$("intEventGrid");root.replaceChildren();if(typeof visitToolbar==="function"){const all=intListRows(true);visitToolbar("INT",all.length,all.filter(x=>visitHas("INT",visitKey("INT",x.id,$("intDivision").value))).length);}
 $("intListNote").textContent="共 "+rows.length+" 場｜"+(INT_DIVISIONS[$("intDivision").value]||"所選組別")+"｜"+(intListMode==="event"?"點選賽事查看排名與牌組。":"先選賽事，再依來源牌組分類瀏覽。");
 for(const x of rows.slice(intListPage*INT_EVENT_PAGE_SIZE,(intListPage+1)*INT_EVENT_PAGE_SIZE)){
  const date=eventDateInfo(x.date,x.utc_start,x.utc_end),type=INT_TYPES[String(x.type||"").toLowerCase()]||x.type||"賽事";
  const b=elem("button",undefined,"browser-event-card event-themed-card event-international-card"),head=elem("div",undefined,"browser-card-head"),badge=elem("span",INT_DIVISIONS[$("intDivision").value]||"","browser-division"),foot=elem("div",undefined,"browser-foot event-theme-foot event-season-foot");badge.dataset.division=eventDivisionKey($("intDivision").value);
  b.type="button";b.disabled=intBusy;head.append(badge,elem("span",intPlayerCountry(x),"browser-type event-location"));
  const state=Number(x.completed)===1?"賽事已結束":"賽事進行中";foot.append(elem("span",eventSeasonLabel(x.season),"browser-env"),elem("span",state,Number(x.completed)===1?"browser-complete":"browser-partial"));
  b.append(eventDateHeader(date,type,true),head,elem("strong",intEventLabel(x),"browser-event-title"),elem("span",intListMode==="event"?"查看牌組 ›":"查看分類 ›","event-card-action"),foot);
  if(typeof visitDecorate==="function")visitDecorate(b,"INT",x.id,$("intDivision").value);b.onclick=()=>intOpenEvent(x.id,intListMode==="event"?"all":"groups");root.append(b);
 }
 if(!rows.length)root.append(elem("p",typeof visitOnly==="function"&&visitOnly("INT")&&intListRows(true).length?"目前篩選的賽事都已瀏覽。":intEvents.length?"沒有符合條件的賽事":"尚未讀取賽事清單","muted browser-empty"));
}
function intOpenEvent(id,mode="all"){if(intBusy||!canResearch())return;const x=intEvents.find(e=>String(e.id)===String(id));if(!x)return;intQueuedMode=mode;intDetailMode=mode;
 if(Number($("intSeason").value)!==Number(x.season)){$("intSeason").value=String(x.season);intOptions(id);}
 $("intEvent").value=String(id);if(intData&&(String(intData.id)!==String(id)||intData.division!==$("intDivision").value))intClear();
 showPage("internationalDetail");if(!intData)intLoad(false,true);else{intShowDetail(mode);if(typeof visitDetail==="function")visitDetail("INT",intData.id,intData.division,true);}}
function intShowDetail(mode="all",load=true){
 if(!intData||activePage!=="internationalDetail")return;
 if(typeof visitDetail==="function"&&String(intData.id)===$("intEvent").value&&intData.division===$("intDivision").value)visitDetail("INT",intData.id,intData.division);
 intDetailMode=mode;$("intResult").hidden=false;$("intTabs").hidden=true;$("intDetailTabs").hidden=false;
 for(const [id,key] of [["intDetailAll","all"],["intDetailGroups","groups"],["intDetailRank","rank"]])$(id).classList.toggle("active",mode===key||mode==="sub"&&key==="groups");
 $("intGroupGrid").hidden=mode!=="groups";$("intMetaPanel").hidden=true;$("intMatchPanel").hidden=true;
 $("intRankPanel").hidden=mode==="groups";$("intCardPanel").hidden=true;
 if(mode==="groups"){intPreviewSerial++;$("intBrowseSearch").value="";intBrowse=null;$("intBrowsePanel").hidden=true;$("intRankTable").hidden=true;intGroupCards();return;}
 if(mode==="rank"){intPreviewSerial++;$("intBrowseSearch").value="";intBrowse=null;$("intBrowsePanel").hidden=true;$("intRankTable").hidden=false;intRanks();return;}
 if(mode==="all"&&(!intBrowse||!intBrowse.all)){$("intBrowseSearch").value="";intBrowse={all:true};intBrowsePage=0;}
 if(mode==="sub"&&!intBrowse){intShowDetail("groups",false);return;}
 $("intBrowsePanel").hidden=false;$("intRankTable").hidden=true;$("intBrowseBack").hidden=mode==="all";
 intBrowseRender();if(load&&!intBusy)intBrowseLoad();
}
function intGroupCards(){const root=$("intGroupGrid");root.replaceChildren();for(const x of igroups(intData.decks,false).sort((a,b)=>b.players-a.players)){
 const b=elem("button",undefined,"browser-event-card");b.type="button";b.disabled=intBusy;b.title=x.name;
 b.append(elem("strong",intDeckLabel(x.name),"browser-event-title"),elem("span",x.name||"尚未辨識","muted"),elem("span",inum(x.players)+" 位選手","browser-meta"),elem("span","查看個別構築 ›","browser-complete"));
 b.onclick=()=>intOpenGroup(x,false);root.append(b);
 }if(!root.children.length)root.append(elem("p","來源尚未提供牌組分類","muted"));
}
function intOpenGroup(x,main){if(intBusy||!intData)return;$("intBrowseSearch").value="";intBrowse={id:x.id,name:x.name,main};intBrowsePage=0;intDetailMode="sub";if(activePage!=="internationalDetail")showPage("internationalDetail");intShowDetail("sub");}
intBrowseOpen=function(x,main){intOpenGroup(x,main);};
intBrowseClose=function(){if(!intBusy)intShowDetail("groups",false);};
intRender=function(){intBaseRender();if(activePage==="internationalDetail"){intShowDetail(intQueuedMode==="sub"?"groups":intQueuedMode,false);}else if(activePage==="internationalAnalysis"){intSetTab("Meta");intMeta();}else if(activePage==="international")$("intResult").hidden=true;};
const intOldLoad=intLoad;
intLoad=async function(refresh=false,markVisit=false){if(intBusy)return;if(activePage==="internationalDetail")intQueuedMode=intDetailMode==="sub"?"groups":intDetailMode;await intOldLoad(refresh,markVisit);if(activePage==="internationalDetail"&&intData&&!intBusy)intShowDetail(intDetailMode);};
const intOldMeta=intMeta;
intMeta=function(){intOldMeta();if(!intData)return;const main=$("intGroup").value==="main",rows=igroups(intData.decks,main),sort=$("intSort").value,k=x=>sort==="win"?(iwin(x)??-1):sort==="day2"?(x.players?x.day2s/x.players:-1):x.players;rows.sort((a,b)=>k(b)-k(a)||b.players-a.players);
 const known=x=>x.id&&String(x.id)!=="other"&&x.name&&!/^other$|^unknown$/i.test(x.name),max=Math.max(0,...rows.filter(known).map(x=>x.players));
 [...$("intMetaRows").rows].forEach((tr,j)=>{const x=rows[j],ratio=max&&known(x)?x.players/max:0,level=ratio>=.75?"Tier 1":ratio>=.5?"Tier 2":ratio>=.25?"Tier 3":ratio>=.1?"Tier 4":"其他",td=elem("td",level);tr.prepend(td);const b=tr.querySelector("button");if(b)b.title=x.name||"尚未辨識";});
};
intReset=function(){intListCheckedAt=0;if(typeof iaReset==="function")iaReset();intBaseReset();intListMode="event";intDetailMode="all";intQueuedMode="all";intListPage=0;$("intListByEvent").classList.add("active");$("intListByDeck").classList.remove("active");$("intEventGrid").replaceChildren();$("intGroupGrid").replaceChildren();$("intQuery").value="";$("intType").replaceChildren(new Option("全部賽事",""));$("intWorkspace").hidden=true;};
$("intSeason").onchange=()=>{intOptions();intClear();intListPage=0;intListCards();};
$("intDivision").onchange=()=>{intClear();intListPage=0;intListCards();};
$("intType").onchange=$("intQuery").oninput=()=>{intListPage=0;intListCards();};
$("intListByEvent").onclick=()=>intListSwitch("event");$("intListByDeck").onclick=()=>intListSwitch("deck");
function intListSwitch(mode){intListMode=mode;for(const [id,key] of [["intListByEvent","event"],["intListByDeck","deck"]])$(id).classList.toggle("active",mode===key);intListCards();}
$("intEventPrev").onclick=()=>{intListPage--;intListCards();};$("intEventNext").onclick=()=>{intListPage++;intListCards();};
$("intEventBack").onclick=()=>showPage("international");
$("intDetailDivision").onchange=()=>{if(intBusy)return;$("intDivision").value=$("intDetailDivision").value;intClear();intLoad(false,true);};
$("intDetailAll").onclick=()=>intShowDetail("all");$("intDetailGroups").onclick=()=>intShowDetail("groups");$("intDetailRank").onclick=()=>intShowDetail("rank");
$("intToAnalysis").onclick=()=>{if(typeof iaMode!=="undefined")iaMode="single";showPage("internationalAnalysis");};
$("intBrowseBack").onclick=()=>intBrowseClose();
function intNavCapture(){if(activePage==="internationalDeckDetail")return {mode:"across",deckKey:iaSelectedDeck?.key||"",aggregate:iaCaptureNav()};if(!intPages.has(activePage))return null;return {event:$("intEvent").value,division:$("intDivision").value,season:$("intSeason").value,listPage:intListPage,listQuery:$("intQuery").value,listType:$("intType").value,browse:intBrowse,browsePage:intBrowsePage,browseSearch:$("intBrowseSearch").value,rankSearch:$("intSearch").value,rankLimit:intRankLimit,aggregate:activePage==="internationalAnalysis"&&iaMode==="across"?iaCaptureNav():null,mode:activePage==="internationalDetail"?intDetailMode:activePage==="international"?intListMode:typeof iaMode!=="undefined"?iaMode:"analysis"};}
async function intNavRestore(s){if((activePage==="internationalDeckDetail"||activePage==="internationalAnalysis"&&s.mode==="across")&&s.aggregate){iaRestoreNav(s.aggregate);return;}if(activePage==="internationalAnalysis"&&typeof iaRestore==="function"&&iaRestore(s))return;if(!intPages.has(activePage)||intBusy||!intEvents.length)return;if(s.season&&$("intSeason").value!==s.season){$("intSeason").value=s.season;intOptions(s.event);}if(s.division)$("intDivision").value=s.division;if(s.event)$("intEvent").value=s.event;
 if(activePage==="international"){intListPage=s.listPage||0;$("intQuery").value=s.listQuery||"";$("intType").value=s.listType||"";intListSwitch(s.mode==="deck"?"deck":"event");return;}
 if(intData&&(String(intData.id)!==String(s.event)||intData.division!==s.division))intClear();
 if(activePage==="internationalDetail"){intQueuedMode=s.mode==="sub"?"groups":s.mode||"all";intDetailMode=intQueuedMode;}if(!intData&&s.event)await intLoad();else if(activePage==="internationalDetail"){intShowDetail(intDetailMode);if(s.browse){intBrowse=s.browse;intBrowsePage=s.browsePage||0;$("intBrowseSearch").value=s.browseSearch||"";$("intBrowsePanel").hidden=false;$("intRankTable").hidden=true;intSetTab("Rank");intBrowseLoad();}else if(s.rankSearch){$("intSearch").value=s.rankSearch;intRankLimit=s.rankLimit||100;intRanks();}}else if(intData){$("intResult").hidden=false;intMeta();intSetTab("Meta");}}
