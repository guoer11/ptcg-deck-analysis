"use strict";
let memberTicket=0,memberBusy=false;
function memberReset(){
 memberTicket++;$("memberRows").replaceChildren();$("memberEmail").value="";$("memberNote").value="";$("memberStatus").textContent="";
}
async function memberLoad(){
 if(role!=="admin"||activePage!=="members")return;
 const ticket=++memberTicket,epoch=sessionEpoch,ok=()=>ticket===memberTicket&&epoch===sessionEpoch&&role==="admin"&&activePage==="members";
 $("memberStatus").textContent="讀取授權名單…";
 try{
  const v=await edge("member_list");if(!ok())return;
  const root=$("memberRows");root.replaceChildren();
  for(const m of v.rows){
   const tr=elem("tr"),email=elem("td",m.email),note=elem("td",m.note||"—"),status=elem("td",m.enabled?"啟用":"停用"),actions=elem("td");
   note.style.overflowWrap="anywhere";note.style.maxWidth="260px";
   const edit=btn("編輯備註",()=>{
    const value=prompt("編輯 "+m.email+" 的備註（最多80字；留空可清除）",m.note||"");
    if(value===null)return;
    if([...value.trim()].length>80){$("memberStatus").textContent="備註最多80字。";return;}
    memberWrite("member_note",m.email,undefined,value.trim());
   });
   const toggle=btn(m.enabled?"停用":"啟用",()=>memberWrite("member_save",m.email,!m.enabled));
   const remove=btn("移除",()=>{if(confirm("移除 "+m.email+" 的授權？其備註也將移除，私人牌組及收藏仍保留。"))memberWrite("member_remove",m.email);});
   actions.append(edit,toggle,remove);tr.append(email,note,status,actions);root.append(tr);
  }
  $("memberStatus").textContent="共 "+v.rows.length+" 位授權名單；啟用 "+v.rows.filter(x=>x.enabled).length+" 位。";
 }catch(e){if(ok())$("memberStatus").textContent=e.message;}
}
async function memberWrite(action,email,enabled,note,fromForm=false){
 if(role!=="admin"||memberBusy)return;
 const epoch=sessionEpoch;memberBusy=true;
 $("memberStatus").textContent="儲存中…";
 try{
  await edge(action,{email,...(enabled===undefined?{}:{enabled}),...(note===undefined?{}:{note})});
  if(epoch!==sessionEpoch||role!=="admin")return;
  if(fromForm){$("memberEmail").value="";$("memberNote").value="";}
  await memberLoad();
 }catch(e){if(epoch===sessionEpoch)$("memberStatus").textContent=e.message;}
 finally{memberBusy=false;}
}
$("memberReload").onclick=memberLoad;
$("memberForm").onsubmit=e=>{
 e.preventDefault();
 if(!$("memberEmail").checkValidity()||!$("memberNote").checkValidity())return;
 const note=$("memberNote").value.trim();
 memberWrite("member_save",$("memberEmail").value.trim(),true,note||undefined,true);
};
