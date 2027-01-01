"use strict";
const $=id=>document.getElementById(id), BASE="https://gizxguchmaatxaopfnxo.supabase.co", EDGE=BASE+"/functions/v1/jp-analysis", PUB="sb_publishable_BVZrbkLuwSc4Lt75QQ3syA_2fTzqc4K", API="https://players.pokemon-card.com/", pause=()=>new Promise(r=>setTimeout(r,1000));
let analysisUserId=null,canManageMembers=false;const canResearch=()=>role==="admin"||role==="member";
let credential=null,role="",events=[],current=null,candidates=[],busy=false,showThumbs=true,hasMore=false,activePage="jp";
let cardLang="zh";try{const saved=localStorage.getItem("jp-analysis-card-lang");if(["zh","jp","both"].includes(saved))cardLang=saved;}catch{}
let eventLoadTicket=0,eventMappingTicket=0,eventDetailTarget=null,eventListScroll=0;let activeDeck=null,deckModalTicket=0;const quickDeckCache=new Map(),deckDisplayCache=new Map();
function syncLangButtons(){document.querySelectorAll("button[data-lang]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.lang===cardLang)));}
syncLangButtons();
let catalogById=new Map(),catalogByName=new Map(),manualNames=new Map(),catalogStatus=null,catalogStop=false,refreshToken=null,expiresAt=0;
const SESSION_KEY="ptcg-deck-analysis:auth-session:v1";
let refreshInFlight=null,sessionEpoch=0,authInteractive=false;
const aceSpecSuffix=/\s*[（(]ACE SPEC[）)]\s*$/i;
const localizedCardName=(jp,zh)=>aceSpecSuffix.test(jp)?zh.replace(aceSpecSuffix,"")+"（ACE SPEC）":zh;
const entry=jp=>catalogByName.get(jp)||(Object.hasOwn(CARD_NAMES_ZH,jp)?CARD_NAMES_ZH[jp]:null)||(manualNames.has(jp)?{zh:manualNames.get(jp),manual:true}:null);
function cardNameOf(c,mapping=null){const exact=(mapping?.byId||catalogById).get(String(c.card_id));if(cardLang==="jp")return c.name_jp;if(exact){const zh=localizedCardName(c.name_jp,exact.zh_name);return cardLang==="both"?zh+" / "+c.name_jp:zh;}if(!mapping)return nameOf(c.name_jp);const jp=c.name_jp,e=mapping.byName.get(jp)||(Object.hasOwn(CARD_NAMES_ZH,jp)?CARD_NAMES_ZH[jp]:null)||(mapping.manual.has(jp)?{zh:mapping.manual.get(jp),manual:true}:null);return e?.zh?(cardLang==="both"?localizedCardName(jp,e.zh)+" / "+jp:localizedCardName(jp,e.zh)+(e.manual?"（暫譯）":"")):jp+"（待對照）";}
function cardDisplayChoice(c,mapping=null,alternatives=null){
 const id=String(c.card_id),exact=(mapping?.byId||catalogById).get(id),alt=alternatives?.get(id);
 if(cardLang!=="zh")return {url:c.image_url,kind:"original"};
 for(const row of [exact,alt])if(row&&safeCardImage(row.tw_image_url)&&row.tw_image_url.startsWith("https://asia.pokemon-card.com/tw/card-img/"))return {url:row.tw_image_url,kind:(row.image_match&&row.image_match!=="exact")||["48258","48318","48479","50491","50969"].includes(id)?"equivalent":"exact"};
 return {url:c.image_url,kind:"unmapped"};
}
function cardImageOf(c,mapping=null){return cardDisplayChoice(c,mapping).url;}
async function deckDisplayImages(ids){
 const unique=[...new Set(ids)].sort(),key=unique.join(","),old=deckDisplayCache.get(key);
 if(old&&Date.now()-old.at<60000)return old.promise;
 const requested=new Set(unique),promise=researchCall("deck_display_images",{ids:unique}).then(v=>{if(!Array.isArray(v.rows))throw Error("卡圖對照回應異常");return new Map(v.rows.filter(x=>requested.has(String(x.jp_card_id))&&safeCardImage(x.tw_image_url)&&x.tw_image_url.startsWith("https://asia.pokemon-card.com/tw/card-img/")&&["exact","effect","basic_energy"].includes(x.image_match)).map(x=>[String(x.jp_card_id),x]));});
 const entry={at:Date.now(),promise};deckDisplayCache.set(key,entry);while(deckDisplayCache.size>24)deckDisplayCache.delete(deckDisplayCache.keys().next().value);
 try{return await promise;}catch(e){if(deckDisplayCache.get(key)===entry)deckDisplayCache.delete(key);throw e;}
}
const nameOf=jp=>cardLang==="jp"?jp:entry(jp)?.zh?(cardLang==="both"?localizedCardName(jp,entry(jp).zh)+" / "+jp:localizedCardName(jp,entry(jp).zh)+(entry(jp).manual?"（暫譯）":"")):jp+"（待對照）";
const matchesName=(jp,q)=>[jp,entry(jp)?.zh||""].some(x=>x.toLowerCase().includes(q)||displayCardText(x).toLowerCase().includes(q));
const uniqueNames=()=>[...new Set((current?.decks||[]).flatMap(d=>d.cards.map(c=>c.name_jp)))].sort((a,b)=>a.localeCompare(b,"ja"));
function coverage(){const all=uniqueNames(),missing=all.filter(x=>!entry(x));$("nameCoverage").textContent="繁中名稱對照："+(all.length-missing.length)+" / "+all.length+" 種；待對照 "+missing.length+" 種";$("copyMissing").disabled=!missing.length;}
$("copyMissing").onclick=async()=>{try{await navigator.clipboard.writeText(uniqueNames().filter(x=>!entry(x)).join("\n"));log("已複製待對照卡名");}catch{log("無法複製，請手動查看待對照卡名");}};
document.querySelectorAll("button[data-lang]").forEach(b=>b.onclick=()=>{cardLang=b.dataset.lang;syncLangButtons();try{localStorage.setItem("jp-analysis-card-lang",cardLang);}catch{}if(current){renderDecks();renderStats();}if($("modal").open&&activeDeck)openDeck(activeDeck.r,activeDeck.d,activeDeck.mapping);if(typeof jpprCompareRender==="function")jpprCompareRender();});
const deckImage=code=>"https://www.pokemon-card.com/deck/deckView.php/deckID/"+code+".png";
const safeCardImage=url=>typeof url==="string"&&(/^https:\/\/www\.pokemon-card\.com\/assets\/images\/card_images\/[A-Za-z0-9_./%-]+\.(?:jpg|jpeg|png)$/i.test(url)||/^https:\/\/asia\.pokemon-card\.com\/tw\/card-img\/[A-Za-z0-9_.%-]+\.(?:jpg|jpeg|png)$/i.test(url)||/^https:\/\/limitlesstcg\.nyc3\.cdn\.digitaloceanspaces\.com\/tpci\/[A-Z0-9]{2,15}\/[A-Za-z0-9_]+_R_EN(?:_XS)?\.png$/i.test(url));
const codeOK=x=>typeof x==="string"&&/^[A-Za-z0-9]{6}(?:-[A-Za-z0-9]{6}){2}$/.test(x);
// Decode stored HTML entities for presentation only; never parse card names as HTML.
function displayCardText(value){
 if(typeof value!=="string")return value;
 const entities={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:"\u00a0"};
 let result=value;
 for(let i=0;i<3;i++){
  const next=result.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#(?:\d{1,7}|x[0-9a-f]{1,6}));/gi,token=>{
   const key=token.slice(1,-1).toLowerCase();
   if(Object.hasOwn(entities,key))return entities[key];
   const n=key.startsWith("#x")?parseInt(key.slice(2),16):Number(key.slice(1));
   return Number.isInteger(n)&&n>=32&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)&&!(n>=127&&n<=159)?String.fromCodePoint(n):token;
  });
  if(next===result)break;result=next;
 }
 return result;
}
const elem=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=displayCardText(text);if(cls)e.className=cls;return e;};
const btn=(label,fn)=>{const b=elem("button",label);b.onclick=fn;return b;};
const time=x=>x?new Date(x).toLocaleString("zh-TW",{timeZone:"Asia/Taipei"}):"尚未完成";
const log=x=>{$("log").textContent+="\n"+x;$("log").scrollTop=$("log").scrollHeight;if(x.startsWith("停止：")){$("globalStatus").textContent=x;$("globalStatus").hidden=false;}};
const resetLog=()=>{$("log").textContent="開始："+time(new Date());$("progress").value=0;};
const stateLabel=x=>({complete:"完成",partial:"待補",pending:"處理中／未完成"}[x]||"未知");
async function edge(action,payload={}){
 await refreshCredential();
 if(!credential)throw Error("請先登入");
 const headers={"Content-Type":"application/json",...credential};
 const r=await fetch(EDGE,{method:"POST",headers,body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(45000)});
 const v=await r.json();if(!r.ok){if((r.status===401||(r.status===403&&action==="events"))&&credential?.Authorization&&credential.Authorization===headers.Authorization)resetLocalLogin();throw Object.assign(Error("HTTP "+r.status+"："+(v.error||v.message||"操作失敗")),{status:r.status});}return v;
}
async function guarded(fn){if(busy)return;busy=true;const ids=["reload","logout","resume","verify","scan","scanForce","scanMode","scanType","scanStart","scanEnd","scanEnv","scan1","scan2","scan7","scan14","scan30","import","importAll","candidates","more","updateJp","updateTw","updateBoth","catalogUpdateMode","catalogRefresh","catalogRepair","catalogMissingDeckCards","catalogEffectBackfill","catalogEffectMarket","catalogEffectRetry","envSync","envSave","manualSave","manualDelete"];ids.forEach(i=>$(i).disabled=true);try{await fn();}catch(e){log("停止："+e.message+"；不自動重試。");}finally{busy=false;ids.forEach(i=>$(i).disabled=false);if(typeof updateBatchControls==="function")updateBatchControls();}}
// Initialize only on successful login, not when navigating between views.
function intApplyRoleDivision(accountRole){
 const division=accountRole==="member"?"MA":"JR";
 for(const id of ["intDivision","intDetailDivision","iaDivision"])$(id).value=division;
}
async function login(auth){$("loginmsg").textContent="驗證中…";credential=auth;try{const d=await edge("events");role=d.role;canManageMembers=role==="admin"&&d.can_manage_members===true;analysisUserId=d.user_id||null;if(typeof visitAccountLoad==="function")visitAccountLoad(analysisUserId);intApplyRoleDivision(role==="admin"&&!canManageMembers?"member":role);if(typeof weightAccountLoad==="function")weightAccountLoad(analysisUserId,role);saveSession();events=d.events;hasMore=events.length===100;$("login").hidden=true;$("app").hidden=false;$("role").textContent=canManageMembers?"最高管理者":role==="admin"?"管理者":role==="member"?"授權會員":"樣本測試模式（限既有賽事）";$("adminPanel").hidden=role!=="admin";$("catalogPanel").hidden=role!=="admin";$("token").value="";$("password").value="";$("navToggle").hidden=false;document.querySelectorAll("[data-admin]").forEach(el=>el.hidden=role!=="admin");document.querySelectorAll("[data-owner]").forEach(el=>el.hidden=!canManageMembers);document.querySelectorAll("[data-research]").forEach(el=>el.hidden=!canResearch());$("accountRole").textContent=canManageMembers?"最高管理者":role==="admin"?"管理者":role==="member"?"授權會員":"樣本模式";renderEvents();showPage("jp");$("loginmsg").textContent="";loadAccount().catch(()=>{});if(role==="admin")readCatalogStatus().catch(e=>clog(e.message));}catch(e){if([400,401,403].includes(e.status))clearSession();credential=null;role="";canManageMembers=false;$("navToggle").hidden=true;$("app").hidden=true;$("login").hidden=false;$("loginmsg").textContent=e.message;}}
$("preview").onclick=()=>login({"x-test-token":$("token").value.trim()});
async function signIn(){if(authInteractive||restoreInFlight)return;authInteractive=true;try{$("loginmsg").textContent="登入中…";const r=await fetch(BASE+"/auth/v1/token?grant_type=password",{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json"},body:JSON.stringify({email:$("email").value.trim(),password:$("password").value})});const d=await r.json();if(!r.ok||!d.access_token)throw Error("登入失敗，請確認帳密及管理者授權");refreshToken=d.refresh_token||null;expiresAt=Date.now()+Number(d.expires_in||3600)*1000;await login({Authorization:"Bearer "+d.access_token});}catch(e){$("loginmsg").textContent=e.message;}finally{authInteractive=false;}}
$("loginForm").onsubmit=e=>{e.preventDefault();signIn();};
$("setup").onclick=async()=>{const email=$("email").value.trim(),password=$("password").value,code=$("setupCode").value.trim();if(!$("email").checkValidity()||!email||password.length<12||!code){$("loginmsg").textContent="請填寫有效電子郵件、至少12字元密碼與首次開通碼";return;}if(!confirm("確認以此信箱建立日本站的唯一管理者帳號？"))return;$("setup").disabled=true;$("sign").disabled=true;try{$("loginmsg").textContent="建立管理者帳號中…";const r=await fetch(BASE+"/functions/v1/jp-admin-setup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,code}),signal:AbortSignal.timeout(45000)});const d=await r.json();if(!r.ok||!d.success)throw Error(d.error||"開通失敗");$("setupCode").value="";$("setupPanel").hidden=true;$("loginmsg").textContent="管理者帳號建立成功，正在登入…";await signIn();}catch(e){$("loginmsg").textContent=e.message;}finally{$("setup").disabled=false;$("sign").disabled=false;}};

function resetLocalLogin(removeSaved=true){syncRegionSelect("JP");analysisUserId=null;if(typeof visitAccountLoad==="function")visitAccountLoad(null);canManageMembers=false;if(typeof memberReset==="function")memberReset();if(typeof weightAccountLoad==="function")weightAccountLoad(null,"");if(typeof prReset==="function")prReset();if(typeof archiveReset==="function")archiveReset();if(typeof autoReset==="function")autoReset();if(typeof jpCloudReset==="function")jpCloudReset();if(typeof twReportReset==="function")twReportReset();if(typeof jpRankCloudReset==="function")jpRankCloudReset();if(typeof intReset==="function")intReset();if(typeof tfReset==="function")tfReset();eventSizeReset();if(typeof navReset==="function")navReset();if(typeof editorReset==="function")editorReset();sessionEpoch++;eventLoadTicket++;eventMappingTicket++;eventDetailTarget=null;eventListScroll=0;deckModalTicket++;quickDeckCache.clear();deckDisplayCache.clear();activeDeck=null;if(typeof ruleReset==="function")ruleReset();if(typeof browserReset==="function")browserReset();if(typeof resetBatch==="function")resetBatch();if(typeof researchReset==="function")researchReset();if(removeSaved)clearSession();closeNav();$("navToggle").hidden=true;credential=null;refreshToken=null;expiresAt=0;manualNames.clear();role="";events=[];current=null;candidates=[];$("eventRows").replaceChildren();$("decks").replaceChildren();$("statsRows").replaceChildren();resetEventStats();$("cardList").replaceChildren();$("textCardRows").replaceChildren();$("deckPicture").replaceChildren();$("candidates").replaceChildren();$("log").textContent="尚未更新";$("detail").hidden=true;$("catalogPanel").hidden=true;catalogById.clear();catalogByName.clear();catalogStatus=null;$("app").hidden=true;$("login").hidden=false;if($("modal").open)$("modal").close();$("accountEmail").textContent="—";$("accountProvider").textContent="—";$("accountRole").textContent="—";}
$("logout").onclick=async()=>{const auth=credential;resetLocalLogin();if(auth?.Authorization){try{await fetch(BASE+"/auth/v1/logout?scope=local",{method:"POST",headers:{apikey:PUB,...auth},signal:AbortSignal.timeout(10000)});}catch{}}};
// Official capacity is a venue limit, not verified attendance. Never infer attendance from published rankings.
const eventSizeCache=new Map();let eventSizeFlight=null,eventSizeGeneration=0,eventSizeComplete=false;
function eventCapacity(e){const n=e?.capacity;return Number.isSafeInteger(n)&&n>0?n:null;}
function eventSizeText(e){const n=eventCapacity(e);return n===null?"定員未提供":"定員 "+n.toLocaleString("zh-TW")+" 人";}
function eventSizeSeed(rows){for(const e of rows||[]){if(Number.isSafeInteger(Number(e.event_id))&&Object.hasOwn(e,"capacity"))eventSizeCache.set(String(e.event_id),e);}}
function eventSizeReset(){eventSizeGeneration++;eventSizeFlight=null;eventSizeComplete=false;eventSizeCache.clear();}
async function eventSizeLookup(id){
 const key=String(id);eventSizeSeed(events);if(eventSizeCache.has(key))return eventSizeCache.get(key);if(!canResearch()||eventSizeComplete)return null;
 if(!eventSizeFlight){const epoch=sessionEpoch,gen=eventSizeGeneration;const valid=()=>epoch===sessionEpoch&&gen===eventSizeGeneration&&canResearch();
  const task=(async()=>{if(!hasMore){if(valid())eventSizeComplete=true;return;}
   // Reuse the existing authenticated list endpoint, once for all missing cards rather than one request per card.
   for(let offset=events.length;offset<=10000&&valid();offset+=100){const v=await edge("events",{offset});if(!valid())return;if(!Array.isArray(v.events))throw Error("賽事名額資料異常");eventSizeSeed(v.events);if(v.events.length<100){eventSizeComplete=true;return;}}
  })();eventSizeFlight=task;task.finally(()=>{if(eventSizeFlight===task)eventSizeFlight=null;}).catch(()=>{});
 }
 try{await eventSizeFlight;}catch{return null;}return eventSizeCache.get(key)||null;
}
function eventSizeFill(node,e,format=eventSizeText){
 const id=e?.event_id,key=String(id),epoch=sessionEpoch;eventSizeSeed([e||{}]);eventSizeSeed(events);
 const known=Object.hasOwn(e||{},"capacity")?e:eventSizeCache.get(key);
 node.textContent=known?format(known):id?(format===eventSizeText?"定員讀取中…":"讀取中…"):format(null);
 if(!known&&id){eventSizeLookup(id).then(v=>{if(epoch===sessionEpoch&&node.dataset.eventSizeId===key)node.textContent=format(v);});}
 node.dataset.eventSizeId=key;return node;
}
function eventSizeNode(e,compact=false){const node=elem("span",undefined,"event-size"+(compact?" event-size-compact":""));if(compact){node.title="賽事定員（非實際參賽人數）";return eventSizeFill(node,e,v=>{const n=eventCapacity(v);return n===null?"定員未提供":"定員"+n.toLocaleString("zh-TW")+"人";});}return eventSizeFill(node,e);}
function renderEvents(){eventSizeSeed(events);
 renderAnalysisEvents();
 if(typeof renderEventBrowser==="function")renderEventBrowser();
}
async function refresh(){const d=await edge("events");eventSizeReset();events=d.events;hasMore=events.length===100;if(typeof browserInvalidate==="function")browserInvalidate();renderEvents();if(current)await loadEvent(current.event.event_id);else if(events.length)await loadEvent(events[0].event_id);}
$("reload").onclick=()=>{if(typeof twReportReload==="function"&&twReportReload(activePage))return;if(activePage==="sync"&&role==="admin"){if(syncRegion==="JP"&&typeof jpCloudLoad==="function")jpCloudLoad(true);else if(syncRegion==="Intl"&&typeof autoLoad==="function")autoLoad();return;}if(typeof prReload==="function"&&prReload(activePage))return;if(activePage==="rankSync"&&typeof jpprRankLoadManageStatus==="function"){if(typeof jpRankCloudLoad==="function")jpRankCloudLoad();jpprRankLoadManageStatus();if(typeof jpprLoadQueue==="function")jpprLoadQueue();if(typeof jpprWcsLoadManage==="function")jpprWcsLoadManage();return;}if(activePage==="account"&&role==="admin"&&typeof capacityLoad==="function"){capacityLoad();return;}if(typeof intPageReload==="function"&&intPageReload(activePage))return;if(activePage==="eventDetail"&&eventDetailTarget){openEventDetail(eventDetailTarget);return;}if(activePage==="rules"&&typeof ruleRefresh==="function"){ruleRefresh();return;}if(typeof researchReload==="function"&&researchReload(activePage))return;guarded(refresh);};$("more").onclick=()=>guarded(async()=>{const d=await edge("events",{offset:events.length});const ids=new Set(events.map(e=>e.event_id));events.push(...d.events.filter(e=>!ids.has(e.event_id)));hasMore=d.events.length===100;renderEvents();});$("filter").oninput=renderEvents;$("filterType").onchange=renderEvents;$("filterEnv").onchange=renderEvents;
async function loadEvent(id,markVisit=false){
 const ticket=++eventLoadTicket,epoch=sessionEpoch;const valid=()=>ticket===eventLoadTicket&&epoch===sessionEpoch&&!!credential;
 const data=await edge("event",{event_id:id});if(!valid())return false;
 if(!data?.event||Number(data.event.event_id)!==Number(id)||!Array.isArray(data.results)||!Array.isArray(data.decks))throw Error("賽事資料格式異常");
 current=data;eventMappingTicket++;catalogById.clear();catalogByName.clear();manualNames.clear();
 $("eventMappingStatus").textContent="繁中對照載入中…";
 renderDetail();renderAnalysisEvents();
 loadEventDeckLabels(data).catch(()=>{});
 if(activePage==="eventDetail"&&Number(eventDetailTarget?.event_id)===Number(id)){$("eventDetailStatus").textContent="已載入 "+data.results.length+" 筆排名｜"+data.decks.length+" 副完整牌組";$("eventDetailRetry").hidden=true;if(typeof visitDetail==="function")visitDetail("JP",id,"",markVisit);}
 await loadCatalogMapping();
 if(!valid()||current!==data)return false;
 coverage();if($("deckSearch").value.trim())renderDecks();renderStats();
 if($("modal").open&&activeDeck&&!activeDeck.mapping&&data.decks.some(d=>d.deck_code===activeDeck.r.deck_code))openDeck(activeDeck.r,activeDeck.d);
 return true;
}
function openEventDetail(e,markVisit=false){
 if(!credential||!Number.isSafeInteger(Number(e?.event_id))||Number(e.event_id)<=0)return;
 if(activePage==="jp")eventListScroll=window.scrollY;
 if(typeof visitDetailClear==="function")visitDetailClear();eventDetailTarget=e;current=null;resetEventStats();eventMappingTicket++;catalogById.clear();catalogByName.clear();manualNames.clear();
 $("detail").hidden=true;$("decks").replaceChildren();$("deckSearch").value="";$("eventMappingStatus").textContent="";
 $("eventDetailRetry").hidden=true;$("eventDetailStatus").textContent="正在讀取："+(typeof browserEventTitle==="function"?browserEventTitle(e):e.title||"賽事")+"…";
 showPage("eventDetail");
 const epoch=sessionEpoch;
 return loadEvent(Number(e.event_id),markVisit).catch(err=>{if(epoch===sessionEpoch&&activePage==="eventDetail"&&eventDetailTarget===e){$("eventDetailStatus").textContent="賽事讀取失敗："+err.message;$("eventDetailRetry").hidden=false;}});
}
$("eventDetailBack").onclick=()=>navBackTo(s=>s.page!=="eventDetail",()=>{showPage("jp");window.scrollTo({top:eventListScroll,behavior:"auto"});});
$("eventDetailRetry").onclick=()=>{if(eventDetailTarget)openEventDetail(eventDetailTarget);};
function eventOfficialResultUrl(id){
 const n=Number(id);
 return Number.isSafeInteger(n)&&n>0?"https://players.pokemon-card.com/event/detail/"+n+"/result":"";
}
function renderEventOfficialLink(e){
 const link=$("eventOfficialLink"),href=eventOfficialResultUrl(e?.event_id);
 if(href){link.href=href;link.hidden=false;}
 else{link.removeAttribute("href");link.hidden=true;}
}
function renderDetail(){
 if(!current)return;
 const {event:e,results,decks,missing,unpublished}=current;
 $("detail").hidden=false;$("eventTitle").textContent=typeof browserEventTitle==="function"?browserEventTitle(e):e.title;$("eventTitle").title=e.title;$("eventMetaText").textContent=[e.event_date,typeof browserRegion==="function"?browserRegion(e.prefecture):e.prefecture,typeof browserShop==="function"?browserShop(e.shop_name):e.shop_name,typeof browserDivision==="function"?browserDivision(e.division):e.division,typeof researchEnvironmentFor==="function"?(typeof researchEnvironmentLabel==="function"?researchEnvironmentLabel(researchEnvironmentFor("JP",e.event_date)):researchEnvironmentFor("JP",e.event_date)?.label):null].filter(Boolean).join(" ｜ ");
 renderEventOfficialLink(e);
 eventSizeFill($("eventSizeDetail"),e);

 $("syncState").textContent=stateLabel(e.sync_state)+"｜最後同步 "+time(e.last_sync_at)+"｜未公開牌組 "+unpublished+(e.sync_error?"｜"+e.sync_error:"");
 $("syncState").className=missing.length?"warn":"ok";$("resume").hidden=role!=="admin"||!missing.length;coverage();renderDecks();renderStats();
}
const deckTypeDisplayLabel=label=>label==="尚未分類"?"其他":label;
function eventDeckLabel(snapshot,code,complete){
 if(!complete)return "牌組待補";
 const row=snapshot?.deckLabels?.get(code);
 if(row)return deckTypeDisplayLabel(row.leaf_label||row.group_label||"其他");
 return snapshot?.deckLabelState==="error"?"分類暫時無法讀取":snapshot?.deckLabelState==="ready"?"其他":!canResearch()?"未提供分類":"辨識結果載入中…";
}
async function loadEventDeckLabels(snapshot){
 if(!canResearch())return;
 const epoch=sessionEpoch;const valid=()=>current===snapshot&&epoch===sessionEpoch;
 snapshot.deckLabelState="loading";snapshot.deckLabels=new Map();
 const codes=[...new Set(snapshot.decks.filter(d=>d.total_cards===60&&codeOK(d.deck_code)).map(d=>d.deck_code))];
 try{
  const tasks=[];for(let i=0;i<codes.length;i+=64)tasks.push(researchCall("event_deck_labels",{codes:codes.slice(i,i+64)}));
  const values=await Promise.all(tasks);if(!valid())return;
  const allowed=new Set(codes);
  for(const v of values)for(const row of v.rows||[])if(allowed.has(row.deck_code))snapshot.deckLabels.set(row.deck_code,row);
  snapshot.deckLabelState="ready";
 }catch(e){if(!valid())return;snapshot.deckLabelState="error";}
 if(!valid())return;
 if($("deckSearch").value.trim())renderDecks();
 else for(const label of $("decks").querySelectorAll(".event-deck-label")){const code=label.dataset.deckCode;label.textContent=eventDeckLabel(snapshot,code,label.dataset.complete==="true");label.classList.toggle("unclassified",!snapshot.deckLabels.has(code)||["tie","unknown"].includes(snapshot.deckLabels.get(code)?.method));}
}
function jpRankLabel(rank){const n=Number(rank);if(!Number.isSafeInteger(n)||n<1)return "名次未提供";if(n===1)return "冠軍";if(n===2)return "亞軍";if(n<=4)return "四強";if(n<=8)return "8強";if(n<=16)return "16強";return "第 "+n+" 名";}
function bindEventDeckOpen(node,r,d){
 if(!d)return;
 node.classList.add("event-deck-open");node.tabIndex=0;node.setAttribute("role","button");node.setAttribute("aria-label",jpRankLabel(r.rank)+"：查看完整牌組");
 node.onclick=()=>openDeck(r,d);node.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openDeck(r,d);}};
}
function eventDeckPreview(r,d,index=0){
 const crop=elem("div",undefined,"jp-composite-crop"),img=elem("img",undefined,"jp-composite-image");
 // Normal tournament top 16 uses eager loading; larger lists retain lazy loading with a reserved box.
 img.loading=index<16?"eager":"lazy";img.alt="官方牌組縮圖";img.referrerPolicy="no-referrer";img.decoding="async";
 const status=elem("span","載入縮圖中…","jp-composite-status");
 img.onload=()=>{status.hidden=true;};
 img.onerror=()=>{status.textContent="官方縮圖暫時無法顯示"+(d?"，點擊查看卡表":"");status.hidden=false;img.hidden=true;};
 crop.append(status,img);bindEventDeckOpen(crop,r,d);img.src=deckImage(r.deck_code);return crop;
}
function renderDecks(){
 if(!current)return;const root=$("decks"),q=$("deckSearch").value.trim().toLowerCase(),map=new Map(current.decks.map(x=>[x.deck_code,x]));root.replaceChildren();
 for(const r of current.results){const d=map.get(r.deck_code),classification=current.deckLabels?.get(r.deck_code),labelText=eventDeckLabel(current,r.deck_code,d?.total_cards===60);if(q&&!String(r.deck_code||"").toLowerCase().includes(q)&&!labelText.toLowerCase().includes(q)&&!String(classification?.group_label||"").toLowerCase().includes(q)&&!d?.cards.some(c=>matchesName(c.name_jp,q)))continue;
 const a=elem("article",undefined,"deck");const rankHeading=elem("h3",jpRankLabel(r.rank));rankHeading.title=Number(r.rank)>0?"原始名次：第 "+r.rank+" 名":"";a.append(rankHeading);
 if(!r.deck_code){a.append(elem("p","官方未公開牌組","muted"));root.append(a);continue;}
 if(showThumbs&&codeOK(r.deck_code))a.append(eventDeckPreview(r,d,root.childElementCount));
 if(d){bindEventDeckOpen(rankHeading,r,d);rankHeading.title+=(rankHeading.title?"｜":"")+"點擊查看完整牌組";}
 const label=elem("p",labelText,"event-deck-label");label.dataset.deckCode=r.deck_code;label.dataset.complete=String(d?.total_cards===60);label.classList.toggle("unclassified",!classification||["tie","unknown"].includes(classification.method));a.append(label);const row=elem("div",undefined,"row event-deck-actions");
 const copy=btn("複製代碼",async()=>{try{await navigator.clipboard.writeText(r.deck_code);copy.textContent="已複製";setTimeout(()=>{copy.textContent="複製代碼";},1500);}catch{window.prompt("請複製牌組代碼",r.deck_code);}});row.append(copy);
 if(d){if(canResearch()&&d.total_cards===60&&typeof editorImport==="function")row.append(btn("編輯牌組",()=>editorImport(r.deck_code,"",r)));}else row.append(elem("span","待補","warn"));
 if(codeOK(r.deck_code)){const link=elem("a","官方卡表");link.href="https://www.pokemon-card.com/deck/confirm.html/deckID/"+r.deck_code;link.target="_blank";link.rel="noopener noreferrer";row.append(link);}a.append(row);root.append(a);
 }
}
function prepareDeckModal(r){
 const picture=$("deckPicture"),changed=picture.dataset.deckCode!==r.deck_code;
 $("modalTitle").textContent=jpRankLabel(r.rank)+"｜"+r.deck_code;
 const event=r.event_id!=null?r:current?.event;eventSizeFill($("modalEventSize"),event||{});
 if(changed||!picture.childNodes.length){
  picture.dataset.deckCode=r.deck_code;picture.replaceChildren();picture.classList.remove("zoom");
  if(codeOK(r.deck_code)){const img=elem("img");img.alt="日本官方完整牌組圖片";img.referrerPolicy="no-referrer";img.decoding="async";img.src=deckImage(r.deck_code);img.onclick=()=>picture.classList.toggle("zoom");img.onerror=()=>{if(picture.dataset.deckCode===r.deck_code&&picture.contains(img))picture.replaceChildren(elem("p","官網完整牌組圖片暫時無法讀取，仍可查看個別卡牌與文字明細。","muted"));};picture.append(img);}
 }
 if(codeOK(r.deck_code))$("modalOfficial").href="https://www.pokemon-card.com/deck/confirm.html/deckID/"+r.deck_code;
 if(changed)$("textDetails").open=false;
 if(!$("modal").open){$("modal").showModal();$("modal").scrollTop=0;}
}
function quickDeckMapping(v){return {byId:new Map((v.exact||[]).map(x=>[String(x.jp_card_id),x])),byName:new Map((v.officialNames||[]).map(x=>[x.jp_name,{zh:x.zh_name}])),manual:new Map((v.manual||[]).map(x=>[x.jp_name,x.zh_name])),incomplete:!!v.mappingIncomplete};}
async function openBrowserDeck(r){
 if(!canResearch()||!codeOK(r.deck_code))return;
 const ticket=++deckModalTicket,epoch=sessionEpoch,code=r.deck_code;
 activeDeck=null; $("ruleModalActions").hidden=true;$("editorModalActions").hidden=true;$("modalCount").textContent="正在讀取這副牌組的卡表及繁中對照…";
 $("cardList").replaceChildren(elem("p","正在載入個別卡牌…","muted"));$("textCardRows").replaceChildren();$("textDetails").open=false;$("textDetails").querySelector("summary").textContent="卡牌明細（載入中）";
 prepareDeckModal(r);
 const valid=()=>ticket===deckModalTicket&&epoch===sessionEpoch&&$("modal").open&&canResearch();
 try{
  let v=quickDeckCache.get(code);
  if(!v||Date.now()-v.at>60000){const data=await researchCall("deck_detail",{deck_code:code});if(!valid())return;if(!data.deck||data.deck.deck_code!==code||data.deck.total_cards!==60||!Array.isArray(data.deck.cards))throw Error("牌組資料不完整");
   v={at:Date.now(),deck:data.deck,mapping:quickDeckMapping(data)};
   if(!v.mapping.incomplete){quickDeckCache.delete(code);quickDeckCache.set(code,v);while(quickDeckCache.size>24)quickDeckCache.delete(quickDeckCache.keys().next().value);}
  }
  if(valid())openDeck(r,v.deck,v.mapping);
 }catch(e){if(valid()){$("modalCount").textContent="詳細卡表讀取失敗："+e.message;$("cardList").replaceChildren(btn("重新讀取這副牌組",()=>openBrowserDeck(r)));$("textDetails").querySelector("summary").textContent="卡牌明細（待重試）";}}
}
function renderDeckModalCards(r,d,mapping,alternatives=null,state=""){
 const root=$("cardList"),rows=$("textCardRows");root.replaceChildren();rows.replaceChildren();
 $("textDetails").querySelector("summary").textContent="卡牌明細（"+d.total_cards+" 張）";
 let unmapped=0,equivalent=0,exact=0;
 function makeArt(c,choice,name){
  const holder=elem("div",undefined,"jp-deck-art");
  const label=elem("span","×"+c.count,"card-count");
  if(!safeCardImage(choice.url)){holder.append(elem("span","卡圖暫時無法顯示","muted"),label);return holder;}
  const image=elem("img",undefined,"card-image");image.alt=displayCardText(name);image.loading="lazy";image.decoding="async";image.referrerPolicy="no-referrer";image.src=choice.url;
  const link=elem("a",undefined,"card-image-link");link.href=choice.url;link.title="放大卡圖";link.append(image,label);
  let fallback=false;image.onerror=()=>{
   if(!fallback&&choice.kind!=="original"&&choice.kind!=="unmapped"&&safeCardImage(c.image_url)&&c.image_url!==choice.url){fallback=true;link.href=c.image_url;image.src=c.image_url;holder.append(elem("span","繁中圖載入失敗・日文原圖","jp-card-language-note"));return;}
   image.replaceWith(elem("span","卡圖暫時無法顯示","muted"));
  };
  holder.append(link);return holder;
 }
 for(const c of d.cards){
  const choice=cardDisplayChoice(c,mapping,alternatives),name=cardNameOf(c,mapping);
  if(choice.kind==="unmapped")unmapped++;else if(choice.kind==="equivalent")equivalent++;else if(choice.kind==="exact")exact++;
  const a=elem("div",undefined,"cardline"),art=makeArt(c,choice,name);a.append(art,elem("strong",name,"card-name"));
  if(cardLang==="zh"&&choice.kind==="unmapped")a.append(elem("span",state==="loading"?"繁中卡圖核對中":state==="error"?"繁中卡圖補查失敗・暫顯日文原圖":"尚無已確認繁中卡圖・日文原圖","jp-card-language-note"));
  else if(cardLang==="zh"&&choice.kind==="equivalent")a.append(elem("span","繁中同效果版本","jp-card-language-note"));
  root.append(a);const tr=elem("tr");tr.append(elem("td",name),elem("td",c.count));rows.append(tr);
 }
 const summary=cardLang==="zh"?"｜繁中卡圖 "+(exact+equivalent)+"／"+d.cards.length+" 種"+(equivalent?"（含 "+equivalent+" 種同效果版本）":"")+(unmapped?"；"+unmapped+" 種保留日文原圖":"")+(state==="loading"?"；核對中…":state==="error"?"；補查失敗，可重新開啟牌組再試":""):"";
 $("modalCount").textContent="共 "+d.total_cards+" 張（上方官方原圖；下方個別卡牌依語言顯示）"+summary+(mapping?.incomplete?"；部分卡名對照暫時無法取得":"");
}
function openDeck(r,d,mapping=null){
 if(!d)return;const ticket=++deckModalTicket,epoch=sessionEpoch;activeDeck={r,d,mapping};prepareDeckModal(r);
 const ids=[...new Set(d.cards.filter(c=>cardDisplayChoice(c,mapping).kind==="unmapped").map(c=>String(c.card_id)))].filter(x=>/^\d{1,10}$/.test(x));
 const lookup=cardLang==="zh"&&canResearch()&&ids.length>0&&ids.length<=60;
 renderDeckModalCards(r,d,mapping,null,lookup?"loading":"");
 $("ruleModalActions").hidden=role!=="admin";$("editorModalActions").hidden=!canResearch()||d.total_cards!==60;if(!$("modal").open)$("modal").showModal();
 if(lookup){const valid=()=>ticket===deckModalTicket&&epoch===sessionEpoch&&$("modal").open&&cardLang==="zh"&&canResearch();
  deckDisplayImages(ids).then(alt=>{if(valid()){const scroll=$("modal").scrollTop;renderDeckModalCards(r,d,mapping,alt);$("modal").scrollTop=scroll;}}).catch(()=>{if(valid()){const scroll=$("modal").scrollTop;renderDeckModalCards(r,d,mapping,null,"error");$("modal").scrollTop=scroll;}});
 }
}
$("close").onclick=()=>$("modal").close();$("modal").addEventListener("close",()=>{if(!$("modal").open){deckModalTicket++;activeDeck=null;}});$("thumbs").onclick=()=>{showThumbs=!showThumbs;$("thumbs").textContent=showThumbs?"隱藏官方縮圖":"載入官方縮圖";renderDecks();};$("deckSearch").oninput=renderDecks;
function renderStats(){
 if(!current)return;renderEventStats();const map=new Map(current.decks.map(d=>[d.deck_code,d])),stats=new Map();let n=0;
 for(const r of current.results){const d=map.get(r.deck_code);if(!d)continue;n++;const per=new Map();for(const c of d.cards){const k=c.category+"\0"+c.name_jp;const v=per.get(k)||{name:c.name_jp,category:c.category,total:0};v.total+=c.count;per.set(k,v);}for(const [k,v] of per){const s=stats.get(k)||{...v,total:0,used:0};s.total+=v.total;s.used++;stats.set(k,s);}}
 $("statsNote").textContent="以本場 "+n+" 副已公開且完整的排名牌組為分母；同名同類卡合併不同版本。使用率不是全場勝率；平均投入以有使用該卡的牌組計算。";
 const q=$("cardSearch").value.toLowerCase(),cat=$("category").value,root=$("statsRows");root.replaceChildren();for(const s of [...stats.values()].sort((a,b)=>b.used-a.used||b.total-a.total||a.name.localeCompare(b.name,"ja")).filter(s=>(!cat||s.category===cat)&&matchesName(s.name,q))){const tr=elem("tr");[nameOf(s.name),s.used,(s.used/n*100).toFixed(1)+"%",s.total,(s.total/s.used).toFixed(2)].forEach(x=>tr.append(elem("td",x)));root.append(tr);}
}
$("cardSearch").oninput=renderStats;$("category").onchange=renderStats;
// Single-event statistics: one observation per ranked player, not per distinct deck code.
// Only complete 60-card lists participate in the denominator.
function eventCardStats(snapshot,rankLimit=0){
 const results=Array.isArray(snapshot?.results)?snapshot.results:[],decks=Array.isArray(snapshot?.decks)?snapshot.decks:[];
 const map=new Map(decks.filter(d=>Number(d.total_cards)===60&&Array.isArray(d.cards)&&d.cards.length&&d.cards.every(c=>typeof c.name_jp==="string"&&c.name_jp.trim()&&typeof c.category==="string"&&Number.isSafeInteger(Number(c.count))&&Number(c.count)>0)&&d.cards.reduce((sum,c)=>sum+Number(c.count),0)===60).map(d=>[d.deck_code,d]));
 const rows=new Map();let eligible=0,n=0;
 for(const r of results){
  const rank=Number(r.rank);
  if(rankLimit&&(!Number.isSafeInteger(rank)||rank<1||rank>rankLimit))continue;
  eligible++;const deck=map.get(r.deck_code);if(!deck||!r.deck_code)continue;n++;
  const per=new Map();
  for(const c of deck.cards){
   const k=c.category+"\0"+c.name_jp,old=per.get(k)||{name:c.name_jp,category:c.category,total:0,card:c};
   old.total+=Number(c.count);if(!old.card.image_url&&c.image_url)old.card=c;per.set(k,old);
  }
  for(const [k,v] of per){
   const s=rows.get(k)||{...v,total:0,used:0};
   s.total+=v.total;s.used++;if(!s.card.image_url&&v.card.image_url)s.card=v.card;rows.set(k,s);
  }
 }
 return {n,eligible,rows:[...rows.values()]};
}
function eventStatsOrder(rows,sort){
 return [...rows].sort((a,b)=>{
  const compare=sort==="total"?b.total-a.total:sort==="average"?b.total/b.used-a.total/a.used:sort==="name"?a.name.localeCompare(b.name,"ja"):b.used-a.used;
  return compare||b.used-a.used||b.total-a.total||a.name.localeCompare(b.name,"ja");
 });
}
function renderEventStats(){
 if(!current||$("eventStatsPane").hidden)return;
 const limit=Number($("eventStatsRank").value)||0,{n,eligible,rows}=eventCardStats(current,limit);
 const cat=$("eventStatsCategory").value,q=$("eventStatsSearch").value.trim().toLowerCase(),sort=$("eventStatsSort").value;
 $("eventStatsDeckCount").textContent=n+" / "+eligible+" 副";
 $("eventStatsCardCount").textContent=rows.length+" 種";
 $("eventStatsNote").textContent=(limit?"前 "+limit+" 名":"本場全部已收錄名次")+"：以 "+n+" 副完整 60 張牌組為分母"+(eligible>n?"；"+(eligible-n)+" 筆未公開或未完整，不列入統計":"")+"。同名同類卡合併不同版本；使用率不是全體參賽者使用率；平均投入僅以使用該卡的牌組計算。";
 const root=$("eventStatsRows");root.replaceChildren();
 const filtered=eventStatsOrder(rows,sort).filter(s=>(!cat||s.category===cat)&&matchesName(s.name,q));
 if(!filtered.length){const tr=elem("tr"),td=elem("td",n?"沒有符合搜尋或類別的卡牌":"此名次範圍沒有完整牌組可供統計","muted");td.colSpan=5;tr.append(td);root.append(tr);return;}
 for(const s of filtered){
  const tr=elem("tr"),cell=elem("td"),wrap=elem("div",undefined,"event-stats-card"),label=elem("span",nameOf(s.name));
  const choice=cardDisplayChoice(s.card),fallback=s.card.image_url,url=safeCardImage(choice.url)?choice.url:safeCardImage(fallback)?fallback:null;
  if(url){
   const link=elem("a"),img=elem("img");link.href=url;link.target="_blank";link.rel="noopener noreferrer";link.title="開啟代表卡圖";
   img.src=url;img.alt=displayCardText(nameOf(s.name));img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";
   img.onerror=()=>{if(safeCardImage(fallback)&&img.src!==fallback){img.src=fallback;link.href=fallback;}else link.replaceWith(elem("span","無卡圖","event-stats-noart"));};
   link.append(img);wrap.append(link);
  }else wrap.append(elem("span","無卡圖","event-stats-noart"));
  wrap.append(label);cell.append(wrap);tr.append(cell,elem("td",s.used));
  const rate=s.used/n*100,rateCell=elem("td"),meter=elem("progress",undefined,"event-stats-meter");
  meter.max=100;meter.value=rate;meter.setAttribute("aria-label","使用率 "+rate.toFixed(1)+"%");
  rateCell.append(elem("span",rate.toFixed(1)+"%"),meter);tr.append(rateCell,elem("td",s.total),elem("td",(s.total/s.used).toFixed(2)));root.append(tr);
 }
}
function tab(stats){
 $("deckPane").hidden=!!stats;$("eventStatsPane").hidden=!stats;
 for(const [id,on] of [["tabDeck",!stats],["tabStats",!!stats]]){const b=$(id);b.classList.toggle("active",on);b.setAttribute("aria-selected",String(on));}
 if(stats)renderEventStats();
}
function resetEventStats(){
 $("eventStatsRank").value="0";$("eventStatsCategory").value="";$("eventStatsSearch").value="";$("eventStatsSort").value="used";
 $("eventStatsRows").replaceChildren();$("eventStatsDeckCount").textContent="—";$("eventStatsCardCount").textContent="—";$("eventStatsNote").textContent="";tab(false);
}
$("tabDeck").onclick=()=>tab(false);$("tabStats").onclick=()=>tab(true);
$("eventStatsRank").onchange=renderEventStats;$("eventStatsCategory").onchange=renderEventStats;$("eventStatsSort").onchange=renderEventStats;$("eventStatsSearch").oninput=renderEventStats;
async function complete(id,codes){$("progress").max=Math.max(1,codes.length);$("progress").value=0;let added=0,cached=0;for(const code of codes){await pause();const d=await edge("deck",{event_id:id,deck_code:code});d.cached?cached++:added++;$("progress").value=added+cached;log(code+"：60 張"+(d.cached?"（已有，未重新下載）":"（新增）"));}const s=await edge("finish",{event_id:id});log("新增 "+added+" 副，已存在 "+cached+" 副，待補 "+s.missing+" 副，未公開牌組 "+s.unpublished+" 筆。");await refresh();await loadEvent(id);}
$("resume").onclick=()=>guarded(async()=>{if(role!=="admin"||!current)return;resetLog();await complete(current.event.event_id,current.missing);});
$("verify").onclick=()=>guarded(async()=>{if(role!=="admin"||!current)return;resetLog();const id=current.event.event_id,codes=[...new Set(current.results.map(x=>x.deck_code).filter(codeOK))];if(current.missing.length)throw Error("尚有待補牌組，請先補齊");await complete(id,codes);});

let eventStopRequested=false,eventBatchActive=false,eventKnown=new Map(),scanComplete=false,scanScope=null;
const scanCache=new Map(),SCAN_CACHE_TTL=5*60*1000,SCAN_CACHE_MAX=8;
let scanCachedAt=0,officialPauseUntil=0,officialPauseReason="";
function scanCacheKey(scope){return [scope.from,scope.to,scope.type].join("|");}
function scanCacheSave(scope,direct){
 const key=scanCacheKey(scope);scanCache.delete(key);
 scanCache.set(key,{at:Date.now(),direct,rows:candidates.slice()});
 while(scanCache.size>SCAN_CACHE_MAX)scanCache.delete(scanCache.keys().next().value);
}
function officialAccessError(message,status,kind,seconds=60){
 officialPauseUntil=Math.max(officialPauseUntil,Date.now()+seconds*1000);officialPauseReason=message;
 return Object.assign(Error(message),{status,officialBlocked:true,officialKind:kind});
}
function officialCheckPause(){
 if(Date.now()<officialPauseUntil)throw Object.assign(Error(officialPauseReason+"；請至少 "+Math.ceil((officialPauseUntil-Date.now())/1000)+" 秒後再試"),{officialBlocked:true,officialKind:"cooldown"});
}
function officialBatchMessage(e){
 if(e.officialBlocked)return e.message;
 if(/Official deck HTTP 403|官方 HTTP 403/i.test(e.message))return "日本官方拒絕存取（HTTP 403，可能為安全驗證）；已停止，請稍後再試";
 if(/Official deck HTTP 429|官方 HTTP 429/i.test(e.message))return "日本官方限制查詢頻率（HTTP 429）；已停止，請稍後再試";
 return e.message;
}
function resetBatch(){eventStopRequested=true;eventKnown.clear();scanCache.clear();scanCachedAt=0;scanComplete=false;scanScope=null;scanDefaultRange();$("eventStop").disabled=true;$("batchProgress").textContent="";$("batchSummary").textContent="請先查詢賽事";$("importAll").disabled=true;}
function updateBatchControls(){
 const ready=role==="admin"&&candidates.length>0&&!busy;
 $("importAll").disabled=!ready||!scanScope;$("import").disabled=!ready;$("candidates").disabled=busy;$("eventStop").disabled=!eventBatchActive;
}
function batchCheck(){if(eventStopRequested)throw Object.assign(Error("已暫停"),{stopped:true});if(role!=="admin")throw Object.assign(Error("登入已失效"),{status:401});}
function batchHardStop(e){return e?.officialBlocked||[401,403,429].includes(e?.status)||/\b(?:403|429)\b/.test(String(e?.message||""))||catalogRetryable(e);}
async function eventRetry(fn){
 const delays=[10,30,60];for(let i=0;;i++){batchCheck();try{return await fn();}catch(e){if(eventStopRequested||e.officialBlocked||!catalogRetryable(e)||i>=delays.length)throw e;log("暫時性連線錯誤："+e.message+"；"+delays[i]+"秒後重試（"+(i+1)+"/3）");for(let left=delays[i];left>0;left--){batchCheck();await pause();}}}
}
async function api(path,params){
 officialCheckPause();
 const q=new URLSearchParams(params);log("官方請求："+path+"?"+q);
 let r;try{r=await fetch(API+path+"?"+q,{mode:"cors",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(15000)});}
 catch(e){
  // A blocked cross-origin response is opaque to JavaScript: do not assume every failed fetch is a challenge.
  if(e?.name==="TypeError")throw officialAccessError("日本官方連線或跨網域存取失敗（可能為 Cloudflare 安全驗證；瀏覽器無法確認 HTTP 狀態）",undefined,"cors");
  throw e;
 }
 if(r.status===403){
  const confirmed=r.headers.get("cf-mitigated")==="challenge";
  throw officialAccessError(confirmed?"日本官方暫時限制存取（Cloudflare 安全驗證，HTTP 403）":"日本官方拒絕存取（HTTP 403，可能為 Cloudflare 安全驗證）",403,"forbidden");
 }
 if(r.status===429){
  const raw=r.headers.get("retry-after"),n=raw&&/^\d+$/.test(raw)?Number(raw):raw?Math.ceil((Date.parse(raw)-Date.now())/1000):0;
  throw officialAccessError("日本官方限制查詢頻率（HTTP 429）",429,"rate",Math.max(60,Number.isFinite(n)?n:0));
 }
 if(!r.ok)throw Object.assign(Error("官方 HTTP "+r.status),{status:r.status});
 if(r.headers.get("cf-mitigated")==="challenge")throw officialAccessError("日本官方暫時限制存取（Cloudflare 安全驗證）",403,"challenge");
 const ct=r.headers.get("content-type")||"";
 if(/text\/html/i.test(ct))throw officialAccessError("日本官方回傳網頁而非賽事資料（可能為安全驗證）",undefined,"html");
 const v=await r.json();
 if(v.code===403||v.code==="403")throw officialAccessError("日本官方 API 拒絕存取（403）",403,"forbidden");
 if(v.code===429||v.code==="429")throw officialAccessError("日本官方 API 限制查詢頻率（429）",429,"rate");
 if(v.code!==200)throw Object.assign(Error("API "+v.code),{status:Number(v.code)});
 return v;
}
function requireConsent(){if(role!=="admin"||!$("consent").checked)throw Error("需正式管理者及官方資料使用確認");}
function candidateLabel(e){const date=scanEventDate(e)||"日期不明";const known=eventKnown.get(e.event_holding_id);return [date,e.prefecture_name,e.shop_name,e.event_title].filter(Boolean).join(" ｜ ")+(known?.sync_state==="complete"?"（已完成）":known?"（待補）":"");}
function renderCandidates(){
 const sel=$("candidates"),old=sel.value;sel.replaceChildren();for(const e of candidates){const o=elem("option",candidateLabel(e));o.value=String(e.event_holding_id);sel.append(o);}
 if(candidates.some(e=>String(e.event_holding_id)===old))sel.value=old;
 const done=candidates.filter(e=>eventKnown.get(e.event_holding_id)?.sync_state==="complete").length;
 $("batchSummary").textContent=(scanComplete?(scanCachedAt?"快取清單｜":"查詢完成｜"):eventBatchActive&&busy?"處理中｜":scanScope?(candidates.length?"查詢未完成（可更新已取得候選）｜":"尚未取得候選賽事｜"):"")+"候選 "+candidates.length+" 場；已完成 "+done+" 場；待更新 "+(candidates.length-done)+" 場";updateBatchControls();
}
function scanJapanToday(){const f=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}),parts=Object.fromEntries(f.formatToParts(new Date()).map(x=>[x.type,x.value]));return parts.year+"-"+parts.month+"-"+parts.day;}
function scanValidDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+"T00:00:00Z");return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===s;}
function scanShiftDate(s,days){if(!scanValidDate(s))throw Error("日期格式異常");const d=new Date(s+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
function scanEventDate(e){const raw=String(e?.event_date_params||e?.eventDate?.date||e?.event_date||"").trim();let d="";if(/^\d{8}$/.test(raw))d=raw.slice(0,4)+"-"+raw.slice(4,6)+"-"+raw.slice(6);else{const m=raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|[T\s])/);if(m)d=m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0");}return scanValidDate(d)?d:"";}
function scanEnvDates(envs,id,today){const jp=envs.filter(e=>e.market_code==="JP"&&scanValidDate(e.effective_from)).slice().sort((a,b)=>a.effective_from.localeCompare(b.effective_from));const i=jp.findIndex(e=>e.id===id);if(i<0)throw Error("請先選擇日本環境");const from=jp[i].effective_from,to=jp[i+1]?scanShiftDate(jp[i+1].effective_from,-1):today;return {from,to:to>today?today:to};}
function scanRange(){const today=scanJapanToday(),mode=$("scanMode").value,type=$("scanType").value;if(!["date","env"].includes(mode)||!["all","city","cl"].includes(type))throw Error("查詢方式異常");const range=mode==="env"?scanEnvDates(researchEnvs,$("scanEnv").value,today):{from:$("scanStart").value,to:$("scanEnd").value};if(!scanValidDate(range.from)||!scanValidDate(range.to))throw Error("請選擇有效的開始及結束日期");if(range.from>today||range.from>range.to)throw Error("此環境尚未開始，或開始日期晚於結束日期");if(range.to>today)throw Error("結束日期不可晚於日本今日");const cutoff=typeof researchRetentionCutoff==="function"?researchRetentionCutoff():"";if(cutoff&&range.from<cutoff)throw Error("只保留最近兩彈日本賽事，開始日期不得早於 "+cutoff);return {...range,type};}
function scanRangeUI(){const mode=$("scanMode").value,today=scanJapanToday();$("scanDatePanel").hidden=mode!=="date";$("scanEnvPanel").hidden=mode!=="env";$("scanStart").max=today;$("scanEnd").max=today;const cutoff=typeof researchRetentionCutoff==="function"?researchRetentionCutoff():"";$("scanStart").min=cutoff;$("scanEnd").min=cutoff;try{const x=scanRange();$("scanRangeNote").textContent="日本賽事日期："+x.from+" ～ "+x.to+"（含首尾兩日）；只查詢已公布成績。";}catch(e){$("scanRangeNote").textContent=e.message;}}
function scanInvalidate(){if(busy)return;scanCachedAt=0;scanComplete=false;scanScope=null;candidates=[];$("candidates").replaceChildren();$("batchProgress").textContent="";$("batchSummary").textContent="條件已變更，請先查詢賽事";updateBatchControls();scanRangeUI();}
function scanQuick(days,invalidate=true){const today=scanJapanToday();$("scanMode").value="date";const from=scanShiftDate(today,1-days),cutoff=typeof researchRetentionCutoff==="function"?researchRetentionCutoff():"";$("scanStart").value=cutoff&&from<cutoff?cutoff:from;$("scanEnd").value=today;if(invalidate)scanInvalidate();else scanRangeUI();}
function scanDefaultRange(){$("scanType").value="all";$("scanEnv").value="";scanQuick(7,false);}
function scanPopulateEnv(){const sel=$("scanEnv"),old=sel.value,today=scanJapanToday();const jp=researchRetainedEnvs(researchEnvs,today);sel.replaceChildren(researchOption("","請選擇環境"));for(const e of jp){const o=researchOption(e.id,researchEnvironmentLabel(e)+"（"+e.effective_from+" 起）"+(e.effective_from>today?"｜尚未開始":""));o.disabled=e.effective_from>today;sel.append(o);}sel.value=jp.some(e=>e.id===old&&e.effective_from<=today)?old:(jp.find(e=>e.effective_from<=today)?.id||"");scanRangeUI();}
async function scanOnPage(){try{await loadResearchEnvs(true);if(role==="admin")scanPopulateEnv();}catch(e){$("scanRangeNote").textContent="環境清單讀取失敗："+e.message+"；仍可依日期查詢。";}}
async function readKnownEvents(){
 const found=new Map();for(let offset=0;;offset+=100){batchCheck();const d=await eventRetry(()=>edge("events",{offset}));if(!Array.isArray(d.events))throw Error("已收錄賽事清單異常");let added=0;for(const e of d.events){if(!found.has(e.event_id))added++;found.set(e.event_id,e);}if(d.events.length<100){eventKnown=found;return;}if(!added)throw Error("已收錄賽事分頁重複，停止以免無限查詢");}
}
function scanDateParams(scope){return [["start_date",scope.from.replaceAll("-","/")],["end_date",scope.to.replaceAll("-","/")]];}
function scanFilterMismatch(message){return Object.assign(Error(message),{dateFilterMismatch:true});}
function scanKnownInRange(scope,known){return [...known.values()].filter(e=>e.event_date>=scope.from&&e.event_date<=scope.to&&(scope.type==="all"?[1,2].includes(Number(e.event_type)):Number(e.event_type)===(scope.type==="city"?2:1))&&e.sync_state==="complete").map(e=>Number(e.event_id));}
async function scanOfficialPages(scope,direct){
 candidates=[];renderCandidates();const seen=new Set();let offset=0,total=null,invalid=0;
 const types=scope.type==="city"?["3:2"]:scope.type==="cl"?["3:1"]:["3:1","3:2"];
 for(;;){batchCheck();const params=[["offset",String(offset)],["order","4"],["result_resist","1"],...types.map(t=>["event_type[]",t]),...(direct?scanDateParams(scope):[])];let v;try{v=await eventRetry(()=>api("event_search",params));}catch(e){if(e.status===404&&!eventStopRequested){e.scan404={offset,direct,known:scanKnownInRange(scope,eventKnown).length};}throw e;}batchCheck();if(!Array.isArray(v.event))throw Error("官方賽事清單格式異常");if(Number.isInteger(v.count)&&v.count>=0)total=v.count;if(!v.event.length){if(total!==null&&offset<total)throw Error("官方清單提前結束");break;}
  let added=0;for(const e of v.event){const id=e.event_holding_id;if(!Number.isSafeInteger(id)||id<=0){invalid++;continue;}if(seen.has(id))continue;seen.add(id);added++;const date=scanEventDate(e);if(!date){invalid++;continue;}if(date>=scope.from&&date<=scope.to)candidates.push(e);else if(direct)throw scanFilterMismatch("官方回傳範圍外日期 "+date+"，日期參數未正確生效");}
  offset+=v.event.length;candidates.sort((a,b)=>scanEventDate(b).localeCompare(scanEventDate(a))||b.event_holding_id-a.event_holding_id);renderCandidates();$("progress").max=Math.max(1,total??offset+1);$("progress").value=Math.min(offset,$("progress").max);$("batchProgress").textContent=(direct?"依日期查詢":"完整清單備援")+"｜已檢查 "+offset+(total!==null?" / "+total:"")+" 筆；指定日期符合 "+candidates.length+" 場"+(invalid?"；日期／識別異常 "+invalid+" 筆":"");
  if(!added)throw Error("官方分頁沒有新的賽事，查詢可能不完整");if(total!==null&&offset>=total)break;
  // Existing official endpoint returns 20 per full page. A short final page without a reported count is the end of the list.
  if(total===null&&v.event.length<20){log("官方最後一頁回傳 "+v.event.length+" 筆（未滿 20 筆），結束分頁查詢。");break;}
  await pause();
 }
 if(invalid)throw Error("有 "+invalid+" 筆官方資料日期或識別異常，無法確認範圍完整");
 if(total!==null&&seen.size<total)throw Error("官方分頁有重複或資料變動，請重新查詢");
 if(direct&&scanKnownInRange(scope,eventKnown).some(id=>!seen.has(id)))throw scanFilterMismatch("日期查詢缺少本地已收錄的官方賽事");
}
async function scanCandidates(force=false){
 const epoch=sessionEpoch;
 const previous=scanScope?{key:scanCacheKey(scanScope),rows:candidates.slice(),at:scanCachedAt}:null;
 scanComplete=false;scanCachedAt=0;scanScope=null;candidates=[];$("candidates").replaceChildren();$("batchSummary").textContent="正在查詢賽事…";$("batchProgress").textContent="";$("progress").max=1;$("progress").value=0;
 await loadResearchEnvs(true);batchCheck();if($("scanMode").value==="env")scanPopulateEnv();
 const scope=scanRange();scanScope=scope;const key=scanCacheKey(scope),cached=scanCache.get(key);let direct=true;
 try{
  await readKnownEvents();batchCheck();
  const completeKnown=scanKnownInRange(scope,eventKnown);
  if(!force&&cached&&Date.now()-cached.at<SCAN_CACHE_TTL&&completeKnown.every(id=>cached.rows.some(e=>e.event_holding_id===id))){
   candidates=cached.rows.slice();scanCachedAt=cached.at;scanComplete=true;$("progress").value=$("progress").max;
   const stamp=new Date(cached.at).toLocaleString("zh-TW");
   log("使用 "+stamp+" 的成功查詢快取（5分鐘內），未向日本官方重複送出請求。");
   $("batchProgress").textContent="快取清單｜"+scope.from+" ～ "+scope.to+"｜"+candidates.length+" 場｜官方查詢時間 "+stamp;renderCandidates();return;
  }
  try{await scanOfficialPages(scope,true);}
  catch(e){
   if(eventStopRequested||e.stopped||batchHardStop(e)||(!e.dateFilterMismatch&&![400,422].includes(e.status)))throw e;
   direct=false;log("日期查詢驗證未通過："+e.message+"；改用完整清單備援。");$("batchProgress").textContent="日期查詢未通過驗證，改用完整清單備援…";$("progress").max=1;$("progress").value=0;await pause();batchCheck();await scanOfficialPages(scope,false);
  }
  batchCheck();if(epoch!==sessionEpoch)throw Error("登入已變更");
  scanCacheSave(scope,direct);scanComplete=true;$("progress").value=$("progress").max;log("指定範圍共取得 "+candidates.length+" 筆候選賽事；尚未匯入。");$("batchProgress").textContent="查詢完成（"+(direct?"官方日期篩選":"完整清單備援")+"）｜"+scope.from+" ～ "+scope.to+"｜符合 "+candidates.length+" 場";renderCandidates();
 }catch(e){
  if(epoch===sessionEpoch&&role==="admin"){
   // Preserve candidates from this partial run and the previous same-scope result. Never treat them as a fresh complete list.
   const old=cached?.rows||(previous?.key===key?previous.rows:[]);
   if(old.length){const merged=new Map(old.map(x=>[x.event_holding_id,x]));for(const x of candidates)merged.set(x.event_holding_id,x);candidates=[...merged.values()].sort((a,b)=>scanEventDate(b).localeCompare(scanEventDate(a))||b.event_holding_id-a.event_holding_id);log("已保留相同日期與類型的既有候選；清單可能不完整，需稍後補查。");}
  }
  throw e;
 }
}
async function importOneEvent(id){
 batchCheck();const v=await eventRetry(()=>api("event_result_detail_search",{event_holding_id:String(id),offset:"0",per_page:"64"}));batchCheck();
 if(!Number.isInteger(v.count)||v.count<1||v.count>64||!Array.isArray(v.results)||v.results.length!==v.count)throw Object.assign(Error("排名尚未公布、超過64筆或單頁不完整；不寫入"),{skippable:true});
 const ids=v.results.map(x=>x.player_id);if(ids.some(x=>!x)||new Set(ids).size!==ids.length)throw Object.assign(Error("排名重複或識別碼異常"),{skippable:true});
 const m=v.event;if(!m||typeof m.eventDate?.date!=="string")throw Object.assign(Error("賽事資料不完整"),{skippable:true});
 const e={event_id:id,event_date:m.eventDate.date.slice(0,10),event_type:m.eventTypeId,title:m.event_title,division:m.league,prefecture:m.prefecture_name??"",capacity:m.capacity??null,shop_name:m.shopName??""};
 if(scanScope&&(e.event_date<scanScope.from||e.event_date>scanScope.to||(scanScope.type==="city"&&Number(e.event_type)!==2)||(scanScope.type==="cl"&&Number(e.event_type)!==1)))throw Object.assign(Error("官方詳細資料不在指定查詢範圍內；不寫入"),{skippable:true});
 const results=v.results.map(x=>({rank:x.rank,points:x.point??null,deck_code:x.deck_id||null}));if(results.some(x=>x.deck_code!==null&&!codeOK(x.deck_code)))throw Object.assign(Error("牌組代碼格式異常"),{skippable:true});
 const s=await eventRetry(()=>edge("save",{event_id:id,event:e,results,source_count:v.count}));
 eventSizeSeed([e]);eventKnown.set(id,{...e,sync_state:"partial"});log("排名寫入 "+s.results+" 筆，待補 "+s.missing.length+" 副。");
 batchCheck();requireConsent();await jpprSyncFromEvent(id,v);
 let added=0,cached=0;
 for(const code of s.missing){batchCheck();await pause();batchCheck();try{const d=await eventRetry(()=>edge("deck",{event_id:id,deck_code:code}));d.cached?cached++:added++;log(code+"：60 張"+(d.cached?"（已有）":"（新增）"));}catch(e){if(e.stopped||batchHardStop(e))throw e;log("牌組待補 "+code+"："+e.message);}}
 batchCheck();const state=await eventRetry(()=>edge("finish",{event_id:id}));eventKnown.set(id,{...e,sync_state:state.state});log("完成排名 "+state.results+" 筆；新增 "+added+" 副；已存在 "+cached+" 副；待補 "+state.missing+" 副；未公開 "+state.unpublished+" 筆。");
 return state.state;
}
async function runEventBatch(ids,skipComplete){
 requireConsent();resetLog();eventStopRequested=false;eventBatchActive=true;$("eventStop").disabled=false;let done=0,skipped=0,failed=0,visited=0,interrupted=false,stopReason="";
 $("progress").max=Math.max(1,ids.length);$("progress").value=0;
 try{
  await readKnownEvents();
  for(const id of ids){
   batchCheck();const candidate=candidates.find(x=>x.event_holding_id===id);if(!candidate)continue;
   $("batchProgress").textContent="賽事 "+(visited+1)+" / "+ids.length+" ｜ 完成 "+done+" ｜ 略過 "+skipped+" ｜ 待補／失敗 "+failed+" ｜ "+candidateLabel(candidate);
   if(skipComplete&&eventKnown.get(id)?.sync_state==="complete"){skipped++;log("略過已完成："+candidateLabel(candidate));}
   else{
    log("【"+(visited+1)+"/"+ids.length+"】"+candidateLabel(candidate));
    try{const result=await importOneEvent(id);if(result==="complete")done++;else failed++;}
    catch(e){if(e.stopped||batchHardStop(e))throw e;if(e.skippable)skipped++;else failed++;log((e.skippable?"略過：":"此場待補：")+e.message);}
   }
   visited++;$("progress").value=visited;renderCandidates();if(visited<ids.length)await pause();
  }
 }catch(e){interrupted=true;stopReason=officialBatchMessage(e);log((eventStopRequested||e.stopped?"已暫停：":"批次停止：")+stopReason+"；已保存資料保留。");}
 finally{
  eventBatchActive=false;$("eventStop").disabled=true;
  $("batchProgress").textContent=(interrupted?"已中斷":"批次處理完成")+"｜已處理 "+visited+" / "+ids.length+" 場；完成 "+done+" 場、略過 "+skipped+" 場、待補／失敗 "+failed+" 場。"+(stopReason?" "+stopReason+"；已保存資料保留。":"");
  renderCandidates();
  if(role==="admin"){try{await refresh();}catch(e){log("賽事清單重新讀取失敗："+e.message);}}
 }
}
$("eventStop").onclick=()=>{eventStopRequested=true;$("eventStop").disabled=true;$("batchProgress").textContent="正在暫停；目前已送出的請求完成後停止，已保存資料保留。";};
function scanErrorMessage(e,count){
 if(e.officialBlocked)return officialBatchMessage(e)+"；已停止官方查詢，已保存資料保留。"+(count?"目前 "+count+" 場候選已保留，清單可能不完整。":"")+" 請稍後再試。";
 if(e.scan404){
  const x=e.scan404;
  if(x.offset===0&&x.direct&&x.known===0)return "此期間可能尚無已公布成績的賽事，也可能是官方查詢暫時異常。建議改查最近 30 天，或稍後再試。";
  if(x.offset===0)return "官方暫時無法提供賽事清單，請稍後重新查詢。";
  return "官方未提供下一頁賽事資料；已取得 "+count+" 場候選，仍可更新，其他賽事需另行補查。";
 }
 return "查詢未完成："+e.message+"；"+(count?"可更新已取得的單場或全部候選，尚未查到的賽事需另行補查。":"尚未取得候選賽事，請重新查詢。");
}
function scanClick(force=false){return guarded(async()=>{requireConsent();resetLog();eventStopRequested=false;eventBatchActive=true;$("eventStop").disabled=false;try{await scanCandidates(force);}catch(e){scanComplete=false;$("batchProgress").textContent=eventStopRequested?"已暫停查詢，已取得的候選保留。":scanErrorMessage(e,candidates.length);log((eventStopRequested?"已暫停：":"查詢停止：")+(e.scan404&&!eventStopRequested?scanErrorMessage(e,candidates.length)+"（原始錯誤："+e.message+"）":officialBatchMessage(e)+"；已取得的候選保留。"));}finally{eventBatchActive=false;$("eventStop").disabled=true;renderCandidates();}});}
$("scan").onclick=()=>scanClick(false);
$("scanForce").onclick=()=>scanClick(true);
$("import").onclick=()=>guarded(async()=>{const id=Number($("candidates").value);if(!candidates.some(e=>e.event_holding_id===id))throw Error("請先查詢並選擇賽事");await runEventBatch([id],false);});
$("importAll").onclick=()=>{if(busy||!candidates.length||!scanScope)return;const ids=candidates.map(e=>e.event_holding_id),pending=ids.filter(id=>eventKnown.get(id)?.sync_state!=="complete").length;const warning=scanComplete?"":"注意：本次查詢尚未完成，只會更新目前已取得的候選，可能還有其他賽事需要補查。\n\n";if(confirm(warning+"一次處理目前 "+ids.length+" 場候選賽事（待更新 "+pending+" 場）？已完成賽事自動略過；需保持網頁開啟，可隨時暫停。"))guarded(()=>runEventBatch(ids,true));};

for(const id of ["scanMode","scanType","scanStart","scanEnd","scanEnv"])$(id).onchange=scanInvalidate;
for(const days of [1,2,7,14,30])$("scan"+days).onclick=()=>scanQuick(days);
scanDefaultRange();
// Persist the Supabase session across browser/PWA restarts, not the password.
function sessionRecord(value){
 try{const s=JSON.parse(value||"null");return s&&typeof s.access_token==="string"&&s.access_token&&typeof s.refresh_token==="string"&&s.refresh_token&&Number.isFinite(s.expires_at)?s:null;}catch{return null;}
}
function writeSession(s){
 const raw=JSON.stringify(s);
 try{localStorage.setItem(SESSION_KEY,raw);try{sessionStorage.removeItem(SESSION_KEY);}catch{}return true;}catch{}
 try{sessionStorage.setItem(SESSION_KEY,raw);}catch{}return false;
}
function saveSession(){
 if(!canResearch()||!credential?.Authorization||!refreshToken||!Number.isFinite(expiresAt))return;
 writeSession({access_token:credential.Authorization.slice(7),refresh_token:refreshToken,expires_at:expiresAt});
}
function readSession(){
 try{const s=sessionRecord(localStorage.getItem(SESSION_KEY));if(s)return s;}catch{}
 try{const legacy=sessionRecord(sessionStorage.getItem(SESSION_KEY));if(legacy){writeSession(legacy);return legacy;}}catch{}
 return null;
}
function clearSession(){for(const name of ["localStorage","sessionStorage"]){try{window[name].removeItem(SESSION_KEY);}catch{}}}
function authSessionId(token){
 try{const part=token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");return JSON.parse(atob(part)).session_id||null;}catch{return null;}
}
function adoptSession(s){credential={Authorization:"Bearer "+s.access_token};refreshToken=s.refresh_token;expiresAt=s.expires_at;}
function matchingSession(s){const id=authSessionId(credential?.Authorization?.slice(7)||"");return !!s&&(s.refresh_token===refreshToken||!!id&&id===authSessionId(s.access_token));}
async function refreshCredential(){
 if(!credential?.Authorization||!refreshToken)return;
 if(refreshInFlight)return refreshInFlight;
 const epoch=sessionEpoch;
 const work=async()=>{
  if(epoch!==sessionEpoch||!credential?.Authorization)return;
  const saved=readSession();if(matchingSession(saved)&&saved.refresh_token!==refreshToken)adoptSession(saved);
  if(Date.now()<expiresAt-90000)return;
  const sent=refreshToken,wasSaved=matchingSession(readSession());
  const r=await fetch(BASE+"/auth/v1/token?grant_type=refresh_token",{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json"},body:JSON.stringify({refresh_token:sent}),signal:AbortSignal.timeout(15000)});
  let d;try{d=await r.json();}catch{d={};}if(epoch!==sessionEpoch)return;
  const latest=readSession();
  if(!r.ok||!d.access_token){
   if(matchingSession(latest)&&latest.refresh_token!==sent){adoptSession(latest);return;}
   const invalid=[401,403].includes(r.status)||r.status===400&&["refresh_token_not_found","refresh_token_already_used","session_not_found","session_expired","invalid_grant"].includes(d.error_code||d.code||d.error);
   if(invalid){resetLocalLogin();throw Object.assign(Error("登入已逾期，請重新登入"),{status:r.status});}
   throw Object.assign(Error("登入服務暫時無法連線，請稍後再試"),{status:r.status===400?503:r.status});
  }
  if(wasSaved&&!matchingSession(latest)){resetLocalLogin(false);throw Error("登入狀態已變更，請重新開啟網頁");}
  adoptSession({access_token:d.access_token,refresh_token:d.refresh_token||sent,expires_at:Date.now()+Number(d.expires_in||3600)*1000});
  if(canResearch()||wasSaved)writeSession({access_token:credential.Authorization.slice(7),refresh_token:refreshToken,expires_at:expiresAt});
 };
 const task=(async()=>{if(navigator.locks?.request)return navigator.locks.request(SESSION_KEY,{mode:"exclusive"},work);return work();})();
 refreshInFlight=task;
 try{await task;}finally{if(refreshInFlight===task)refreshInFlight=null;}
}
let restoreInFlight=null;
async function restoreSession(){
 if(restoreInFlight)return restoreInFlight;
 if(credential)return;
 const s=readSession();if(!s)return;
 const task=(async()=>{refreshToken=s.refresh_token;expiresAt=s.expires_at;await login({Authorization:"Bearer "+s.access_token});})();
 restoreInFlight=task;try{await task;}finally{if(restoreInFlight===task)restoreInFlight=null;}
}
function resumeAuth(){
 if(document.visibilityState==="hidden"||navigator.onLine===false||busy)return;
 if(credential?.Authorization){refreshCredential().catch(()=>{});return;}
 if(!credential&&!authInteractive)restoreSession().catch(()=>{});
}
window.addEventListener("pageshow",e=>{if(e.persisted&&!credential&&!new URL(location.href).searchParams.has("code"))authInteractive=false;if(!authInteractive){resumeAuth();checkSiteRelease();}});
window.addEventListener("online",resumeAuth);
document.addEventListener("visibilitychange",()=>{resumeAuth();if(document.visibilityState==="visible")checkSiteRelease();});
window.addEventListener("storage",e=>{
 if(e.key!==SESSION_KEY&&e.key!==null)return;
 const saved=readSession();
 if(!credential?.Authorization){if(!credential&&!authInteractive&&saved)resumeAuth();return;}
 if(!saved){resetLocalLogin(false);return;}
 if(matchingSession(saved)){if(!refreshInFlight)adoptSession(saved);return;}
 location.reload();
});
async function catalog(action,payload={}){
 await refreshCredential();
 if(!credential)throw Error("請先登入");
 const r=await fetch(BASE+"/functions/v1/jp-card-catalog",{method:"POST",headers:{"Content-Type":"application/json",...credential},body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(45000)});
 let v;try{v=await r.json();}catch(e){if(r.ok)throw e;v={};}if(!r.ok)throw Object.assign(Error("卡牌庫 HTTP "+r.status+"："+(v.error||v.message||"操作失敗")),{status:r.status});return v;
}

function catalogRetryable(e){
 const msg=String(e?.message||"");
 // A wrapped official access denial/rate limit is not a transient server error.
 if([400,401,403,404,429].includes(e?.status)||/\b(?:403|429)\b/.test(msg))return false;
 return [502,503,504,408].includes(e?.status)||e?.name==="TimeoutError"||e?.name==="AbortError"||/failed to fetch|networkerror|network error|load failed|connection reset|timed?\s*out|timeout|fetch failed|error sending request|\b(?:502|503|504|408)\b/i.test(msg);
}
async function catalogWithRetry(action,payload={}){
 const delays=[10,30,60];
 const title=$("catalogRunLabel").textContent,detail=$("catalogRunDetail").textContent;
 for(let attempt=0;;attempt++){
  if(catalogStop)throw Error("已暫停");
  try{const result=await catalog(action,payload);if(attempt){clog("連線恢復，繼續更新。");if(!catalogStop){$("catalogRunLabel").textContent=title;$("catalogRunDetail").textContent=detail;}}return result;}
  catch(e){
   if(catalogStop||!catalogRetryable(e)||attempt>=delays.length)throw e;
   const seconds=delays[attempt];
   clog("暫時性錯誤："+e.message+"；等待 "+seconds+" 秒後第 "+(attempt+1)+" / 3 次重試。");
   $("catalogRunLabel").textContent="連線異常，等待自動重試";
   for(let left=seconds;left>0&&!catalogStop;left--){$("catalogRunDetail").textContent="第 "+(attempt+1)+" / 3 次重試：剩餘 "+left+" 秒；已存資料保留。";await pause();}
  }
 }
}

async function loadCatalogMapping(){
 const snapshot=current;if(!snapshot)return;const ticket=++eventMappingTicket,epoch=sessionEpoch;
 const valid=()=>ticket===eventMappingTicket&&epoch===sessionEpoch&&current===snapshot;
 const ids=[...new Set(snapshot.decks.flatMap(d=>d.cards.map(c=>String(c.card_id))))].filter(x=>/^\d{1,10}$/.test(x)),names=[...new Set(snapshot.decks.flatMap(d=>d.cards.map(c=>c.name_jp)))].sort((a,b)=>a.localeCompare(b,"ja"));
 const byId=new Map(),byName=new Map(),manual=new Map(),tasks=[];
 const n=Math.max(Math.ceil(ids.length/300),Math.ceil(names.length/40));
 for(let i=0;i<n;i++)tasks.push({ids:ids.slice(i*300,(i+1)*300),names:names.slice(i*40,(i+1)*40)});
 let next=0,failed=0;
 async function worker(){while(valid()&&next<tasks.length){const task=tasks[next++];try{let v;try{v=await catalog("lookup",task);}catch(e){if(!valid()||(![500,502,503,504,408].includes(e.status)&&!catalogRetryable(e)))throw e;await new Promise(r=>setTimeout(r,1000));if(!valid())return;v=await catalog("lookup",task);}if(!valid())return;for(const m of v.exact||[])byId.set(String(m.jp_card_id),m);for(const m of v.officialNames||[])byName.set(m.jp_name,{zh:m.zh_name});for(const m of v.manual||[])manual.set(m.jp_name,m.zh_name);}catch(e){if(valid()){failed++;log("卡牌對照部分讀取失敗："+e.message);}}}}
 $("eventMappingStatus").textContent="繁中對照載入中…";
 await Promise.all(Array.from({length:Math.min(3,tasks.length)},()=>worker()));
 if(!valid())return;
 catalogById=byId;catalogByName=byName;manualNames=manual;renderManualOptions();
 $("eventMappingStatus").textContent=failed?"部分對照讀取失敗，保留已取得資料及日文原名":"";
}
function renderManualOptions(){
 const select=$("manualPick"),old=select.value;select.replaceChildren(elem("option","選擇本場卡名"));
 select.firstChild.value="";for(const name of uniqueNames()){const e=entry(name),o=elem("option",name+(e?" — "+e.zh:"（待對照）"));o.value=name;select.append(o);}select.value=old;
}
$("manualPick").onchange=()=>{const name=$("manualPick").value;$("manualJp").value=name;$("manualZh").value=displayCardText(manualNames.get(name)||"");};
function manualWrite(remove){guarded(async()=>{const jp=$("manualJp").value.trim(),zh=remove?"":$("manualZh").value.trim();if(!jp||(!remove&&!zh)){ $("manualStatus").textContent="請填寫日文原名及繁中暫譯";return;}try{await catalog("manual",{jp_name:jp,zh_name:zh});$("manualStatus").textContent=remove?"暫譯已移除":"暫譯已儲存，官方名稱仍優先";await refreshCatalogConsumers();}catch(e){$("manualStatus").textContent=e.message;}});}
$("manualSave").onclick=()=>manualWrite(false);$("manualDelete").onclick=()=>manualWrite(true);
function clog(x){$("catalogLog").textContent+="\n"+x;$("catalogLog").scrollTop=$("catalogLog").scrollHeight;}
async function readCatalogStatus(retry=false){
 catalogStatus=await (retry?catalogWithRetry:catalog)("status");
 $("catalogJp").textContent=catalogStatus.jp;$("catalogTw").textContent=catalogStatus.tw;$("catalogMapped").textContent=catalogStatus.matched;$("catalogNameMatched").textContent=catalogStatus.nameMatched??"—";$("catalogRepairPending").textContent="待檢查資料："+(catalogStatus.repairPending??"—")+" 張";
 $("catalogSync").textContent=catalogStatus.sync.some(x=>x.scope==="standard")?catalogStatus.sync.filter(x=>x.scope==="standard").map(x=>(x.region==="jp"?"日本":"台灣")+(x.scope==="standard"?"":" "+x.scope)+"："+(x.state==="complete"?"清單檢查完成":"初次匯入／更新未完成")+"；最後進度 "+time(x.last_sync_at)).join(" ｜ "):"尚未開始匯入";
}

function catalogSamplePages(last){return [...new Set([1,Math.ceil(last/4),Math.ceil(last/2),Math.ceil(last*3/4),last])];}
function catalogMonth(value){const n=Date.parse(value||"");return Number.isFinite(n)?new Date(n+8*3600000).toISOString().slice(0,7):"";}
function catalogSameIds(a,b){if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length)return false;const x=a.slice().sort(),y=b.slice().sort();return x.every((v,i)=>v===y[i]);}
function catalogQuickEligible(old,first,products,now=new Date().toISOString()){
 const b=old?.quick_baseline;
 return !!(old?.state==="complete"&&b&&old.last_page===first.last&&b.last===first.last&&Number.isInteger(first.total)&&first.total>0&&b.total===first.total&&catalogMonth(old.last_sync_at)===catalogMonth(now)&&catalogSameIds(b.products,products)&&catalogSamplePages(first.last).every(p=>Array.isArray(b.samples?.[p]))&&catalogSameIds(b.samples[1],first.ids)&&first.missing.length===0);
}
async function catalogQuickTaiwan(){
 $("catalogRunLabel").textContent="台灣快速更新：比對完整官方卡牌 ID";
 let v=await catalogWithRetry("quick_tw");
 if(!v.supported){clog("台灣快速清單未通過交叉核對："+v.reason+"；改用完整比對。");return null;}
 const initial=v.missing.length,total=v.total;let added=0,cached=0;
 $("catalogProgress").max=Math.max(1,initial);$("catalogProgress").value=0;
 const describe=()=>{$("catalogRunDetail").textContent="官方完整清單 "+total+" 張；待補 "+initial+" 張；本次新增 "+added+" 張；既有 "+(total-initial)+" 張";};
 describe();
 for(const id of v.missing){
  if(catalogStop)break;await pause();if(catalogStop)break;
  const d=await catalogWithRetry("card",{region:"tw",scope:"standard",id});
  if(d.cached)cached++;else{added++;clog(id+" "+d.name);$("catalogTw").textContent=Number($("catalogTw").textContent)+1;}
  $("catalogProgress").value=added+cached;$("catalogPercent").textContent=Math.floor((added+cached)/Math.max(1,initial)*100)+"%";describe();
 }
 if(catalogStop)return;
 if(initial){v=await catalogWithRetry("quick_tw");if(!v.supported||v.missing.length){clog("完整清單已變動或仍有缺漏，改用完整比對。");return null;}}
 if(catalogStop)return;
 $("catalogProgress").value=Math.max(1,initial);$("catalogPercent").textContent="100%";
 const summary="完整 ID 比對 "+v.total+" 張；僅交叉核對首頁，略過 "+Math.max(0,v.last-1)+" 頁";
 clog("台灣 "+summary+"；新增 "+added+" 張。");$("catalogRunLabel").textContent="台灣快速更新完成";$("catalogRunDetail").textContent=summary;
 return {region:"tw",added,cached:Math.max(0,v.total-added),summary};
}
async function catalogUpdate(region,mode="quick"){
 const scope="standard",label=region==="jp"?"日本":"台灣";
 await readCatalogStatus(true);
 const old=catalogStatus.sync.find(x=>x.region===region&&x.scope===scope);
 if(mode==="quick"&&region==="tw"){const q=await catalogQuickTaiwan();if(q||catalogStop)return q;}
 let products=[];if(region==="jp"){try{products=(await catalogWithRetry("quick_jp_products")).products;}catch(e){if(catalogStop||!catalogRetryable(e)&&/403|429/.test(e.message))throw e;clog("日本商品清單無法確認，改用完整比對："+e.message);}}
 if(region==="jp"&&!products.length)clog("日本商品系列清單未能辨識；快速檢查改以官方卡牌總數及關鍵頁比對。");
 const first=await catalogWithRetry("list",{region,scope,page:1});
 if(!Array.isArray(first.missing)||!Number.isInteger(first.last)||first.last<1||first.last>1500)throw Error("新版卡牌庫 API 尚未就緒或官方頁數異常");
 const last=first.last;
 if(region==="jp"&&mode==="quick"&&catalogQuickEligible(old,first,products)){
  const samplePages=catalogSamplePages(last);let ok=true;
  for(const page of samplePages.slice(1)){
   await pause();if(catalogStop)return;
   const v=await catalogWithRetry("list",{region,scope,page});
   if(v.last!==last||v.total!==first.total||v.missing.length||!catalogSameIds(v.ids,old.quick_baseline.samples[page])){ok=false;clog("日本第 "+page+" 頁與完整基準不同，改用完整比對。");break;}
  }
  if(ok&&!catalogStop){
   const summary="抽查 "+samplePages.length+" / "+last+" 頁"+(products.length?"及官方商品清單":"（商品系列清單未能辨識）")+"，未發現卡牌清單變動；略過 "+(last-samplePages.length)+" 頁";
   clog("日本 "+summary);$("catalogProgress").max=last;$("catalogProgress").value=last;$("catalogPercent").textContent="100%";$("catalogRunLabel").textContent="日本快速檢查完成";$("catalogRunDetail").textContent=summary+"（非完整比對）";
   return {region,added:0,cached:0,summary};
  }
 }
 if(mode==="quick"){const b=old?.quick_baseline;const reason=old?.state!=="complete"?"有未完成進度":!b?"尚無完整基準":catalogMonth(old.last_sync_at)!==catalogMonth(new Date().toISOString())?"跨月完整回查":old.last_page!==last||b.total!==first.total?"卡牌總數或頁數變動":!catalogSameIds(b.products,products)?"商品清單變動":"關鍵頁或基準不一致";clog(label+"："+reason+"，執行完整比對。");}
 const samplePages=new Set(catalogSamplePages(last)),samples={},allIds=new Set();let baselineOK=Number.isInteger(first.total)&&first.total>0;
 // If the official page count changed, start a fresh sweep.
 const resume=old?.state==="pending"&&old.last_page===last&&Number.isInteger(old.next_page)&&old.next_page>1&&old.next_page<=last?old.next_page:1;
 let added=0,cached=0,checked=0,finalIds=null;
 if(resume>1)clog(label+" 從第 "+resume+" 頁續傳，完成後再核對第 1～"+(resume-1)+" 頁。");
 const queue=[...Array.from({length:last-resume+1},(_,i)=>resume+i),...Array.from({length:resume-1},(_,i)=>i+1)];
 for(const page of queue){
  if(catalogStop)break;
  const verify=page<resume;
  // Page 1 is freshly fetched during the prefix sweep, not reused after a long import.
  const v=page===1&&resume===1?first:await catalogWithRetry("list",{region,scope,page});
  if(!Array.isArray(v.missing)||v.last!==last)throw Error("官方清單頁數已變更，請重新開始更新");
  if(region==="jp"){if(v.total!==first.total)baselineOK=false;for(const id of v.ids)allIds.add(id);if(samplePages.has(page))samples[page]=v.ids.slice();}
  clog(label+(verify?" 回查":"")+" 第 "+page+" / "+last+" 頁：新增候選 "+v.missing.length+"、已有 "+(v.ids.length-v.missing.length));
  cached+=v.ids.length-v.missing.length;
  $("catalogProgress").max=last;$("catalogProgress").value=checked;
  $("catalogRunLabel").textContent=label+(verify?"卡牌庫回查中":"卡牌庫更新中");
  $("catalogPercent").textContent=Math.floor(checked/last*100)+"%";
  const describe=()=>{$("catalogRunDetail").textContent=(verify?"回查":"清單")+" "+page+" / "+last+" 頁；本次新增 "+added+" 張；已略過 "+cached+" 張";};
  describe();
  for(const id of v.missing){
   if(catalogStop)break;await pause();if(catalogStop)break;
   const d=await catalogWithRetry("card",{region,scope,id});d.cached?cached++:added++;
   if(!d.cached){clog(id+" "+d.name+(d.number?" "+d.number:"（無可用印刷編號）"));const countId=region==="jp"?"catalogJp":"catalogTw";$(countId).textContent=Number($(countId).textContent)+1;}
   describe();
  }
  if(catalogStop)break;
  // Do not mark the region complete until the earlier pages have been rechecked.
  if(page===last){finalIds=v.ids;}
  else if(!verify){const done=await catalogWithRetry("finish",{region,scope,page,last,ids:v.ids});if(done.next_page!==page+1||done.complete)throw Error("官方進度回傳異常");}
  checked++;
  $("catalogProgress").value=checked;$("catalogPercent").textContent=Math.floor(checked/last*100)+"%";
  if(checked<last)await pause();
 }
 if(catalogStop){clog("已暫停；下次從已儲存的未完成頁接續，已存在卡片不重抓。");$("catalogRunLabel").textContent="已暫停，可再次按更新繼續";return;}
 if(checked!==last||!finalIds)throw Error("清單檢查未完成");
 // Final checkpoint is idempotent, including a lost HTTP response.
 const baseline=region==="jp"&&baselineOK&&allIds.size===first.total?{last,total:first.total,samples,products}:null;
 const done=await catalogWithRetry("finish",{region,scope,page:last,last,ids:finalIds,baseline});
 if(!done.complete)throw Error("清單完成狀態異常");
 if(region==="jp")clog(baseline?"日本快速更新基準已建立（"+allIds.size+" 張、"+samplePages.size+" 個關鍵頁）。":"日本未建立快速基準：本次完整掃描的唯一 ID 數與官方總數不符。");
 $("catalogProgress").value=last;$("catalogPercent").textContent="100%";
 clog(label+" 全部清單檢查完成；新增 "+added+" 張，已有 "+cached+" 張。");
 $("catalogRunLabel").textContent=label+" 更新完成："+(added?"新增 "+added+" 張":"無新卡牌");
 $("catalogRunDetail").textContent="已檢查全部清單；新增 "+added+" 張，略過 "+cached+" 張既有卡牌。";
 return {region,added,cached,summary:"完整比對 "+last+" 頁"};
}
async function refreshCatalogConsumers(){
 if(role!=="admin")return;
 quickDeckCache.clear();deckDisplayCache.clear();deckModalTicket++;eventMappingTicket++;
 if(typeof browserInvalidate==="function")browserInvalidate();
 if(typeof ruleInvalidateCatalog==="function")ruleInvalidateCatalog();
 if(typeof researchInvalidateCatalog==="function")researchInvalidateCatalog();
 if(current){await loadCatalogMapping();renderDetail();}
 if($("modal").open&&activeDeck?.r)await openBrowserDeck(activeDeck.r);
 if(activePage==="jp"&&typeof renderEventBrowser==="function")renderEventBrowser();
 clog("已更新卡名與卡圖對照，清除舊牌組及分析快取。");
}
function runCatalog(regions){guarded(async()=>{
 if(role!=="admin"){$("catalogRunLabel").textContent="僅管理者可更新卡牌庫";return;}
 if(!$("catalogConsent").checked){if(!confirm("首次使用確認：請確認你有權依官方資料使用規範收錄卡牌資料。確認後此瀏覽器將記住設定。是否確認並開始更新？")){$("catalogRunLabel").textContent="已取消更新";return;}$("catalogConsent").checked=true;$("catalogConsent").onchange();}
 const mode=$("catalogUpdateMode").value==="full"?"full":"quick";
 catalogStop=false;$("catalogStop").disabled=false;$("catalogLog").textContent="開始："+time(new Date());$("catalogProgress").value=0;$("catalogPercent").textContent="0%";$("catalogRunLabel").textContent="正在檢查官方清單";$("catalogRunDetail").textContent="";
 try{const finished=[];for(const region of regions){if(catalogStop)break;const result=await catalogUpdate(region,mode);if(result){finished.push(result);if(!catalogStop){$("catalogRunLabel").textContent="正在同步"+(region==="jp"?"日本":"台灣")+"官方環境…";try{const v=await syncResearchEnvironment(region.toUpperCase());result.environmentSummary=v.summary;result.environmentWarning=v.warnings.length>0;clog(v.summary);for(const w of v.warnings)clog(w);}catch(e){result.environmentSummary="環境同步失敗："+e.message;result.environmentWarning=true;clog(result.environmentSummary);}}}}if(!catalogStop&&regions.length===1&&regions[0]==="jp"&&finished.length===1){$("catalogRunLabel").textContent="正在檢查台灣官方商品名稱（不下載台灣卡牌）…";try{const v=await syncResearchEnvironment("TW");finished[0].environmentSummary+="；"+v.summary;finished[0].environmentWarning=finished[0].environmentWarning||v.warnings.length>0;clog(v.summary);for(const w of v.warnings)clog(w);}catch(e){finished[0].environmentWarning=true;finished[0].environmentSummary+="；台灣商品名稱待確認："+e.message;clog("台灣商品名稱待確認："+e.message);}}
 if(!catalogStop&&finished.length===regions.length){$("catalogRunLabel").textContent=(regions.length===2?"兩地卡牌庫":"卡牌庫")+"更新完成"+(finished.some(x=>x.environmentWarning)?"（環境同步有提醒）":"");$("catalogRunDetail").textContent=finished.map(x=>(x.region==="jp"?"日本":"台灣")+"：新增 "+x.added+" 張"+(x.summary?"；"+x.summary:"；略過 "+x.cached+" 張")+(x.environmentSummary?"；"+x.environmentSummary:"")).join(" ｜ ");}else if(catalogStop){$("catalogRunLabel").textContent="已暫停，已保存資料保留";}}
 catch(e){if(catalogStop){clog("已暫停；已保存資料保留。");$("catalogRunLabel").textContent="已暫停，可再次按更新繼續";}else{clog("停止："+e.message+"；已保存資料保留。");$("catalogRunLabel").textContent="更新中斷："+e.message;$("catalogRunDetail").textContent="請再次按更新，從已保存進度繼續。";}}
 finally{$("catalogStop").disabled=true;try{await refreshCatalogConsumers();}catch(e){clog("對照刷新提醒："+e.message);}try{await readCatalogStatus();}catch(e){clog(e.message);}}
});}
$("catalogStop").onclick=()=>{catalogStop=true;$("catalogStop").disabled=true;$("catalogRunLabel").textContent="正在暫停，已送出的請求完成後停止";};
$("updateJp").onclick=()=>runCatalog(["jp"]);$("updateTw").onclick=()=>runCatalog(["tw"]);$("updateBoth").onclick=()=>runCatalog(["jp","tw"]);
$("catalogMissingDeckCards").onclick=()=>guarded(async()=>{
 if(role!=="admin")return;
 if(!$("catalogConsent").checked){if(!confirm("請確認有權依官方資料使用規範收錄卡牌資料，是否開始補齊？"))return;$("catalogConsent").checked=true;$("catalogConsent").onchange();}
 catalogStop=false;$("catalogStop").disabled=false;$("catalogLog").textContent="補齊牌組缺漏卡牌："+time(new Date());$("catalogProgress").value=0;$("catalogPercent").textContent="0%";$("catalogRunLabel").textContent="比對歷史牌組卡片 ID";$("catalogRunDetail").textContent="";
 let added=0,skipped=0,checked=0,total=0;
 try{
  const v=await catalogWithRetry("missing_deck_cards");
  if(!Array.isArray(v.rows)||v.rows.length>500||v.rows.some(x=>!/^\d{1,10}$/.test(String(x.card_id))))throw Error("缺漏清單格式異常");
  const rows=v.rows;total=rows.length;$("catalogProgress").max=Math.max(1,total);
  for(const row of rows){
   if(catalogStop)break;await pause();if(catalogStop)break;
   $("catalogRunLabel").textContent="補齊日本牌組缺漏卡牌";$("catalogRunDetail").textContent=checked+" / "+total+"；正在核對 "+row.name+"（"+row.card_id+"）";
   try{const x=await catalogWithRetry("editor_source",{market:"JP",id:String(row.card_id),allow_partial:false});if(!x.cached){added++;clog("新增 "+row.card_id+" "+x.name);}}
   catch(e){if(/官方 HTTP 404|效果尚未完整辨識/.test(String(e.message))){skipped++;clog("待確認 "+row.card_id+"："+e.message);}else throw e;}
   checked++;$("catalogProgress").value=checked;$("catalogPercent").textContent=Math.floor(checked/total*100)+"%";
  }
  if(!catalogStop){$("catalogRunLabel").textContent="缺漏卡牌補查完成";$("catalogProgress").value=Math.max(1,total);$("catalogPercent").textContent="100%";}else $("catalogRunLabel").textContent="已暫停，已收錄資料保留";
  $("catalogRunDetail").textContent="本次新增 "+added+" 張、待確認 "+skipped+" 張；繁中對照由既有快取排程更新。";
 }catch(e){$("catalogRunLabel").textContent=catalogStop?"已暫停":"補查中斷："+e.message;$("catalogRunDetail").textContent="本次新增 "+added+" 張；下次只補尚未收錄的卡片。";clog(e.message);}
 finally{$("catalogStop").disabled=true;try{await refreshCatalogConsumers();await readCatalogStatus();}catch(e){clog(e.message);}}
});


function runCatalogRepair(){guarded(async()=>{
 if(role!=="admin")return;
 if(!$("catalogConsent").checked){if(!confirm("請確認你有權依官方資料使用規範補查卡牌資料。是否開始修復？"))return;$("catalogConsent").checked=true;$("catalogConsent").onchange();}
 catalogStop=false;$("catalogStop").disabled=false;$("catalogLog").textContent="修復開始："+time(new Date());$("catalogRunLabel").textContent="正在檢查待修復資料";$("catalogProgress").value=0;$("catalogPercent").textContent="0%";
 let completed=0,changed=0,unresolved=0,total=0;
 try{
  await readCatalogStatus(true);total=catalogStatus.repairPending;
  if(!Number.isInteger(total)||total<0)throw Error("新版修復 API 尚未就緒");
  $("catalogProgress").max=Math.max(1,total);
  while(!catalogStop){
   const {pending}=await catalogWithRetry("repair_list");if(!Array.isArray(pending))throw Error("修復清單格式異常");if(!pending.length)break;
   for(const item of pending){
    if(catalogStop)break;await pause();if(catalogStop)break;
    $("catalogRunLabel").textContent="台灣卡牌資料修復中";$("catalogRunDetail").textContent="正在核對 "+item.name+"（"+item.card_id+"）";
    const d=await catalogWithRetry("repair",{id:item.card_id});
    if(!d.cached){if(d.changed)changed++;if(!d.verified)unresolved++;clog(d.id+" "+d.name+"："+(d.set_code||"仍無系列代碼")+(d.verified?"":"（未能確認系列）"));}
    completed++;$("catalogProgress").value=Math.min(completed,total);$("catalogPercent").textContent=(total?Math.min(100,Math.floor(completed/total*100)):100)+"%";
    $("catalogRepairPending").textContent="待檢查資料："+Math.max(0,total-completed)+" 張";
    $("catalogRunDetail").textContent="本次核對 "+completed+" / "+total+" 張；修正系列 "+changed+" 張；未確認系列 "+unresolved+" 張";
   }
  }
  if(catalogStop){$("catalogRunLabel").textContent="已暫停，再按修復即可接續";clog("已暫停，已核對的資料保留。");}
  else{$("catalogRunLabel").textContent="既有卡牌核對完成";$("catalogProgress").value=Math.max(1,total);$("catalogPercent").textContent="100%";$("catalogRunDetail").textContent="本次核對 "+completed+" 張；修正系列 "+changed+" 張；未確認系列 "+unresolved+" 張。";}
 }catch(e){$("catalogRunLabel").textContent=catalogStop?"已暫停，再按修復即可接續":"修復中斷："+e.message;clog("停止："+e.message+"；已保存資料保留。");}
 finally{$("catalogStop").disabled=true;try{await refreshCatalogConsumers();}catch(e){clog("對照刷新提醒："+e.message);}try{await readCatalogStatus();}catch(e){clog(e.message);}}
});}
$("catalogRepair").onclick=runCatalogRepair;

$("catalogRefresh").onclick=()=>guarded(async()=>{await readCatalogStatus();await refreshCatalogConsumers();clog("已重新讀取即時對照結果。");});

const PAGE_INFO={members:["資料管理","會員權限管理","管理 Google Email 白名單。"],players:["牌組研究","選手研究","查閱台灣、日本與國際已收錄賽事履歷。"],twPlayerProfile:["選手研究","台灣選手詳情","查看歷史賽事、逐輪對戰、常用牌組與牌組圖片。"],twPlayerDeck:["選手研究","完整牌組","查看台灣選手已保存的牌組圖片與代碼。"],jpPlayerProfile:["選手研究","日本選手詳情","查閱已收錄的公開成績及牌組。"],playerProfile:["選手研究","選手詳情","歷史賽事、完整牌組與對戰紀錄。"],playerDeck:["選手研究","完整牌組","查看選手原始構築。"],international:["賽事與研究","國際賽事","依賽事與來源牌組分類查閱國際賽事。"],internationalDetail:["賽事資料","國際賽事詳情","查看本場排名、牌組與卡圖。"],internationalAnalysis:["牌組研究","環境分析","國際賽事使用率、晉級率及對戰相性。"],internationalDeckDetail:["牌組研究","完整牌組","查看國際選手完整60張牌組。"],myDecks:["賽事與研究","我的牌組","以卡圖編輯自己的牌組，並轉換為台灣官方卡牌版本。"],eventDetail:["賽事資料","賽事詳情","查看本場官方排名、牌組及卡牌使用情形。"],jp:["賽事資料","日本城市賽","查閱日本城市賽與大型賽事的官方排名、牌組與卡牌明細。"],tw:["賽事資料","台灣賽事","收錄公開戰報與官方賽事對照。"],twDetail:["賽事資料","台灣賽事詳情","查看入賞牌型及公開卡表圖片。"],twAnalysis:["牌組研究","環境分析","台灣入賞牌型、Tier 及環境趨勢。"],analysis:["牌組研究","環境分析","依已收錄的排名牌組分析卡牌使用情形。"],cards:["賽事與研究","卡牌查詢","依名稱、系列及進化家族查詢中日官方卡牌。"],environments:["資料管理","環境管理","分別管理日本與台灣環境的起始日期。"],rules:["資料管理","牌組辨識管理","建立自訂牌組分類、辨識條件與代表卡圖。"],sync:["資料管理","更新賽事","查詢官方賽事、收錄排名與補齊牌組。"],rankSync:["資料管理","官方排名更新","雲端更新日本各組別官方名次、查閱進度及歷史紀錄。"],catalog:["資料管理","更新卡牌","維護兩地官方卡牌庫及中文名稱對照。"],account:["設定","我的帳號","登入資訊、權限與顯示偏好。"]};
function closeNav(){$("sideNav").classList.remove("open");$("navBackdrop").hidden=true;$("navToggle").setAttribute("aria-expanded","false");}
let syncRegion="JP";
const syncRegions=["JP","Intl","TW"];
function syncRegionSelect(region,{scroll=false}={}){
 if(!syncRegions.includes(region))return;
 syncRegion=region;
 for(const key of syncRegions){
  const selected=key===region;
  $("syncRegionPanel"+key).hidden=!selected;
  $("syncRegion"+key).classList.toggle("active",selected);
  $("syncRegion"+key).setAttribute("aria-pressed",String(selected));
 }
 if(activePage==="sync"){
  $("reload").hidden=region==="TW";
  if(scroll)window.scrollTo({top:0,behavior:"auto"});
 }
}
for(const key of syncRegions)$("syncRegion"+key).onclick=()=>syncRegionSelect(key,{scroll:true});
function showPage(page,{restore=false}={}){if(!Object.hasOwn(PAGE_INFO,page)||(["sync","catalog","environments","rules","rankSync"].includes(page)&&role!=="admin")||(page==="members"&&!canManageMembers)||(["cards","myDecks","international","internationalDetail","internationalAnalysis","twAnalysis","twDetail","internationalDeckDetail","players","playerProfile","playerDeck","jpPlayerProfile","twPlayerProfile","twPlayerDeck"].includes(page)&&!canResearch()))return;activePage=page;
 document.querySelectorAll("[data-view]").forEach(el=>el.hidden=el.dataset.view!==page);
 $("reload").hidden=false;if(page==="sync")syncRegionSelect(syncRegion);
 document.querySelectorAll("button[data-page]").forEach(el=>{if(el.dataset.page===(["playerProfile","playerDeck","jpPlayerProfile","twPlayerProfile","twPlayerDeck"].includes(page)?"players":page==="eventDetail"?"jp":page==="internationalDetail"?"international":page==="twDetail"?"tw":(page==="internationalAnalysis"||page==="twAnalysis"||page==="internationalDeckDetail")?"analysis":page))el.setAttribute("aria-current","page");else el.removeAttribute("aria-current");});
 const [eyebrow,title,desc]=PAGE_INFO[page];$("pageEyebrow").textContent=eyebrow;$("pageTitle").textContent=title;$("pageDescription").textContent=desc;closeNav();window.scrollTo({top:0,behavior:"auto"});
 if(page==="analysis")$("sampleStatsPanel").hidden=canResearch();if(page==="members"&&typeof memberLoad==="function")memberLoad();if(typeof intRoute==="function")intRoute(page,restore);if(typeof archiveOnPage==="function")archiveOnPage(page);if(typeof autoOnPage==="function")autoOnPage(page);if(typeof jpCloudOnPage==="function")jpCloudOnPage(page);if(typeof twReportOnPage==="function")twReportOnPage(page);if(typeof prOnPage==="function")prOnPage(page,restore);if(typeof twprOnPage==="function")twprOnPage(page,restore);if(typeof jpprRankOnPage==="function")jpprRankOnPage(page);if(typeof jpRankCloudOnPage==="function")jpRankCloudOnPage(page);if(typeof visitOnPage==="function")visitOnPage(page);if(restore)return;if(page==="analysis"&&!canResearch()){if(current)renderStats();else if(events.length){$("statsNote").textContent="正在讀取賽事…";loadEvent(Number($("analysisEvent").value||events[0].event_id)).catch(e=>{$("statsNote").textContent="賽事讀取失敗："+e.message;});}}if(page==="catalog"&&!busy){readCatalogStatus().catch(e=>clog(e.message));if(typeof readEffectStats==="function")readEffectStats().catch(()=>{});}if(typeof researchOnPage==="function")researchOnPage(page);if(page==="jp"&&typeof renderEventBrowser==="function")renderEventBrowser();if(page==="rules"&&typeof ruleOnPage==="function")ruleOnPage();if(page==="myDecks"&&typeof editorOnPage==="function")editorOnPage();
}
document.querySelectorAll("button[data-page]").forEach(el=>el.onclick=()=>showPage(el.dataset.page));
$("navToggle").onclick=()=>{const open=$("sideNav").classList.toggle("open");$("navBackdrop").hidden=!open;$("navToggle").setAttribute("aria-expanded",String(open));};
$("navBackdrop").onclick=closeNav;document.addEventListener("keydown",e=>{if(e.key==="Escape")closeNav();});
function renderAnalysisEvents(){const s=$("analysisEvent");s.replaceChildren();for(const e of events){const o=elem("option",[e.event_date,typeof browserShop==="function"?browserShop(e.shop_name)||browserEventTitle(e):e.shop_name||e.title].filter(Boolean).join(" ｜ "));o.value=String(e.event_id);s.append(o);}if(current)s.value=String(current.event.event_id);}
$("analysisEvent").onchange=()=>guarded(()=>loadEvent(Number($("analysisEvent").value)));
for(const [id,details,key] of [["catalogConsent","catalogPermission","jp-analysis-catalog-permission"],["consent","eventPermission","jp-analysis-event-permission-v591"]]){
 try{$(id).checked=localStorage.getItem(key)==="yes";}catch{}$(details).open=id==="catalogConsent"?false:!$(id).checked;
 $(id).onchange=()=>{try{if($(id).checked)localStorage.setItem(key,"yes");else localStorage.removeItem(key);}catch{}$(details).open=!$(id).checked;};
}
async function loadAccount(){
 if(!credential?.Authorization){$("accountEmail").textContent="—";$("accountProvider").textContent="樣本授權";return;}
 const r=await fetch(BASE+"/auth/v1/user",{headers:{apikey:PUB,...credential},signal:AbortSignal.timeout(10000)});if(!r.ok)return;const u=await r.json();
 $("accountEmail").textContent=u.email||"—";$("accountProvider").textContent=(u.identities||[]).some(x=>x.provider==="google")?"Google（已連結）":"電子郵件";
}
const GOOGLE_REDIRECT="https://guoer11.github.io/ptcg-deck-analysis/",PKCE_KEY="jp-analysis-pkce-v1";

function renderOfficialQuota(prefix,q){
 const label=document.getElementById(prefix+"OfficialUsage"),bar=document.getElementById(prefix+"OfficialUsageBar"),reset=document.getElementById(prefix+"OfficialReset");
 if(!label||!bar||!reset||q===undefined)return;
 const fmt=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",hour12:false}):"—";
 const resetHint="官方週期：台灣時間每日 08:00（UTC 00:00）；分析資料可能延遲，不等同即時剩餘額度。";
 bar.hidden=true;bar.removeAttribute("value");
 if(!q){label.textContent="尚未讀取官方用量";reset.textContent=resetHint;return;}
 const validLimit=Number.isSafeInteger(q.limit_ms)&&q.limit_ms>0;
 const valid=q.status==="reported"&&Number.isSafeInteger(q.used_ms)&&q.used_ms>=0&&validLimit;
 const noReport=q.status==="no_report"&&q.used_ms==null&&validLimit&&typeof q.utc_day==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(q.utc_day)&&Number.isFinite(Date.parse(q.checked_at))&&new Date(q.checked_at).toISOString().slice(0,10)===q.utc_day;
 if(valid){bar.max=q.limit_ms;bar.value=Math.min(q.used_ms,q.limit_ms);bar.hidden=false;label.textContent="UTC "+q.utc_day+"｜官方回報 "+(q.used_ms/1000).toFixed(3)+"／"+(q.limit_ms/1000).toFixed(0)+" 秒（免費額度參考）";}
 else if(noReport){bar.max=q.limit_ms;bar.value=0;bar.hidden=false;label.textContent="UTC "+q.utc_day+"｜尚無當日用量紀錄，暫以 0.000／"+(q.limit_ms/1000).toFixed(0)+" 秒顯示（非確認歸零）";}
 else {const reasons={not_configured:"Analytics 憑證尚未設定",analytics_graphql_error:"官方 GraphQL 查詢失敗",analytics_account_response:"官方帳號回應格式異常",analytics_response:"官方資料格式異常",analytics_timeout:"官方查詢逾時",analytics_network:"官方連線異常",analytics_connection_lost:"官方連線中斷",analytics_fetch_failed:"官方請求失敗",analytics_invalid_json:"官方回應非 JSON",analytics_internal:"官方查詢處理異常",quota_route_auth:"管理者驗證失敗",quota_route_timeout:"獨立查詢逾時",quota_route_network:"獨立查詢連線異常",missing_status_field:"賽事狀態未帶回官方用量"};const reason=reasons[q.reason]||(/^analytics_http_\d{3}$/.test(q.reason||"")?"官方 HTTP "+q.reason.slice(-3):/^quota_route_http_\d{3}$/.test(q.reason||"")?"獨立查詢 HTTP "+q.reason.slice(-3):/^quota_proxy_http_\d{3}$/.test(q.reason||"")?"管理轉接 HTTP "+q.reason.slice(-3):"");label.textContent=q.status==="no_report"?"官方當日回報尚未完整，不能確認已歸零":q.status==="period_changed"?"官方日期切換中，等待重新讀取":"官方用量暫時無法取得，不能確認已歸零"+(reason?"（"+reason+"）":"");}
 reset.textContent="查詢時間："+fmt(q.checked_at)+"｜下一官方週期："+fmt(q.next_reset_at)+"｜"+(noReport?"官方查詢成功，但未回傳當日用量；可能尚未使用或統計延遲。":"分析資料不等同即時剩餘額度。")+"安全用量依程式自身紀錄計算，不受分析回報影響。";
}


function renderSafetyQuota(prefix,d,legacy){
 const title=document.getElementById(prefix+"SafetyTitle"),label=document.getElementById(prefix+"Usage"),bar=document.getElementById(prefix+"UsageBar"),note=document.getElementById(prefix+"SafetyNote");
 if(!title||!label||!bar||!note)return;
 const isCount=x=>Number.isSafeInteger(x)&&x>=0;
 const daily=d.quota_period==="utc_day";
 const used=daily?d.daily_usage_ms:legacy.used,requests=daily?d.daily_requests:legacy.requests;
 const valid=isCount(used)&&isCount(requests)&&isCount(legacy.limit)&&legacy.limit>0&&isCount(legacy.cap)&&legacy.cap>0&&(!daily||typeof d.quota_day==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d.quota_day));
 const fmt=x=>(x/1000).toFixed(3);
 title.textContent=daily?"程式安全用量（每日 UTC 週期）":"程式安全用量（滾動 24 小時）";
 bar.max=isCount(legacy.limit)&&legacy.limit>0?legacy.limit:540000;
 bar.value=valid?Math.min(bar.max,used):0;
 label.textContent=valid?(daily?"UTC "+d.quota_day+"｜本程式當日：":"本程式 24 小時：")+fmt(used)+"／"+fmt(legacy.limit)+" 秒｜請求 "+requests+"／"+legacy.cap+" 次；不含其他 Worker。":"額度資料尚未取得";
 note.textContent="安全上限 "+(legacy.limit/1000)+" 秒／"+legacy.cap+" 次；"+(daily?"台灣時間每日 08:00 切換週期，跨日請求保守計入；不依官方分析回報清除紀錄。":"舊版 Worker 仍使用滾動 24 小時，尚未切換每日週期。");
}

const SITE_RELEASE="6.9.1",SITE_BUILD="20270101-visit-intent";
let releaseCheck=null,releaseCheckedAt=0,releaseNavigating=false;
function releaseEntry(version=SITE_RELEASE,build=SITE_BUILD){
 return GOOGLE_REDIRECT+"index.html?v="+encodeURIComponent(version)+"&build="+encodeURIComponent(build);
}
function releaseSafe(){const u=new URL(location.href);return !u.searchParams.has("code")&&!u.searchParams.has("error")&&!u.searchParams.has("error_code")&&!authInteractive&&!busy&&!restoreInFlight&&!(typeof archiveBusy!=="undefined"&&archiveBusy)&&!(typeof edDirty!=="undefined"&&edDirty);}
function releaseReload(version=SITE_RELEASE,build=SITE_BUILD){
 if(!releaseSafe()||releaseNavigating)return false;
 releaseNavigating=true;location.replace(releaseEntry(version,build)+"&reload="+Date.now());return true;
}
function newerRelease(latest,current){
 if(!/^\d+\.\d+\.\d+$/.test(latest))return false;
 const a=latest.split(".").map(Number),b=current.split(".").map(Number),idx=a.findIndex((n,i)=>n!==b[i]);
 return idx>=0&&a[idx]>b[idx];
}
// Detect same-version deployments by comparing the versioned local assets in index.html.
// VERSION continues to contain only the public semantic version.
function releaseAssetStamp(doc){
 const assets=[...doc.querySelectorAll("script[src],link[rel=stylesheet][href]")].map(el=>el.getAttribute("src")||el.getAttribute("href")||"").filter(x=>/^(?:\.\/)?[\w.-]+\.(?:js|css)\?v=[^#]+$/.test(x)).sort();
 if(!assets.some(x=>/^(?:\.\/)?app\.js\?v=/.test(x)))return "";
 let hash=2166136261;for(const ch of assets.join("\n")){hash=Math.imul(hash^ch.charCodeAt(0),16777619);}
 return (hash>>>0).toString(16);
}
async function checkSiteRelease(){
 if(!releaseSafe()||releaseNavigating||navigator.onLine===false)return false;
 if(releaseCheck)return releaseCheck;
 if(Date.now()-releaseCheckedAt<60000)return false;
 releaseCheckedAt=Date.now();
 const task=(async()=>{try{
  const nonce=Date.now(),response=await fetch(GOOGLE_REDIRECT+"VERSION?_="+nonce,{cache:"no-store",signal:AbortSignal.timeout(5000)});
  if(!response.ok)return false;const latest=(await response.text()).trim();
  if(!/^\d+\.\d+\.\d+$/.test(latest)||(!newerRelease(latest,SITE_RELEASE)&&latest!==SITE_RELEASE))return false;
  const here=new URL(location.href);
  if(newerRelease(latest,SITE_RELEASE)){
   if(here.searchParams.get("v")===latest&&here.searchParams.has("reload"))return false;
   return releaseReload(latest,"release");
  }
  const html=await fetch(GOOGLE_REDIRECT+"index.html?_="+nonce,{cache:"no-store",signal:AbortSignal.timeout(5000)});
  if(!html.ok)return false;
  const remote=new DOMParser().parseFromString(await html.text(),"text/html");
  const currentStamp=releaseAssetStamp(document),latestStamp=releaseAssetStamp(remote);
  if(!currentStamp||!latestStamp||currentStamp===latestStamp)return false;
  // A stale CDN response must not cause repeated reloads for the same asset set.
  const build="assets-"+latestStamp;
  if(here.searchParams.get("build")===build&&here.searchParams.has("reload"))return false;
  // Do not interrupt an active editor/modal or discard unsaved changes.
  if(document.querySelector("dialog[open]"))return false;
  return releaseReload(latest,build);
 }catch{return false;}})();
 releaseCheck=task;try{return await task;}finally{if(releaseCheck===task)releaseCheck=null;}
}

let googleEnabled=false;
async function checkGoogle(){
 try{const r=await fetch(BASE+"/auth/v1/settings",{headers:{apikey:PUB},signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error("設定查詢失敗");const v=await r.json();googleEnabled=v.external?.google===true;$("googleSign").disabled=!googleEnabled;$("googleStatus").textContent=googleEnabled?"請使用已取得授權的 Google 電子郵件登入。":"Google 尚待啟用；暫時使用下方原有管理者帳密。";$("legacyLogin").open=!googleEnabled;}
 catch{$("googleSign").disabled=true;$("googleStatus").textContent="無法確認 Google 設定，請先使用原有帳密。";$("legacyLogin").open=true;}
}
const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
$("googleSign").onclick=async()=>{if(!googleEnabled||authInteractive||restoreInFlight)return;authInteractive=true;try{
 const verifier=b64url(crypto.getRandomValues(new Uint8Array(32))),challenge=b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
 sessionStorage.setItem(PKCE_KEY,JSON.stringify({verifier,created:Date.now()}));
 const u=new URL(BASE+"/auth/v1/authorize");u.search=new URLSearchParams({provider:"google",redirect_to:GOOGLE_REDIRECT,code_challenge:challenge,code_challenge_method:"s256"}).toString();location.assign(u.href);
 }catch{authInteractive=false;$("loginmsg").textContent="無法啟動 Google 登入，請確認瀏覽器設定。";}};
async function finishGoogle(){
 const u=new URL(location.href),code=u.searchParams.get("code"),error=u.searchParams.get("error")||u.searchParams.get("error_code");if(!code&&!error){await restoreSession();return;}
 authInteractive=true;let pending=null;try{pending=JSON.parse(sessionStorage.getItem(PKCE_KEY)||"null");sessionStorage.removeItem(PKCE_KEY);}catch{}
 history.replaceState(null,"",releaseEntry());
 if(error||!pending||Date.now()-pending.created>15*60*1000||!code){$("loginmsg").textContent="Google 登入未完成，請重新登入。";authInteractive=false;return;}
 try{const r=await fetch(BASE+"/auth/v1/token?grant_type=pkce",{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json"},body:JSON.stringify({auth_code:code,code_verifier:pending.verifier}),signal:AbortSignal.timeout(15000)});const d=await r.json();if(!r.ok||!d.access_token)throw Error("Google 認證未完成");
 refreshToken=d.refresh_token||null;expiresAt=Date.now()+Number(d.expires_in||3600)*1000;await login({Authorization:"Bearer "+d.access_token});if(!credential){refreshToken=null;expiresAt=0;}
 }catch(e){$("loginmsg").textContent=e.message;}finally{authInteractive=false;}
}
$("loginReload").onclick=()=>releaseReload();
// Retry after a dialog closes if an automatic update was deferred, and while the page is in use.
document.addEventListener("close",()=>{if(!document.querySelector("dialog[open]"))checkSiteRelease();},true);
setInterval(()=>{if(document.visibilityState==="visible"&&!document.querySelector("dialog[open]"))checkSiteRelease();},60000);
$("googleSign").disabled=true;checkGoogle();finishGoogle().catch(e=>{$("loginmsg").textContent=e.message;}).finally(()=>checkSiteRelease());
