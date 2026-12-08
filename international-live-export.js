"use strict";
// Source printing identifiers are not interchangeable across markets.
// This first-stage exporter uses ONLY the international source's original English printing data.
const LIVE_BASIC={Grass:"G",Fire:"R",Water:"W",Lightning:"L",Psychic:"P",Fighting:"F",Darkness:"D",Metal:"M",Fairy:"Y"};
function liveBasicType(name){const s=String(name||"").trim(),m=s.match(/^(?:Basic )?(Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal|Fairy|\{[GRWLPFDMY]\}) Energy$/i);return m?Object.keys(LIVE_BASIC).find(k=>k.toLowerCase()===m[1].toLowerCase()||"{"+LIVE_BASIC[k]+"}"===m[1].toUpperCase())||"":"";}
function liveSourcePrinting(card,kind){
 const count=Number(card?.count),name=String(card?.name??"").trim(),set=String(card?.set??"").trim().toUpperCase(),number=String(card?.number??"").trim();
 if(!Number.isInteger(count)||count<1||count>60||!name||/[\r\n]/.test(name)||!["pokemon","trainer","energy"].includes(kind))throw Error("原始牌組資料不完整");
 if(!/^[A-Z0-9]{2,10}$/.test(set)||!/^[A-Za-z0-9]{1,12}$/.test(number))throw Error("缺少可確認的英文系列或編號："+name);
 const types={Grass:"G",Fire:"R",Water:"W",Lightning:"L",Psychic:"P",Fighting:"F",Darkness:"D",Metal:"M",Fairy:"Y"};
 const key=kind==="energy"?liveBasicType(name):"";
 return {count,name:key?"Basic {"+types[key]+"} Energy":name,market:"EN",set,number:/^\d+$/.test(number)?String(Number(number)):number,sourceNumber:number,sourceName:name};
}
function liveSourceExport(deck){
 const groups=[["pokemon","Pokémon"],["trainer","Trainer"],["energy","Energy"]];let total=0;
 const blocks=groups.map(([kind,label])=>{if(!Array.isArray(deck?.[kind]))throw Error("缺少"+label+"資料");const rows=deck[kind].map(c=>liveSourcePrinting(c,kind));const n=rows.reduce((a,c)=>a+c.count,0);total+=n;return label+": "+n+"\n"+rows.map(c=>[c.count,c.name,c.set,c.number].join(" ")).join("\n");});
 if(total!==60)throw Error("僅可輸出完整60張牌組，目前 "+total+" 張");
 return blocks.join("\n\n")+"\n\nTotal Cards: 60";
}
function liveSourceActions(root,deck,label="國際賽事牌組"){
 const row=elem("div",undefined,"row"),button=elem("button","複製英文牌表（LIVE／RK9）"),status=elem("span","英文原始版本；RK9 正式送出前須核對實體版本及當場規則。","muted");
 button.type="button";button.onclick=async()=>{try{const value=liveSourceExport(deck);await navigator.clipboard.writeText(value);status.textContent="已複製60張英文牌表。尚未經 LIVE 或 RK9 客戶端驗證。";}catch(e){status.textContent="無法複製："+e.message;}};
 const edit=elem("button","編輯牌組"),tw=elem("button","轉換台灣牌組");edit.type=tw.type="button";edit.onclick=()=>liveOpenEditor(deck,label,false);tw.onclick=()=>liveOpenEditor(deck,label,true);row.append(edit,tw,button,status);root.prepend(row);
}

