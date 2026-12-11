'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('app.js','utf8'),sql=fs.readFileSync('supabase/migrations/20261211074342_verified_mp_promo_mapping_v535.sql','utf8');
const start=app.indexOf('function cardDisplayChoice('),end=app.indexOf('function cardImageOf(',start);assert(start>=0&&end>start);
const catalogById=new Map(),ctx={catalogById,cardLang:'zh',safeCardImage:u=>u.startsWith('https://asia.pokemon-card.com/tw/card-img/')};vm.createContext(ctx);vm.runInContext(app.slice(start,end),ctx);
const image='https://asia.pokemon-card.com/tw/card-img/tw00018564.png';catalogById.set('50177',{tw_image_url:image});assert.equal(ctx.cardDisplayChoice({card_id:'50177'}).kind,'exact');
for(const id of ['48258','48318','48479','50491','50969']){catalogById.set(id,{tw_image_url:image});assert.equal(ctx.cardDisplayChoice({card_id:id}).kind,'equivalent');}
assert.equal(ctx.cardDisplayChoice({card_id:'50485',image_url:'jp'}).kind,'unmapped');assert.equal(ctx.cardDisplayChoice({card_id:'50504',image_url:'jp'},null,new Map([['50504',{tw_image_url:image,image_match:'effect'}]])).kind,'equivalent');
assert.match(sql,/j\.set_code <> 'M-P'/);assert.match(sql,/'50177','18564','グリ','古歷'/);assert.match(sql,/'50969','17131','ポケギア3\.0','寶可裝置3\.0'/);assert.match(sql,/left\(j\.effect_key,16\)=p\.jp_fingerprint/);assert.match(sql,/refresh_card_mapping_cache_v501/);
console.log('PASS: verified promo mapping and equivalent-art labels, unresolved Eevee remains original');
