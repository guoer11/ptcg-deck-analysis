'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8'),browser=read('event-browser.js'),html=read('index.html'),nav=read('navigation.js'),edge=read('supabase/functions/jp-research/index.ts');
const ids=['','1','2','4','8','16','other'];const select=html.match(/<select id="filterRank"[^>]*>([\s\S]*?)<\/select>/);assert(select);assert.deepEqual([...select[1].matchAll(/<option value="([^"]*)"/g)].map(m=>m[1]),ids);
const a=browser.indexOf('function browserRank()'),b=browser.indexOf('function renderBrowserGroups()',a);assert(a>=0&&b>a);
const nodes={filterRank:{value:'4'},filterEnv:{value:'env'},filterDivision:{value:'open'},filterType:{value:'2'}};
const ctx={$:id=>nodes[id],browserMode:'decks',browserGroup:'group',browserSubgroup:'',browserOffset:0};vm.createContext(ctx);vm.runInContext(browser.slice(a,b),ctx);
assert.equal(ctx.browserRank(),'4');const k=ctx.browserRequestKey();nodes.filterRank.value='1';assert.notEqual(k,ctx.browserRequestKey());ctx.browserMode='events';assert.equal(ctx.browserRank(),'');ctx.browserMode='decks';ctx.browserGroup='';assert.equal(ctx.browserRank(),'');
assert.match(browser,/offset:browserOffset,rank:browserRank\(\)/);assert.match(browser,/\["filterType","filterDivision","filterEnv","filterRank"\]\)\$\(id\)\.onchange=\(\)=>\{browserOffset=0/);
assert.match(nav,/navBrowserInputs=\[[^\]]*"filterRank"/);assert.match(edge,/p_rank:rank/);assert.match(edge,/名次篩選錯誤/);
console.log('PASS: rank options, request/cache key, pagination reset, navigation state, API wiring');

const css=read('layout.css');const mobile=css.slice(css.indexOf('/* v6.5.1: compact Japanese archetype'));
assert.match(mobile,/@media\(max-width:600px\)/);
assert.match(mobile,/#jpPage\[data-browse-mode="decks"\] #eventRows:has\(> \.browser-archetype\)\{align-content:start;grid-auto-rows:max-content\}/);
assert.match(mobile,/#jpPage #eventRows>\.browser-archetype\{display:grid;[^}]*min-height:0;height:auto;/);
assert.match(mobile,/\.browser-archetype-content\{gap:4px;min-width:0\}/);
assert(!mobile.includes('.browser-event-card'));
console.log('PASS: compact mobile archetype styles scoped away from event cards');

assert.match(mobile,/@media\(max-width:480px\)\{\s*#jpPage\[data-browse-mode="decks"\] #eventRows:has\(> \.browser-archetype\)\{grid-template-columns:minmax\(0,1fr\)/);
const release=read("VERSION").trim();assert.match(html,new RegExp("layout\\.css\\?v="+release.replace(/\./g,"\\.")+"(?:-r\\d+)?"));
console.log('PASS: narrow phones use compact single-column archetype cards');
