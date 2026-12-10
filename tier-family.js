"use strict";
// Tier-only grouping; existing deck recognition keys are not rewritten.
let tfData=null,tfDraft=null,tfBusy=false,tfTicket=0,tfArtTicket=0,tfArtMode="",tfArtOffset=0,tfArtTotal=0;
const tfDialog=$("tierFamilyDialog"),tfEditDialog=$("tierFamilyEditDialog");
function tfStatus(s){$(tfEditDialog.open?"tierFamilyEditStatus":"tierFamilyStatus").textContent=s;}
function tfTypes(){return (ruleData?.types||[]).filter(t=>!t.parent_key&&!t.retired&&!["unknown","mixed","pending"].includes(t.key));}
function tfTypeLabel(key){return (ruleData?.types||[]).find(t=>t.key===key)?.label||key;}
function tfImage(url){if(!safeCardImage(url))return elem("span","未設定","muted");const im=elem("img");im.src=url;im.alt="代表卡圖";im.loading="lazy";return im;}
function tfCloseArt(){tfArtTicket++;tfArtMode="";$("tierFamilyArtSearch").hidden=true;$("tierFamilyArtRows").replaceChildren();}
function tfRenderArt(){if(!tfDraft)return;$("tierFamilyMainArt").replaceChildren(tfImage(tfDraft.image));$("tierFamilySecondaryArt").replaceChildren(tfImage(tfDraft.secondary));}
function tfRenderMembers(){
 if(!tfDraft)return;const root=$("tierFamilyMembers"),q=$("tierFamilyFilter").value.trim().toLowerCase();root.replaceChildren();
 const used=new Map((tfData?.members||[]).map(m=>[m.group_key,m.family_key]));
 const valid=tfTypes(),keys=new Set(valid.map(t=>t.key)),retired=[...tfDraft.members].filter(k=>!keys.has(k)).map(key=>({key,label:tfTypeLabel(key)+"（已停用，請取消勾選）",retired:true}));
 for(const t of [...valid,...retired].sort((a,b)=>a.label.localeCompare(b.label,"zh-Hant"))){
  if(q&&!t.label.toLowerCase().includes(q))continue;const other=used.get(t.key),blocked=other&&other!==tfDraft.key;
  const l=elem("label"),c=elem("input");c.type="checkbox";c.checked=tfDraft.members.has(t.key);c.disabled=!!blocked||tfBusy;
  c.onchange=()=>{if(!tfDraft)return;c.checked?tfDraft.members.add(t.key):tfDraft.members.delete(t.key);};
  l.append(c,elem("span",t.label+(blocked?"（已屬其他主分類）":"")));root.append(l);
 }
}
function tfCancel(){tfDraft=null;tfCloseArt();if(tfEditDialog.open)tfEditDialog.close();$("tierFamilyEditStatus").textContent="";}
function tfEdit(f=null){if(tfBusy||!tfData||!tfDialog.open||role!=="admin")return;tfCloseArt();tfDraft={key:f?.key||null,image:f?.image_url||null,secondary:f?.secondary_image_url||null,members:new Set((tfData.members||[]).filter(m=>m.family_key===f?.key).map(m=>m.group_key))};$("tierFamilyName").value=f?.label||"";$("tierFamilyFilter").value="";$("tierFamilyEditTitle").textContent=f?"編輯主分類":"新增主分類";$("tierFamilyEditStatus").textContent="";tfRenderArt();tfRenderMembers();if(!tfEditDialog.open)tfEditDialog.showModal();tfEditDialog.scrollTop=0;$("tierFamilyName").focus({preventScroll:true});}
function tfRender(){
 const root=$("tierFamilyList");root.replaceChildren();
 for(const f of tfData?.families||[]){const item=elem("div",undefined,"tier-family-item"),names=(tfData.members||[]).filter(m=>m.family_key===f.key).map(m=>tfTypeLabel(m.group_key)),info=elem("div",undefined,"grow");info.append(elem("strong",f.label),elem("p",names.join("、")||"尚無構築","muted"));item.append(tfImage(f.image_url),info,btn("編輯",()=>tfEdit(f)),btn("刪除",()=>tfDelete(f)));root.append(item);}
 if(!root.children.length)root.append(elem("p","尚未設定主分類。","muted"));
}
async function tfLoad(){
 const ticket=++tfTicket,epoch=sessionEpoch;
 $("tierFamilyNew").disabled=true;tfStatus("讀取主分類…");try{await ruleLoad();const d=await researchCall("tier_family_list");if(ticket!==tfTicket||epoch!==sessionEpoch||!tfDialog.open)return;tfData=d;tfRender();tfStatus("");}catch(e){if(ticket===tfTicket&&epoch===sessionEpoch)tfStatus(e.message);}finally{if(ticket===tfTicket&&epoch===sessionEpoch)$("tierFamilyNew").disabled=tfBusy||!tfData;}
}
function tfRefreshStats(){
 tierTicket++;tierCloseDetail();tierData=null;tierFilterSnapshot=null;tierExportSync();$("tierRows").replaceChildren();
 researchCrossLoading++;if(typeof ctClear==="function")ctClear(true);crossData=null;crossFilterSnapshot=null;$("crossRows").replaceChildren();analysisVisited={tier:false,cross:false,trend:false};if(typeof trendInvalidate==="function")trendInvalidate(true);
 // History snapshots made before a grouping edit must not revive outdated aggregates.
 if(typeof navEntries!=="undefined")for(const e of navEntries.values())if(e.s?.analysis){e.s.analysis.data=null;e.s.analysis.detail=[];e.s.analysis.detailReady=false;e.s.analysis.group="";e.s.analysis.leaf="";if(e.s.analysis.cross)e.s.analysis.cross.data=null;if(e.s.analysis.trend)e.s.analysis.trend.data=null;}
}
async function tfSave(removeKey=null){
 if(tfBusy||role!=="admin"||!tfData)return;
 const draft=tfDraft,label=$("tierFamilyName").value.trim(),members=draft?[...draft.members]:[];
 if(!removeKey&&(!draft||!label||!members.length)){tfStatus("請輸入主分類名稱及至少一種構築。");return;}if(!removeKey&&members.some(k=>!tfTypes().some(t=>t.key===k))){tfStatus("請先取消已停用分類的勾選。");return;}
 const epoch=sessionEpoch;tfBusy=true;tfStatus(removeKey?"正在刪除…":"正在儲存…");for(const id of ["tierFamilySave","tierFamilyNew","tierFamilyEditClose","tierFamilyCancel"])$(id).disabled=true;tfRenderMembers();
 try{await researchCall("tier_family_save",removeKey?{key:removeKey,remove:true}:{key:draft.key,label,members,image:draft.image,secondary:draft.secondary});if(epoch!==sessionEpoch)return;tfCancel();tfRefreshStats();await tfLoad();if(epoch!==sessionEpoch||!tfDialog.open)return;tfStatus(removeKey?"已解除合併，原辨識分類保留。":"已儲存，Tier 將依新分類重新統計。");}
 catch(e){if(epoch===sessionEpoch)tfStatus(e.message);}
 finally{if(epoch===sessionEpoch){tfBusy=false;for(const id of ["tierFamilySave","tierFamilyEditClose","tierFamilyCancel"])$(id).disabled=false;$("tierFamilyNew").disabled=!tfData;tfRenderMembers();}}
}
function tfDelete(f){if(!tfBusy&&confirm("刪除主分類「"+f.label+"」？原本牌組及辨識規則均會保留。"))tfSave(f.key);}
function tfStartArt(mode){if(!tfDraft||tfBusy)return;tfArtTicket++;tfArtMode=mode;tfArtOffset=0;tfArtTotal=0;$("tierFamilyArtMarket").value="TW";$("tierFamilyArtQuery").value="";$("tierFamilyArtRows").replaceChildren();$("tierFamilyArtStatus").textContent="請輸入卡名或編號";$("tierFamilyArtPrev").disabled=$("tierFamilyArtNext").disabled=true;$("tierFamilyArtSearch").hidden=false;$("tierFamilyArtQuery").focus({preventScroll:true});$("tierFamilyArtSearch").scrollIntoView({block:"nearest"});}
async function tfSearchArt(){
 const draft=tfDraft,mode=tfArtMode,q=$("tierFamilyArtQuery").value.trim(),market=$("tierFamilyArtMarket").value,epoch=sessionEpoch,ticket=++tfArtTicket;if(!draft||!mode||!q)return;const root=$("tierFamilyArtRows");root.replaceChildren();$("tierFamilyArtStatus").textContent="搜尋中…";$("tierFamilyArtPrev").disabled=$("tierFamilyArtNext").disabled=true;
 try{const d=await researchCall("search",{market,query:q,series:"",category:"",family:null,offset:tfArtOffset});if(ticket!==tfArtTicket||epoch!==sessionEpoch||draft!==tfDraft||mode!==tfArtMode)return;tfArtTotal=Number(d.total);for(const c of d.rows||[]){if(!safeCardImage(c.image_url))continue;const b=elem("button",undefined,"rule-picker-card");b.type="button";b.append(tfImage(c.image_url),elem("strong",market==="JP"?c.other_name||c.name:c.name));b.onclick=()=>{if(tfDraft!==draft)return;draft[mode]=c.image_url;tfRenderArt();tfCloseArt();};root.append(b);}$("tierFamilyArtStatus").textContent="共 "+tfArtTotal+" 張；點選卡圖";$("tierFamilyArtPrev").disabled=tfArtOffset===0;$("tierFamilyArtNext").disabled=tfArtOffset+48>=tfArtTotal;}
 catch(e){if(ticket===tfArtTicket)$("tierFamilyArtStatus").textContent=e.message;}
}
$("tierFamilyManage").onclick=()=>{if(role!=="admin"||tfBusy)return;tfCancel();tfData=null;$("tierFamilyList").replaceChildren();tfDialog.showModal();tfLoad();};
$("tierFamilyClose").onclick=()=>{if(!tfBusy)tfDialog.close();};tfDialog.addEventListener("cancel",e=>{if(tfBusy)e.preventDefault();});tfDialog.addEventListener("close",()=>{tfTicket++;tfCancel();tfData=null;});
$("tierFamilyEditClose").onclick=()=>{if(!tfBusy)tfCancel();};tfEditDialog.addEventListener("cancel",e=>{e.preventDefault();if(!tfBusy)tfCancel();});tfEditDialog.addEventListener("close",()=>{if(!tfEditDialog.open){tfDraft=null;tfCloseArt();}});
$("tierFamilyNew").onclick=()=>tfEdit();$("tierFamilyCancel").onclick=()=>{if(!tfBusy)tfCancel();};$("tierFamilySave").onclick=()=>tfSave();$("tierFamilyFilter").oninput=tfRenderMembers;
$("tierFamilyPickMain").onclick=()=>tfStartArt("image");$("tierFamilyPickSecondary").onclick=()=>tfStartArt("secondary");
$("tierFamilyClearMain").onclick=()=>{if(tfDraft&&!tfBusy){tfDraft.image=null;tfRenderArt();}};$("tierFamilyClearSecondary").onclick=()=>{if(tfDraft&&!tfBusy){tfDraft.secondary=null;tfRenderArt();}};
$("tierFamilyArtCancel").onclick=tfCloseArt;$("tierFamilyArtGo").onclick=()=>{tfArtOffset=0;tfSearchArt();};$("tierFamilyArtQuery").onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();$("tierFamilyArtGo").click();}};$("tierFamilyArtMarket").onchange=()=>$("tierFamilyArtGo").click();$("tierFamilyArtPrev").onclick=()=>{tfArtOffset=Math.max(0,tfArtOffset-48);tfSearchArt();};$("tierFamilyArtNext").onclick=()=>{if(tfArtOffset+48<tfArtTotal){tfArtOffset+=48;tfSearchArt();}};

function tfReset(){tfTicket++;tfArtTicket++;tfBusy=false;tfData=null;tfCancel();for(const id of ["tierFamilySave","tierFamilyEditClose","tierFamilyCancel"])$(id).disabled=false;$("tierFamilyNew").disabled=true;$("tierFamilyList").replaceChildren();$("tierFamilyName").value="";tfStatus("");if(tfDialog.open)tfDialog.close();}
