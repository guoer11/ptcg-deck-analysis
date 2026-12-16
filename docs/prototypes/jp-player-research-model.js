"use strict";
// Offline model for synthetic fixtures only. No network or persistence.
(function(root){
 const DIV={JR:"孩童組",SR:"少年組",OPEN:"公開組",MA:"大師組"};
 const TYPE={city:"城市賽",cl:"CL"};
 function build(events){
  if(!Array.isArray(events))throw Error("Expected events array");
  const byId=new Map(),seen=new Set();
  for(const e of events){
   if(!/^demo-[a-z0-9-]+$/.test(e.eventId)||seen.has(e.eventId)||!Object.hasOwn(DIV,e.division)||!Object.hasOwn(TYPE,e.type)||!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||!/^\d{4}-\d{2}$/.test(e.season)||!Array.isArray(e.results)||e.count!==e.results.length)throw Error("Invalid or incomplete synthetic event");
   seen.add(e.eventId);const ids=new Set();
   for(const r of e.results){
    if(typeof r.player_id!=="string"||!/^000000\d{4}$/.test(r.player_id)||ids.has(r.player_id)||typeof r.name!=="string"||!r.name.trim()||!Number.isInteger(r.rank)||r.rank<1||r.point!==null&&(!Number.isInteger(r.point)||r.point<0))throw Error("Invalid or duplicate synthetic result");
    ids.add(r.player_id);
    const p=byId.get(r.player_id)||{id:r.player_id,history:[]};
    p.history.push({eventId:e.eventId,date:e.date,season:e.season,division:e.division,type:e.type,title:e.title,name:r.name,rank:r.rank,point:r.point,deck:r.deck||null});
    byId.set(r.player_id,p);
   }
  }
  return Array.from(byId.values(),p=>{p.history.sort((a,b)=>b.date.localeCompare(a.date)||a.eventId.localeCompare(b.eventId));p.name=p.history[0].name;return p;});
 }
 function select(players,f={}){
  const query=String(f.query||"").trim().toLowerCase();
  return players.filter(p=>!query||p.history.some(h=>h.name.toLowerCase().includes(query))).map(p=>({...p,filtered:p.history.filter(h=>(!f.season||h.season===f.season)&&(!f.division||h.division===f.division)&&(!f.type||h.type===f.type))})).filter(p=>p.filtered.length).sort((a,b)=>b.filtered.length-a.filtered.length||a.name.localeCompare(b.name));
 }
 const api={DIV,TYPE,build,select};if(typeof module==="object"&&module.exports)module.exports=api;else root.JpPrototype=api;
})(typeof globalThis==="object"?globalThis:this);
