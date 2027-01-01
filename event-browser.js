"use strict";
// Private archive browser: native result cards and provisional, curated deck groups.
let browserMode="events",browserGroup="",browserSubgroup="",browserOffset=0,browserData=null,browserKey="",browserTicket=0,browserPending=false;
const browserSize=36,divisionLabels={"ジュニア":"孩童組","シニア":"少年組","オープン":"公開組","マスター":"大師組"};
const browserDivision=x=>divisionLabels[x]||x||"未標示組別";
const browserType=x=>Number(x)===1?"冠軍聯盟賽":Number(x)===2?"城市聯盟賽":"其他賽事";
const browserRegion=x=>String(x||"").replaceAll("県","縣").replaceAll("広","廣").replaceAll("静","靜").replaceAll("徳","德").replaceAll("栃","栃").replaceAll("岐阜","岐阜").replaceAll("埼玉","埼玉").replaceAll("茨城","茨城");
function browserEventTitle(e){
 return String(e.title||browserType(e.event_type)).replaceAll("チャンピオンズリーグ","冠軍聯盟賽").replaceAll("シティリーグ","城市聯盟賽").replace(/シーズン\s*(\d+)/g,"第 $1 季").replaceAll("ジュニアリーグ","孩童組").replaceAll("シニアリーグ","少年組").replaceAll("オープンリーグ","公開組").replaceAll("マスターリーグ","大師組").replace(/(\d+)日目大会/g,"第 $1 天").replaceAll("本戦","本賽").replace(/\s+/g," ").trim();
}
// Only the list card omits a redundant trailing division; detail keeps the source title.
function browserCompactEventTitle(e){
 const title=browserEventTitle(e),division=divisionLabels[e.division]||(["孩童組","少年組","公開組","大師組"].includes(e.division)?e.division:"");
 if(!division)return title;
 const suffix=new RegExp("(?:\\s*[（(]\\s*"+division+"\\s*[）)]|\\s*"+division+")$");
 return title.replace(suffix,"").trim()||title;
}
function browserShop(value){
 // Translate recognizable common words and verified literal place/brand names only.
 const map=[["ポケモンカードステーション","寶可夢卡牌站"],["ポケモンセンター","寶可夢中心"],["メガトウキョー","MEGA TOKYO"],["カードショップ","卡牌店"],["トーナメントセンター","賽事中心"],["バトロコ","BATOLoco"],["竜星","龍星"],["宝島","寶島"],["駅前","站前"],["イオン","AEON"],["三洋堂書店","三洋堂書店"]];
 let name=String(value||"");for(const [jp,zh] of map)name=name.replaceAll(jp,zh);
 return name.replaceAll("　"," ").trim();
}
function browserEnv(e){return typeof researchEnvironmentFor==="function"?researchEnvironmentFor("JP",e.event_date):null;}
function browserEnvName(e){const env=browserEnv(e);return env?researchEnvironmentLabel(env):"尚未設定環境";}
function browserBadge(e){
 const label=elem("span",browserDivision(e.division),"browser-division");label.dataset.division=e.division||"";return label;
}
function browserMeta(e){const div=elem("div",undefined,"browser-meta");div.append(elem("span",e.event_date||"日期未標示"),elem("span",browserRegion(e.prefecture)||"地區未標示"));return div;}
function browserEventText(e){return [e.event_date,e.title,e.shop_name,e.prefecture,e.division,browserEventTitle(e),browserShop(e.shop_name),browserRegion(e.prefecture),browserDivision(e.division),browserType(e.event_type),browserEnvName(e)].join(" ").toLowerCase();}
function browserEmpty(message){$("eventRows").replaceChildren(elem("p",message,"muted browser-empty"));}
function browserHeader(e){const head=elem("div",undefined,"browser-card-head");head.append(browserBadge(e),elem("span",browserRegion(e.prefecture)||"地區未標示","browser-type event-location"));return head;}
function browserEventCard(e){
 const card=elem("button",undefined,"browser-event-card event-themed-card");card.type="button";card.title=[e.title,e.shop_name].filter(Boolean).join(" / ");
 const head=browserHeader(e);head.classList.add("browser-compact-head");head.append(eventSizeNode(e,true));
 card.append(eventDateHeader(eventDateInfo(e.event_date),browserType(e.event_type)),head,elem("strong",browserCompactEventTitle(e),"browser-event-title"));
 const shop=browserShop(e.shop_name);if(shop)card.append(elem("span",shop,"browser-shop"));if(shop&&shop!==e.shop_name)card.append(elem("span",e.shop_name,"browser-original"));
 const foot=eventSetTheme(elem("div",undefined,"browser-foot event-theme-foot"),browserEnv(e));foot.append(elem("span",browserEnvName(e),"browser-env"),elem("span",stateLabel(e.sync_state),e.sync_state==="complete"?"browser-complete":"browser-partial"));card.append(foot);
 if(typeof visitDecorate==="function")visitDecorate(card,"JP",e.event_id);card.onclick=()=>openEventDetail(e,true);return card;
}
function browserEventList(){
 const q=$("filter").value.trim().toLowerCase(),type=$("filterType").value,division=$("filterDivision").value,env=$("filterEnv").value;
 const filtered=events.filter(e=>(!type||String(e.event_type)===type)&&(!division||e.division===division)&&(!env||((browserEnv(e)?.id||"unassigned")===env))&&(!q||browserEventText(e).includes(q)));
 const root=$("eventRows");root.replaceChildren();let previous=null,previousDate=null;
 const ordered=filtered.slice().sort((a,b)=>String(b.event_date||"").localeCompare(String(a.event_date||"")));
 for(const e of ordered){
  const g=browserEnv(e),key=g?.id||"unassigned",date=eventDateInfo(e.event_date);
  if(key!==previous){const head=eventSetTheme(elem("div",undefined,"browser-section-label event-env-section"),g);head.append(elem("strong",browserEnvName(e)));if(g)head.append(elem("span",g.effective_from+" 起","muted"));root.append(head);previous=key;previousDate=null;}
  if(date.key!==previousDate){root.append(eventDateGroup(date));previousDate=date.key;}
  root.append(browserEventCard(e));
 }
 $("browserStatus").textContent="符合 "+filtered.length+" 場賽事"+(hasMore?"（目前已載入 "+events.length+" 場；可繼續載入）":"")+"。點選卡片查看排名及完整牌組。";
 $("more").hidden=!hasMore;if(!filtered.length)browserEmpty(hasMore?"目前已載入的賽事沒有符合條件，可載入更多賽事。":"沒有符合條件的賽事。");if(typeof visitRefreshList==="function")visitRefreshList("JP");
}
function browserGroupArt(main,secondary,label){
 const hasMain=safeCardImage(main),hasSecondary=safeCardImage(secondary)&&secondary!==main;
 if(!hasMain&&!hasSecondary)return null;
 const wrap=elem("div",undefined,"browser-art-stack"+(hasMain&&hasSecondary?" has-secondary":""));
 const make=(url,alt,cls)=>{const img=elem("img",undefined,cls);img.src=url;img.alt=displayCardText(alt);img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";img.onerror=()=>{img.remove();wrap.classList.remove("has-secondary");if(!wrap.children.length)wrap.remove();else wrap.firstElementChild.className="browser-art";};return img;};
 wrap.append(make(hasMain?main:secondary,label+"代表卡","browser-art"));
 if(hasMain&&hasSecondary)wrap.append(make(secondary,label+"副圖","browser-art-secondary"));
 return wrap;
}
function browserGroupCard(g,total){
 const card=elem("button",undefined,"browser-archetype");card.type="button";
 const content=elem("div",undefined,"browser-archetype-content");content.append(elem("span","牌組類型","browser-kicker"),elem("strong",deckTypeDisplayLabel(g.label),"browser-archetype-title"),elem("span",g.n+" 副排名牌組","browser-archetype-count"));
 const small=elem("span",g.events+" 場賽事 · 冠軍 "+g.first_places+" 副","muted");content.append(small);
 const line=elem("div",undefined,"browser-share-bar"),bar=elem("div");bar.style.width=(total?Math.min(100,100*g.n/total):0)+"%";line.append(bar);content.append(line,elem("span",(total?(100*g.n/total).toFixed(1):"0")+"% 收錄占比","browser-percent"));
 card.append(content);
 const art=browserGroupArt(g.image,g.secondary_image,deckTypeDisplayLabel(g.label));if(art)card.append(art);
 card.onclick=()=>navTransition(()=>{browserGroup=g.group_key;browserSubgroup="";$("filterRank").value="";browserOffset=0;$("filter").value="";browserInvalidate();renderEventBrowser();window.scrollTo({top:0,behavior:"auto"});});return card;
}
function browserDeckCard(e){
 const card=elem("button",undefined,"browser-deck-card event-themed-card");card.type="button";card.append(eventDateHeader(eventDateInfo(e.event_date),browserType(e.event_type)));
 const head=browserHeader(e);const rankLabel=elem("span",jpRankLabel(e.rank),"browser-rank");rankLabel.title=Number(e.rank)>0?"原始名次：第 "+e.rank+" 名":"";head.append(rankLabel);card.append(head);
 if(codeOK(e.deck_code)){const img=elem("img",undefined,"browser-deck-picture");img.src=deckImage(e.deck_code);img.alt="日本官方60張牌組縮圖";img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";img.onerror=()=>img.replaceWith(elem("span","官方縮圖暫無法顯示","muted"));card.append(img);}
 card.append(eventSizeNode(e),elem("strong",browserEventTitle(e),"browser-event-title"));
 if(e.shop_name)card.append(elem("span",browserShop(e.shop_name),"browser-shop"));if(e.leaf_label)card.append(elem("span",deckTypeDisplayLabel(e.leaf_label),"browser-env"));if(e.method==="tie")card.append(elem("span","同優先候選："+(e.candidates||[]).filter(x=>x.top).map(x=>x.label).join("／"),"browser-partial"));if(e.method==="unknown")card.append(elem("span","未符合辨識規則","browser-partial"));card.append(elem("span",e.deck_code,"browser-code"));const foot=eventSetTheme(elem("div",undefined,"browser-foot event-theme-foot"),browserEnv(e));foot.append(elem("span",browserEnvName(e),"browser-env"));card.append(foot);
 card.onclick=()=>openBrowserDeck(e);return card;
}
function browserInvalidate(){browserTicket++;browserKey="";browserData=null;browserPending=false;}
function browserReset(){browserInvalidate();browserMode="events";browserGroup="";browserSubgroup="";browserOffset=0;$("filter").value="";$("filterDivision").value="";$("filterRank").value="";$("filterRank").hidden=true;$("eventRows").replaceChildren();}
function browserRank(){return browserMode==="decks"&&browserGroup?$("filterRank").value:"";}
function browserRequestKey(){return JSON.stringify([browserRank(),$("filterEnv").value,$("filterDivision").value,Number($("filterType").value||0),browserGroup,browserSubgroup,browserOffset]);}
function renderBrowserGroups(){
 if(!browserData)return;const root=$("eventRows");root.replaceChildren();const q=$("filter").value.trim().toLowerCase(),data=browserData;
 if(browserGroup){
  const group=data.groups.find(g=>g.group_key===browserGroup);$("browserGroupTitle").textContent=deckTypeDisplayLabel(group?.label)||(browserGroup==="unknown"?"其他":"牌組分類");const sub=$("browserSubgroup");sub.replaceChildren(researchOption("","全部子類型"));for(const x of data.subgroups||[])sub.append(researchOption(x.key,deckTypeDisplayLabel(x.label)+"（"+x.n+" 副）"));sub.hidden=(data.subgroups||[]).length<=1;sub.value=browserSubgroup;
  $("browserStatus").textContent="符合 "+data.count+" 副完整排名牌組"+(browserRank()?"｜"+$("filterRank").selectedOptions[0].textContent:"")+"｜依手動指定、自訂規則及預設分類。";
  for(const row of data.rows)root.append(browserDeckCard(row));
  if(!data.rows.length)browserEmpty("目前沒有符合此篩選條件的牌組。");
  $("browserPager").hidden=data.count<=browserSize;$("browserPageText").textContent="第 "+(Math.floor(browserOffset/browserSize)+1)+" / "+Math.max(1,Math.ceil(data.count/browserSize))+" 頁";$("browserPrev").disabled=browserOffset===0;$("browserNext").disabled=browserOffset+browserSize>=data.count;
 }else{
  const groups=data.groups.filter(g=>!q||[deckTypeDisplayLabel(g.label),g.label,g.jp,g.group_key].join(" ").toLowerCase().includes(q));
  $("browserStatus").textContent="共 "+data.total+" 副完整排名牌組｜"+groups.length+" 種顯示分類。自訂規則優先，未確認構築保留待分類，占比不是勝率。";
  for(const g of groups)root.append(browserGroupCard(g,data.total));
  if(!groups.length)browserEmpty("沒有符合條件的牌組類型。");
 }
}
async function fetchBrowserGroups(){
 const key=browserRequestKey();if(browserKey===key&&browserData){renderBrowserGroups();return;}if(browserPending&&browserKey===key)return;
 const ticket=++browserTicket,epoch=sessionEpoch;browserPending=true;browserKey=key;browserData=null;browserEmpty("正在讀取牌組分類…");$("browserStatus").textContent="正在統計已收錄的完整牌組…";
 try{
  const data=await researchCall("deck_browser",{environment:$("filterEnv").value,division:$("filterDivision").value,type:Number($("filterType").value||0),group:browserGroup,subgroup:browserSubgroup,offset:browserOffset,rank:browserRank()});
  if(ticket!==browserTicket||epoch!==sessionEpoch||browserMode!=="decks")return;
  browserData=data;renderBrowserGroups();
 }catch(e){if(ticket===browserTicket){browserKey="";$("browserStatus").textContent="牌組分類讀取失敗："+e.message;browserEmpty("可切換篩選或重新讀取。");}}
 finally{if(ticket===browserTicket)browserPending=false;}
}
function renderEventBrowser(){
 if(!canResearch()&&browserMode==="decks")browserMode="events";
 const decks=browserMode==="decks";if($("visitBarJP"))$("visitBarJP").hidden=decks||!canResearch()||!analysisUserId;$("jpPage").dataset.browseMode=browserMode;
 for(const [id,active] of [["browseEvents",!decks],["browseDecks",decks]]){$(id).classList.toggle("active",active);$(id).setAttribute("aria-pressed",String(active));}
 $("browserBreadcrumb").hidden=!decks||!browserGroup;if(!decks||!browserGroup)$("browserSubgroup").hidden=true;$("browserPager").hidden=true;$("filter").hidden=decks&&!!browserGroup;$("filterRank").hidden=!decks||!browserGroup;
 $("filter").placeholder=decks?"搜尋牌組名稱，例如多龍":"搜尋日期、地區、店家、組別";$("filter").setAttribute("aria-label",decks?"搜尋牌組":"搜尋賽事");
 if(decks){$("more").hidden=true;return fetchBrowserGroups();}else browserEventList();
}
function browserSwitch(mode){if(mode==="decks"&&!canResearch())return;browserMode=mode;browserGroup="";browserSubgroup="";$("filterRank").value="";browserOffset=0;$("filter").value="";browserInvalidate();renderEventBrowser();}
$("browseEvents").onclick=()=>browserSwitch("events");$("browseDecks").onclick=()=>browserSwitch("decks");$("browserBack").onclick=()=>navBackTo(s=>s.page==="jp"&&!s.browser?.group,()=>navTransition(()=>{browserGroup="";browserSubgroup="";$("filterRank").value="";browserOffset=0;browserInvalidate();renderEventBrowser();}));
for(const id of ["filterType","filterDivision","filterEnv","filterRank"])$(id).onchange=()=>{browserOffset=0;if(browserMode==="decks")browserInvalidate();renderEventBrowser();};
$("filter").oninput=()=>renderEventBrowser();$("browserPrev").onclick=()=>{browserOffset=Math.max(0,browserOffset-browserSize);browserInvalidate();renderEventBrowser();};$("browserNext").onclick=()=>{if(browserData&&browserOffset+browserSize<browserData.count){browserOffset+=browserSize;browserInvalidate();renderEventBrowser();}};

$("browserSubgroup").onchange=()=>{browserSubgroup=$("browserSubgroup").value;browserOffset=0;browserInvalidate();renderEventBrowser();};
