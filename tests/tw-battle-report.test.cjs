const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const code=fs.readFileSync("supabase/functions/tw-battle-report/report-core.js","utf8").replaceAll("export ","");
const ctx={};vm.runInNewContext(code+"\nthis.core={parseReports,matchReport,scheduleEvents,signature};",ctx);
const f=ctx.core;
const report=d=>["台灣(Taiwan)","2026~27寶可夢亞洲冠軍系列賽",d,"超級球聯盟賽(GREAT BALL LEAGUE)","賽季②","高雄-B ONE","人數:?/70人","冠軍","紅錘多龍【[投稿](https://facebook.com/example)】","亞軍","火焰雞多龍","四強","紅錘多龍","紅錘多龍","八強","紅錘多龍","紅錘多龍","化隱","瑪俐的長毛巨魔"].join("\n");
const rows=f.parseReports(report("2026/12/27")+"\n"+report("2026/12/28"));
assert.equal(rows.length,2);assert.equal(rows[0].rows.length,8);assert.equal(rows[0].rows.filter(r=>r.archetype==="紅錘多龍").length,5);assert.equal(rows[0].attendance,null);
const events=f.scheduleEvents({events:[{event_id:"72712",date:"2026-12-27",league:"Great",group:"Open",venue:"B ONE桌遊",region:"高雄市",capacity:70,title:"2026-27 Taiwan Great Ball League Season 2",official_status:"active"}]});
assert.equal(f.matchReport(rows[0],events).event.event_id,"72712");assert.equal(f.matchReport(rows[1],events).status,"unmatched");
assert.equal(f.signature(rows[0].rows),f.signature(rows[0].rows.slice().reverse()));
assert(f.parseReports(report("2026/12/27")+"\n紅錘多龍")[0].issues.length);
const dup=[...events,{...events[0],event_id:"72713"}];assert.equal(f.matchReport(rows[0],dup).status,"review");
console.log("PASS: multi-report, rank multiplicity, metadata stripping, exact official match, unmatched and ambiguous, overflow, order-independent duplicate signature");

const html=fs.readFileSync("index.html","utf8"),ui=fs.readFileSync("tw-battle-report.js","utf8"),api=fs.readFileSync("supabase/functions/tw-battle-report/index.ts","utf8"),app=fs.readFileSync("app.js","utf8");
new vm.Script(ui);
for(const id of ["twReportRaw","twReportPreview","twReportSave","twLeague","twTierRows","twTrendChart","twAnalysisPage"])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
assert.match(html,/data-page="twAnalysis"/);assert.match(html,/id="twReportImport" data-admin hidden/);
assert.match(ui,/tierLevel\(g,leader,mode\)/);assert.match(ui,/trendComparison\(a,b,m\)/);
assert.match(api,/a\.role!=="admin"/);assert.match(api,/resolution=ignore-duplicates/);assert.match(api,/\/auth\/v1\/user/);
assert.match(app,/typeof twReportReset==="function"/);assert(app.includes('SITE_RELEASE="'+fs.readFileSync("VERSION","utf8").trim()+'"'));
assert(!ui.includes("innerHTML"));console.log("PASS: Taiwan view integration, Japanese shared statistics, admin writer and duplicate protection");

