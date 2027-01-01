"use strict";
// All requests require the existing admin session. Catalog results are native prints, not guessed translations.
let researchEnvProducts=[],researchCardsDirty=false;let researchSeriesRows=[],researchProductRows=[],researchEnvs=[],researchFamily=null,researchOffset=0,researchTotal=0,researchMode="cards",researchLoading=0,researchEnvLoading=null,researchSeriesLoading=null,researchCrossLoading=0,researchDetailLoading=0;
const researchPageSize=48,catLabels={pke:"寶可夢",gds:"物品",tool:"寶可夢道具",sup:"支援者",sta:"競技場",ene:"能量",unknown:"尚未分類"};
// Serialize expensive construction reads and discard queued stale requests.
let researchConstructionQueue=Promise.resolve();
function researchConstructionCall(action,payload,valid){
 const job=researchConstructionQueue.then(()=>{if(!valid())throw Error("分析條件已變更");return researchCall(action,payload);});
 researchConstructionQueue=job.catch(()=>{});return job;
}
async function researchCall(action,payload={}){
 await refreshCredential();if(!canResearch()||!credential?.Authorization)throw Error("需要授權會員登入");
 const r=await fetch(BASE+"/functions/v1/jp-research",{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json",...credential},body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(action==="editor_issue_official"?100000:["editor_standard_mapping","editor_import_official"].includes(action)?60000:45000)});
 const v=await r.json();if(!r.ok)throw Error(v.error||"研究資料 HTTP "+r.status);return v;
}
// Card browsing is read-only: retry one server-side statement timeout, never a write.
function researchSearchTimedOut(e){return /資料庫查詢逾時|statement timeout|57014/i.test(String(e?.message||e));}
function researchSearchError(e){return researchSearchTimedOut(e)?"卡牌搜尋暫時逾時，請再按一次搜尋。":String(e?.message||e);}
async function researchSearchRetry(request,valid,onRetry,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 try{return await request();}catch(e){
  if(!researchSearchTimedOut(e)||!valid())throw e;
  onRetry();await delay(1500);
  if(!valid())throw e;
  return request();
 }
}
function researchSearchFreshness(v){return v.cache_stale===true?"；卡牌資料更新中，暫用上一份完整快取（新卡可能尚未出現）":"";}
const marketName=x=>x==="JP"?"日本":x==="INT"?"國際":"台灣";
function researchEnvironmentFor(market,date){return researchEnvs.filter(x=>x.market_code===market&&x.effective_from<=String(date).slice(0,10)).sort((a,b)=>b.effective_from.localeCompare(a.effective_from))[0]||null;}
function researchEnvironmentLabel(e){
 if(!e)return "";
 const label=String(e.label||"");
 if(e.market_code!=="JP"||!/[ぁ-ゟ゠-ヿ]/.test(label))return label;
 const codeKey=x=>String(x||"").toUpperCase().split("+").filter(Boolean).sort().join("+");
 const key=codeKey(e.series_code);if(!key)return label;
 const tw=researchEnvs.find(x=>x.market_code==="TW"&&codeKey(x.series_code)===key);
 if(tw?.label)return tw.label;
 const names=key.split("+").map(code=>researchEnvProducts.find(p=>codeKey(p.series_code)===code)?.product_name);
 return names.every(Boolean)?names.join("／"):label;
}
function researchOption(value,label){const o=elem("option",label);o.value=value;return o;}
// Keep historical environment definitions for date classification, not for event browsing.
function researchRetainedEnvs(envs=researchEnvs,today=scanJapanToday()){const jp=envs.filter(e=>e.market_code==="JP"&&scanValidDate(e.effective_from)&&e.effective_from<=today).slice().sort((a,b)=>b.effective_from.localeCompare(a.effective_from));const dates=[...new Set(jp.map(e=>e.effective_from))].slice(0,2);return jp.filter(e=>dates.includes(e.effective_from));}
function researchRetentionCutoff(){const dates=[...new Set(researchRetainedEnvs().map(e=>e.effective_from))];return dates.length===2?dates[1]:"";}
function researchRetainedOptions(select,allLabel){
 const retained=researchRetainedEnvs(),old=select.value,initialized=select.dataset.envInitialized==="1";
 select.replaceChildren(...retained.map(e=>researchOption(e.id,researchEnvironmentLabel(e)+"（"+e.effective_from+" 起）")),researchOption("unassigned","尚未設定環境"),researchOption("",allLabel));
 const valid=[...select.options].some(o=>o.value===old);
 select.value=initialized&&valid?old:(retained[0]?.id||"");
 if(retained.length)select.dataset.envInitialized="1";else delete select.dataset.envInitialized;
 researchApplyEnvTone(select);
 if(!select.dataset.envToneBound){select.dataset.envToneBound="1";select.addEventListener("change",()=>researchApplyEnvTone(select));}
}
function researchApplyEnvTone(select){if(typeof eventSetTheme==="function")eventSetTheme(select,researchEnvs.find(e=>String(e.id)===select.value));}
function researchEnvOptions(){for(const id of ["filterEnv","crossEnv","tierEnv","trendEnv"])researchRetainedOptions($(id),id==="filterEnv"?"全部環境":"全部日本環境");}
async function loadResearchEnvs(force=false){
 if(researchEnvLoading)return researchEnvLoading;
 if(researchEnvs.length&&!force)return;
 const epoch=sessionEpoch;
 researchEnvLoading=(async()=>{const v=await researchCall("environments");if(epoch!==sessionEpoch)return;researchEnvs=v.rows;researchEnvProducts=Array.isArray(v.products)?v.products:[];researchEnvOptions();renderEvents();if(current)renderDetail();renderEnvRows();})();
 try{await researchEnvLoading;}finally{researchEnvLoading=null;}
}
function renderEnvRows(){
 const root=$("envRows"),market=$("envMarket").value;root.replaceChildren();$("envSync").disabled=market==="INT";$("envSync").title=market==="INT"?"國際環境依賽事資料確認後手動設定":"";
 for(const e of researchEnvs.filter(x=>x.market_code===market)){
  const tr=elem("tr");tr.append(elem("td",marketName(e.market_code)),elem("td",e.effective_from));const name=elem("td");name.append(eventSetTheme(elem("span",researchEnvironmentLabel(e),"event-env-chip"),e));tr.append(name,elem("td",e.series_code||"—"));
  const td=elem("td");td.append(btn("編輯",()=>{$("envMarket").value=e.market_code;renderEnvRows();$("envDate").value=e.effective_from;$("envLabel").value=researchEnvironmentLabel(e);$("envSeries").value=e.series_code||"";$("envStatus").textContent="同一市場、同一日期儲存會更新該環境；新日期會新增一筆。";}));tr.append(td);root.append(tr);
 }
}
$("envMarket").onchange=renderEnvRows;
async function syncResearchEnvironment(market){
 if(role!=="admin"||!["JP","TW"].includes(market))throw Error("需要管理者登入");
 const epoch=sessionEpoch,v=await researchCall("environment_sync",{market});
 if(epoch!==sessionEpoch)throw Error("登入狀態已變更");
 const added=Array.isArray(v.environments_added)?v.environments_added:[],warnings=Array.isArray(v.warnings)?[...v.warnings]:[];
 const summary=marketName(market)+"環境同步：新增 "+added.length+" 個環境、"+Number(v.products_added||0)+" 個商品（新增或補齊）"+(added.length?"（"+added.map(e=>e.series_code+" "+e.effective_from).join("、")+"）":warnings.length?"（有待確認資料）":"（無新環境）");
 try{await loadResearchEnvs(true);if(typeof tierPopulateEnv==="function")tierPopulateEnv();researchSeriesRows=[];researchProductRows=[];researchCardsDirty=true;if(activePage==="analysis"){analysisVisited={tier:false,cross:false,trend:false};analysisSelectTab(analysisTab,{force:true});}}catch(e){warnings.push("資料已同步，重新讀取畫面失敗："+e.message);}
 $("envStatus").textContent=summary+(warnings.length?"；"+warnings.join("；"):"");return {summary,warnings};
}
$("envSync").onclick=()=>guarded(async()=>{if(role!=="admin"||$("envMarket").value==="INT")return;if(!$("catalogConsent").checked){if(!confirm("請確認你有權依官方資料使用規範收錄商品資料，是否同步？"))return;$("catalogConsent").checked=true;$("catalogConsent").onchange();}$("envStatus").textContent="正在同步官方商品及環境…";try{await syncResearchEnvironment($("envMarket").value);}catch(e){$("envStatus").textContent="環境同步失敗："+e.message;}});

$("envSave").onclick=async()=>{if(busy)return;const market=$("envMarket").value,date=$("envDate").value,label=$("envLabel").value.trim(),series=$("envSeries").value.trim();if(!date||!label){$("envStatus").textContent="請填入起始日期與環境名稱";return;}const old=researchEnvs.find(x=>x.market_code===market&&x.effective_from===date);if(market==="JP"&&!old&&!confirm("新增日本環境可能提前最近兩彈保留期限；已超過期限的賽事及牌組將由每日排程永久刪除。確定新增？"))return;if(old&&!confirm("更新 "+old.label+" 的設定？既有賽事將依新設定重新歸類。"))return;$("envSave").disabled=true;try{await researchCall("environment_save",{market,date,label,series});await loadResearchEnvs(true);if(market==="INT"&&typeof iaApplyEnvironments==="function")iaApplyEnvironments(researchEnvs);$("envStatus").textContent="已儲存；賽事分類已重新計算。";}catch(e){$("envStatus").textContent=e.message;}finally{$("envSave").disabled=false;}};
async function loadResearchSeries(force=false){if(researchSeriesLoading)return researchSeriesLoading;if(researchSeriesRows.length&&!force)return;const epoch=sessionEpoch;researchSeriesLoading=(async()=>{const v=await researchCall("series");if(epoch!==sessionEpoch)return;researchSeriesRows=v.series;researchProductRows=v.products;renderResearchSeries();})();try{await researchSeriesLoading;}finally{researchSeriesLoading=null;}}
function renderResearchSeries(select=$("researchSeries"),market=$("researchMarket").value){
 const old=select.value,group=new Map();select.replaceChildren(researchOption("","全部系列"));
 for(const x of researchSeriesRows.filter(x=>market==="ALL"||x.market===market)){
  if(!x.set_code)continue;const p=group.get(x.set_code)||{code:x.set_code,n:0,name:null,date:null};p.n+=Number(x.n);if(!p.name||x.market==="TW")p.name=x.product_name||p.name;if(x.release_date&&(!p.date||x.release_date>p.date))p.date=x.release_date;group.set(x.set_code,p);
 }
 for(const p of [...group.values()].sort((a,b)=>(b.date||"").localeCompare(a.date||"")||b.code.localeCompare(a.code,undefined,{numeric:true})))select.append(researchOption(p.code,p.code+" · "+(p.name||"系列名稱待補")+"（"+p.n+" 張）"));
 select.value=[...select.options].some(x=>x.value===old)?old:"";
}
function researchSetMode(mode){researchMode=mode;$("researchCardMode").classList.toggle("active",mode==="cards");$("researchProductMode").classList.toggle("active",mode==="products");$("researchGrid").hidden=mode!=="cards";$("researchPager").hidden=mode!=="cards";$("researchProducts").hidden=mode!=="products";if(mode==="products")renderResearchProducts();}
function renderResearchProducts(){
 const root=$("researchProducts"),market=$("researchMarket").value;root.replaceChildren();const products=researchProductRows.filter(x=>market==="ALL"||x.market_code===market);
 for(const p of products){const card=elem("button",undefined,"research-product");const image=p.image_url;if(typeof image==="string"&&/^https:\/\/asia\.pokemon-card\.com\/tw\/card-img\/products\/[A-Za-z0-9_.%-]+\.(png|jpe?g)$/i.test(image)){const img=elem("img");img.src=image;img.loading="lazy";img.alt="";img.onerror=()=>img.remove();card.append(img);}const box=elem("div");box.append(elem("strong",p.product_name),elem("span",marketName(p.market_code)+" · "+p.series_code+" · "+(p.release_date||"發售日待補"),"muted"));card.append(box);card.onclick=()=>navTransition(()=>{$("researchMarket").value=p.market_code;renderResearchSeries();$("researchSeries").value=p.series_code;delete $("researchQuery").dataset.rawName;$("researchQuery").value="";$("researchCategory").value="";researchFamily=null;updateFamilyUI();researchOffset=0;researchSetMode("cards");searchResearchCards();window.scrollTo({top:0,behavior:"auto"});});root.append(card);}
 $("researchStatus").textContent="已取得 "+products.length+" 筆有官方商品資料的系列；其他系列仍可由卡牌搜尋選擇代碼。";
}
function updateFamilyUI(){$("familyFilter").hidden=!researchFamily;$("familyLabel").textContent=researchFamily?"進化鏈： "+displayCardText(researchFamily.label)+"（全部進化家族）":"";}
async function searchResearchCards(){
 if(!canResearch())return;researchSetMode("cards");const ticket=++researchLoading,epoch=sessionEpoch;
 $("researchStatus").textContent="正在搜尋卡牌…";$("researchGrid").replaceChildren();$("researchGo").disabled=true;$("researchPrev").disabled=true;$("researchNext").disabled=true;
 try{if(!researchSeriesRows.length)loadResearchSeries().catch(()=>{});const payload={market:$("researchMarket").value,query:($("researchQuery").dataset.rawName&&displayCardText($("researchQuery").dataset.rawName)===$("researchQuery").value?$("researchQuery").dataset.rawName:$("researchQuery").value),series:$("researchSeries").value,category:$("researchCategory").value,family:researchFamily?.id??null,offset:researchOffset};
 const valid=()=>ticket===researchLoading&&epoch===sessionEpoch&&canResearch();
 const v=await researchSearchRetry(()=>researchCall("search",payload),valid,()=>$("researchStatus").textContent="卡牌搜尋逾時，正在重新查詢一次…");if(!valid())return;
  researchTotal=Number(v.total);const root=$("researchGrid");root.replaceChildren();for(const card of v.rows){const box=elem("button",undefined,"research-tile");box.type="button";if(safeCardImage(card.image_url)){const img=elem("img",undefined,"card-image");img.src=card.image_url;img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";img.alt=displayCardText(card.name);img.onerror=()=>{img.removeAttribute("src");img.alt="官方卡圖暫時無法顯示";};box.append(img);}box.append(elem("strong",card.name,"card-name"),elem("span",marketName(card.market)+" · "+(card.set_code||"未分類")+" "+(card.collector_number||""),"research-card-meta"));if(card.other_name)box.append(elem("span",card.other_name,"research-other-name"));box.onclick=()=>openResearchCard(card);root.append(box);}
  $("researchStatus").textContent="找到 "+researchTotal.toLocaleString("zh-TW")+" 張印刷版本"+(researchFamily?"（同進化家族）":"")+(researchTotal?"":"；請調整搜尋條件")+researchSearchFreshness(v);$("researchPageText").textContent=researchTotal?"第 "+(Math.floor(researchOffset/researchPageSize)+1)+" / "+Math.ceil(researchTotal/researchPageSize)+" 頁":"無結果";
  $("researchPrev").disabled=researchOffset===0;$("researchNext").disabled=researchOffset+researchPageSize>=researchTotal;
 }catch(e){if(ticket===researchLoading){$("researchStatus").textContent="查詢失敗："+researchSearchError(e);$("researchGrid").replaceChildren();}}finally{if(ticket===researchLoading)$("researchGo").disabled=false;}
}
function researchNewSearch(){researchOffset=0;searchResearchCards();}
$("researchQuery").addEventListener("input",()=>{delete $("researchQuery").dataset.rawName;});$("researchGo").onclick=researchNewSearch;$("researchQuery").onkeydown=e=>{if(e.key==="Enter")researchNewSearch();};
$("researchSeries").onchange=researchNewSearch;$("researchCategory").onchange=researchNewSearch;
$("researchMarket").onchange=()=>{renderResearchSeries();if(researchMode==="products")renderResearchProducts();else researchNewSearch();};
$("researchCardMode").onclick=()=>{researchSetMode("cards");researchNewSearch();};
$("researchProductMode").onclick=async()=>{try{await loadResearchSeries();researchSetMode("products");}catch(e){$("researchStatus").textContent=e.message;}};
$("researchClear").onclick=()=>{delete $("researchQuery").dataset.rawName;$("researchQuery").value="";$("researchSeries").value="";$("researchCategory").value="";researchFamily=null;updateFamilyUI();researchNewSearch();};
$("familyClear").onclick=()=>{researchFamily=null;updateFamilyUI();researchNewSearch();};
$("researchPrev").onclick=()=>{researchOffset=Math.max(0,researchOffset-researchPageSize);searchResearchCards();};$("researchNext").onclick=()=>{if(researchOffset+researchPageSize<researchTotal){researchOffset+=researchPageSize;searchResearchCards();}};
function officialCardLink(card){if(card.market==="JP"&&/^\d{1,10}$/.test(card.card_id))return "https://www.pokemon-card.com/card-search/details.php/card/"+card.card_id;if(card.market==="TW"&&/^\d{1,10}$/.test(card.card_id))return "https://asia.pokemon-card.com/tw/card-search/detail/"+card.card_id+"/";return "";}
function researchLink(label,url){const a=elem("a",label);try{const u=new URL(url);if(u.protocol==="https:"&&!u.username&&!u.password&&["www.pokemon-card.com","asia.pokemon-card.com","players.pokemon-card.com"].includes(u.hostname))a.href=u.href;}catch{}a.target="_blank";a.rel="noopener noreferrer";return a;}
function openResearchCard(card){
 const ticket=++researchDetailLoading,epoch=sessionEpoch,root=$("researchModalBody");root.replaceChildren();$("researchModalTitle").textContent=displayCardText(card.name);
 const left=elem("aside",undefined,"research-detail-left");
 if(safeCardImage(card.image_url)){const a=researchLink("",card.image_url);a.removeAttribute("target");a.title="放大卡圖";const img=elem("img",undefined,"research-detail-image");img.src=card.image_url;img.alt=displayCardText(card.name);img.referrerPolicy="no-referrer";a.append(img);left.append(a);}
 const metadata=elem("dl",undefined,"research-print-meta");
 for(const [label,value] of [["市場",marketName(card.market)],["商品系列",card.product_name||card.set_code||"未分類"],["編號",[card.set_code,card.collector_number].filter(Boolean).join(" ")],["發售日期",card.release_date],["繪師",card.illustrator]])if(value!=null&&value!==""){metadata.append(elem("dt",label),elem("dd",value));}
 left.append(metadata);const official=officialCardLink(card);if(official)left.append(researchLink("查看官方卡牌資料 ↗",official));root.append(left);
 const detail=elem("div",undefined,"research-detail-text");const identity=elem("div",undefined,"research-card-identity");identity.append(elem("h3",displayCardText(card.name)));if(card.other_name&&card.other_name!==card.name)identity.append(elem("span",card.other_name,"muted"));detail.append(identity);
 const controls=elem("div",undefined,"row");const family=btn("搜尋進化鏈",()=>{researchFamily={id:card.family_id,label:card.market==="TW"?(card.species_zh||card.name):(card.species_ja||card.name)};$("researchModal").close();delete $("researchQuery").dataset.rawName;$("researchQuery").value="";$("researchSeries").value="";$("researchCategory").value="pke";updateFamilyUI();researchNewSearch();});family.className="primary";family.disabled=!card.family_id;controls.append(family,btn("搜尋同名版本",()=>{$("researchModal").close();researchFamily=null;updateFamilyUI();$("researchQuery").dataset.rawName=card.name;$("researchQuery").value=displayCardText(card.name);$("researchSeries").value="";$("researchCategory").value="";researchNewSearch();}));root.append(detail);if(typeof renderGameplayPanel==="function")renderGameplayPanel(card,detail,()=>ticket===researchDetailLoading&&epoch===sessionEpoch&&$("researchModal").open);if(activePage==="cards"){controls.classList.add("research-detail-controls");detail.append(controls);if(!card.family_id&&card.category==="pke")detail.append(elem("p","尚未建立此卡的進化家族對照。","muted"));}
 $("researchUsage").textContent="正在讀取使用情形…";if(!$("researchModal").open)$("researchModal").showModal();
 researchCall("usage",{market:card.market,card_id:card.card_id}).then(v=>{if(ticket!==researchDetailLoading||epoch!==sessionEpoch||!$("researchModal").open)return;const node=$("researchUsage");node.replaceChildren();if(!v.linked){node.textContent="尚無精確中日版本對照，暫不能計算這張台灣卡的日本賽事使用率。";return;}node.append(elem("p","以 "+v.decks+" 副已收錄日本排名牌組為分母：使用 "+v.used+" 副（"+(v.decks?(100*v.used/v.decks).toFixed(1):"0")+"%），平均 "+(v.used?(v.copies/v.used).toFixed(2):"—")+" 張。僅計算此印刷版本，不等於整張卡的所有版本使用率。"));for(const e of v.rows){const row=elem("div",undefined,"research-usage-row");row.append(elem("span",e.event_date+" ｜ "+(e.shop_name||e.title)+" ｜ 第 "+e.rank+" 名 ×"+e.copies));row.append(eventSizeNode(e),btn("查看賽事",()=>{$("researchModal").close();openEventDetail(e,true);}));node.append(row);}}).catch(e=>{if(ticket===researchDetailLoading)$("researchUsage").textContent=e.message;});
}
$("researchModalClose").onclick=()=>$("researchModal").close();
let crossData=null,crossView="grid",crossFilterSnapshot=null;
let crossUsageSelection=null,crossUsageOffset=0,crossUsageTotal=0,crossUsageTicket=0;
function crossDateUI(){const today=scanJapanToday(),custom=$("crossDays").value==="custom";$("crossDates").hidden=!custom;$("crossStart").max=today;$("crossEnd").max=today;if(custom){if(!$("crossStart").value)$("crossStart").value=scanShiftDate(today,-29);if(!$("crossEnd").value)$("crossEnd").value=today;}}
function crossFilters(){const custom=$("crossDays").value==="custom";const f={environment:$("crossEnv").value,days:custom?0:Number($("crossDays").value),division:$("crossDivision").value,type:Number($("crossType").value),deck:$("crossDeck").value,print:$("crossPrint").value==="print"};if(custom)Object.assign(f,tierDateRange($("crossStart").value,$("crossEnd").value,scanJapanToday()));return f;}
function crossLabel(x){const zh=x.zh_name||(Object.hasOwn(CARD_NAMES_ZH,x.name_jp)?CARD_NAMES_ZH[x.name_jp]?.zh:null);return zh?localizedCardName(x.name_jp,zh)+(x.manual?"（暫譯）":""):x.name_jp+"（待對照）";}
function crossAverage(x,n){return n?Number(x.copies)/n:0;}
function crossGroups(rows){return [{label:"寶可夢",rows:rows.filter(x=>x.category==="pke")},{label:"訓練家",rows:rows.filter(x=>!["pke","ene"].includes(x.category))},{label:"能量",rows:rows.filter(x=>x.category==="ene")}];}
function crossRender(){const root=$("crossRows");root.replaceChildren();$("cardTrendPanel").hidden=crossView!=="trend";if(crossView==="trend"){if(typeof ctRender==="function")ctRender();return;}if(!crossData)return;const d=crossData,n=Number(d.decks),q=$("crossQuery").value.trim().toLowerCase(),cat=$("crossCategory").value,rows=d.rows.filter(x=>(!cat||x.category===cat)&&(!q||[crossLabel(x),x.name_jp,x.set_code,x.collector_number].filter(Boolean).join(" ").toLowerCase().includes(q))).sort((a,b)=>Number(b.copies)-Number(a.copies)||Number(b.used)-Number(a.used)||a.name_jp.localeCompare(b.name_jp,"ja"));
 if(!rows.length){root.append(elem("p",n?"沒有符合搜尋條件的卡牌。":"此範圍沒有符合的完整牌組。","muted"));return;}
 for(const g of crossGroups(rows)){if(!g.rows.length)continue;const section=elem("div",undefined,"usage-group");section.append(elem("h3",g.label+"（平均 "+g.rows.reduce((v,x)=>v+crossAverage(x,n),0).toFixed(2)+" 張）"));
 if(crossView==="grid"){const grid=elem("div",undefined,"usage-grid");for(const x of g.rows){const card=elem("div",undefined,"usage-card");if(safeCardImage(x.image_url)){const link=elem("a",undefined,"usage-image");link.href=x.image_url;link.title="放大卡圖";const img=elem("img");img.src=x.image_url;img.alt=displayCardText(crossLabel(x));img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";img.onerror=()=>img.replaceWith(elem("span","卡圖暫無","muted"));link.append(img);card.append(link);}else card.append(elem("div","卡圖暫無","usage-image muted"));card.append(elem("strong",crossLabel(x)),elem("span",crossAverage(x,n).toFixed(2)+" 張","usage-average"),crossUsageButton(x,n,true));if($("crossPrint").value==="print")card.append(elem("small",[x.set_code,x.collector_number].filter(Boolean).join(" "),"muted"));grid.append(card);}section.append(grid);}
 else{const wrap=elem("div",undefined,"scroll"),table=elem("table"),thead=elem("thead"),header=elem("tr");for(const label of ["卡名","平均張數","使用副數","使用率","總張數","有使用時平均"])header.append(elem("th",label));thead.append(header);table.append(thead);const body=elem("tbody");for(const x of g.rows){const tr=elem("tr"),label=crossLabel(x)+($("crossPrint").value==="print"?" "+[x.set_code,x.collector_number].filter(Boolean).join(" "):"");tr.append(elem("td",label),elem("td",crossAverage(x,n).toFixed(2)));const useCell=elem("td");useCell.append(crossUsageButton(x,n,false));tr.append(useCell);for(const y of [(100*x.used/n).toFixed(1)+"%",x.copies,(x.copies/x.used).toFixed(2)])tr.append(elem("td",y));body.append(tr);}table.append(body);wrap.append(table);section.append(wrap);}root.append(section);}
}
function crossInvalidate(){if(typeof ctClear==="function")ctClear();crossUsageReset();crossFilterSnapshot=null;researchCrossLoading++;crossData=null;$("crossRows").replaceChildren();for(const id of ["crossEvents","crossDecks","crossAverage"])$(id).textContent="—";$("crossRun").disabled=false;$("crossApply").disabled=false;$("crossNote").textContent="日期已變更，請套用日期。";}
async function loadResearchCross(){if(!canResearch())return;if(typeof ctClear==="function")ctClear();crossUsageReset();crossFilterSnapshot=null;crossDateUI();const ticket=++researchCrossLoading,epoch=sessionEpoch;crossData=null;$("crossRows").replaceChildren();for(const id of ["crossEvents","crossDecks","crossAverage"])$(id).textContent="—";$("crossRun").disabled=true;$("crossApply").disabled=true;$("crossNote").textContent="正在分析牌組構築…";try{await loadResearchEnvs();if(ticket!==researchCrossLoading||epoch!==sessionEpoch)return;const filter=crossFilters(),queryFilter=crossFreezeFilter(filter,scanJapanToday()),v=await researchConstructionCall("deck_usage",queryFilter,()=>ticket===researchCrossLoading&&epoch===sessionEpoch&&canResearch());if(ticket!==researchCrossLoading||epoch!==sessionEpoch)return;const select=$("crossDeck");select.replaceChildren(researchOption("","全部牌組"));for(const o of v.options||[])select.append(researchOption(o.key,deckTypeDisplayLabel(o.label)+"（"+o.n+" 副）"));if(filter.deck&&![...select.options].some(o=>o.value===filter.deck))select.append(researchOption(filter.deck,"所選牌組（此範圍 0 副）"));select.value=filter.deck;crossFilterSnapshot=Object.freeze({...queryFilter});crossData=v;$("crossEvents").textContent=v.events;$("crossDecks").textContent=v.decks;$("crossAverage").textContent=v.decks?v.rows.reduce((n,x)=>n+Number(x.copies),0)/Number(v.decks)===60?"60.00":(v.rows.reduce((n,x)=>n+Number(x.copies),0)/Number(v.decks)).toFixed(2):"—";$("crossNote").textContent=(filter.start_date?"指定日期 "+filter.start_date+" ～ "+filter.end_date+"｜":"")+(v.first_date?"實際資料 "+v.first_date+" ～ "+v.last_date+"｜":"")+"統計 "+v.events+" 場、"+v.decks+" 副完整牌組。";crossRender();if(crossView==="trend"&&typeof ctLoad==="function"&&!ctBusy&&!ctData)await ctLoad();}catch(e){if(ticket===researchCrossLoading&&epoch===sessionEpoch)$("crossNote").textContent="分析失敗："+e.message;}finally{if(ticket===researchCrossLoading){$("crossRun").disabled=false;$("crossApply").disabled=false;}}}
function crossSetView(v){crossView=v;for(const [id,mode] of [["crossGridMode","grid"],["crossTableMode","table"],["crossTrendMode","trend"]]){$(id).classList.toggle("active",v===mode);$(id).setAttribute("aria-pressed",String(v===mode));}crossRender();}
function crossFromTier(key,filter){if(!filter||!key)return;$("crossEnv").value=filter.environment;$("crossDays").value=filter.start_date?"custom":String(filter.days);$("crossStart").value=filter.start_date||"";$("crossEnd").value=filter.end_date||"";$("crossDivision").value=filter.division;$("crossType").value="2";const select=$("crossDeck"),v=/^[gl]:/.test(key)?key:"g:"+key;if(![...select.options].some(o=>o.value===v))select.append(researchOption(v,"所選牌組"));select.value=v;$("crossQuery").value="";$("crossCategory").value="";$("crossPrint").value="name";crossSetView("grid");analysisSelectTab("cross",{load:false,scroll:true});loadResearchCross();}
$("crossRun").onclick=loadResearchCross;$("crossApply").onclick=loadResearchCross;for(const id of ["crossDeck","crossEnv","crossDivision","crossType","crossPrint"])$(id).onchange=loadResearchCross;$("crossDays").onchange=()=>{crossDateUI();loadResearchCross();};for(const id of ["crossStart","crossEnd"])$(id).onchange=crossInvalidate;$("crossQuery").oninput=crossRender;$("crossCategory").onchange=crossRender;$("crossGridMode").onclick=()=>crossSetView("grid");$("crossTableMode").onclick=()=>crossSetView("table");crossDateUI();
// Card usage drill-down: retain the exact filter used by the completed analysis.
function crossFreezeFilter(filter,today){return filter.days?{...filter,days:0,start_date:scanShiftDate(today,1-filter.days),end_date:today}:{...filter};}
function crossUsageButton(x,n,grid){const b=elem("button",grid?(100*x.used/n).toFixed(1)+"% · "+x.used+"/"+n+" 副 ↗":String(x.used)+" 副 ↗","cross-usage-link");b.type="button";b.title="查看使用 "+crossLabel(x)+" 的入賞牌組";b.setAttribute("aria-label",b.title+"（"+x.used+" 副）");b.onclick=()=>crossUsageOpen(x);return b;}
function crossUsageReset(){crossUsageTicket++;crossUsageSelection=null;crossUsageOffset=0;crossUsageTotal=0;const d=$("crossUsageDialog");if(d.open)d.close();$("crossUsageRows").replaceChildren();}
function crossUsageOpen(x){
 if(!canResearch()||!crossData||!crossFilterSnapshot)return;
 crossUsageTicket++;crossUsageOffset=0;crossUsageTotal=0;
 const f={...crossFilterSnapshot},label=crossLabel(x),n=Number(crossData.decks);
 crossUsageSelection={filter:f,name:x.name_jp,category:x.category??null,card_id:f.print?x.card_id??null:null,label,expected:Number(x.used),expectedCopies:Number(x.copies),epoch:sessionEpoch};
 $("crossUsageTitle").textContent=label+"｜使用牌組";
 $("crossUsageContext").textContent=($("crossDeck").selectedOptions[0]?.textContent||"全部牌組")+"｜"+($("crossEnv").selectedOptions[0]?.textContent||"全部日本環境")+"｜"+(f.start_date?f.start_date+" ～ "+f.end_date:"完整環境")+"｜"+($("crossDivision").selectedOptions[0]?.textContent||"全部組別")+"｜"+($("crossType").selectedOptions[0]?.textContent||"全部賽事")+"｜"+(f.print?"指定印刷版本":"合併同名同類卡")+"｜原分析 "+x.used+"/"+n+" 副";
 $("crossUsageSort").value="copies";if(!$("crossUsageDialog").open)$("crossUsageDialog").showModal();crossUsageLoad();
}
async function crossUsageLoad(){
 const s=crossUsageSelection;if(!s||!canResearch())return;const ticket=++crossUsageTicket,offset=crossUsageOffset,root=$("crossUsageRows"),valid=()=>ticket===crossUsageTicket&&s===crossUsageSelection&&s.epoch===sessionEpoch&&$("crossUsageDialog").open&&canResearch();
 root.replaceChildren();$("crossUsageStatus").textContent="正在查詢使用牌組…";$("crossUsagePrev").disabled=true;$("crossUsageNext").disabled=true;$("crossUsagePage").textContent="—";
 try{
  const d=await researchCall("deck_usage_details",{...s.filter,name:s.name,category:s.category,card_id:s.card_id,sort:$("crossUsageSort").value,offset});
  if(!valid())return;if(!Array.isArray(d.rows)||!Number.isFinite(Number(d.count)))throw Error("回傳資料格式異常");
  crossUsageTotal=Number(d.count);
  $("crossUsageStatus").textContent="共 "+crossUsageTotal+" 副，合計 "+d.copies+" 張"+(crossUsageTotal!==s.expected||Number(d.copies)!==s.expectedCopies?"｜資料與原分析不同，可能已更新，請重新分析確認。":"");
  for(const e of d.rows){
   const wrap=elem("div",undefined,"cross-usage-result"),meta=elem("div",undefined,"cross-usage-result-head");
   meta.append(elem("strong",s.label+" ×"+e.copies,"cross-usage-count"),elem("span",browserDivision(e.division),"muted"));wrap.append(meta,browserDeckCard(e));
   const actions=elem("div",undefined,"row cross-usage-actions"),open=elem("button","查看完整牌組"),copy=elem("button","複製代碼");open.type=copy.type="button";open.onclick=()=>openBrowserDeck(e);copy.onclick=async()=>{try{await navigator.clipboard.writeText(e.deck_code);copy.textContent="已複製";}catch{window.prompt("請複製牌組代碼",e.deck_code);}};actions.append(open,copy);wrap.append(actions);root.append(wrap);
  }
  if(!d.rows.length)root.append(elem("p","這一頁沒有符合的牌組。","muted"));
  $("crossUsagePage").textContent="第 "+(Math.floor(offset/24)+1)+" / "+Math.max(1,Math.ceil(crossUsageTotal/24))+" 頁";
  $("crossUsagePrev").disabled=offset===0;$("crossUsageNext").disabled=offset+24>=crossUsageTotal;
 }catch(e){if(valid()){$("crossUsageStatus").textContent="讀取失敗："+e.message;const retry=elem("button","重新查詢");retry.type="button";retry.onclick=crossUsageLoad;root.append(retry);}}
}
$("crossUsageClose").onclick=()=>$("crossUsageDialog").close();$("crossUsageDialog").addEventListener("close",()=>{if(!$("crossUsageDialog").open){crossUsageTicket++;crossUsageSelection=null;}});
$("crossUsageSort").onchange=()=>{crossUsageOffset=0;crossUsageLoad();};$("crossUsagePrev").onclick=()=>{crossUsageOffset=Math.max(0,crossUsageOffset-24);crossUsageLoad();};$("crossUsageNext").onclick=()=>{if(crossUsageOffset+24<crossUsageTotal){crossUsageOffset+=24;crossUsageLoad();}};
// The two analysis panels keep their DOM, filters and results when switching tabs.
const analysisTabKey="jp-analysis-active-tab";
let analysisTab="tier",analysisVisited={tier:false,cross:false,trend:false};
try{const saved=localStorage.getItem(analysisTabKey);if(["cross","trend"].includes(saved))analysisTab=saved;}catch{}
function analysisSelectTab(tab,{load=true,scroll=false,force=false}={}){
 if(!canResearch()||!["tier","cross","trend"].includes(tab))return;
 const changed=analysisTab!==tab;analysisTab=tab;
 $("analysisTabs").hidden=false;
 for(const [key,id,panel] of [["tier","analysisTierTab","tierPanel"],["cross","analysisCrossTab","crossPanel"],["trend","analysisTrendTab","trendPanel"]]){
  const active=key===tab,b=$(id);b.classList.toggle("active",active);b.setAttribute("aria-selected",String(active));b.tabIndex=active?0:-1;$(panel).hidden=!active;
 }
 try{localStorage.setItem(analysisTabKey,tab);}catch{}
 if(scroll&&changed)window.scrollTo({top:0,behavior:"auto"});
 if(!load){analysisVisited[tab]=true;return;}
 if(force||!analysisVisited[tab]){analysisVisited[tab]=true;if(tab==="tier")tierLoad();else if(tab==="cross")loadResearchCross();else trendLoad();}
}
function analysisTopbarOffset(){const header=document.querySelector("header.topbar");if(header)document.documentElement.style.setProperty("--analysis-sticky-top",Math.ceil(header.getBoundingClientRect().height)+"px");}
$("analysisTierTab").onclick=()=>navTransition(()=>analysisSelectTab("tier",{scroll:true}));
$("analysisCrossTab").onclick=()=>navTransition(()=>analysisSelectTab("cross",{scroll:true}));
$("analysisTrendTab").onclick=()=>navTransition(()=>analysisSelectTab("trend",{scroll:true}));
$("analysisTabs").addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;e.preventDefault();const tabs=["tier","cross","trend"],ids=["analysisTierTab","analysisCrossTab","analysisTrendTab"],i=tabs.indexOf(analysisTab),target=e.key==="Home"?0:e.key==="End"?2:(i+(e.key==="ArrowLeft"?2:1))%3;navTransition(()=>analysisSelectTab(tabs[target],{scroll:true}));$(ids[target]).focus({preventScroll:true});});
analysisTopbarOffset();window.addEventListener("resize",analysisTopbarOffset);if(typeof ResizeObserver==="function"){const header=document.querySelector("header.topbar");if(header)new ResizeObserver(analysisTopbarOffset).observe(header);}
function researchInvalidateCatalog(){if(typeof edClearSearchCache==="function")edClearSearchCache();
 researchCardsDirty=true;researchSeriesRows=[];researchProductRows=[];
 // Ignore results of requests begun before the completed catalog update.
 researchLoading++;researchDetailLoading++;researchCrossLoading++;crossUsageReset();
 analysisVisited={tier:false,cross:false,trend:false};if(typeof trendInvalidate==="function")trendInvalidate(true);tierTicket++;tierCloseDetail();tierData=null;tierFilterSnapshot=null;if(typeof tierExportSync==="function")tierExportSync();
 if(typeof ctClear==="function")ctClear(true);crossData=null;crossFilterSnapshot=null;
 if(activePage==="analysis")analysisSelectTab(analysisTab,{force:true});
 if(activePage==="cards")researchRefreshCatalogPage().catch(e=>$("researchStatus").textContent=e.message);
}
async function researchRefreshCatalogPage(){
 researchCardsDirty=false;
 try{if(researchMode==="products"){await loadResearchSeries(true);renderResearchProducts();}else await searchResearchCards();}
 catch(e){researchCardsDirty=true;throw e;}
}
function researchOnPage(page){if(!canResearch())return;if(page==="jp"||page==="eventDetail"||page==="environments"||page==="analysis")loadResearchEnvs().catch(e=>{$("envStatus").textContent=e.message;});if(page==="sync"&&typeof scanOnPage==="function")scanOnPage();if(page==="cards"){if(researchCardsDirty)researchRefreshCatalogPage().catch(e=>$("researchStatus").textContent=e.message);else if(!$("researchGrid").children.length&&researchMode==="cards")searchResearchCards();}if(page==="analysis"){analysisTopbarOffset();analysisVisited={tier:false,cross:false,trend:false};analysisSelectTab(analysisTab);}}
function researchReload(page){if(!canResearch())return false;if(page==="cards"){loadResearchSeries(true).then(()=>researchMode==="products"?renderResearchProducts():searchResearchCards()).catch(e=>$("researchStatus").textContent=e.message);return true;}if(page==="environments"){loadResearchEnvs(true).catch(e=>$("envStatus").textContent=e.message);return true;}if(page==="analysis"){analysisSelectTab(analysisTab,{force:true});return true;}return false;}
function researchReset(){if(typeof ctReset==="function")ctReset();if(typeof trendReset==="function")trendReset();researchEnvProducts=[];researchCardsDirty=false;crossUsageReset();crossFilterSnapshot=null;analysisVisited={tier:false,cross:false,trend:false};$("analysisTabs").hidden=true;$("tierPanel").hidden=true;$("crossPanel").hidden=true;$("trendPanel").hidden=true;if(typeof tierReset==="function")tierReset();researchLoading++;researchDetailLoading++;researchCrossLoading++;crossData=null;$("crossDeck").replaceChildren(researchOption("","全部牌組"));$("crossDays").value="0";$("crossStart").value="";$("crossEnd").value="";$("crossDivision").value="";$("crossType").value="0";$("crossPrint").value="name";$("crossQuery").value="";$("crossCategory").value="";crossDateUI();crossSetView("grid");$("crossNote").textContent="";$("crossRun").disabled=false;$("crossApply").disabled=false;for(const id of ["crossEvents","crossDecks","crossAverage"])$(id).textContent="—";researchEnvs=[];for(const id of ["filterEnv","crossEnv","tierEnv","trendEnv"]){delete $(id).dataset.envInitialized;$(id).value="";}researchSeriesRows=[];researchProductRows=[];researchFamily=null;researchOffset=0;researchTotal=0;researchEnvLoading=null;researchSeriesLoading=null;for(const id of ["researchGrid","researchProducts","envRows","crossRows","researchModalBody","researchUsage"])$(id).replaceChildren();if($("researchModal").open)$("researchModal").close();researchEnvOptions();renderResearchSeries();updateFamilyUI();}
