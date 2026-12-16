"use strict";
// All samples are intentionally synthetic. No API, database, tracking, or persistence.
const divisions={JR:"孩童組",SR:"少年組",OPEN:"公開組",MA:"大師組"};
const groups=[
 {division:"JR",type:"city",season:"2026-27",count:8,decks:6,label:"多龍"},
 {division:"SR",type:"city",season:"2026-27",count:4,decks:4,label:"沙奈朵"},
 {division:"OPEN",type:"city",season:"2026-27",count:16,decks:12,label:"胡地"},
 {division:"MA",type:"cl",season:"2026-27",count:16,decks:10,label:"多龍"},
 {division:"JR",type:"cl",season:"2026-27",count:16,decks:8,label:"烈咬陸鯊"},
 {division:"SR",type:"cl",season:"2026-27",count:16,decks:9,label:"多龍"},
 {division:"OPEN",type:"cl",season:"2026-27",count:16,decks:11,label:"沙奈朵"},
 {division:"MA",type:"cl",season:"2025-26",count:16,decks:13,label:"多龍"}
];
const demo=[{name:"測試選手 A（虛構成人）",history:[{season:"2026-27",division:"MA",type:"cl",label:"虛構 CL A",rank:1,point:0,deck:"多龍"},{season:"2026-27",division:"MA",type:"cl",label:"虛構 CL B",rank:4,point:0,deck:"未公開"}]},{name:"測試選手 B（虛構成人）",history:[{season:"2025-26",division:"MA",type:"cl",label:"虛構 CL C",rank:2,point:0,deck:"沙奈朵"}]}];
const $=id=>document.getElementById(id);
function el(tag,value){const n=document.createElement(tag);if(value!==undefined)n.textContent=String(value);return n;}
function match(x,f){return x.season===f.season&&(!f.division||x.division===f.division)&&(!f.type||x.type===f.type);}
function row(values){const tr=el("tr");for(const v of values)tr.append(el("td",v));return tr;}
function render(){
 const f={division:$("division").value,type:$("type").value,season:$("season").value},g=groups.filter(x=>match(x,f));
 $("summary").replaceChildren();
 for(const [label,value] of [["已公開成績筆數",g.reduce((s,x)=>s+x.count,0)],["已公開牌組筆數",g.reduce((s,x)=>s+x.decks,0)],["示意資料分組",g.length]]){const n=el("div");n.className="metric";n.append(el("span",label),el("strong",value));$("summary").append(n);}
 $("groups").replaceChildren(...g.map(x=>row([divisions[x.division]+"／"+(x.type==="city"?"城市賽":"CL"),x.count,x.decks,x.label])));
 const q=$("query").value.trim().toLowerCase();$("profiles").replaceChildren();
 for(const p of demo){const h=p.history.filter(x=>match(x,f));if(!h.length||!p.name.toLowerCase().includes(q))continue;const d=el("details"),t=el("table"),head=el("thead"),body=el("tbody"),r=el("tr");for(const k of ["示意賽事","名次","單場點數","牌組"])r.append(el("th",k));head.append(r);for(const x of h)body.append(row([x.label,x.rank,x.point,x.deck]));t.append(head,body);d.append(el("summary",p.name+"｜已公開 "+h.length+" 筆"),t);$("profiles").append(d);}
 if(!$("profiles").children.length)$("profiles").append(el("p","此篩選條件下沒有虛構成人範例。"));
}
for(const id of ["division","type","season"])$(id).addEventListener("change",render);$("query").addEventListener("input",render);render();
