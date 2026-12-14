"use strict";
let memberTicket=0,memberBusy=false;
function memberReset(){
 memberTicket++;$("memberRows").replaceChildren();$("memberEmail").value="";$("memberNote").value="";$("memberRole").value="member";$("memberStatus").textContent="";
}
async function memberLoad(){
 if(!canManageMembers||activePage!=="members")return;
 const ticket=++memberTicket,epoch=sessionEpoch,ok=()=>ticket===memberTicket&&epoch===sessionEpoch&&canManageMembers&&activePage==="members";
 $("memberStatus").textContent="讀取授權名單…";
 try{
  const v=await edge("member_list");if(!ok())return;
  const root=$("memberRows");root.replaceChildren();
  for(const m of v.rows){
   const tr=elem("tr"),email=elem("td",m.email),note=elem("td",m.note||"—"),status=elem("td",m.enabled?"啟用":"停用"),permission=elem("td"),actions=elem("td");
   const select=elem("select");select.setAttribute("aria-label",m.email+" 權限");for(const [value,label] of [["member","一般會員"],["admin","管理者"]]){const option=elem("option",label);option.value=value;select.append(option);}select.value=m.member_role==="admin"?"admin":"member";select.onchange=()=>{const next=select.value;select.value=m.member_role;if(memberBusy||!canManageMembers||next===m.member_role)return;if(confirm("將 "+m.email+" 權限變更為"+(next==="admin"?"管理者（可更新及管理共用資料，不可管理會員）":"一般會員")+"？"))memberWrite("member_save",m.email,m.enabled,undefined,false,next);};permission.append(select);
   note.style.overflowWrap="anywhere";note.style.maxWidth="260px";
   const edit=btn("編輯備註",()=>{
    const value=prompt("編輯 "+m.email+" 的備註（最多80字；留空可清除）",m.note||"");
    if(value===null)return;
    if([...value.trim()].length>80){$("memberStatus").textContent="備註最多80字。";return;}
    memberWrite("member_note",m.email,undefined,value.trim());
   });
   const toggle=btn(m.enabled?"停用":"啟用",()=>memberWrite("member_save",m.email,!m.enabled));
   const remove=btn("移除",()=>{if(confirm("移除 "+m.email+" 的授權？其備註也將移除，私人牌組及收藏仍保留。"))memberWrite("member_remove",m.email);});
   tr.dataset.enabled=String(m.enabled);actions.append(edit,toggle,remove);tr.append(email,note,permission,status,actions);root.append(tr);
  }
  $("memberStatus").textContent="共 "+v.rows.length+" 位授權名單；啟用 "+v.rows.filter(x=>x.enabled).length+" 位。";
 }catch(e){if(ok())$("memberStatus").textContent=e.message;}
}
async function memberWrite(action,email,enabled,note,fromForm=false,memberRole=undefined){
 if(!canManageMembers||memberBusy)return;
 const epoch=sessionEpoch;memberBusy=true;
 $("memberStatus").textContent="儲存中…";
 try{
  await edge(action,{email,...(enabled===undefined?{}:{enabled}),...(note===undefined?{}:{note}),...(memberRole===undefined?{}:{member_role:memberRole})});
  if(epoch!==sessionEpoch||!canManageMembers)return;
  if(fromForm){$("memberEmail").value="";$("memberNote").value="";$("memberRole").value="member";}
  await memberLoad();
 }catch(e){if(epoch===sessionEpoch)$("memberStatus").textContent=e.message;}
 finally{memberBusy=false;}
}
$("memberReload").onclick=memberLoad;
$("memberForm").onsubmit=e=>{
 e.preventDefault();
 if(!$("memberEmail").checkValidity()||!$("memberNote").checkValidity())return;
 const note=$("memberNote").value.trim();
 const permission=$("memberRole").value;if(permission==="admin"&&!confirm("授予管理者權限？可更新及管理共用資料，但不可管理會員。"))return;
 memberWrite("member_save",$("memberEmail").value.trim(),true,note||undefined,true,permission);
};
