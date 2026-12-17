'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const a=fs.readFileSync('app.js','utf8'),h=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('layout.css','utf8');
new vm.Script(a);
const link={hidden:true,removeAttribute(k){delete this[k];}};
const ctx=vm.createContext({$:id=>{assert.equal(id,'eventOfficialLink');return link;}});
vm.runInContext(a.slice(a.indexOf('function eventOfficialResultUrl('),a.indexOf('function renderDetail(){')),ctx);
ctx.renderEventOfficialLink({event_id:1113199});
assert.equal(link.href,'https://players.pokemon-card.com/event/detail/1113199/result');assert.equal(link.hidden,false);
ctx.renderEventOfficialLink({event_id:'1142033'});
assert.equal(link.href,'https://players.pokemon-card.com/event/detail/1142033/result');
for(const event_id of ['javascript:alert(1)',0,-1,1.5,undefined]){ctx.renderEventOfficialLink({event_id});assert.equal(link.hidden,true);assert.equal(link.href,undefined);}
assert.match(h,/<p id="eventMeta"[^>]*><span id="eventMetaText"><\/span> <a id="eventOfficialLink" target="_blank" rel="noopener noreferrer" hidden>/);
assert.match(a,/renderEventOfficialLink\(e\);\s*eventSizeFill/);
assert.match(css,/#eventOfficialLink\[hidden\]\{display:none!important\}/);
console.log('PASS: official event result URL, event switching, invalid IDs, secure new tab, metadata placement');
