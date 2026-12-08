"use strict";
// Source printing identifiers are not interchangeable across markets.
// This first-stage exporter uses ONLY the international source's original English printing data.
function liveSourcePrinting(card,kind){
 const count=Number(card?.count),name=String(card?.name??"").trim(),set=String(card?.set??"").trim().toUpperCase(),number=String(card?.number??"").trim();
 if(!Number.isInteger(count)||count<1||count>60||!name||/[\r\n]/.test(name)||!["pokemon","trainer","energy"].includes(kind))throw Error("原始牌組資料不完整");
 if(!/^[A-Z0-9]{2,10}$/.test(set)||!/^[A-Za-z0-9]{1,12}$/.test(number))throw Error("缺少可確認的英文系列或編號："+name);
 const types={Grass:"G",Fire:"R",Water:"W",Lightning:"L",Psychic:"P",Fighting:"F",Darkness:"D",Metal:"M",Fairy:"Y"};
 const basic=kind==="energy"?name.match(/^(?:Basic )?(Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal|Fairy) Energy$/i):null;
 const key=basic&&Object.keys(types).find(k=>k.toLowerCase()===basic[1].toLowerCase());
 return {count,name:key?"Basic {"+types[key]+"} Energy":name,market:"EN",set,number:/^\d+$/.test(number)?String(Number(number)):number,sourceNumber:number,sourceName:name};
}
function liveSourceExport(deck){
 const groups=[["pokemon","Pokémon"],["trainer","Trainer"],["energy","Energy"]];let total=0;
 const blocks=groups.map(([kind,label])=>{if(!Array.isArray(deck?.[kind]))throw Error("缺少"+label+"資料");const rows=deck[kind].map(c=>liveSourcePrinting(c,kind));const n=rows.reduce((a,c)=>a+c.count,0);total+=n;return label+": "+n+"\n"+rows.map(c=>[c.count,c.name,c.set,c.number].join(" ")).join("\n");});
 if(total!==60)throw Error("僅可輸出完整60張牌組，目前 "+total+" 張");
 return blocks.join("\n\n")+"\n\nTotal Cards: 60";
}
function liveSourceActions(root,deck){
 const row=elem("div",undefined,"row"),button=elem("button","複製英文牌表（LIVE／RK9）"),status=elem("span","英文原始版本；RK9 正式送出前須核對實體版本及當場規則。","muted");
 button.type="button";button.onclick=async()=>{try{const value=liveSourceExport(deck);await navigator.clipboard.writeText(value);status.textContent="已複製60張英文牌表。尚未經 LIVE 或 RK9 客戶端驗證。";}catch(e){status.textContent="無法複製："+e.message;}};
 row.append(button,status);root.prepend(row);
}
