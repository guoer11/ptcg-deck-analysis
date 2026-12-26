'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const j=fs.readFileSync('jp-player-research.js','utf8'),h=fs.readFileSync('index.html','utf8'),e=fs.readFileSync('supabase/functions/jp-analysis/index.ts','utf8');
const ctx=vm.createContext({});
vm.runInContext(j.slice(j.indexOf('function jpprRankPage('),j.indexOf('async function jpprRankUpdate(')),ctx);
const state={count:0,rank:0},seen=new Set();
const rows=ctx.jpprRankPage({code:200,count:1,result:[{playerId:'0000000001',currentRanking:1,championShipPoint:20},{playerId:'0000000002',currentRanking:1,championShipPoint:20}]},1,null,seen,state);
assert.equal(rows[0].player_id,'0000000001');
assert.equal(rows[1].rank,1);
assert.equal(Object.hasOwn(rows[0],'championShipPoint'),false);
assert.throws(()=>ctx.jpprRankPage({code:200,count:1,result:[{playerId:'0000000001',currentRanking:1}]},1,1,seen,state));
assert.throws(()=>ctx.jpprRankPage({code:200,count:2,result:[{playerId:'0000000003',currentRanking:1}]},1,1,new Set(),{count:0,rank:0}));
assert.match(h,/<th>官方名次<\/th><th>公開暱稱<\/th><th>玩家 ID<\/th>/);
assert.doesNotMatch(h,/id="jpprCspPanel"/);
assert.match(j,/keys\.has\(await jpprRankKey\(r\.player_id\)\)/);
assert.match(j,/api\("get_player_ranking",\{league,pageNo:String\(page\)\}\)/);
assert.match(j,/await pause\(\);await pause\(\);check\(\)/);
assert.match(j,/authorized_source:true,season:2027/);
assert.match(e,/if\(role!=="admin"\)return reply\(\{error:"排名更新僅限管理者"\}/);
assert.match(e,/rpc\/jp_player_rank_batch_v5111/);
assert.doesNotMatch(e,/get_player_ranking/);
console.log('PASS: integrated rank, ID, ties, matched-only save, admin and no server fetch');

const app=fs.readFileSync("app.js","utf8");
assert.match(h,/<button data-page="rankSync" data-admin>/);
assert.match(h,/<div data-view="rankSync" hidden><section id="jpprRankManage">/);
assert.match(h,/<label>更新組別<select id="jpprRankUpdateLeague">/);
assert.equal((h.match(/id="jpprRankUpdateLeague"/g)||[]).length,1);
assert(!h.slice(h.indexOf('id="prJpPanel"'),h.indexOf('data-view="jpPlayerProfile"')).includes('id="jpprRankManage"'));
assert.match(app,/\["sync","catalog","environments","rules","rankSync"\]\.includes\(page\)&&role!=="admin"/);
assert.match(j,/const league=\$\("jpprRankUpdateLeague"\)\.value,scope=/);
assert.match(j,/function jpprRankManageActive\(\)\{return activePage==="rankSync"&&role==="admin";\}/);
assert.match(j,/if\(page!=="rankSync"\)\{jpprRankManageTicket\+\+;if\(jpprRankRunning\)jpprRankStopRequested=true;/);
console.log("PASS: independent administrator rank update page and group selector");

const playerPanel=h.slice(h.indexOf('id="prJpPanel"'),h.indexOf('data-view="jpPlayerProfile"'));
const rankPanel=h.slice(h.indexOf('data-view="rankSync"'),h.indexOf('data-view="catalog"'));
assert(!playerPanel.includes('id="jpprMaintenance"'));
assert(rankPanel.includes('id="jpprMaintenance"'));
assert.equal((h.match(/id="jpprMaintenance"/g)||[]).length,1);
assert(!j.slice(j.indexOf('async function jpprSearch('),j.indexOf('function jpprOpen(')).includes('jp_player_queue'));
assert.match(j,/async function jpprLoadQueue\(\)\{\s*if\(!jpprRankManageActive\(\)\|\|jpprRunning\)return;/);
assert.match(j,/async function jpprImport\(\)\{\s*if\(!jpprRankManageActive\(\)/);
assert.match(j,/async function jpprReviewOne\(r\)\{\s*if\(!jpprRankManageActive\(\)/);
assert.match(j,/if\(!jpprRankRunning\)void jpprRankLoadManageStatus\(\);if\(!jpprRunning\)void jpprLoadQueue\(\)/);
console.log("PASS: history maintenance moved to admin rank page, queue no longer fetched from player search");

assert.doesNotMatch(h,/id="jpprRankConsent"/);assert.doesNotMatch(j,/jpprRankConsent/);assert.match(j,/if\(!confirm\("已取得官方資料使用許可？確認更新/);console.log("PASS: one confirmation, no redundant rank permission checkbox");

assert.match(h,/id="jpprRankMode"/);assert.match(h,/id="jpprRankProgress"/);
assert.equal(ctx.jpprRankPlan({pages:10,total_pages:978,refresh_next:1},'continue',10).start,11);
assert.equal(ctx.jpprRankPlan({pages:10,total_pages:978,refresh_next:1},'continue',10).end,20);
assert.equal(ctx.jpprRankPlan({pages:20,total_pages:978,refresh_next:11},'refresh',10).start,11);
assert.equal(ctx.jpprRankPlan({pages:978,total_pages:978,refresh_next:1},'continue',10).done,true);
assert.equal(ctx.jpprRankPlan({pages:20,total_pages:978},'full',50).start,1);
assert.equal(ctx.jpprRankPlan(null,'continue',10).start,1);
const resumed=ctx.jpprRankPage({code:200,count:12,result:Array.from({length:20},(_,i)=>({playerId:String(i+1).padStart(10,'0'),currentRanking:201+i}))},11,null,new Set(),{count:200,rank:0});
assert.equal(resumed[0].rank,201);
assert.match(j,/edge\("jp_player_rank_batch"/);
assert.match(j,/expected=v\.snapshot\?\.captured_at\|\|null/);
assert.doesNotMatch(j,/確認儲存此次排名快照/);
assert.match(e,/p\.action==="jp_player_rank_save"\)return reply/);
console.log("PASS: independent checkpoint, resume page 11, refresh cursor, auto batch save");


// Shared quota renderer: empty daily analytics is not a verified reset.
{
 const quotaSource=app.slice(app.indexOf("function renderOfficialQuota("),app.indexOf("const SITE_RELEASE="));
 const nodes=new Map();
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,value:null,max:0,textContent:"",removeAttribute(k){if(k==="value")this.value=null;}});return nodes.get(id);};
 const quotaCtx={document:{getElementById:node}};
 require("node:vm").runInNewContext(quotaSource,quotaCtx);
 const base={utc_day:"2026-12-25",checked_at:"2026-12-25T09:00:00Z",next_reset_at:"2026-12-26T00:00:00Z",limit_ms:600000,reset_verified:false};
 for(const prefix of ["jpCloud","jpRankCloud"]){
  const label=node(prefix+"OfficialUsage"),bar=node(prefix+"OfficialUsageBar"),reset=node(prefix+"OfficialReset");
  quotaCtx.renderOfficialQuota(prefix,{...base,status:"no_report",used_ms:null});
  assert.equal(bar.hidden,false);assert.equal(bar.value,0);assert.equal(bar.max,600000);
  assert.match(label.textContent,/暫以 0\.000／600 秒顯示（非確認歸零）/);
  assert.match(reset.textContent,/統計延遲.*安全用量依程式自身紀錄計算/);
  quotaCtx.renderOfficialQuota(prefix,{...base,status:"reported",used_ms:25180});
  assert.equal(bar.hidden,false);assert.equal(bar.value,25180);assert.match(label.textContent,/25\.180／600 秒/);
  quotaCtx.renderOfficialQuota(prefix,{...base,status:"reported",used_ms:0});
  assert.equal(bar.hidden,false);assert.equal(bar.value,0);assert.match(label.textContent,/官方回報 0\.000/);
  quotaCtx.renderOfficialQuota(prefix,{...base,status:"unavailable",reason:"analytics_http_503",used_ms:null});
  assert.equal(bar.hidden,true);assert.equal(bar.value,null);assert.match(label.textContent,/官方 HTTP 503/);
  quotaCtx.renderOfficialQuota(prefix,{...base,status:"no_report",used_ms:null,utc_day:"2026-12-24"});
  assert.equal(bar.hidden,true);assert.equal(bar.value,null);
  const legacy={used:478425,requests:646,limit:540000,cap:prefix==="jpCloud"?500:650};
  quotaCtx.renderSafetyQuota(prefix,{quota_period:"utc_day",quota_day:"2026-12-26",daily_usage_ms:47809,daily_requests:66},legacy);
  assert.equal(node(prefix+"UsageBar").value,47809);
  assert.match(node(prefix+"Usage").textContent,/UTC 2026-12-26.*47\.809／540\.000 秒｜請求 66／/);
  assert.match(node(prefix+"SafetyTitle").textContent,/每日 UTC/);
  quotaCtx.renderSafetyQuota(prefix,{quota_period:"utc_day",quota_day:"2026-12-26",daily_usage_ms:0,daily_requests:0},legacy);
  assert.equal(node(prefix+"UsageBar").value,0);assert.match(node(prefix+"Usage").textContent,/0\.000／540\.000/);
  quotaCtx.renderSafetyQuota(prefix,{quota_period:"utc_day",quota_day:"2026-12-26"},legacy);
  assert.match(node(prefix+"Usage").textContent,/尚未取得/);
  quotaCtx.renderSafetyQuota(prefix,{},legacy);
  assert.equal(node(prefix+"UsageBar").value,478425);assert.match(node(prefix+"SafetyTitle").textContent,/滾動 24 小時/);
  quotaCtx.renderOfficialQuota(prefix,null);
  assert.equal(bar.hidden,true);assert.match(label.textContent,/尚未讀取/);
 }
 console.log("PASS: quota empty, actual zero, actual usage, stale date, and errors; both prefixes");
}
