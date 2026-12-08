"use strict";
// Shared presentation helpers. Source dates are civil dates, never browser-timezone conversions.
const EVENT_WEEKDAYS=["日","一","二","三","四","五","六"];
const EVENT_MONTHS=["january","february","march","april","may","june","july","august","september","october","november","december"];
function eventCivil(y,m,d){
 y=Number(y);m=Number(m);d=Number(d);if(!Number.isInteger(y)||y<1900||y>2200||m<1||m>12||d<1||d>31)return null;
 const t=new Date(Date.UTC(y,m-1,d));if(t.getUTCFullYear()!==y||t.getUTCMonth()!==m-1||t.getUTCDate()!==d)return null;
 const pad=n=>String(n).padStart(2,"0");return {y,m,d,key:y+"-"+pad(m)+"-"+pad(d),short:pad(m)+"/"+pad(d)+"（"+EVENT_WEEKDAYS[t.getUTCDay()]+"）"};
}
function eventISO(s){const m=String(s||"").match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/);return m?eventCivil(m[1],m[2],m[3]):null;}
function eventMonth(s){const x=String(s||"").toLowerCase();return EVENT_MONTHS.findIndex(m=>m===x||m.slice(0,3)===x.slice(0,3))+1;}
function eventDateInfo(raw,isoFallback="",endFallback=""){
 const original=String(raw||"").trim(),s=original.replace(/[–—−]/g,"-").replace(/\s+/g," ");let a=null,b=null,m;
 if((m=s.match(/^(\d{4}-\d{2}-\d{2})\s*(?:~|～|至|\s-\s|\s+to\s+)\s*(\d{4}-\d{2}-\d{2})$/i))){a=eventISO(m[1]);b=eventISO(m[2]);}
 else if((m=s.match(/^([A-Za-z]+)\s+(\d{1,2})(?:\s*-\s*(?:([A-Za-z]+)\s+)?(\d{1,2}))?,?\s+(\d{4})$/))){a=eventCivil(m[5],eventMonth(m[1]),m[2]);if(m[4])b=eventCivil(m[5],eventMonth(m[3]||m[1]),m[4]);if(a&&b&&b.key<a.key&&m[3]&&a.m===12&&b.m===1)a=eventCivil(Number(m[5])-1,a.m,a.d);}
 else if((m=s.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\s*-\s*([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/))){a=eventCivil(m[3],eventMonth(m[1]),m[2]);b=eventCivil(m[6],eventMonth(m[4]),m[5]);}
 else if(/^\d{4}-\d{2}-\d{2}$/.test(s)){a=eventISO(s);}
 else if(!s){a=eventISO(isoFallback);b=eventISO(endFallback);}
 if(!a||b&&b.key<a.key)return {key:original||"unknown",main:original||"日期未標示",year:"",group:original||"日期未標示",known:false};
 const range=b&&a.key!==b.key,years=range&&a.y!==b.y?a.y+"–"+b.y+" 年":a.y+" 年";
 const main=a.short+(range?"～"+b.short:"");
 return {key:a.key+(range?"/"+b.key:""),main,year:years,group:a.key+"（"+EVENT_WEEKDAYS[new Date(Date.UTC(a.y,a.m-1,a.d)).getUTCDay()]+"）"+(range?" ～ "+b.key+"（"+EVENT_WEEKDAYS[new Date(Date.UTC(b.y,b.m-1,b.d)).getUTCDay()]+"）":""),known:true};
}
function eventDateHeader(info,type="",compact=false){const head=elem("div",undefined,"event-date-band"),main=elem("strong",info.main,"event-date-main"+(compact&&info.known?" event-date-compact":""));if(compact&&info.known)main.textContent=info.main;head.append(main);const meta=[info.year,type].filter(Boolean).join("・");if(meta)head.append(elem("span",meta,"event-date-sub"));return head;}
function eventDateGroup(info){const el=elem("div",undefined,"event-date-group");el.append(elem("strong",info.group));return el;}
function eventTheme(e){
 if(!e)return "neutral";
 const series=String(e.series_code||"").toUpperCase().split("+").filter(Boolean).sort().join("+"),key=series||String(e.market_code||"")+":"+String(e.effective_from||e.id||"");
 // Reserve blue for the displayed current expansion; other keys have stable palette slots.
 if(String(e.label||"").includes("波導探求者")||String(typeof researchEnvironmentLabel==="function"?researchEnvironmentLabel(e):"").includes("波導探求者"))return "blue";
 let h=0;for(const ch of key)h=(Math.imul(31,h)+ch.charCodeAt(0))>>>0;
 return ["green","amber","violet","teal","rose"][h%5];
}
function eventSetTheme(node,e){node.dataset.envTone=eventTheme(e);return node;}
function eventSeasonLabel(season){const n=Number(season);return Number.isInteger(n)&&n>=2000&&n<=2200?(n-1)+"–"+n+" 賽季":String(season||"未標示")+" 賽季";}
function eventDivisionKey(code){return ({JR:"ジュニア",SR:"シニア",MA:"マスター"})[code]||code||"";}
