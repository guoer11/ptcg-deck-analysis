'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const app=fs.readFileSync('app.js','utf8'),jp=fs.readFileSync('jp-player-research.js','utf8'),pr=fs.readFileSync('player-research.js','utf8'),html=fs.readFileSync('index.html','utf8');
assert(html.indexOf('data-view="jpPlayerProfile"')>html.indexOf('id="jpprNext"'));
assert.match(html,/<div data-view="jpPlayerProfile" hidden><section id="jpprProfile">/);
assert.match(app,/jpPlayerProfile:\["選手研究"/);
assert.match(app,/"players","playerProfile","playerDeck","jpPlayerProfile","twPlayerProfile","twPlayerDeck"\]\.includes\(page\)&&!canResearch/);
assert.match(jp,/showPage\("jpPlayerProfile"\)/);
assert.match(jp,/navBackTo\(s=>s\.page==="players"&&s\.player\?\.market==="jp"/);
assert.match(jp,/ok=\(\)=>jpprProfileActive\(\)&&t===jpprProfileTicket/);
assert.match(pr,/if\(s\.market==="jp"\)return jpprRestore\(s\)/);
assert.match(jp,/rows:Array\.from\(\$\("jpprRows"\)\.childNodes\)/);
assert.match(jp,/\$\("jpprRows"\)\.replaceChildren\(\.\.\.s\.rows\)/);
assert.equal((html.match(/id="jpprProfile"/g)||[]).length,1);
console.log('PASS: Japanese player profile uses a separate authorized view and restores session-only list snapshots');

const vm=require('node:vm');
const browser=fs.readFileSync('event-browser.js','utf8'),nav=fs.readFileSync('navigation.js','utf8'),css=fs.readFileSync('player-history.css','utf8');
const titleContext={browserType:()=>''};
vm.createContext(titleContext);
vm.runInContext(browser.slice(browser.indexOf('function browserEventTitle('),browser.indexOf('// Only the list card omits')),titleContext);
vm.runInContext(jp.slice(jp.indexOf('function jpprEventTitle('),jp.indexOf('function jpprClose(')),titleContext);
assert.equal(titleContext.jpprEventTitle({title:'シティリーグ2027 シーズン2 シニアリーグ'}),'城市聯盟賽 2027 第 2 季 少年組');
assert.equal(titleContext.jpprEventTitle({title:'チャンピオンズリーグ2027 千葉 シニアリーグ 2日目大会'}),'冠軍聯盟賽 2027 千葉 少年組 第 2 天');
assert.match(nav,/fallback\.hidden=blocked\|\|!entry\|\|!navEntries\.has\(entry\.parent\)\|\|returns\.length>0/);
assert.match(nav,/navDockTarget=!blocked&&target&&!inView\?target:null/);
assert.match(html,/id="siteReturnDock" hidden/);
assert.match(css,/#siteReturnDock\{position:fixed/);
assert.match(css,/#app button\.page-return\{background:#142b48;color:#fff/);
for(const id of ["browserBack","eventDetailBack","jpprClose","prBack","prDeckBack","iaDeckClose","intEventBack","intBrowseBack","tierDetailBack","ruleCancel"]){
 const tag=html.match(new RegExp('<button\\b[^>]*\\bid="'+id+'"[^>]*>'))?.[0];
 assert(tag&&/class="[^"]*\bpage-return\b/.test(tag),id);
}
const visible={closest:()=>null,getClientRects:()=>[{}],getBoundingClientRect:()=>({top:100,bottom:150,left:10,right:180})},
 hidden={closest:()=>({}),getClientRects:()=>[{}]},notRendered={closest:()=>null,getClientRects:()=>[]},
 above={...visible,getBoundingClientRect:()=>({top:20,bottom:70,left:10,right:180})},
 below={...visible,getBoundingClientRect:()=>({top:800,bottom:850,left:10,right:180})};
let buttons=[hidden,notRendered];const navCtx={document:{querySelectorAll:()=>buttons},window:{innerWidth:500}};
vm.createContext(navCtx);vm.runInContext(nav.slice(nav.indexOf("function navPageReturns("),nav.indexOf("function navSyncBack(")),navCtx);
assert.equal(navCtx.navPageReturns().length,0);buttons.push(visible);assert.equal(navCtx.navPageReturns().length,1);
assert.equal(navCtx.navReturnVisible(visible,83,700),true);
assert.equal(navCtx.navReturnVisible(above,83,700),false);
assert.equal(navCtx.navReturnVisible(below,83,700),false);
console.log('PASS: page returns share one style, with a top-docked action only while the original is outside the visible viewport');