assert.match(html,/<div id="twReportList" class="browser-grid">/);
assert(html.indexOf('id="twReportImport"')>html.indexOf('data-view="sync"'));
assert(html.indexOf('id="twReportImport"')<html.indexOf('data-view="members"'));
assert.match(ui,/eventDateHeader\(date,leagues\[r\.league\]/);
assert.match(ui,/openDetail\(r\.event_id\)/);
assert.match(ui,/tw-report-images/);
assert.match(html,/data-view="twDetail"/);
assert.match(ui,/prepareImage\(file\)/);
console.log("PASS: Taiwan reports relocated, shared event card layout, detail and image controls");

assert.match(ui,/detailData\.image_error/);

assert.match(ui,/修改牌組名稱/);
assert.match(ui,/imageCall\("rename"/);
assert.match(api,/rows:rows\.map\(effectiveReport\)/);
assert.match(api,/select=event_id,rows&event_id=in/);

assert.match(ui,/if\(has&&!detailData\.image_error\)addThumb/);
assert.match(ui,/thumbActive<2/);
assert.match(ui,/thumbCache\.get\(key\)/);
assert.match(ui,/function closeDetail\(\)\{detailTicket\+\+;detailData=null;detailMode="report";resetThumbs/);
assert.match(ui,/URL\.revokeObjectURL\(url\)/);
assert.match(fs.readFileSync("layout.css","utf8"),/\.tw-deck-thumb img\{[^}]*object-fit:contain/);
console.log("PASS: authenticated image previews, two concurrent reads, full image proportions, cleanup and modal cache reuse");

for(const key of ["JP","Intl","TW"]){assert.equal((html.match(new RegExp('id="syncRegionPanel'+key+'"','g'))||[]).length,1);assert.match(html,new RegExp('aria-controls="syncRegionPanel'+key+'"'));}
const pos=id=>html.indexOf('id="'+id+'"');
assert(pos("syncRegionPanelJP")<pos("jpCloudPanel")&&pos("jpCloudLegacy")<pos("syncRegionPanelIntl"));
assert(pos("syncRegionPanelIntl")<pos("intlAutoPanel")&&pos("archivePanel")<pos("syncRegionPanelTW"));
assert(pos("syncRegionPanelTW")<pos("twReportImport"));
assert.match(ui,/syncRegionSelect\("TW"\);showPage\("sync"\)/);
const syncCode=app.slice(app.indexOf('let syncRegion="JP";'),app.indexOf("function showPage("));
const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,classList:{toggle(){}},setAttribute(k,v){this[k]=v;}});return nodes.get(id);};
const ctxSync={$:get,activePage:"sync",window:{scrollTo(){}}};
vm.runInNewContext(syncCode+'\nthis.select=syncRegionSelect;',ctxSync);
for(const key of ["JP","Intl","TW"]){ctxSync.select(key);for(const other of ["JP","Intl","TW"]){assert.equal(get("syncRegionPanel"+other).hidden,other!==key);assert.equal(get("syncRegion"+other)["aria-pressed"],String(other===key));}assert.equal(get("reload").hidden,key==="TW");}
console.log("PASS: region tabs, one panel visible, correct shortcut and header refresh state");

