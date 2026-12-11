'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8'),html=read('index.html');
const policy=html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i)?.[1];
assert(policy);assert.equal(policy.split(';').map(v=>v.trim()).find(v=>v.startsWith('script-src ')),"script-src 'self'");
assert.match(policy,/script-src-attr 'none'/);assert.match(policy,/object-src 'none'/);assert.match(policy,/base-uri 'none'/);
assert.doesNotMatch(html,/\son[a-z]+\s*=/i);
for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){assert(!m[2].trim(),'unexpected inline script');const url=m[1].match(/\bsrc="([^"]+)"/)?.[1];assert(url&&!/^(?:[a-z]+:|\/\/)/i.test(url),'unexpected external script');assert(fs.existsSync(url.split('?')[0]),url+' missing');}
for(const [file,fn,valid] of [['international.js','intLink','https://labs.limitlesstcg.com/1234/JR/standings'],['research.js','researchLink','https://www.pokemon-card.com/deck/confirm.html']]){
 const code=read(file).match(new RegExp('^function '+fn+'\\(.*$','m'))?.[0];assert(code);const ctx={URL,elem:()=>({})};vm.createContext(ctx);vm.runInContext(code,ctx);
 assert.equal(ctx[fn]('valid',valid).href,valid);assert.equal(ctx[fn]('invalid','javascript:1').href,undefined);assert.equal(ctx[fn]('invalid','https://example.invalid/').href,undefined);assert.equal(ctx[fn]('valid',valid).rel,'noopener noreferrer');
}
for(const name of ['headless-probe.yml','source-smoke.yml'])for(const m of read('.github/workflows/'+name).matchAll(/uses:\s+actions\/[\w-]+@([^\s#]+)/g))assert.match(m[1],/^[a-f0-9]{40}$/);
console.log('PASS: self-only scripts, no inline handlers, external link allowlist, pinned workflow actions');
