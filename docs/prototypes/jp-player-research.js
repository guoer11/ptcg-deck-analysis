"use strict";
// Entirely invented examples. All event IDs start demo-, IDs are reserved fixture values.
const {DIV,TYPE,build,select}=JpPrototype;
const fixtures=[
 {eventId:"demo-city-jr-a",date:"2026-11-01",season:"2026-27",division:"JR",type:"city",title:"虛構城市賽 A",count:2,results:[{player_id:"0000000001",name:"測試暱稱 A",rank:1,point:100,deck:"多龍"},{player_id:"0000000002",name:"測試暱稱 B",rank:2,point:75,deck:"沙奈朵"}]},
 {eventId:"demo-city-open-b",date:"2026-11-15",season:"2026-27",division:"OPEN",type:"city",title:"虛構城市賽 B",count:2,results:[{player_id:"0000000001",name:"測試暱稱 A",rank:2,point:75,deck:"胡地"},{player_id:"0000000003",name:"測試暱稱 B",rank:2,point:75,deck:null}]},
 {eventId:"demo-cl-jr-c",date:"2026-12-01",season:"2026-27",division:"JR",type:"cl",title:"虛構 CL C",count:1,results:[{player_id:"0000000001",name:"測試暱稱 A（改名）",rank:4,point:0,deck:null}]},
 {eventId:"demo-cl-sr-d",date:"2026-12-02",season:"2026-27",division:"SR",type:"cl",title:"虛構 CL D",count:1,results:[{player_id:"0000000004",name:"測試暱稱 D",rank:3,point:0,deck:"烈咬陸鯊"}]},
 {eventId:"demo-cl-ma-e",date:"2026-12-03",season:"2026-27",division:"MA",type:"cl",title:"虛構 CL E",count:1,results:[{player_id:"0000000005",name:"測試暱稱 E",rank:1,point:0,deck:"多龍"}]}
];
const players=build(fixtures),$=id=>document.getElementById(id);
function el(tag,value){const n=document.createElement(tag);if(value!==undefined)n.textContent=String(value);return n;}
function row(values){const tr=el("tr");for(const v of values)tr.append(el("td",v));return tr;}
function render(){
 const f={division:$("division").value,type:$("type").value,season:$("season").value,query:$("query").value};
 const list=select(players,f),rows=list.flatMap(p=>p.filtered);
 $("summary").replaceChildren();
 for(const [label,value] of [["符合條件的虛構帳號",list.length],["公開成績筆數（示意）",rows.length],["公開牌組筆數（示意）",rows.filter(r=>r.deck).length]]){const n=el("div");n.className="metric";n.append(el("span",label),el("strong",value));$("summary").append(n);}
 $("groups").replaceChildren();
 for(const d of Object.keys(DIV)){const g=rows.filter(r=>r.division===d);if(g.length)$("groups").append(row([DIV[d],g.length,g.filter(r=>r.deck).length,[...new Set(g.map(r=>r.deck).filter(Boolean))].join("、")||"未公開"]));}
 $("profiles").replaceChildren();
 for(const p of list){
  const d=el("details"),t=el("table"),head=el("thead"),body=el("tbody"),r=el("tr");
  for(const k of ["日期","賽事","組別","名次","單場點數","牌組"])r.append(el("th",k));head.append(r);
  for(const h of p.history)body.append(row([h.date,TYPE[h.type]+"｜"+h.title,DIV[h.division],h.rank,h.point??"未提供",h.deck||"未公開"]));
  t.append(head,body);
  const scroll=el("div");scroll.className="scroll";scroll.append(t);
  d.append(el("summary",p.name+"｜符合篩選 "+p.filtered.length+" 筆／全部 "+p.history.length+" 筆"),el("p","以下為跨組別完整虛構履歷；組別篩選不切斷同一帳號的歷史。"),scroll);
  $("profiles").append(d);
 }
 if(!list.length)$("profiles").append(el("p","沒有符合條件的虛構範例。"));
}
for(const id of ["division","type","season"])$(id).addEventListener("change",render);$("query").addEventListener("input",render);render();