assert.match(ui,/金球 FB 戰報/);assert.match(ui,/imageCall\("source"/);assert.match(ui,/link\.rel="noopener noreferrer"/);

const exporter=fs.readFileSync("tier-export.js","utf8");
assert.match(ui,/tierExportOpenTaiwan\(s,/);
assert.match(ui,/actualFrom:d\.first_date/);
assert.match(exporter,/external\?external\.snapshot:tierExportSnapshot\(\)/);
assert.match(exporter,/s\.market==="TW"\?"台灣 "\+s\.league/);
assert.match(exporter,/s\.market==="TW"\?"均分 "/);
assert.match(exporter,/tierShareDraw\(ctx,s,layout,images,icon\)/);
assert.match(exporter,/tierExportDraw\(ctx,s,layout,images\)/);
assert.match(exporter,/tierExportExternal=null;tierExportRun\+\+/);
console.log("PASS: Taiwan uses Japan full/share renderer, actual data dates, weighted average instead of CSP");

assert(!ui.includes('card.append(el("small","原始戰報：'));
assert(ui.includes('panel.append(el("small","原始戰報：'));
assert(ui.includes('el("button","還原原名")'));

assert(html.includes('<option value="">全部聯盟</option>'));
assert(ui.includes('(loadLeague?leagues[loadLeague]+"聯盟賽":"全部聯盟")'));
assert(api.includes('const leagueFilter=league?"&league=eq."+league:"";'));
console.log("PASS: all-league filter is wired from Taiwan events UI to the list API");


const topStart=ui.indexOf(" function topLimitForDivision("),topEnd=ui.indexOf(" function listReports(",topStart);
assert(topStart>=0&&topEnd>topStart,"Taiwan upper-cut helpers must remain directly before listReports");
const topContext={};vm.runInNewContext(ui.slice(topStart,topEnd)+"\nthis.topLimitForDivision=topLimitForDivision;this.topRowsForEvent=topRowsForEvent;",topContext);
assert.equal(topContext.topLimitForDivision("Junior"),8);
assert.equal(topContext.topLimitForDivision("Senior"),8);
assert.equal(topContext.topLimitForDivision("Master"),16);
assert.equal(topContext.topLimitForDivision("Open"),16);
const sample={division:"Junior",rows:[1,2,4,8,16].map((band,slot)=>({band,slot}))};
assert.deepEqual(Array.from(topContext.topRowsForEvent(sample),x=>x.row.band),[1,2,4,8]);
assert.deepEqual(Array.from(topContext.topRowsForEvent({...sample,division:"Master"}),x=>x.row.band),[1,2,4,8,16]);
assert.match(ui,/TOP "\+topLimitForDivision\(r\.division\)/);
console.log("PASS: Taiwan event cards only display Junior/Senior TOP 8 and Master/Open TOP 16");


assert(!html.includes("查看台灣賽事 ↗"));
assert(!html.includes("查看台灣玩家排行 ↗"));
assert.match(html,/data-page="twAnalysis" data-research hidden/);
assert.match(html,/id="twGoImport" data-admin hidden/);
assert.match(api,/function archiveTopLimit\(division:string\)\{return division==="Junior"\|\|division==="Senior"\?8:16;\}/);
assert.match(api,/async function archivedTopEvents/);
assert.match(api,/tw_match_archive_imports\?select=tid,title,event_date,league,division,source_event_id,player_count,round_count,players:payload->players,knockout:payload->knockout/);
assert.match(api,/archive_events,\.\.\.await types\(\)/);
assert.match(api,/rank>limit/);
assert.match(api,/event\.knockout\?\.podium\?\.results/);
assert.match(api,/result\?\.final_rank/);
assert.doesNotMatch(api,/Number\(player\?\.rank\)/);
assert.match(ui,/排名站複賽對戰樹封存｜上位牌組/);
assert.match(ui,/openArchiveDetail\(r\.tid\)/);
assert.match(ui,/function renderArchiveDetailTW\(\)/);
assert.match(ui,/detailMode==="archive"/);
assert.match(ui,/複賽對戰樹/);
assert.match(ui,/archiveCall\("archive_event_detail"/);
assert.match(ui,/複製代碼/);
assert.match(ui,/navigator\.clipboard\.writeText\(deckCode\)/);
assert.doesNotMatch(ui,/牌組圖片暫時無法載入；保留牌組名稱與代碼/);
assert.doesNotMatch(ui,/row\.deck_source/);
assert.match(ui,/已有牌組代碼/);
assert.match(html,/有代碼／圖片/);
assert.doesNotMatch(html,/牌組圖片或代碼預覽為補充資料/);
assert.match(ui,/r\.top_rows/);
console.log("PASS: remove Taiwan external shortcuts, retain analysis/import, and display bracket-derived top placements with deck previews");

const archiveUi=ui.slice(ui.indexOf("function renderArchiveDetailTW()"),ui.indexOf("function showImageBlob",ui.indexOf("function renderArchiveDetailTW()")));
assert.match(ui,/function editArchiveDeckName\(card,actions,row\)/);
assert.match(ui,/archiveCall\("archive_deck_name_update"/);
assert.match(ui,/來源牌組名稱：/);
assert.match(ui,/還原為官方／原始牌組名稱/);
assert(archiveUi.indexOf("if(deckCode)")>=0);
assert(archiveUi.indexOf('if(role==="admin")')>archiveUi.indexOf("if(deckCode)"),"admin rename is independent of whether a deck code exists");
assert.match(archiveUi,/rename\.onclick=\(\)=>editArchiveDeckName\(card,actions,row\)/);
const archiveApi=fs.readFileSync("supabase/functions/tw-match-archive/index.ts","utf8");
assert.match(archiveApi,/async function saveArchiveDeckName\(/);
assert.match(archiveApi,/method: "PATCH"/);
assert.match(archiveApi,/deck_name_override/);
assert.match(archiveApi,/action === "archive_deck_name_update"/);
console.log("PASS: archived Taiwan event cards can rename every deck label, including entries without a code or image");


const helperStart=ui.indexOf("function twDeckLabelKey("),helperEnd=ui.indexOf("\n(()=>{",helperStart);
assert(helperStart>=0&&helperEnd>helperStart,"Taiwan analysis source helper must be independently testable");
const helperContext={};
vm.runInNewContext(ui.slice(helperStart,helperEnd)+"\nthis.twDeckLabelKey=twDeckLabelKey;this.twAnalysisSourceReports=twAnalysisSourceReports;",helperContext);
assert.equal(helperContext.twDeckLabelKey("胡地(土龍)"),helperContext.twDeckLabelKey("胡地土龍"));
const archiveSample={
 rows:[{event_id:"69893",event_date:"2026-12-19",league:"Ultra",division:"Junior",rows:[{band:1,archetype:"舊戰報名稱"}]}],
 archive_events:[{tid:"5610441",source_event_id:"69893",title:"2026/12/19-1 2026-27 UBL 2-1 孩童組",event_date:"2026-12-19",league:"Ultra",division:"Junior",top_rows:[
  {rank:1,band:1,deck_name:"火焰雞多龍"},{rank:2,band:2,deck_name:"胡地(土龍)"},
  {rank:3,band:4,deck_name:"竹蘭的烈咬陸鯊"},{rank:3,band:4,deck_name:"海星雪妖女"},
  {rank:5,band:8,deck_name:"魔靈多龍"},{rank:5,band:8,deck_name:"土龍多龍"},
  {rank:5,band:8,deck_name:"火焰雞多龍"},{rank:5,band:8,deck_name:"未記錄牌組"}
 ]}
]};
const envForDate=date=>date>="2026-12-04"?{id:"env-m7"}:null;
const archiveOnly=helperContext.twAnalysisSourceReports(archiveSample,{division:"Junior",environment:"env-m7",top:16},envForDate);
assert.equal(archiveOnly.length,1,"ranking archive must be used even when no ordinary report exists");
assert.equal(archiveOnly[0].archive,true);
assert.equal(archiveOnly[0].tid,"5610441");
assert.equal(archiveOnly[0].rows.length,7,"unknown deck labels must not be counted as archetypes");
assert.equal(archiveOnly[0].rows[1].archetype,"胡地(土龍)");
const topFour=helperContext.twAnalysisSourceReports(archiveSample,{division:"Junior",environment:"env-m7",top:4},envForDate);
assert.equal(topFour[0].rows.length,4,"rank range applies to archived results too");
assert.equal(helperContext.twAnalysisSourceReports(archiveSample,{environment:"unassigned",top:16},envForDate).length,0);
assert.equal(helperContext.twAnalysisSourceReports(archiveSample,{start:"2026-12-20",top:16},envForDate).length,0);
const merged=helperContext.twAnalysisSourceReports({...archiveSample,rows:[]},{top:16},envForDate);
assert.equal(merged.length,1);
assert.equal(merged[0].rows.length,7);
assert.match(ui,/r\.archive\?openArchiveDetail\(r\.tid\):openDetail\(r\.event_id\)/);
assert.match(ui,/牌組已辨識 \"\+d\.identified\+\"\/\"\+d\.total/);
assert.match(api,/source_event_id,player_count/);
assert.match(api,/official_deck\?\.name\|\|player\?\.deck_name_override/);
console.log("PASS: Taiwan environment analysis includes ranking archives, deduplicates official event IDs, respects environment/rank filters, and opens archived details");


const fieldHelperContext={};
vm.runInNewContext(ui.slice(helperStart,helperEnd)+"\nthis.twAnalysisFieldEvents=twAnalysisFieldEvents;this.twAnalysisFieldAggregate=twAnalysisFieldAggregate;",fieldHelperContext);
const fullFieldSample={archive_events:[
 {tid:"5610441",title:"2026/12/19 UBL 孩童組",event_date:"2026-12-19",league:"Ultra",division:"Junior",field_count:114,ranked_count:113,dropped_count:1,deck_record_count:105,missing_deck_count:9,field_decks:[
  {deck_name:"火焰雞多龍",players:25,dropped_players:0,sources:{"即時配對牌組紀錄":25}},
  {deck_name:"胡地(土龍)",players:20,dropped_players:1,sources:{"社群紀錄":1,"即時配對牌組紀錄":19}},
  {deck_name:"胡地土龍",players:5,dropped_players:0,sources:{"配對追蹤":5}},
  {deck_name:"魔靈多龍",players:55,dropped_players:0,sources:{"配對追蹤":55}}
 ]},
 {tid:"5610442",title:"2026/12/20 PBL 孩童組",event_date:"2026-12-20",league:"Premier",division:"Junior",field_count:50,ranked_count:50,dropped_count:0,deck_record_count:45,missing_deck_count:5,field_decks:[{deck_name:"火焰雞多龍",players:45,dropped_players:0,sources:{}}]}
]};
const ultraEvents=fieldHelperContext.twAnalysisFieldEvents(fullFieldSample,{league:"Ultra"},()=>null);
assert.equal(ultraEvents.length,1,"cross-event filtering must respect the selected league");
const singleEvents=fieldHelperContext.twAnalysisFieldEvents(fullFieldSample,{league:"Ultra",tid:"5610441",eventDivision:"Junior",requireTid:true},()=>null);
assert.equal(singleEvents.length,1,"single-event mode must isolate one archived event and division");
assert.equal(fieldHelperContext.twAnalysisFieldEvents(fullFieldSample,{league:"Ultra",requireTid:true},()=>null).length,0,"single-event mode without a selected event must not fall back to all events");
const fullField=fieldHelperContext.twAnalysisFieldAggregate(ultraEvents);
assert.equal(fullField.events,1);
assert.equal(fullField.total,114,"field denominator includes the dropped participant record");
assert.equal(fullField.ranked,113);
assert.equal(fullField.dropped,1);
assert.equal(fullField.identified,105);
assert.equal(fullField.missing,9);
assert.equal(fullField.groups.find(x=>x.deck_name==="胡地(土龍)").players,25,"punctuation variants should aggregate as one archetype");
assert.equal(fullField.groups.reduce((n,x)=>n+x.players,0),105,"deck counts must include every known participant and not invent missing archetypes");
const twoEventAggregate=fieldHelperContext.twAnalysisFieldAggregate(fullFieldSample.archive_events);
assert.equal(twoEventAggregate.total,164,"cross-event totals are participant entries, not unique people");
assert.equal(twoEventAggregate.groups.find(x=>x.deck_name==="火焰雞多龍").players,70);
assert.match(ui,/fieldEvents=twAnalysisFieldEvents\(data,filters/);
assert.match(ui,/analysisMode=value==="single"\?"single":"across"/);
assert.match(ui,/twSingleEvent/);
assert.match(api,/function archiveDeckName\(player:any\)\{return String\(player\?\.official_deck\?\.name\|\|player\?\.deck_name_override/);\nassert.match(api,/const field_count=fieldPlayers\.length/);
assert.match(api,/const deck_record_count=field_decks\.reduce/);
assert.match(api,/missing_deck_count,field_decks/);
const page=fs.readFileSync("index.html","utf8");
assert.match(page,/id="twModeBar"/);
assert.match(page,/id="twAcross"/);
assert.match(page,/id="twSingle"/);
assert.match(page,/id="twSingleEvent"/);
assert.match(page,/id="twLeague"><option value="Ultra" selected>/);
console.log("PASS: Taiwan analysis uses full-field deck usage, coverage, dropped-player counts, and league-specific cross/single modes");


const weightedSource=fs.readFileSync("weighted.js","utf8"),weightStart=weightedSource.indexOf("function weightCounts("),weightEnd=weightedSource.indexOf("function weightText(",weightStart);
assert(weightStart>=0&&weightEnd>weightStart,"weighted helpers must support separate placement totals");
const weightContext={};
vm.runInNewContext(weightedSource.slice(weightStart,weightEnd)+"\\nthis.weightCounts=weightCounts;this.weightScore=weightScore;this.weightAverage=weightAverage;",weightContext);
const weightedFieldGroup={n:114,placement_n:8,first_places:1,second_places:0,top4:2,top8:4};
const testWeights=[10,6,4,2,1];
assert.deepEqual(Array.from(weightContext.weightCounts(weightedFieldGroup,testWeights)),[1,0,1,2,4],"weighted score must count only actual upper placements, not the full field");
assert.equal(weightContext.weightScore(weightedFieldGroup,testWeights),20);
assert.equal(weightContext.weightAverage(weightedFieldGroup,testWeights),2.5,"average weighted score denominator must be upper placements");
const tierSource=fs.readFileSync("tier.js","utf8");
assert.match(tierSource,/mode==="csp"\?g\.csp:g\.n/,"share Tier metric remains the full-field participant count");
const trendSource=fs.readFileSync("trend.js","utf8");
assert.match(trendSource,/trendNum\(g\?\.\[mode==="csp"\?"csp":"n"\]\)/);
const exporter=fs.readFileSync("tier-export.js","utf8");
assert.match(exporter,/g\.n\.toLocaleString\("zh-TW"\)\+" 人次使用"/);
assert.match(exporter,/g\.placement_n\?\?g\.n/);
console.log("PASS: field usage percentages and upper-placement weighted scores use separate denominators");
