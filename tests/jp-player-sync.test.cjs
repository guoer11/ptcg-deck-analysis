'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('app.js','utf8'),js=fs.readFileSync('jp-player-research.js','utf8'),html=fs.readFileSync('index.html','utf8');
const event=app.slice(app.indexOf('async function importOneEvent('),app.indexOf('async function runEventBatch('));
assert.equal((event.match(/api\("event_result_detail_search"/g)||[]).length,1);
assert(event.indexOf('edge("save"')<event.indexOf('await jpprSyncFromEvent(id,v)'));
assert(event.includes('batchCheck();requireConsent();await jpprSyncFromEvent(id,v)'));
assert.match(html,/<details id="jpprMaintenance" class="pr-maintenance"><summary>/);
assert.equal((html.match(/id="jpprQueueStatus"/g)||[]).length,1);
const release=fs.readFileSync('VERSION','utf8').trim();
assert(app.includes('SITE_RELEASE="'+release+'"'));
const helper=js.slice(js.indexOf('async function jpprPayloadFromSnapshot('),js.indexOf('async function jpprImport('));
assert(!helper.includes('await api('),'no extra official request');
const calls=[],logs=[];let response={saved:1},failure=null;
const context={sessionEpoch:1,role:'admin',eventStopRequested:false,$:()=>({checked:true}),codeOK:x=>/^[A-Za-z0-9]{6}(?:-[A-Za-z0-9]{6}){2}$/.test(x),edge:async(action,p)=>{calls.push({action,p});if(failure)throw failure;return response;},log:x=>logs.push(x)};
vm.createContext(context);vm.runInContext(helper,context);
(async()=>{
 const v={count:1,results:[{name:'Synthetic',player_id:'0000000001',rank:1,point:0,deck_id:null,area:'excluded',show_profile:0}]};
 await context.jpprSyncFromEvent(123,v);
 assert.equal(calls.length,1);assert.equal(calls[0].action,'jp_player_save');assert.deepEqual(Object.keys(calls[0].p.results[0]).sort(),['deck_id','name','player_id','point','rank']);assert.equal(calls[0].p.results[0].point,0);
 calls.length=0;await context.jpprSyncFromEvent(123,{count:2,results:v.results});assert.equal(calls[0].action,'jp_player_review_mark');assert.equal(calls[0].p.reason,'incomplete_snapshot');
 calls.length=0;context.eventStopRequested=true;await context.jpprSyncFromEvent(123,v);assert.equal(calls.length,0);context.eventStopRequested=false;
 response={review:true};await context.jpprSyncFromEvent(123,v);assert(logs.at(-1).includes('待處理清單'));
 failure=Object.assign(Error('test rate limit'),{status:429});await assert.rejects(context.jpprSyncFromEvent(123,v),/test rate limit/);
 failure=Error('test database failure');await context.jpprSyncFromEvent(123,v);assert(logs.at(-1).includes('保留已儲存賽果'));
 console.log('PASS: Japanese event synchronization uses existing result snapshot, preserves consent and review queue, and collapses historical tools');
})().catch(e=>{console.error(e);process.exitCode=1;});


// Japanese cloud history: only actual imported events, grouped by date.
{
 const code=fs.readFileSync("jp-cloud-sync.js","utf8");
 const historySource=code.slice(code.indexOf("function historyEventGroups("),code.indexOf("function drawHistoryEvents("));
 const historyCtx={};vm.runInNewContext(historySource,historyCtx);
 const item=(event_id,event_date)=>({event_id,event_date});
 const valid={imported:3,imported_events:[item(3,"2026-12-25"),item(1,"2026-12-23"),item(2,"2026-12-25")]};
 assert.deepEqual(JSON.parse(JSON.stringify(historyCtx.historyEventGroups(valid))).map(([d,es])=>[d,es.length]),[["2026-12-23",1],["2026-12-25",2]]);
 assert.equal(historyCtx.historyEventGroups({imported:1}),null);
 assert.equal(historyCtx.historyEventGroups({...valid,imported:4}),null);
 assert.equal(historyCtx.historyEventGroups({imported:2,imported_events:[item(1,"2026-12-23"),item(1,"2026-12-23")]}),null);
 assert.match(code,/drawHistoryEvents\(history\);const rows=/);
 assert.match(code,/link\.rel="noopener noreferrer"/);
 assert.equal((html.match(/id="jpCloudHistoryEvents"/g)||[]).length,1);
 console.log("PASS: event history groups, legacy missing details, mismatch and duplicate handling");
}


// The manual range is inclusive and independent of scheduled 1–7 day settings.
{
 const code=fs.readFileSync("jp-cloud-sync.js","utf8");
 const source=code.slice(code.indexOf("function validManualRange("),code.indexOf("function range(days)"));
 const ctx={};vm.runInNewContext(source,ctx);
 assert.equal(ctx.validManualRange("2026-12-01","2026-12-31","2026-12-31"),true);
 assert.equal(ctx.validManualRange("2026-11-30","2026-12-31","2026-12-31"),false);
 assert.equal(ctx.validManualRange("2026-12-01","2026-12-20","2026-12-26"),true);
 assert.equal(ctx.validManualRange("2026-12-01","2026-12-27","2026-12-26"),false);
 assert.equal(ctx.validManualRange("2026-12-20","2026-12-01","2026-12-26"),false);
 assert.equal(ctx.validManualRange("2026-02-30","2026-03-01","2026-12-26"),false);
 assert.match(code,/j\.reused_preview/);
 assert.match(code,/x\.days>7/);
 assert.equal((html.match(/id="jpCloudActionHint"/g)||[]).length,1);
 console.log("PASS: inclusive manual 31 day range, invalid ranges, schedule unaffected, reuse status");
}


// Event schedule UI supports holiday selection, weekly calendar status and old rows.
{
 const code=fs.readFileSync("jp-cloud-sync.js","utf8");
 for(const type of ["daily","weekday","weekend","holiday","weekend_holiday"])assert.match(code,new RegExp(type+":"));
 assert.match(code,/timeRow\(x\.time,x\.days,x\.type\)/);
 assert.match(code,/type:row\.querySelector\("\.jp-cloud-day-type"\)\.value/);
 assert.match(code,/timeRow\("15:00",1,"weekend_holiday"\)/);
 assert.match(code,/holiday\.next_check_at/);
 assert.match(html,/id="jpCloudHolidayStatus"/);
 assert.match(html,/每七天同步一次/);
 console.log("PASS: event schedule day-type UI and weekly holiday calendar");
}
