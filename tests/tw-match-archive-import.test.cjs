'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('tw-match-archive.js','utf8');
const start=source.indexOf(' const archiveStats=');
const end=source.indexOf(' function status(',start);
assert(start>=0&&end>start,'archive helpers must remain grouped before status()');
const context=vm.createContext({});
vm.runInContext(source.slice(start,end)+';globalThis.archiveStats=archiveStats;globalThis.manualDeckImageUrl=manualDeckImageUrl;globalThis.validDeckCode=validDeckCode;',context);
const stats=context.archiveStats({rounds:[{matches:[
 {kind:'match',a:{id:'tw10000001'},b:{id:'tw10000002'},inferred_result:{outcome:'a_win',dropped_player_ids:['tw10000002']}},
 {kind:'match',a:{id:'tw10000003'},b:{id:'tw10000004'},inferred_result:{outcome:'b_win'}},
 {kind:'match',a:{id:'tw10000005'},b:{id:'tw10000006'},inferred_result:{outcome:'draw'}},
 {kind:'match',a:{id:'tw10000007'},b:{id:'tw10000008'},inferred_result:{outcome:'unknown'}},
 {kind:'match',a:{id:'tw10000010'},b:{id:'tw10000011'},inferred_result:{outcome:'double_loss'}},
 {kind:'unpaired',a:{id:'tw10000009'},b:null,inferred_result:{outcome:'unknown'}},
 {kind:'unpaired',a:{id:'tw10000012'},b:null,inferred_result:{outcome:'bye_win'}},
 {kind:'unpaired',a:{id:'tw10000013'},b:null,inferred_result:{outcome:'bye_drop',dropped_player_ids:['tw10000013']}}
]}]});
assert.equal(stats.pairs,5);
assert.equal(stats.inferred,4);
assert.equal(stats.unknown,1);
assert.equal(stats.draws,1);
assert.equal(stats.doubleLoss,1);
assert.equal(stats.unpaired,3);
assert.equal(stats.byeWins,1);
assert.equal(stats.byeDrops,1);
assert.equal(stats.byeUnknown,1);
assert.equal(stats.droppedPlayers,2);
const code='pVzeQx-vSNEIw-ppzXwN';
assert.equal(context.validDeckCode(code),true);
assert.equal(context.manualDeckImageUrl({code}),'https://asia.pokemon-card.com/tw/deck-img/'+code+'.png');
assert.equal(context.manualDeckImageUrl({picture:'data:image/png;base64,AAAA',code}), 'data:image/png;base64,AAAA');
assert.equal(context.manualDeckImageUrl({code:'bad-code'}),'');
assert.match(source,/manual\.picture\|\|validDeckCode\(manual\.code\)/);
assert.match(source,/雙方皆為 0\/0 時/);
assert(source.includes('row.append(el("span","雙敗 "+roundStats.doubleLoss+" 組"));'));
assert(source.includes('"中途退賽 "+stats.droppedPlayers'));
assert.match(source,/p.status==="dropped"/);
assert.match(source,/輪空勝利 \"\+stats\.byeWins/);
assert.match(source,/輪空後退賽 \"\+stats\.byeDrops/);
assert.match(source,/勝負以本輪對戰前 TtlScore/);
assert.match(source,/牌組代碼也會用來產生官方完整牌組圖片預覽/);
console.log('PASS: TtlScore result summaries, unpaired handling, and code-based official deck image preview');

const html=fs.readFileSync("index.html","utf8");
assert(html.includes('id="twImportedArchivePanel"'));
assert(source.includes("function renderImportedArchiveList()"));
assert(source.includes("async function viewImported(tid)"));
assert(source.includes("async function refreshEvents()"));
assert(source.includes("window.twMatchArchiveOnPage=page=>"));
assert(source.includes("已同步更新封存清單"));
console.log("PASS: imported match archives are visible on Taiwan events and refresh after import");
