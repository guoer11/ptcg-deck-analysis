const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const read=p=>fs.readFileSync(p,"utf8"),ui=read("event-visits.js"),html=read("index.html"),api=read("supabase/functions/event-visits/index.ts");
new vm.Script(ui);new vm.Script(api);
for(const m of ["JP","INT","TW"]){for(const x of ["Bar","Progress","State","Only","Sync","Reset"])assert.equal((html.match(new RegExp('id="visit'+x+m+'"','g'))||[]).length,1);}
const core=ui.slice(0,ui.indexOf("function visitCurrent(")),ctx={};vm.runInNewContext(core+"\nthis.test={visitKey,visitValid,visitHas,visitSeen,visitToken};",ctx);
const t=ctx.test;assert.equal(t.visitKey("INT",82,"SR"),"82:SR");assert(t.visitValid("INT","82:SR"));assert(!t.visitValid("INT","82"));assert(!t.visitValid("JP","82:SR"));t.visitSeen.add(t.visitToken("INT","82:SR"));assert(t.visitHas("INT","82:SR"));assert(!t.visitHas("INT","82:MA"));assert(!t.visitHas("JP","82"));
assert.match(read("app.js"),/visitMark\("JP",id\)/);assert.match(read("tw-battle-report.js"),/visitMark\("TW",id\)/);assert.match(read("international-ui.js"),/visitMark\("INT",intData\.id,intData\.division\)/);
assert.match(api,/p_user:u\.id/);assert.match(api,/analysis_access_v530/);assert.match(api,/Object\.hasOwn\(p,"user_id"\)/);
assert.match(read("layout.css"),/\.browser-event-card\[hidden\].*display:none!important/);
assert.match(read("navigation.js"),/await twReportWaitList\(\)/);
console.log("PASS: separate account/region/age-group visit keys, all toolbars, successful detail marks, hidden card layout and return restoration");
