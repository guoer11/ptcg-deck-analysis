"use strict";
// Visit records belong to the signed-in account, not the browser or shared results.
const visitMarkets=["JP","INT","TW"],visitNames={JP:"日本",INT:"國際",TW:"台灣"};
let visitUser=null,visitEpoch=0,visitReady=false,visitBusy=false,visitError="",visitLast=0,visitSeen=new Set(),visitPending=new Map(),visitHide={JP:false,INT:false,TW:false};
const visitKey=(market,id,division="")=>market==="INT"?String(id)+":"+division:String(id);
const visitToken=(market,key)=>market+"|"+key;
const visitValid=(market,key)=>typeof key==="string"&&visitMarkets.includes(market)&&(market==="INT"?/^[1-9]\d{0,15}:(JR|SR|MA)$/:/^[1-9]\d{0,15}$/).test(key);
const visitHas=(market,key)=>visitSeen.has(visitToken(market,key));
const visitOnly=market=>!!visitUser&&visitReady&&visitHide[market];
function visitCurrent(epoch,user){return epoch===visitEpoch&&user===visitUser&&user===analysisUserId&&canResearch();}
async function visitCall(action,payload,epoch,user){
 await refreshCredential();if(!visitCurrent(epoch,user)||!credential?.Authorization)throw Error("登入已變更");
 const r=await fetch(BASE+"/functions/v1/event-visits",{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json",...credential},body:JSON.stringify({action,...payload}),signal:AbortSignal.timeout(25000)});
 const data=await r.json();if(!r.ok)throw Error(data.error||"同步失敗");return data;
}
function visitAccountLoad(user){
 visitEpoch++;visitUser=canResearch()&&user?user:null;visitReady=false;visitBusy=false;visitError="";visitLast=0;visitSeen=new Set();visitPending=new Map();visitHide={JP:false,INT:false,TW:false};
 for(const m of visitMarkets){$("visitBar"+m).hidden=!visitUser;$("visitOnly"+m).checked=false;}
 visitRefresh();if(visitUser)visitSync(true);
}
function visitToolbar(m,total,read){
 const bar=$("visitBar"+m),box=$("visitOnly"+m);
 bar.hidden=!visitUser||m==="JP"&&typeof browserMode!=="undefined"&&browserMode!=="events";
 box.checked=visitHide[m];box.disabled=!visitReady;
 $("visitReset"+m).disabled=!visitReady||visitBusy;
 $("visitSync"+m).disabled=visitBusy;
 $("visitProgress"+m).textContent=visitReady?"已瀏覽 "+read+" / "+total+" 場（目前篩選）":"瀏覽紀錄尚未同步";
 $("visitState"+m).textContent=visitError?"同步未完成："+visitError:visitBusy?"同步中…":visitReady?(visitPending.size?"尚有 "+visitPending.size+" 筆待同步":"已同步"):"讀取中…";
}
function visitPaint(card){
 const {visitMarket:m,visitKey:k}=card.dataset,seen=visitHas(m,k),label=card.querySelector(".event-visit-label");
 card.classList.toggle("event-visited",seen);
 if(label)label.textContent=seen?"✓ 已瀏覽":visitReady?"未瀏覽":"—";
 if(label)label.hidden=!visitUser;
}
function visitDecorate(card,market,id,division=""){
 const key=visitKey(market,id,division);if(!visitValid(market,key))return;
 card.dataset.visitMarket=market;card.dataset.visitKey=key;
 const head=card.querySelector(".event-date-band");if(head){const meta=head.querySelector(".event-date-sub"),row=elem("div",undefined,"event-visit-meta"),label=elem("span",undefined,"event-visit-label");if(meta)row.append(meta);row.append(label);head.append(row);}
 visitPaint(card);
}
function visitRefreshList(m){
 const root=$(m==="JP"?"eventRows":"twReportList");if(!root)return;
 const children=Array.from(root.children),cards=children.filter(c=>c.dataset.visitMarket===m);
 let seen=0;for(const c of cards){visitPaint(c);const read=visitHas(m,c.dataset.visitKey);if(read)seen++;c.hidden=visitOnly(m)&&read;}
 visitToolbar(m,cards.length,seen);
 for(let i=0;i<children.length;i++){
  const node=children[i],date=node.classList.contains("event-date-group"),env=node.classList.contains("event-env-section");if(!date&&!env)continue;
  let total=0,read=0,visible=0;for(let j=i+1;j<children.length;j++){const c=children[j];if(c.classList.contains("event-env-section")||date&&c.classList.contains("event-date-group"))break;if(c.dataset.visitMarket!==m)continue;total++;if(visitHas(m,c.dataset.visitKey))read++;if(!c.hidden)visible++;}
  node.hidden=!!total&&!visible;let label=node.querySelector(".event-visit-count");
  if(date&&total&&visitUser){if(!label){label=elem("span",undefined,"event-visit-count");node.append(label);}label.textContent=visitReady?"已瀏覽 "+read+" / "+total:"";}
  else if(label)label.remove();
 }
 root.querySelector(".event-visit-empty")?.remove();
 if(cards.length&&cards.every(c=>c.hidden))root.append(elem("p","目前篩選的賽事都已瀏覽。取消「只顯示未瀏覽」可重新查看。","muted browser-empty event-visit-empty"));
}
function visitRefresh(){
 if(activePage==="jp")visitRefreshList("JP");
 else if(activePage==="tw")visitRefreshList("TW");
 else if(activePage==="international"&&typeof intListCards==="function")intListCards();
}
async function visitSync(force=false){
 if(!visitUser||visitBusy)return;
 if(!force&&visitReady&&!visitPending.size&&Date.now()-visitLast<60000)return;
 const epoch=visitEpoch,user=visitUser;visitBusy=true;visitError="";visitRefresh();
 try{
  if(force||!visitReady||Date.now()-visitLast>=60000){
   const data=await visitCall("list",{},epoch,user);if(!visitCurrent(epoch,user))return;
   if(!Array.isArray(data.rows))throw Error("資料格式異常");
   visitSeen=new Set(data.rows.filter(r=>visitValid(r.market,r.key)).map(r=>visitToken(r.market,r.key)));
   for(const k of visitPending.keys())visitSeen.add(k);visitReady=true;visitLast=Date.now();
  }
  while(visitPending.size&&visitCurrent(epoch,user)){
   const [token,p]=visitPending.entries().next().value;const data=await visitCall("mark",p,epoch,user);if(!visitCurrent(epoch,user))return;
   if(data.saved!==true)throw Error("儲存未完成");visitSeen.add(token);visitPending.delete(token);
  }
 }catch(e){if(visitCurrent(epoch,user))visitError=e.message||"請重新同步";}
 finally{if(visitCurrent(epoch,user)){visitBusy=false;visitRefresh();}}
}
function visitMark(market,id,division=""){
 if(!visitUser||!visitCurrent(visitEpoch,visitUser))return;const key=visitKey(market,id,division),token=visitToken(market,key);
 if(!visitValid(market,key)||visitSeen.has(token)){if(visitPending.has(token))visitSync();return;}
 visitSeen.add(token);visitPending.set(token,{market,key});visitSync();
}
async function visitResetRegion(market){
 if(!visitUser||!visitReady||visitBusy||!confirm("清除你在"+visitNames[market]+"的全部瀏覽標記？不會刪除賽事或牌組。"))return;
 const epoch=visitEpoch,user=visitUser,discarded=[...visitPending.keys()].filter(k=>k.startsWith(market+"|"));visitBusy=true;visitError="";visitRefresh();
 try{const data=await visitCall("reset",{market,confirm:true},epoch,user);if(!visitCurrent(epoch,user))return;if(data.saved!==true)throw Error("清除未完成");for(const k of discarded)visitPending.delete(k);visitSeen=new Set([...visitSeen].filter(k=>!k.startsWith(market+"|")));for(const k of visitPending.keys())visitSeen.add(k);visitHide[market]=false;visitLast=0;}
 catch(e){if(visitCurrent(epoch,user))visitError=e.message;}
 finally{if(visitCurrent(epoch,user)){visitBusy=false;visitRefresh();if(visitPending.size)visitSync();}}
}
function visitOnPage(page){if(!visitUser&&analysisUserId&&canResearch())visitAccountLoad(analysisUserId);if(!visitUser)return;if(["jp","tw","international"].includes(page)){visitRefresh();visitSync();}}
for(const m of visitMarkets){
 $("visitOnly"+m).onchange=()=>{visitHide[m]=$("visitOnly"+m).checked;if(m==="INT"&&typeof intListPage!=="undefined")intListPage=0;visitRefresh();};
 $("visitReset"+m).onclick=()=>visitResetRegion(m);
 $("visitSync"+m).onclick=()=>visitSync(true);
}