function liveParse(input){
 const out={pokemon:[],trainer:[],energy:[]},heads={"pokémon":"pokemon","pokemon":"pokemon","trainer":"trainer","trainers":"trainer","energy":"energy"};let kind="",declared={},totalDeclared=null;
 for(const raw of String(input||"").split(/\r?\n/)){const s=raw.trim();if(!s)continue;const h=s.match(/^(Pokémon|Pokemon|Trainers?|Energy)\s*:?\s*(\d+)?$/i);if(h){kind=heads[h[1].toLowerCase()];if(h[2])declared[kind]=Number(h[2]);continue;}const t=s.match(/^Total Cards:\s*(\d+)$/i);if(t){totalDeclared=Number(t[1]);continue;}if(!kind)throw Error("請保留 Pokémon、Trainer、Energy 分類標題");let m=s.match(/^(\d{1,2})\s+(.+?)\s+([A-Za-z0-9]{2,15})\s+([A-Za-z0-9]{1,12})$/);if(!m){const b=s.match(/^(\d{1,2})\s+(.+)$/),key=b&&kind==="energy"&&liveBasicType(b[2]);const energyIndex=["Grass","Fire","Water","Lightning","Psychic","Fighting","Darkness","Metal"].indexOf(key);if(energyIndex<0)throw Error("缺少系列或卡號："+s);m=[s,b[1],key+" Energy","MEE",String(energyIndex+1)];}
 const basic=kind==="energy"&&liveBasicType(m[2]);out[kind].push({count:Number(m[1]),name:basic?basic+" Energy":m[2],set:m[3].toUpperCase(),number:m[4]});}
 for(const k of Object.keys(out))if(declared[k]!=null&&declared[k]!==out[k].reduce((n,c)=>n+c.count,0))throw Error("分類張數與標題不符");
 if(totalDeclared!==null&&totalDeclared!==60)throw Error("Total Cards 必須為60");liveSourceExport(out);return out;
}
function liveEditorCards(deck){liveSourceExport(deck);return edMerge(["pokemon","trainer","energy"].flatMap(kind=>deck[kind].map(c=>{const p=liveSourcePrinting(c,kind),name=kind==="energy"&&liveBasicType(c.name)?liveBasicType(c.name)+" Energy":c.name,zh=intCardLabel(name);return {market:"EN",card_id:p.set+":"+p.number,name,zh:zh.includes("待對照")?"":zh,category:kind==="pokemon"?"pke":kind==="energy"?"ene":"unknown",image_url:intImageURL({set:p.set,number:p.number}),set_code:p.set,collector_number:p.number,count:p.count};})));}
function liveOpenEditor(deck,label,convert){if(role!=="admin"||edBusy||!edConfirmReplace())return;try{const cards=liveEditorCards(deck);edBegin({id:null,name:String(label||"國際牌組").slice(0,95),source_market:"EN",source_code:null,cards,source_cards:cards.map(edCard)});$("editorStatus").textContent="已匯入國際原始印刷版本；可修改、儲存或轉換台灣。";if(convert)edConvert();}catch(e){alert(e.message);}}
const liveResolveCache=new Map();
async function liveResolve(c,direction){const key=JSON.stringify([sessionEpoch,c.market,c.card_id,c.name,direction]);if(liveResolveCache.has(key))return liveResolveCache.get(key);const v=await intCall("print_resolve",{market:c.market,direction,id:c.card_id,set:c.set_code,number:c.collector_number,name:c.name});if(!v.data?.english)throw Error("來源未確認印刷版本");liveResolveCache.set(key,v.data);if(liveResolveCache.size>300)liveResolveCache.delete(liveResolveCache.keys().next().value);return v.data;}
async function liveTaiwanWork(cards,valid){const out=[];for(const [i,c] of cards.entries()){if(!valid())return out;if(c.market!=="EN"){out.push(c);continue;}$("editorStatus").textContent="核對英文印刷 "+(i+1)+"/"+cards.length+"："+c.name;try{const v=await liveResolve(c,"TW");if(!valid())return out;const a=v.jp?.[0];if(!a)throw Error("無可靠台日對照");out.push(edCard({...c,market:"JP",card_id:a.card_id,name:a.name,zh:c.zh,image_url:a.image_url,set_code:a.set_code,collector_number:a.collector_number,standard_seen_at:"",match_method:""}));}catch(err){out.push(c);}}return out;}
async function liveEditorExport(){if(!ed||edBusy||role!=="admin"||edTotal()!==60)return;const target=ed,ticket=++edTicket,epoch=sessionEpoch,ok=()=>ticket===edTicket&&epoch===sessionEpoch&&ed===target;edSetBusy(true);$("editorLiveResult").hidden=true;const out={pokemon:[],trainer:[],energy:[]},pending=[],report=[];try{for(const [i,c] of ed.cards.entries()){if(!ok())return;$("editorStatus").textContent="核對英文版本 "+(i+1)+"/"+ed.cards.length+"："+edName(c);try{const v=await liveResolve(c,"EN");if(!ok())return;const p=v.english;if(!out[p.kind])throw Error("卡牌種類未確認");out[p.kind].push({name:p.name,set:p.set,number:p.number,count:c.count});report.push([edName(c)+" "+c.set_code+" "+c.collector_number,p.name+" "+p.set+" "+p.number,c.count]);}catch(err){pending.push(edName(c)+" ×"+c.count+"："+err.message);}}if(!ok())return;const n=Object.values(out).flat().reduce((a,c)=>a+c.count,0);$("editorLiveResult").hidden=false;$("editorLiveStatus").textContent="已核對 "+n+"／60 張；"+(pending.length?"仍有待確認卡，禁止輸出不完整牌表。":"英文印刷對照已完成；LIVE 可用性及 RK9 賽事合法性仍須另行核對。");$("editorLiveIssues").textContent=pending.join("\n");$("editorLiveText").value=pending.length?"":liveSourceExport(out);$("editorLiveCopy").disabled=!!pending.length;$("editorLiveReport").textContent=report.map(r=>r[0]+" → "+r[1]+" ×"+r[2]).join("\n");$("editorStatus").textContent=pending.length?"部分卡牌未確認，原牌組未更動。":"英文牌表已產生，原牌組未更動。";}catch(err){if(ok())$("editorStatus").textContent=err.message;}finally{if(ok())edSetBusy(false);}}
$("editorLiveCopy").onclick=async()=>{const value=$("editorLiveText").value;if(!value)return;try{await navigator.clipboard.writeText(value);$("editorLiveStatus").textContent="已複製英文牌表；正式送出前請核對實體卡及賽事規則。";}catch{$("editorLiveText").focus();$("editorLiveText").select();}};
