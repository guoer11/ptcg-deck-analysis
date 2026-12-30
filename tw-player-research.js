"use strict";
let twprOffset=0,twprFavoriteOnly=false,twprList=null,twprPlayerId="",twprPlayerName="",twprProfile=null,twprTab="history",twprMatchKey="",twprMatchData=new Map(),twprDeckItem=null,twprDeckData=null,twprDeckCache=new Map(),twprListTicket=0,twprProfileTicket=0,twprMatchTicket=0,twprDeckTicket=0,twprWriteTicket=0,twprMatchLoading=false;
const twprDivisions={Junior:"孩童組",Senior:"少年組",Master:"大師組",Open:"公開組"};
const twprRanks={1:"冠軍",2:"亞軍",4:"四強",8:"八強",16:"十六強"};
const twprResults={勝利:"win",敗北:"loss",平手:"tie",雙敗:"double",輪空勝利:"bye",輪空後退賽:"drop",未能判斷:"unknown"};
const twprActive=()=>activePage==="players"&&typeof jpprMarket!=="undefined"&&jpprMarket==="tw"&&canResearch();
const twprProfileActive=()=>activePage==="twPlayerProfile"&&canResearch();
const twprDeckActive=()=>activePage==="twPlayerDeck"&&canResearch();
const twprName=(v,id)=>String(v||id||"未命名選手");
const twprDivision=v=>twprDivisions[v]||v||"未標示";
const twprRank=v=>v==null?"未列入最終排名":(twprRanks[Number(v)]||"第 "+v+" 名");
const twprRecordText=r=>r&&(Number(r.wins)+Number(r.losses)+Number(r.draws)>0)?[r.wins||0,r.losses||0,r.draws||0].join("／"):"—";
const twprPercent=(a,b)=>b?((a/b)*100).toFixed(1)+"%":"—";
const twprSafeImage=v=>typeof v==="string"&&(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(v)||/^https:\/\//i.test(v));
const twprValidDeckCode=v=>typeof v==="string"&&/^[A-Za-z0-9]{6}-[A-Za-z0-9]{6}-[A-Za-z0-9]{6}$/.test(v);
const twprDeckImage=d=>{
 const official=d?.official_deck||{},manual=d?.manual_deck||{};
 for(const value of [official.preview_url,official.image_url,manual.picture,manual.preview_url])if(twprSafeImage(value))return value;
 const code=String(official.code||manual.code||"");
 return twprValidDeckCode(code)?"https://asia.pokemon-card.com/tw/deck-img/"+code+".png":"";
};
async function twprCall(action,extra={}){
 await refreshCredential();
 if(!canResearch()||!credential?.Authorization)throw Error("請先登入並確認研究會員授權。");
 const response=await fetch(BASE+"/functions/v1/tw-match-archive",{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json",...credential},body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(60000)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||data.error)throw Error(data.error||("HTTP "+response.status));
 return data;
}
function twprFavoriteTabs(){
 for(const [id,on] of [["twprAll",!twprFavoriteOnly],["twprFav",twprFavoriteOnly]]){
  $(id).classList.toggle("active",on);$(id).setAttribute("aria-pressed",String(on));
 }
}
function twprRenderList(){
 const root=$("twprRows");root.replaceChildren();twprFavoriteTabs();
 const data=twprList||{rows:[],total:0,archive_count:0};
 for(const row of data.rows||[]){
  const tr=elem("tr"),nameCell=elem("td"),name=prButton(twprName(row.name,row.player_id),()=>twprOpen(row.player_id,row.name),"intl-deck-link");
  const id=elem("small",row.player_id,"muted twpr-player-id");nameCell.append(name,id);
  const division=elem("td",twprDivision(row.division));
  const deck=elem("td",row.latest_deck||"尚無牌組紀錄","twpr-deck-name");
  if(row.latest_date)deck.append(elem("small",row.latest_date,"muted twpr-latest-date"));
  const count=elem("td",String(row.event_count||0));
  const favoriteCell=elem("td"),favorite=prButton(row.favorite?"★ 已收藏":"☆ 收藏",()=>twprFavoriteWrite(row.player_id,!row.favorite),"twpr-favorite");
  favorite.setAttribute("aria-pressed",String(!!row.favorite));favoriteCell.append(favorite);
  tr.append(nameCell,division,deck,count,favoriteCell);root.append(tr);
 }
 const pages=Math.max(1,Math.ceil((data.total||0)/50));
 $("twprPage").textContent="第 "+(Math.floor(twprOffset/50)+1)+"／"+pages+" 頁";
 $("twprPrev").disabled=twprOffset===0;$("twprNext").disabled=twprOffset+50>=(data.total||0);
 $("twprStatus").textContent=data.total
  ?"符合 "+data.total+" 位選手｜來源為 "+(data.archive_count||0)+" 場已匯入完整對戰封存。"
  :"目前尚無符合條件的台灣選手；請先至「更新賽事」→「台灣」匯入排名站封存賽事。";
}
async function twprSearch(reset=true){
 if(!twprActive())return;
 if(reset)twprOffset=0;
 const ticket=++twprListTicket,epoch=sessionEpoch;
 const ok=()=>ticket===twprListTicket&&epoch===sessionEpoch&&twprActive();
 $("twprStatus").textContent="查詢台灣已收錄選手…";
 try{
  const v=await twprCall("player_search",{query:$("twprQuery").value,division:$("twprDivision").value,favorite:twprFavoriteOnly,offset:twprOffset});
  if(!ok())return;
  twprList=v.data||{rows:[],total:0,archive_count:0};
  if(twprOffset>0&&twprOffset>=twprList.total){twprOffset=Math.max(0,Math.floor((twprList.total-1)/50)*50);return twprSearch(false);}
  twprRenderList();
 }catch(error){if(ok())$("twprStatus").textContent="查詢失敗："+error.message;}
}
async function twprFavoriteWrite(playerId,favorite){
 if(!canResearch()||!/^tw[0-9]{8}$/i.test(String(playerId)))return;
 const ticket=++twprWriteTicket,epoch=sessionEpoch;
 const buttons=[...document.querySelectorAll(".twpr-favorite"),$("twprStar")].filter(Boolean);
 buttons.forEach(button=>button.disabled=true);
 try{
  await twprCall("player_favorite",{player_id:String(playerId).toLowerCase(),favorite:!!favorite});
  if(ticket!==twprWriteTicket||epoch!==sessionEpoch)return;
  if(twprProfile&&twprPlayerId===String(playerId).toLowerCase()){
   twprProfile={...twprProfile,favorite:!!favorite};twprRenderProfile();
  }
  if(twprActive())await twprSearch(false);
 }catch(error){
  if(ticket===twprWriteTicket&&epoch===sessionEpoch){
   if(twprProfileActive())$("twprProfileStatus").textContent="收藏更新失敗："+error.message;
   else if(twprActive())$("twprStatus").textContent="收藏更新失敗："+error.message;
  }
 }finally{if(ticket===twprWriteTicket)buttons.forEach(button=>button.disabled=false);}
}
function twprClearProfileView(id,name){
 $("twprName").textContent=twprName(name,id);
 $("twprMeta").textContent="台灣｜PTCG ID "+id;
 $("twprStar").textContent="☆ 收藏";$("twprStar").disabled=true;$("twprStar").setAttribute("aria-pressed","false");
 $("twprProfileStatus").textContent="讀取選手歷史…";
 for(const key of ["twprHistoryRows","twprMatchRows","twprMatchupRows","twprKnockoutRows","twprDeckRows","twprCompareRows","twprMatchMetrics"])$(key).replaceChildren();
 for(const key of ["twprMatchStatus","twprKnockoutStatus","twprDeckStatsNote","twprCompareStatus"])$(key).textContent="";
 $("twprMatchEvent").replaceChildren(new Option("全部已收錄賽事","all"));$("twprMatchEvent").value="all";
 $("twprMatchRun").disabled=false;$("twprMatchAll").disabled=false;$("twprMatchStop").disabled=true;$("twprCompareRun").disabled=true;
 twprShowTab("history");
}
function twprOpen(playerId,name){
 const id=String(playerId||"").toLowerCase();if(!canResearch()||!/^tw[0-9]{8}$/.test(id))return;
 return navTransition(()=>{
  twprProfileTicket++;twprMatchTicket++;twprDeckTicket++;twprWriteTicket++;
  twprPlayerId=id;twprPlayerName=twprName(name,id);twprProfile=null;twprTab="history";twprMatchKey="";
  twprMatchData=new Map();twprMatchLoading=false;twprDeckItem=null;twprDeckData=null;
  twprClearProfileView(id,name);
  showPage("twPlayerProfile");
 });
}
async function twprLoadProfile(){
 if(!twprPlayerId||!twprProfileActive())return;
 const ticket=++twprProfileTicket,epoch=sessionEpoch,id=twprPlayerId;
 const ok=()=>ticket===twprProfileTicket&&epoch===sessionEpoch&&twprProfileActive()&&id===twprPlayerId;
 $("twprProfileStatus").textContent="讀取選手歷史…";
 try{
  const v=await twprCall("player_profile",{player_id:id});
  if(!ok())return;
  twprProfile=v.data||null;twprPlayerName=twprName(twprProfile?.player?.name,id);
  twprRenderProfile();
 }catch(error){if(ok())$("twprProfileStatus").textContent="讀取失敗："+error.message;}
}
function twprHistory(){
 return Array.isArray(twprProfile?.history)?twprProfile.history:[];
}
function twprShowTab(tab){
 twprTab=tab;
 for(const key of ["history","matches","decks","compare"]){
  $("twpr"+key[0].toUpperCase()+key.slice(1)).hidden=key!==tab;
  const button=$("twprTab"+key[0].toUpperCase()+key.slice(1));
  button.classList.toggle("active",key===tab);button.setAttribute("aria-pressed",String(key===tab));
 }
 if(tab==="matches")twprRenderMatches();
 if(tab==="decks")twprRenderDeckStats();
 if(tab==="compare")twprRenderCompareOptions();
}
function twprRenderProfile(){
 if(!twprProfileActive()||!twprProfile)return;
 const player=twprProfile.player||{},history=twprHistory();
 $("twprName").textContent=twprName(player.name,twprPlayerId);
 $("twprMeta").textContent="台灣｜PTCG ID "+twprPlayerId+"｜已收錄 "+history.length+" 場賽事｜"+[...new Set(history.map(h=>twprDivision(h.division)))].join("、");
 $("twprStar").textContent=twprProfile.favorite?"★ 已收藏":"☆ 收藏";
 $("twprStar").setAttribute("aria-pressed",String(!!twprProfile.favorite));$("twprStar").disabled=false;
 $("twprProfileStatus").textContent=history.length
  ?"依本站已匯入的完整對戰封存整理；勝負依封存 TtlScore 推算，雙敗、輪空與退賽依封存資料判定。未收錄賽事不代表沒有參賽。"
  :"尚無已收錄賽事。";
 const root=$("twprHistoryRows");root.replaceChildren();
 for(const h of history){
  const tr=elem("tr"),compare=elem("td"),check=elem("input");
  check.type="checkbox";check.disabled=true;check.title="目前封存保存牌組名稱、代碼或圖片，沒有逐張卡表，暫不支援卡牌差異比較";
  const compareLabel=elem("label","","pr-compare-label");compareLabel.append(check);compare.append(compareLabel);
  const eventCell=elem("td"),date=elem("span",h.event_date||"日期未收錄","pr-history-date"),title=elem("span",h.title||("TID "+h.tid));
  eventCell.append(date,document.createTextNode("｜"));
  if(/^https:\/\/tcg\.sfc-jpn\.jp\//i.test(String(h.source_url||""))){
   const link=elem("a",h.title||("TID "+h.tid));link.href=h.source_url;link.target="_blank";link.rel="noopener noreferrer";eventCell.append(link);
  }else eventCell.append(title);
  const division=elem("td",twprDivision(h.division));
  const rank=elem("td",twprRank(h.rank));
  const deck=elem("td",h.deck_name||"未記錄");
  if(h.status==="dropped")deck.append(elem("small","中途退賽","muted twpr-dropped"));
  const record=elem("td",twprRecordText(h.record));
  const actions=elem("td"),match=prButton("對戰表",()=>{twprMatchKey=String(h.tid);$("twprMatchEvent").value=twprMatchKey;twprShowTab("matches");twprLoadMatches(false);});
  const deckButton=prButton(h.deck_available?"查看牌組":"未記錄",()=>twprOpenDeck(h),"twpr-deck-open");deckButton.disabled=!h.deck_available;
  actions.append(match,deckButton);
  tr.append(compare,eventCell,division,rank,deck,record,actions);root.append(tr);
 }
 const select=$("twprMatchEvent");select.replaceChildren(new Option("全部已收錄賽事","all"));
 for(const h of history)select.append(new Option((h.event_date||"日期未收錄")+"｜"+(h.title||h.tid)+"｜"+twprDivision(h.division),String(h.tid)));
 if(!history.some(h=>String(h.tid)===twprMatchKey)&&twprMatchKey!=="all")twprMatchKey=history[0]?String(history[0].tid):"";
 select.value=twprMatchKey||"all";
 twprRenderDeckStats();twprRenderCompareOptions();twprShowTab(twprTab);
}
function twprMetric(label,value){
 const node=elem("div",undefined,"metric");node.append(elem("span",label),elem("strong",String(value)));return node;
}
function twprRenderDeckStats(){
 const root=$("twprDeckRows");root.replaceChildren();
 const groups=new Map(),history=twprHistory();
 for(const h of history){
  const name=String(h.deck_name||"未記錄");
  const item=groups.get(name)||{name,count:0,wins:0,losses:0,draws:0,double_losses:0,bye_wins:0};
  item.count++;for(const key of ["wins","losses","draws","double_losses","bye_wins"])item[key]+=Number(h.record?.[key]||0);
  groups.set(name,item);
 }
 const rows=[...groups.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,"zh-Hant"));
 for(const item of rows){
  const games=item.wins+item.losses+item.draws;
  const tr=elem("tr");
  tr.append(elem("td",item.name),elem("td",String(item.count)),elem("td",twprPercent(item.count,history.length)),
   elem("td",[item.wins,item.losses,item.draws].join("／")),elem("td",games?twprPercent(item.wins+item.draws/2,games):"—"));
  root.append(tr);
 }
 $("twprDeckStatsNote").textContent=rows.length
  ?"依牌組名稱彙整已收錄賽事；勝率僅計勝、敗、和，不將雙敗、輪空或未能判斷納入。"
  :"目前沒有可統計的牌組紀錄。";
}
async function twprLoadMatches(all=false){
 if(!twprProfileActive()||twprMatchLoading)return;
 const history=twprHistory(),selected=$("twprMatchEvent").value;
 const allTargets=all||selected==="all",targets=allTargets?history:history.filter(h=>String(h.tid)===String(selected||twprMatchKey));
 $("twprMatchMetrics").replaceChildren();$("twprMatchRows").replaceChildren();$("twprMatchupRows").replaceChildren();$("twprKnockoutRows").replaceChildren();$("twprKnockoutStatus").textContent="";
 if(!targets.length){$("twprMatchStatus").textContent="沒有可讀取的賽事。";return;}
 const ticket=++twprMatchTicket,epoch=sessionEpoch,id=twprPlayerId;
 const ok=()=>ticket===twprMatchTicket&&epoch===sessionEpoch&&twprProfileActive()&&id===twprPlayerId;
 twprMatchLoading=true;$("twprMatchRun").disabled=$("twprMatchAll").disabled=true;$("twprMatchStop").disabled=false;
 let failures=0;
 try{
  for(let i=0;i<targets.length;i++){
   if(!ok())return;
   const h=targets[i],tid=String(h.tid),cacheKey=id+":"+tid;
   if(!twprMatchData.has(cacheKey)){
    $("twprMatchStatus").textContent="讀取 "+(h.title||tid)+"｜"+(i+1)+"/"+targets.length;
    try{
     const v=await twprCall("player_matches",{player_id:id,tid});
     if(!ok())return;
     twprMatchData.set(cacheKey,v.data);
    }catch(error){if(!ok())return;failures++;$("twprMatchStatus").textContent="讀取 "+tid+" 失敗："+error.message;}
   }
  }
  if(!ok())return;
  twprMatchKey=allTargets?"all":String(targets[0].tid);$("twprMatchEvent").value=twprMatchKey;
  twprRenderMatches();
  $("twprMatchStatus").textContent=(allTargets?"已分析全部已收錄賽事":"已讀取本場對戰表")+"｜成功 "+(targets.length-failures)+" 場、失敗 "+failures+" 場。勝負依封存 TtlScore 推算，並非官方逐桌公布。";
 }finally{
  if(ok()){twprMatchLoading=false;$("twprMatchRun").disabled=$("twprMatchAll").disabled=false;$("twprMatchStop").disabled=true;twprRenderMatches();}
 }
}
function twprRenderMatches(){
 const history=twprHistory(),key=$("twprMatchEvent").value||twprMatchKey||"all";
 const belongsToPlayer=data=>!!data&&String(data.player?.player_id||"").toLowerCase()===twprPlayerId;
 const datasets=key==="all"?history.map(h=>twprMatchData.get(twprPlayerId+":"+String(h.tid))).filter(belongsToPlayer):[twprMatchData.get(twprPlayerId+":"+String(key))].filter(belongsToPlayer);
 const matches=datasets.flatMap(data=>(data.matches||[]).map(item=>({...item,event_title:data.event?.title||data.event?.tid||""})));
 const knockoutMatches=datasets.flatMap(data=>(data.knockout_matches||[]).map(item=>({...item,event_title:data.event?.title||data.event?.tid||""})));
 const counts={勝利:0,敗北:0,平手:0,雙敗:0,輪空勝利:0,輪空後退賽:0,未能判斷:0};
 for(const item of [...matches,...knockoutMatches])if(Object.hasOwn(counts,item.result))counts[item.result]++;
 const metrics=$("twprMatchMetrics");metrics.replaceChildren();
 for(const [label,value] of [["勝",counts.勝利],["敗",counts.敗北],["和",counts.平手],["雙敗",counts.雙敗],["輪空勝",counts.輪空勝利],["輪空退賽",counts.輪空後退賽],["未判定",counts.未能判斷]])metrics.append(twprMetric(label,value));
 const root=$("twprMatchRows");root.replaceChildren();
 for(const item of matches){
  const tr=elem("tr"),round=elem("td","Round "+item.round_no),result=elem("td",item.result),opponent=elem("td"),deck=elem("td",item.opponent_deck_name||"未記錄"),table=elem("td",item.table==null?"—":String(item.table)),note=elem("td",item.note||item.source||"");
  result.className=item.result==="勝利"?"pr-win":item.result==="敗北"?"pr-loss":item.result==="平手"?"pr-tie":item.result==="雙敗"?"twpr-double-loss":"";
  if(item.opponent_id)opponent.append(prButton(item.opponent_name||item.opponent_id,()=>twprOpen(item.opponent_id,item.opponent_name),"intl-deck-link"));
  else opponent.textContent=item.opponent_name||"輪空";
  if(item.source)note.append(elem("small",item.source,"muted"));
  tr.append(round,result,opponent,deck,table,note);root.append(tr);
 }

 const knockoutRoot=$("twprKnockoutRows");knockoutRoot.replaceChildren();
 for(const item of knockoutMatches){
  const tr=elem("tr"),stage=elem("td",item.stage_label||"淘汰賽"),result=elem("td",item.result||"待確認"),opponent=elem("td"),deck=elem("td",item.opponent_deck_name||"未記錄"),winner=elem("td",item.winner_name||"待確認");
  if(key==="all"&&item.event_title)stage.append(elem("small",item.event_title,"muted twpr-knockout-event"));
  result.className=item.result==="勝利"?"pr-win":item.result==="敗北"?"pr-loss":"twpr-knockout-pending";
  if(item.opponent_id)opponent.append(prButton(item.opponent_name||item.opponent_id,()=>twprOpen(item.opponent_id,item.opponent_name),"intl-deck-link"));
  else opponent.textContent=item.opponent_name||"待確認";
  tr.append(stage,result,opponent,deck,winner);knockoutRoot.append(tr);
 }
 const knockoutStatus=$("twprKnockoutStatus"),selectedDataset=key==="all"?null:datasets[0]||null;
 if(knockoutMatches.length){
  knockoutStatus.textContent="共顯示 "+knockoutMatches.length+" 場複賽對戰；勝敗依排名站已記錄的複賽勝者。";
 }else if(key==="all"){
  const hasMaster=datasets.some(data=>data.knockout_format==="TOP16");
  knockoutStatus.textContent=hasMaster
   ?"目前沒有可顯示的 TOP8 複賽紀錄；大師組 TOP16 暫不顯示。"
   :"目前已收錄賽事沒有可顯示的 TOP8 複賽紀錄。";
 }else if(!selectedDataset){
  knockoutStatus.textContent="請先讀取本場對戰表。";
 }else if(selectedDataset.knockout_format==="TOP16"){
  knockoutStatus.textContent="大師組採 TOP16 複賽，目前尚未納入這個 TOP8 顯示區塊。";
 }else if(!selectedDataset.knockout_available){
  knockoutStatus.textContent="本場尚未匯入完整的 TOP8 複賽名單。";
 }else if(!selectedDataset.knockout_qualified){
  knockoutStatus.textContent="本場已收錄 TOP8 複賽資料；此選手未進入複賽。";
 }else{
  knockoutStatus.textContent="此選手已進入 TOP8；目前尚無可顯示的複賽對戰場次。";
 }

 const matchup=new Map();
 const matchupMatches=[...matches,...knockoutMatches];
 for(const item of matchupMatches){
  if(!["勝利","敗北","平手"].includes(item.result)||!item.opponent_deck_name)continue;
  const row=matchup.get(item.opponent_deck_name)||{name:item.opponent_deck_name,wins:0,losses:0,draws:0};
  if(item.result==="勝利")row.wins++;else if(item.result==="敗北")row.losses++;else row.draws++;
  matchup.set(item.opponent_deck_name,row);
 }
 const matchupRoot=$("twprMatchupRows");matchupRoot.replaceChildren();
 for(const row of [...matchup.values()].sort((a,b)=>(b.wins+b.losses+b.draws)-(a.wins+a.losses+a.draws))){
  const total=row.wins+row.losses+row.draws,tr=elem("tr");
  tr.append(elem("td",row.name),elem("td",[row.wins,row.losses,row.draws].join("／")),elem("td",String(total)),elem("td",twprPercent(row.wins+row.draws/2,total)));
  matchupRoot.append(tr);
 }
 if(!matches.length)$("twprMatchStatus").textContent="尚未讀取本場對戰表；選擇賽事後按「讀取本場對戰表」，或分析所有已收錄賽事。";
}
async function twprLoadDeckData(h){
 const tid=String(h.tid),key=twprPlayerId+":"+tid;
 if(twprDeckCache.has(key))return twprDeckCache.get(key);
 const data=await twprCall("player_deck",{player_id:twprPlayerId,tid});
 twprDeckCache.set(key,data.data);if(twprDeckCache.size>80)twprDeckCache.delete(twprDeckCache.keys().next().value);
 return data.data;
}
function twprRenderCompareOptions(){
 if(!twprProfileActive())return;
 const history=twprHistory().filter(h=>h.deck_image_available),older=$("twprCompareOlder"),newer=$("twprCompareNewer");
 const makeOptions=()=>history.map(h=>new Option((h.event_date||"日期未收錄")+"｜"+(h.title||h.tid)+"｜"+(h.deck_name||"未命名"),String(h.tid)));
 older.replaceChildren(...makeOptions());newer.replaceChildren(...makeOptions());
 if(history.length>1){
  older.value=String(history[1].tid);newer.value=String(history[0].tid);
 }
 $("twprCompareRun").disabled=history.length<2;
 $("twprCompareStatus").textContent=history.length<2
  ?"至少需要兩場有牌組紀錄的賽事才能比較。"
  :"可並排檢視兩場已保存的牌組圖片；目前沒有逐張卡表，無法計算卡牌增減。";
}
async function twprCompareRun(){
 if(!twprProfileActive())return;
 const history=twprHistory(),older=history.find(h=>String(h.tid)===$("twprCompareOlder").value),newer=history.find(h=>String(h.tid)===$("twprCompareNewer").value);
 if(!older||!newer||String(older.tid)===String(newer.tid)){$("twprCompareStatus").textContent="請選擇兩場不同的賽事。";return;}
 const ticket=++twprDeckTicket,epoch=sessionEpoch,id=twprPlayerId,ok=()=>ticket===twprDeckTicket&&epoch===sessionEpoch&&twprProfileActive()&&id===twprPlayerId;
 $("twprCompareRun").disabled=true;$("twprCompareStatus").textContent="讀取兩場牌組圖片…";$("twprCompareRows").replaceChildren();
 try{
  const a=await twprLoadDeckData(older);if(!ok())return;
  const b=await twprLoadDeckData(newer);if(!ok())return;
  const root=$("twprCompareRows");
  for(const [label,h,data] of [["較早賽事",older,a],["較新賽事",newer,b]]){
   const card=elem("article",undefined,"twpr-compare-card"),head=elem("div",undefined,"twpr-compare-head");
   head.append(elem("strong",label),elem("span",(h.event_date||"")+"｜"+(h.title||h.tid),"muted"));card.append(head,elem("p",h.deck_name||data.deck_name||"未命名牌組"));
   const src=twprDeckImage(data);
   if(src){const img=elem("img");img.src=src;img.alt=(h.deck_name||"牌組")+"圖片";img.loading="lazy";img.referrerPolicy="no-referrer";img.onerror=()=>{img.remove();card.append(elem("p","牌組圖片暫時無法載入。","muted"));};card.append(img);}
   else card.append(elem("p","此場目前只有牌組名稱，沒有可預覽圖片。","muted"));
   root.append(card);
  }
  $("twprCompareStatus").textContent="已並排顯示兩場牌組圖片；封存目前沒有逐張卡表，尚不能計算新增、移除或張數差異。";
 }catch(error){if(ok())$("twprCompareStatus").textContent="牌組圖片讀取失敗："+error.message;}
 finally{if(ok())$("twprCompareRun").disabled=false;}
}
function twprOpenDeck(h){
 if(!twprProfileActive()||!h)return;
 return navTransition(()=>{twprDeckTicket++;twprDeckItem=h;twprDeckData=null;showPage("twPlayerDeck");});
}
async function twprLoadDeck(){
 const h=twprDeckItem;if(!h||!twprDeckActive())return;
 const ticket=++twprDeckTicket,epoch=sessionEpoch,id=twprPlayerId,ok=()=>ticket===twprDeckTicket&&epoch===sessionEpoch&&twprDeckActive()&&id===twprPlayerId;
 $("twprDeckCards").replaceChildren(elem("p","讀取牌組資料…","muted"));
 try{twprDeckData=await twprLoadDeckData(h);if(ok())twprRenderDeck();}
 catch(error){if(ok())$("twprDeckCards").replaceChildren(elem("p","讀取失敗："+error.message,"warn"));}
}
function twprCopyDeckCodeButton(code){
 const button=elem("button","複製代碼");
 button.type="button";
 button.onclick=async()=>{
  try{
   await navigator.clipboard.writeText(code);
   button.textContent="已複製";
   window.setTimeout(()=>{if(button.isConnected)button.textContent="複製代碼";},1500);
  }catch{window.prompt("請複製牌組代碼",code);}
 };
 return button;
}
function twprRenderDeck(){
 if(!twprDeckActive()||!twprDeckItem||!twprDeckData)return;
 const h=twprDeckItem,d=twprDeckData,root=$("twprDeckCards");root.replaceChildren();
 $("twprDeckTitle").textContent=twprName(d.player?.name,twprPlayerName)+"｜"+(d.deck_name||h.deck_name||"牌組紀錄");
 $("twprDeckMeta").textContent=(d.event?.event_date||h.event_date||"日期未收錄")+"｜"+(d.event?.title||h.title||h.tid)+"｜"+twprDivision(h.division);
 const src=twprDeckImage(d);
 if(src){
  const img=elem("img");img.src=src;img.alt=(d.deck_name||h.deck_name||"完整牌組")+"圖片";img.loading="eager";img.referrerPolicy="no-referrer";img.className="twpr-deck-image";
  img.onerror=()=>img.remove();
  root.append(img);
 }else root.append(elem("p","目前只有牌組名稱，尚無可用的牌組圖片。","muted"));
 const code=String(d.official_deck?.code||d.manual_deck?.code||"");
 if(twprValidDeckCode(code))root.append(twprCopyDeckCodeButton(code));
}
function twprBack(){
 if(typeof navBackTo==="function")navBackTo(s=>(s.page==="twPlayerProfile"&&s.player?.market==="tw")||(s.page==="players"&&s.player?.market==="tw"),()=>{jpprSetMarket("tw");showPage("players");});
 else{jpprSetMarket("tw");showPage("players");}
}
function twprDeckBack(){
 if(typeof navBackTo==="function")navBackTo(s=>s.page==="twPlayerProfile"&&s.player?.market==="tw"&&s.player?.playerId===twprPlayerId,()=>showPage("twPlayerProfile"));
 else showPage("twPlayerProfile");
}
function twprCapture(){
 if(activePage==="twPlayerProfile")return {market:"tw",key:twprPlayerId,page:"profile",playerId:twprPlayerId,playerName:twprPlayerName,profile:twprProfile,tab:twprTab,matchKey:twprMatchKey,matchData:new Map(twprMatchData),matchStatus:$("twprMatchStatus").textContent};
 if(activePage==="twPlayerDeck")return {market:"tw",key:twprPlayerId+":"+(twprDeckItem?.tid||""),page:"deck",playerId:twprPlayerId,playerName:twprPlayerName,deckItem:twprDeckItem,deckData:twprDeckData,profile:twprProfile,tab:twprTab,matchKey:twprMatchKey,matchData:new Map(twprMatchData)};
 if(twprActive())return {market:"tw",key:"tw-list",page:"list",favoriteOnly:twprFavoriteOnly,offset:twprOffset,list:twprList,rows:Array.from($("twprRows").childNodes),inputs:[$("twprQuery").value,$("twprDivision").value],status:$("twprStatus").textContent,pageText:$("twprPage").textContent};
 return null;
}
async function twprRestore(state){
 twprListTicket++;twprProfileTicket++;twprMatchTicket++;twprDeckTicket++;
 jpprSetMarket("tw");
 twprPlayerId=String(state.playerId||"");twprPlayerName=String(state.playerName||"");twprProfile=state.profile||null;twprTab=state.tab||"history";twprMatchKey=state.matchKey||"";twprMatchData=new Map(state.matchData||[]);
 twprFavoriteOnly=!!state.favoriteOnly;twprMatchLoading=false;twprOffset=Number(state.offset)||0;twprList=state.list||null;twprDeckItem=state.deckItem||null;twprDeckData=state.deckData||null;
 if(activePage==="players"){
  const inputs=state.inputs||["",""];[$("twprQuery").value,$("twprDivision").value]=inputs;
  if(state.rows)$("twprRows").replaceChildren(...state.rows);else $("twprRows").replaceChildren();
  $("twprStatus").textContent=state.status||"";$("twprPage").textContent=state.pageText||"";
  $("twprPrev").disabled=twprOffset===0;$("twprNext").disabled=twprOffset+50>=(twprList?.total||0);
  twprFavoriteTabs();if(!state.rows||!twprList)await twprSearch(false);
 }else if(twprProfileActive()){
  if(twprProfile)twprRenderProfile();else await twprLoadProfile();
  if(state.matchStatus)$("twprMatchStatus").textContent=state.matchStatus;
 }else if(twprDeckActive()){
  if(twprDeckData)twprRenderDeck();else await twprLoadDeck();
 }
}
function twprOnPage(page,restore){
 if(page!=="twPlayerProfile"){twprProfileTicket++;twprMatchTicket++;twprMatchLoading=false;if($("twprMatchRun"))$("twprMatchRun").disabled=false;if($("twprMatchAll"))$("twprMatchAll").disabled=false;if($("twprMatchStop"))$("twprMatchStop").disabled=true;}
 if(page!=="twPlayerDeck")twprDeckTicket++;
 if(page==="twPlayerProfile"){if(!restore||!twprProfile)void twprLoadProfile();else twprRenderProfile();}
 if(page==="twPlayerDeck"){if(!restore||!twprDeckData)void twprLoadDeck();else twprRenderDeck();}
}
function twprReload(page){
 if(page==="twPlayerProfile"){void twprLoadProfile();return true;}
 if(page==="twPlayerDeck"){void twprLoadDeck();return true;}
 return false;
}
function twprClose(){
 twprProfileTicket++;twprMatchTicket++;twprDeckTicket++;twprWriteTicket++;
 twprPlayerId="";twprPlayerName="";twprProfile=null;twprMatchKey="";twprMatchData.clear();twprDeckItem=null;twprDeckData=null;twprMatchLoading=false;
}
function twprReset(){
 twprClose();twprListTicket++;twprFavoriteOnly=false;twprOffset=0;twprList=null;twprDeckCache.clear();
 for(const id of ["twprRows","twprHistoryRows","twprMatchRows","twprMatchupRows","twprDeckRows","twprCompareRows","twprMatchMetrics"])if($(id))$(id).replaceChildren();
 for(const id of ["twprStatus","twprPage","twprProfileStatus","twprMeta","twprMatchStatus","twprDeckStatsNote","twprCompareStatus"])if($(id))$(id).textContent="";
 if($("twprQuery"))$("twprQuery").value="";if($("twprDivision"))$("twprDivision").value="";
 if($("twprMatchEvent"))$("twprMatchEvent").replaceChildren(new Option("全部已收錄賽事","all"));
}
$("twprAll").onclick=()=>{twprFavoriteOnly=false;twprSearch();};
$("twprFav").onclick=()=>{twprFavoriteOnly=true;twprSearch();};
$("twprRefresh").onclick=()=>twprSearch(false);
$("twprSearch").onclick=()=>twprSearch();
$("twprQuery").onkeydown=e=>{if(e.key==="Enter")twprSearch();};
$("twprDivision").onchange=()=>twprSearch();
$("twprPrev").onclick=()=>{twprOffset=Math.max(0,twprOffset-50);twprSearch(false);};
$("twprNext").onclick=()=>{if(twprOffset+50<(twprList?.total||0)){twprOffset+=50;twprSearch(false);}};
$("twprStar").onclick=()=>twprFavoriteWrite(twprPlayerId,!twprProfile?.favorite);
$("twprBack").onclick=twprBack;$("twprDeckBack").onclick=twprDeckBack;
for(const button of $("twprTabs").querySelectorAll("button"))button.onclick=()=>twprShowTab(button.dataset.twprTab);
$("twprMatchEvent").onchange=()=>{twprMatchKey=$("twprMatchEvent").value;twprRenderMatches();};
$("twprMatchRun").onclick=()=>twprLoadMatches(false);
$("twprMatchAll").onclick=()=>twprLoadMatches(true);
$("twprMatchStop").onclick=()=>{twprMatchTicket++;twprMatchLoading=false;$("twprMatchRun").disabled=$("twprMatchAll").disabled=false;$("twprMatchStop").disabled=true;$("twprMatchStatus").textContent="已停止讀取；已完成的賽事資料保留。";};
$("twprCompareRun").onclick=twprCompareRun;
