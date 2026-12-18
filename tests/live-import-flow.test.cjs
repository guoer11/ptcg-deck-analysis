'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const js=fs.readFileSync('deck-editor.js','utf8'),html=fs.readFileSync('index.html','utf8');
new vm.Script(js);
const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',checked:false,hidden:false,textContent:'',showModal(){this.open=true;},close(){this.open=false;}});return nodes.get(id);};
const cards=[{market:'EN',card_id:'PRE:35',count:60}],calls=[];
const ctx=vm.createContext({$:node,edBusy:false,canResearch:()=>true,liveParse:input=>{if(input==='invalid')throw Error('invalid deck');return input;},liveEditorCards:()=>cards,edCard:c=>({...c}),edConfirmReplace:()=>true,edBegin:d=>calls.push(['begin',d]),edConvert:async issue=>calls.push(['convert',issue])});
vm.runInContext(js.slice(js.indexOf('function edImportMode(){'),js.indexOf('async function editorImport(code,')),ctx);
(async()=>{
 ctx.edOpenImport('EN');assert.equal(node('editorImportMarket').value,'EN');assert.equal(node('editorImportAutoTw').checked,true);assert.equal(node('editorImportEnglishOptions').hidden,false);
 node('editorImportCode').value='valid';await ctx.edImportCode();assert.equal(calls.length,2);assert.equal(calls[0][1].source_market,'EN');assert.equal(calls[0][1].source_cards[0].card_id,'PRE:35');assert.deepEqual(calls[1],['convert',false]);
 ctx.edOpenImport('EN');node('editorImportAutoTw').checked=false;ctx.edImportMode();assert.equal(node('editorImportGo').textContent,'匯入英文牌表');node('editorImportCode').value='valid';await ctx.edImportCode();assert.equal(calls.length,3);
 ctx.edOpenImport('EN');node('editorImportCode').value='invalid';await ctx.edImportCode();assert.equal(calls.length,3);assert.equal(node('editorImportStatus').textContent,'invalid deck');assert.equal(node('editorImportDialog').open,true);
 ctx.edOpenImport('JP');assert.equal(node('editorImportMarket').value,'JP');assert.equal(node('editorImportEnglishOptions').hidden,true);
 for(const id of ['myDeckImportLive','editorImportLive','editorImportAutoTw'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.match(js,/if\(auto\)await edConvert\(false\)/);assert.match(js,/original\[i\]\.market==="EN"\?original\[i\]:mapped/);
 console.log('PASS: separate LIVE/RK9 entry, optional Taiwan conversion, source preservation, no automatic issuance, invalid input leaves dialog open');
})().catch(e=>{console.error(e);process.exitCode=1;});
