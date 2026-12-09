// v0.1.0: private operator dashboard. No official list requests from server.
const ORIGIN="https://guoer11.github.io", HASH="eeeeb292dc22c454247e7ba3c4f636134eb213d4512c0b37ddf65cff06aa9a59";
const EXPIRES=Date.parse("2026-12-02T23:59:59+08:00"), EVENT=1115633;
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"content-type,x-test-token,authorization","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:cors});
const codeOK=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9]{6}(?:-[A-Za-z0-9]{6}){2}$/.test(v);
const url=Deno.env.get("SUPABASE_URL")!, key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function db(path:string,body?:unknown,prefer?:string){
 const r=await fetch(url+"/rest/v1/"+path,{method:body===undefined?"GET":"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",...(prefer?{Prefer:prefer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});
 if(!r.ok){await r.body?.cancel();throw Error("Database HTTP "+r.status);}
 const t=await r.text();return t?JSON.parse(t):null;
}
async function authenticate(req:Request){
 const bearer=req.headers.get("authorization");
 if(bearer?.startsWith("Bearer ")){
  const res=await fetch(url+"/auth/v1/user",{headers:{apikey:key,Authorization:bearer},signal:AbortSignal.timeout(10000)});
  if(res.ok){const user=await res.json();const role=await db("rpc/analysis_role_v500",{p_user:user.id});if(["admin","member"].includes(role))return role;}
  return null;
 }
 const token=req.headers.get("x-test-token")??"";
 if(!token||token.length>128||Date.now()>EXPIRES)return null;
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)))).map(x=>x.toString(16).padStart(2,"0")).join("");
 return hash===HASH?"sample":null;
}

const JP="https://www.pokemon-card.com",TW="https://asia.pokemon-card.com";
const idOK=(x:unknown)=>typeof x==="string"&&/^\d{1,10}$/.test(x);
const clean=(s:string)=>s.replace(/<[^>]*>/g,"").replace(/&nbsp;|&#160;/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/\s+/g," ").trim();
const cap=(s:string,re:RegExp)=>s.match(re)?.[1]??"";
const num=(x:string)=>{const m=x.match(/(\d+)\s*\/\s*(\d+|[A-Za-z-]+)/);return m?Number(m[1])+"/"+(/^\d+$/.test(m[2])?Number(m[2]):m[2].toUpperCase()):"";};
async function official(u:string){
 const r=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(20000)});
 if(!r.ok){await r.body?.cancel();throw Error("官方 HTTP "+r.status+"；停止，不重試");}
 const s=await r.text();if(s.length>3000000)throw Error("官方回應太大");return s;
}
function officialUnescape(s:string){return s.replace(/&quot;|&#34;|&#39;|&apos;|&lt;|&gt;|&amp;|&#x[0-9a-f]+;|&#\d+;/gi,m=>{const a:Record<string,string>={"&quot;":'"',"&#34;":'"',"&#39;":"'","&apos;":"'","&lt;":"<","&gt;":">","&amp;":"&"};if(a[m.toLowerCase()]!==undefined)return a[m.toLowerCase()];const n=m.startsWith("&#x")?parseInt(m.slice(3,-1),16):parseInt(m.slice(2,-1),10);return Number.isInteger(n)&&n>=0&&n<=0x10ffff?String.fromCodePoint(n):m;});}
function officialJsName(s:string){return officialUnescape(s.replace(/\\(?:u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|['"\\])/g,m=>m[1]==="u"?String.fromCharCode(parseInt(m.slice(2),16)):m[1]==="x"?String.fromCharCode(parseInt(m.slice(2),16)):m.slice(1)));}
function officialStandardList(html:string){
 if(!/<input\b[^>]*\bid=["']regulation1["'][^>]*\bchecked(?:\s|=|>)/i.test(html)||!/\bvar\s+cardList\s*=\s*\[\s*\]/.test(html))throw Error("官網未提供可確認的標準賽制清單");
 const rows=new Map<string,string>();
 const re=/cardList\.push\(\{\s*imgFileSrc:\s*'((?:\\.|[^'\\])*)',\s*cardId:\s*'(\d{1,10})',\s*cardName:\s*'((?:\\.|[^'\\])*)',\s*legendaryFlg:\s*'[^']*'/g;
 for(const m of html.matchAll(re)){const name=officialJsName(m[3]);if(!name||name.length>200||rows.has(m[2]))throw Error("官方卡牌清單有重複或異常");rows.set(m[2],name);}
 if(rows.size<100||rows.size>30000||rows.size!==[...html.matchAll(/cardList\.push\(/g)].length)throw Error("官方標準清單格式或筆數異常");
 return rows;
}

async function quickTaiwan(){
 const r=await fetch(TW+"/tw/deck-build/",{redirect:"error",signal:AbortSignal.timeout(12000),headers:{Accept:"text/html"}});
 if(!r.ok){await r.body?.cancel();throw Error("官方 HTTP "+r.status+"；停止，不重試");}
 const html=await r.text();if(html.length>6000000)throw Error("官方組牌回應異常");
 let names;try{names=officialStandardList(html);}catch(e){return {supported:false,reason:e instanceof Error?e.message:"完整清單格式異常"};}
 const first=await list("tw","standard",1);
 if(first.total!==names.size||!Number.isInteger(first.last)||first.last<1||first.last>1500||!first.ids.length||!first.ids.every(id=>names.has(id)))return {supported:false,reason:"官方組牌清單與卡牌搜尋總數或首頁不一致"};
 const v=await db("rpc/catalog_tw_compare_v2140",{p_ids:[...names.keys()]});
 if(v?.total!==names.size||!Array.isArray(v.missing)||!v.missing.every(idOK))throw Error("卡牌差集比對結果異常");
 if(!v.missing.length)await db("card_catalog_sync",{region:"tw",scope:"standard",next_page:first.last+1,last_page:first.last,last_sync_at:new Date().toISOString(),state:"complete",quick_checked_at:new Date().toISOString()},"resolution=merge-duplicates,return=minimal");
 return {supported:true,total:names.size,last:first.last,missing:v.missing};
}
function jpSamplePages(last:number){return [...new Set([1,Math.ceil(last/4),Math.ceil(last/2),Math.ceil(last*3/4),last])];}
function validQuickBaseline(v:any,last:number){
 return v&&v.last===last&&Number.isInteger(v.total)&&v.total>0&&Array.isArray(v.products)&&v.products.length<=1000&&v.products.every(x=>typeof x==="string"&&/^[A-Z]{1,4}[0-9]{1,3}[A-Z]?$/.test(x))&&v.samples&&jpSamplePages(last).every(p=>Array.isArray(v.samples[p])&&v.samples[p].length>0&&v.samples[p].length<=100&&v.samples[p].every(idOK));
}
function twSeries(html:string){
 const section=cap(html,/<section\b[^>]*class=["'][^"']*\bexpansionLinkColumn\b[^"']*["'][^>]*>([\s\S]*?)<\/section>/i);
 const found=new Map<string,string>();
 for(const m of section.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
  const link=m[1].replace(/&amp;/g,"&");
  const code=cap(link,/^(?:https:\/\/asia\.pokemon-card\.com)?\/tw\/card-search\/list\/\?expansionCodes=([A-Za-z0-9_-]{1,30})$/i);
  const name=clean(m[2]);if(code&&name&&name.length<=200)found.set(code.toUpperCase(),name);
 }
 if(found.size===1){const [code,name]=[...found][0];return {code,name};}
 if(found.size>1)return {code:"",name:null};
 const block=cap(html,/<span\b[^>]*class=["'][^"']*\bexpansionSymbol\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
 const file=cap(block,/\/card-img\/mark\/([A-Za-z0-9_-]+)\.(?:png|gif)/i);
 const code=cap(file,/^(?:twhk|tw)_exp_([A-Za-z0-9_-]+)$/i)||cap(file,/^([A-Za-z0-9-]+)_F$/i);
 return {code:code.toUpperCase(),name:null};
}
function parseCard(region:string,id:string,html:string,source:string){
 const name=clean(cap(html,/<title[^>]*>([\s\S]*?)\s*\|/i));
 let set="",number="",image="",artist="",hpText="",productName:string|null=null;
 if(region==="jp"){
  const block=cap(html,/<div[^>]*class=["']subtext[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  set=cap(block,/regulation_logo_1\/([A-Za-z0-9_-]+)\.(?:gif|png)/i);
  number=num(clean(block));image=cap(html,/<img[^>]+src=["'](\/assets\/images\/card_images\/[^"']+)["']/i);
  if(image)image=JP+image;
  artist=clean(cap(html,/<div[^>]*class=["']author["'][^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i));
  hpText=cap(html,/<span[^>]*class=["']hp-num["'][^>]*>\s*(\d+)/i)||cap(html,/<span[^>]*class=["']hp["'][^>]*>\s*(\d+)/i)||cap(html,/HP\s*<\/[^>]+>\s*<[^>]+>\s*(\d+)/i);
 }else{
  const series=twSeries(html);set=series.code;productName=series.name;
  number=num(clean(cap(html,/<span[^>]*class=["']collectorNumber["'][^>]*>([\s\S]*?)<\/span>/i)));
  image=cap(html,/<div[^>]*class=["']cardImage["'][^>]*>\s*<img[^>]*src=["']([^"']+)["']/i).replace(/^http:/,"https:");
  artist=clean(cap(html,/<div[^>]*class=["']illustrator["'][^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i));
  hpText=cap(html,/<span[^>]*class=["']hitPoint["'][^>]*>HP<\/span>\s*<span[^>]*class=["']number["'][^>]*>\s*(\d+)/i);
 }
 if(!name||name.length>200||!image||!(region==="jp"?image.startsWith(JP+"/assets/images/card_images/"):image.startsWith(TW+"/tw/card-img/")))throw Error("卡片 "+id+" 詳細頁格式異常");
 // No collector number or artist: save source metadata, but never infer a match.
 return {card_id:id,name,set_code:set.toUpperCase(),collector_number:number,illustrator:artist||null,hp:hpText?Number(hpText):null,image_url:image,source_url:source,updated_at:new Date().toISOString(),...(region==="tw"?{product_name:productName,series_checked:true}:{})};
}
async function count(table:string,filter=""){
 const r=await fetch(url+"/rest/v1/"+table+"?select=*"+filter,{method:"HEAD",headers:{apikey:key,Authorization:"Bearer "+key,Prefer:"count=exact",Range:"0-0"}});
 if(!r.ok)throw Error("Count HTTP "+r.status);
 const n=r.headers.get("content-range")?.split("/").pop();if(!n||!/^\d+$/.test(n))throw Error("Count unavailable");return Number(n);
}
const table=(region:string)=>region==="jp"?"jp_card_catalog":"tw_card_catalog";
function regionScope(p:any){
 const region=p.region,scope=p.scope;
 if(!["jp","tw"].includes(region)||typeof scope!=="string"||!(region==="jp"?scope==="standard":scope==="standard"||/^[A-Za-z0-9_-]{1,20}$/.test(scope)))throw Error("Invalid catalog scope");return {region,scope};
}
async function list(region:string,scope:string,page:number){
 if(region==="jp"){
  const v=JSON.parse(await official(JP+"/card-search/resultAPI.php?keyword=&regulation_sidebar_form=XY&sm_and_keyword=true&page="+page));
  if(v.result!==1||v.regulation!=="XY"||Number(v.thisPage)!==page||!Array.isArray(v.cardList))throw Error("日本列表格式異常");
  return {ids:[...new Set<string>(v.cardList.map((x:any)=>String(x.cardID)).filter(idOK))],last:Number(v.maxPage),total:Number(v.hitCnt)};
 }
 const u=TW+"/tw/card-search/list/?regulation=1&pageNo="+page+(scope==="standard"?"":"&expansionCodes="+encodeURIComponent(scope));
 const s=await official(u),actual=Number(cap(s,/class=["']resultPageNumber["'][^>]*>\s*第\s*(\d+)\s*頁/i)),last=Number(cap(s,/class=["']resultTotalPages["'][^>]*>[\s\S]*?共\s*(\d+)\s*頁/i));
 const ids=[...new Set([...s.matchAll(/<a[^>]*href=["'](?:https:\/\/asia\.pokemon-card\.com)?\/tw\/card-search\/detail\/(\d+)\/["']/gi)].map(x=>x[1]))];
 if(actual!==page||!last||!ids.length)throw Error("台灣列表無資料或格式異常");
 return {ids,last,total:Number(cap(s,/class=["'][^"']*\bresultNumber\b[^"']*["'][^>]*>\s*([\d,]+)/i).replace(/,/g,""))};
}

// Preserve gameplay text and energy glyphs without storing executable official HTML.
// The fingerprint deliberately errs on the side of leaving unrecognized cards unmatched.
function detailAttrs(tag){const out={};for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))out[m[1].toLowerCase()]=m[2]??m[3]??m[4];return out;}
function detailBlock(html,cls){
 const tags=/<\/?([a-z][\w-]*)\b[^>]*>/gi;let m;
 while((m=tags.exec(html))){if(m[0].startsWith("</"))continue;const a=detailAttrs(m[0]);if(!(a.class||"").split(/\s+/).includes(cls))continue;
 const tag=m[1].toLowerCase(),start=tags.lastIndex;let depth=1,n;while((n=tags.exec(html))){if(n[1].toLowerCase()!==tag)continue;if(n[0].startsWith("</"))depth--;else if(!n[0].endsWith("/>"))depth++;if(!depth)return html.slice(start,n.index);}return "";
 }return "";
}
const detailEnergy={none:"colorless",colorless:"colorless",grass:"grass",fire:"fire",water:"water",electric:"lightning",lightning:"lightning",psychic:"psychic",fighting:"fighting",dark:"darkness",darkness:"darkness",steel:"metal",metal:"metal",dragon:"dragon",fairy:"fairy",void:"void",plus:"plus"};
function detailDecode(s){return s.replace(/&#x([0-9a-f]+);|&#(\d+);/gi,(m,h,d)=>{const n=parseInt(h||d,h?16:10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):m;}).replace(/&(?:nbsp|amp|quot|apos|lt|gt);/g,x=>({"&nbsp;":" ","&amp;":"&","&quot;":'"',"&apos;":"'","&lt;":"<","&gt;":">"})[x]||x);}
function detailText(fragment){
 let unknown=false;const lines=fragment.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,"").replace(/<[^>]+>/g,tag=>{
  const attrs=detailAttrs(tag),classes=(attrs.class||"").split(/\s+/);
  const icon=classes.find(c=>/^icon-(none|colorless|grass|fire|water|electric|lightning|psychic|fighting|dark|darkness|steel|metal|dragon|fairy|void|plus)$/.test(c));
  if(icon)return " [energy:"+detailEnergy[icon.slice(5)]+"] ";
  if(/^<img\b/i.test(tag)){const src=attrs.src||attrs["data-src"]||"",m=src.match(/\/energy\/([a-z]+)\.(?:png|gif|svg)(?:\?|$)/i);if(m&&detailEnergy[m[1].toLowerCase()])return " [energy:"+detailEnergy[m[1].toLowerCase()]+"] ";
   // Official legacy evolution glyphs used inline in Rare Candy and other effects.
   const stageIcon=src.match(/^(?:https:\/\/www\.pokemon-card\.com)?\/shared\/images\/card\/icon_(tane|1shinka|2shinka)\.gif(?:\?[^#]*)?$/i);
   if(stageIcon){const stageName=({tane:"たね","1shinka":"1進化","2shinka":"2進化"})[stageIcon[1].toLowerCase()];if(!attrs.alt||detailDecode(attrs.alt).trim()===stageName)return " ["+stageName+"] ";}
   // A non-energy image inside gameplay might encode a rule; do not fingerprint it.
   unknown=true;return attrs.alt?" ["+attrs.alt+"] ":" [圖示待確認] ";}
  if(classes.includes("icon")||classes.some(c=>/^icon-/.test(c))&&classes.some(c=>/energy|type/.test(c))){unknown=true;return " [圖示待確認] ";}
  if(/^<\/?(?:h[1-6]|p|li|dt|dd|tr|td|th|div|section)\b|^<br\b/i.test(tag))return "\n";
  return " ";
 }).split(/\n+/).map(x=>detailDecode(x).replace(/\s+/g," ").trim()).filter(Boolean);
 return {lines,unknown};
}

// Taiwan expansionSymbol is print metadata, not a gameplay icon.
// Only cut at the official mark image when the remaining content is print-only.
function twEffectPrintBoundary(fragment){
 const tags=[...fragment.matchAll(/<img\b[^>]*>/gi)];
 for(const m of tags){
  const a=detailAttrs(m[0]),src=a.src||a["data-src"]||"";
  // Match the official print-mark directory and validate the decoded filename,
  // not a fixed list of artwork filenames (legacy @4x, Japanese names, spaces).
  const path=src.match(/^(?:https:\/\/asia\.pokemon-card\.com)?(?:\/tw)?\/card-img\/mark\/([^/?#]+)(?:\?[^#]*)?$/i);
  if(!path)continue;
  let filename="";try{filename=decodeURIComponent(path[1]).normalize("NFC");}catch{continue;}
  if(!/^[\p{L}\p{M}\p{N}_ .@-]+\.(?:png|gif|svg)$/iu.test(filename)||filename.includes(".."))continue;
  const tail=detailText(fragment.slice(m.index+m[0].length)),parts=tail.lines.join(" ").replace(/\s+/g," ").trim();
  // Require a collector number or official basic-energy abbreviation. Extra effect text,
  // unknown icons, or another rule after the marker must not be silently discarded.
  const meta=parts.match(/^(?:([A-Z])\s+)?(?:\d{1,4}\s*\/\s*(?:\d{1,4}|[A-Z0-9]{1,8}-P)(?:\s*[,，]\s*\d{1,4}\s*\/\s*(?:\d{1,4}|[A-Z0-9]{1,8}-P))*|[A-Z0-9]{1,8}-P|GRA|FIR|WAT|LIG|PSY|FIG|DAR|MET|FAI)(?:\s+(C|U|R|RR|RRR|AR|SAR|SR|UR|HR|MA|MUR|S|SSR|PR|PROMO))?(?:\s*此卡牌的Q&A)?$/);
  if(!tail.unknown&&meta)return {fragment:fragment.slice(0,m.index),regulation:meta[1]||"",rarity:meta[2]||""};
 }
 return null;
}
function twBasicEnergyType(name){
 const m=String(name).match(/^(?:基本|基礎)\s*[【〖［〔（(]?\s*([草火炎水雷超鬥惡鋼妖])\s*[】〗］〕）)]?\s*能量$/);
 return m?({草:"grass",火:"fire",炎:"fire",水:"water",雷:"lightning",超:"psychic",鬥:"fighting",惡:"darkness",鋼:"metal",妖:"fairy"})[m[1]]:"";
}

function detailsExtract(region,html,name,hp){
 const cleanHtml=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,"");
 const heading=[...cleanHtml.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)];
 const txt=m=>detailDecode(m[2].replace(/<[^>]*>/g,"")).replace(/\s+/g,"").trim();
 const names=region==="jp"?/^(ワザ|特性|グッズ|サポート|スタジアム|ポケモンのどうぐ|特殊エネルギー|基本エネルギー|トレーナー|特別なルール)$/:/^(招式|特性|物品卡|支援者卡|競技場卡|寶可夢道具|寶可夢道具卡|特殊能量|特殊能量卡|基本能量|基本能量卡|訓練家卡|特殊規則)$/;
 const heads=heading.filter(m=>names.test(txt(m))),first=heads[0];
 const h1=heading.find(m=>m[1]==="1"),stage=detailDecode((region==="jp"?detailBlock(cleanHtml,"TopInfo"):h1?.[2]||"").replace(/<[^>]*>/g," ")).match(/(?:[12]\s*(?:階\s*)?進化|たね|基本寶可夢|基礎寶可夢|基礎)/)?.[0]||"";
 let fragment="",bounded=false;
 if(region==="jp"){
  fragment=detailBlock(cleanHtml,"RightBox");
  if(fragment){const end=[...fragment.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].find(m=>/^(進化|収録商品|関連商品|商品情報)$/.test(txt(m)));if(end)fragment=fragment.slice(0,end.index);bounded=true;}
 }else if(first){
  const start=first.index,post=cleanHtml.slice(start),table=post.match(/<table\b[^>]*>[\s\S]*?<\/table>/i);
  const end=heading.find(m=>m.index>start&&/^(進化|No\.\d+|繪師|收錄商品|此卡牌的Q&A|卡牌Q&A)$/.test(txt(m)));
  if(hp!=null&&table&&/弱點/.test(table[0])&&/撤退/.test(table[0])){
   // The official Pokemon table terminates gameplay, before print metadata and evolution links.
   const before=cleanHtml.slice(h1?h1.index+h1[0].length:0,start),hm=[...before.matchAll(/<(?:span|div)\b[^>]*class=["'][^"']*\bhitPoint\b[^"']*["'][^>]*>/gi)].pop();
   const prefix=hm?before.slice(hm.index):before.slice(Math.max(0,before.lastIndexOf("HP")-20));
   fragment=prefix+post.slice(0,table.index+table[0].length);bounded=true;
  }else if(end){fragment=cleanHtml.slice(start,end.index);bounded=hp==null;}
 }
 if(!fragment&&first){const end=heading.find(m=>m.index>first.index&&/^(進化|No\.\d+|繪師|イラストレーター|收錄商品|収録商品)$/.test(txt(m)));fragment=cleanHtml.slice(first.index,end?.index??Math.min(cleanHtml.length,first.index+18000));}
 const print=region==="tw"&&hp==null&&first?twEffectPrintBoundary(fragment):null;
 if(print){fragment=print.fragment;bounded=true;}
 const parsed=detailText(fragment),lines=parsed.lines.slice(0,140),joined=lines.join("\n");
 const mark=region==="jp"?[...cleanHtml.matchAll(/<img\b[^>]*>/gi)].map(m=>detailAttrs(m[0])).find(a=>(a.class||"").split(/\s+/).includes("img-regulation"))?.alt||"":(()=>{const match=cleanHtml.match(/<([a-z][\w-]*)\b[^>]*class=["'][^"']*\b(?:regulationMark|regulationSymbol|regulationCode)\b[^"']*["'][^>]*>([\s\S]*?)<\/\1>/i);return match?detailDecode(match[2].replace(/<[^>]*>/g,"")).trim():"";})();
 const rarity=(()=>{const m=cleanHtml.match(/<([a-z][\w-]*)\b[^>]*class=["'][^"']*\b(?:rarity|raritySymbol|rarityMark)\b[^"']*["'][^>]*>([\s\S]*?)<\/\1>/i);if(m){const x=detailDecode(m[2].replace(/<[^>]*>/g,"")).trim();if(/^[A-Z]{1,4}$/.test(x))return x;}const img=[...cleanHtml.matchAll(/<img\b[^>]*>/gi)].map(m=>detailAttrs(m[0])).find(a=>/rarity/i.test(a.src||"")&&/^[A-Z]{1,4}$/.test(a.alt||""));return img?.alt||"";})();
 // Some official Item cards (fossils) have HP and an Ability. Their first
 // gameplay heading, not the presence of HP, identifies their card category.
 const jpFirst=region==="jp"?[...fragment.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].find(m=>names.test(txt(m))):null;
 const jpTrainerKind=jpFirst&&/^(グッズ|サポート|スタジアム|ポケモンのどうぐ|特殊エネルギー|基本エネルギー|トレーナー)$/.test(txt(jpFirst))?txt(jpFirst):"";
 const isPokemon=hp!=null&&!jpTrainerKind,kind=jpTrainerKind||(isPokemon?"pokemon":first?txt(first):"");
 const table=[...fragment.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)].find(m=>/弱点|弱點/.test(m[0])&&/抵抗力/.test(m[0])&&/にげる|撤退/.test(m[0]));
 const cells=table?[...table[0].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>detailText(m[1]).lines.join(" ")):[];
 const energyCount=(joined.match(/\[energy:/g)||[]).length;
 const basic=/^(基本.+エネルギー|基本[【】\s]*[草火水雷超鬥惡鋼妖][【】\s]*能量)$/.test(name);
 // Require a full gameplay boundary and the essential Pokemon stat table, with recognizable glyphs.
 // TW images embedded in decorative headings can make a card displayable but not safe for equivalence.
 const twBasic=region==="tw"&&hp==null&&/^(基本能量|基本能量卡)$/.test(kind)?twBasicEnergyType(name):"";
 if(twBasic)return {schema:1,kind:"基本能量卡",stage:"",regulation:/^[A-Z]$/.test(mark)?mark:print?.regulation||"",rarity:rarity||print?.rarity||"",lines:["基本能量卡","[energy:"+twBasic+"]"],weakness:null,resistance:null,retreat:null,complete:true};
 const twNonPokemon=region==="tw"&&hp==null;
 const twEffectKind=/^(物品卡|支援者卡|競技場卡|寶可夢道具|寶可夢道具卡|特殊能量|特殊能量卡)$/.test(kind);
 const twEffectText=lines.slice(1).some(x=>/[\p{Script=Han}]/u.test(x)&&!/^\[[^\]]+\]$/.test(x));
 const complete=!!(bounded&&!parsed.unknown&&lines.length<140&&joined.length<=16000&&(
  isPokemon?stage&&cells.length===3&&/HP|タイプ|屬性/.test(joined)&&/ワザ|招式|特性/.test(joined)&&energyCount>=2&&cells.slice(0,2).every(x=>x==="--"||x==="—"||/\[energy:/.test(x))&&(cells[2]===""||cells[2]==="--"||/\[energy:/.test(cells[2])):twNonPokemon?!!print&&twEffectKind&&twEffectText:basic||first&&joined.length>=20&&/グッズ|サポート|スタジアム|どうぐ|エネルギー|物品卡|支援者卡|競技場卡|道具|能量/.test(kind)));
 return {schema:1,kind,stage,regulation:/^[A-Z]$/.test(mark)?mark:print?.regulation||"",rarity:rarity||print?.rarity||"",lines,weakness:cells[0]??null,resistance:cells[1]??null,retreat:cells[2]??null,complete};
}
async function detailPayload(region,id,html,name,hp){
 const gameplay=detailsExtract(region,html,name,hp);
 // Never hash an incomplete extraction or unknown symbol. Include name, HP and stage;
 // do not normalize away damage numbers, energy order, punctuation, or rules.
 const canonical=JSON.stringify([1,name,hp,gameplay.kind,gameplay.stage.replace(/\s/g,""),gameplay.lines.join("").replace(/\s/g,""),gameplay.weakness,gameplay.resistance,gameplay.retreat]);
 const effect_key=gameplay.complete?Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(canonical)))).map(x=>x.toString(16).padStart(2,"0")).join(""):null;
 return {gameplay,effect_key,detail_checked_at:new Date().toISOString()};
}
async function patchCatalog(region,query,body){
 const res=await fetch(url+"/rest/v1/"+table(region)+"?"+query,{method:"PATCH",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 if(!res.ok){await res.body?.cancel();throw Error("Database HTTP "+res.status);}
}

Deno.serve(async(req)=>{
 const origin=req.headers.get("origin");if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST"||(origin&&origin!==ORIGIN))return reply({error:"Forbidden"},403);
 try{
  const role=await authenticate(req);if(!role)return reply({error:"需要管理者登入"},401);
  const raw=await req.text();if(raw.length>50000)return reply({error:"Payload too large"},413);const p=JSON.parse(raw);
  if(p.action==="lookup"){
   if(!Array.isArray(p.ids)||p.ids.length>500||p.ids.some((x:any)=>!idOK(x)))return reply({error:"Invalid ids"},400);
   const ids=[...new Set<string>(p.ids)];const exact=ids.length?await db("card_name_mapping_cache_v501?jp_card_id=in.("+ids.join(",")+")&select=jp_card_id,jp_name,zh_name,tw_image_url"):[];const names=p.names??[];
   if(!Array.isArray(names)||names.length>200||names.some((x:any)=>typeof x!=="string"||!x||x.length>200))return reply({error:"Invalid names"},400);
   const filter=encodeURIComponent("in.("+names.map((x:string)=>'"'+x.replaceAll("\\","\\\\").replaceAll('"','\\"')+'"').join(",")+")");
   const officialNames=names.length?await db("card_name_by_name_cache_v501?jp_name="+filter+"&select=jp_name,zh_name"):[];
   const manual=names.length?await db("card_name_overrides?jp_name="+filter+"&select=jp_name,zh_name"):[];
   return reply({exact,officialNames,manual});
  }
  if(role!=="admin")return reply({error:"卡牌庫管理僅限管理者"},403);
  if(p.action==="manual"){
   const jp=typeof p.jp_name==="string"?p.jp_name.trim():"",zh=typeof p.zh_name==="string"?p.zh_name.trim():"";
   if(!jp||jp.length>200||zh.length>200)return reply({error:"Invalid name"},400);
   if(!zh){
    const q=new URLSearchParams({jp_name:"eq."+jp});
    const res=await fetch(url+"/rest/v1/card_name_overrides?"+q,{method:"DELETE",headers:{apikey:key,Authorization:"Bearer "+key},signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error("Delete HTTP "+res.status);
   }else await db("card_name_overrides",{jp_name:jp,zh_name:zh,updated_at:new Date().toISOString()},"resolution=merge-duplicates,return=minimal");
   return reply({saved:true});
  }
  if(p.action==="detail_status"){const [jp,tw]=await Promise.all(["jp","tw"].map(async region=>({region,total:await count(table(region)),ready:await count(table(region),"&effect_key=not.is.null"),pending:await count(table(region),"&detail_checked_at=is.null"),partial:await count(table(region),"&detail_checked_at=not.is.null&effect_key=is.null")})));return reply({jp,tw});}
  if(p.action==="detail_list"){const {region}=regionScope(p),after=p.after??"",retry=p.retry===true;if(after!==""&&!idOK(after))return reply({error:"Invalid cursor"},400);return reply({rows:await db(table(region)+"?select=card_id,name&"+(retry?"effect_key=is.null":"detail_checked_at=is.null")+(after?"&card_id=gt."+after:"")+"&order=card_id.asc&limit=30")});}
  if(p.action==="detail_card"){const {region}=regionScope(p),id=p.id;if(!idOK(id))return reply({error:"Invalid id"},400);const rows=await db(table(region)+"?card_id=eq."+id+"&select=card_id,name,hp,effect_key");if(rows.length!==1)return reply({error:"Unknown card"},404);if(rows[0].effect_key)return reply({cached:true,complete:true});const source=region==="jp"?JP+"/card-search/details.php/card/"+id:TW+"/tw/card-search/detail/"+id+"/";const html=await official(source),card=parseCard(region,id,html,source);if(card.name!==rows[0].name)throw Error("官方卡名與原資料不同，未覆蓋");const details=await detailPayload(region,id,html,card.name,card.hp);await patchCatalog(region,"card_id=eq."+id,{...details,...(rows[0].hp==null&&card.hp!=null?{hp:card.hp}:{})});return reply({complete:details.gameplay.complete,name:card.name});}
  if(p.action==="status")return reply({jp:await count("jp_card_catalog"),tw:await count("tw_card_catalog"),matched:await count("card_name_mapping_cache_v501"),nameMatched:await count("card_name_by_name_cache_v501"),repairPending:await count("card_catalog_repair_pending"),sync:await db("card_catalog_sync?select=*&order=last_sync_at.desc.nullslast&limit=100")});
  if(p.action==="repair_list"){
   return reply({pending:await db("card_catalog_repair_pending?select=card_id,name,set_code&order=card_id.asc&limit=40")});
  }
  if(p.action==="repair"){
   const id=p.id;if(!idOK(id))return reply({error:"Invalid card id"},400);
   const rows=await db("tw_card_catalog?card_id=eq."+id+"&select=card_id,name,set_code,collector_number,illustrator,hp,product_name,series_checked");
   if(rows.length!==1)return reply({error:"Unknown card id"},404);
   const old=rows[0];
   if(old.series_checked)return reply({cached:true,id,name:old.name,set_code:old.set_code});
   if(!(await db("card_catalog_repair_pending?card_id=eq."+id+"&select=card_id")).length)return reply({cached:true,id,name:old.name,set_code:old.set_code});
   const source=TW+"/tw/card-search/detail/"+id+"/";
   const card=parseCard("tw",id,await official(source),source);
   if(card.name!==old.name)throw Error("官方卡名與既有資料不同，保留原資料，請人工確認");
   const next={series_checked:true,updated_at:new Date().toISOString(),...(card.set_code?{set_code:card.set_code}:{}),...(card.product_name?{product_name:card.product_name}:{}),...(!old.collector_number&&card.collector_number?{collector_number:card.collector_number}:{}),...(!old.illustrator&&card.illustrator?{illustrator:card.illustrator}:{}),...(old.hp==null&&card.hp!=null?{hp:card.hp}:{})};
   const res=await fetch(url+"/rest/v1/tw_card_catalog?card_id=eq."+id+"&series_checked=eq.false",{method:"PATCH",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify(next),signal:AbortSignal.timeout(15000)});
   if(!res.ok){await res.body?.cancel();throw Error("Database HTTP "+res.status);}
   const saved=await res.json();if(!Array.isArray(saved))throw Error("修復回傳格式錯誤");
   return reply({cached:!saved.length,id,name:old.name,set_code:card.set_code||old.set_code,verified:!!card.set_code,changed:!!saved.length&&!!card.set_code&&card.set_code!==old.set_code});
  }
  if(p.action==="quick_tw")return reply(await quickTaiwan());
  if(p.action==="quick_jp_products"){
   const html=await official(JP+"/products/index.html?productType=expansion");
   return reply({products:[...new Set([...html.matchAll(/\/ex\/([a-z]{1,4}\d{1,3}[a-z]?)\/(?=["'#?\s<]|$)/gi)].map(m=>m[1].toUpperCase()))].sort()});
  }
  if(p.action==="list"){
   const {region,scope}=regionScope(p),page=p.page;
   if(!Number.isInteger(page)||page<1||page>1500)return reply({error:"Invalid page"},400);
   const result=await list(region,scope,page);if(!Number.isInteger(result.last)||result.last<page||result.ids.length<1||result.ids.length>100)throw Error("官方分頁格式異常");
   const present=await db(table(region)+"?card_id=in.("+result.ids.join(",")+")&select=card_id");
   const known=new Set(present.map((x:any)=>x.card_id));
   if(scope==="standard"&&present.length)await patchCatalog(region,"card_id=in.("+present.map((x:any)=>x.card_id).join(",")+")",{standard_seen_at:new Date().toISOString()});
   return reply({...result,missing:result.ids.filter(id=>!known.has(id))});
  }
  if(p.action==="editor_source"){
   const id=p.id,region=p.market==="TW"?"tw":"jp";if(!idOK(id)||p.market!==undefined&&!["JP","TW"].includes(p.market))return reply({error:"Invalid card id or market"},400);
   const tbl=table(region),existing=await db(tbl+"?card_id=eq."+id+"&select=card_id");
   if(existing.length)return reply({cached:true});
   const source=region==="jp"?JP+"/card-search/details.php/card/"+id:TW+"/tw/card-search/detail/"+id+"/",html=await official(source),card=parseCard(region,id,html,source),details=await detailPayload(region,id,html,card.name,card.hp);
   if(!details.effect_key&&p.allow_partial!==true)throw Error("卡牌 "+id+" 效果尚未完整辨識");
   await db(tbl,{...card,...details},"resolution=ignore-duplicates,return=minimal");
   return reply({cached:false,name:card.name,complete:!!details.effect_key});
  }
  if(p.action==="card"){
   const {region,scope}=regionScope(p),id=p.id;
   if(!idOK(id))return reply({error:"Invalid card id"},400);
   const tbl=table(region),existing=await db(tbl+"?card_id=eq."+id+"&select=card_id,collector_number");
   if(existing.length)return reply({cached:true,number:existing[0].collector_number});
   const source=region==="jp"?JP+"/card-search/details.php/card/"+id:TW+"/tw/card-search/detail/"+id+"/";
   const html=await official(source),card=parseCard(region,id,html,source);const details=await detailPayload(region,id,html,card.name,card.hp);
   await db(tbl,{...card,...details,...(scope==="standard"?{standard_seen_at:new Date().toISOString()}: {})},"resolution=ignore-duplicates,return=minimal");
   return reply({cached:false,number:card.collector_number,name:card.name});
  }
  if(p.action==="finish"){
   const {region,scope}=regionScope(p),page=p.page,last=p.last,ids=p.ids;
   if(!Number.isInteger(page)||!Number.isInteger(last)||page<1||last<page||!Array.isArray(ids)||!ids.length||ids.length>100||ids.some((x:any)=>!idOK(x)))return reply({error:"Invalid checkpoint"},400);
   const rows=await db(table(region)+"?card_id=in.("+[...new Set(ids)].join(",")+")&select=card_id");
   if(rows.length!==new Set(ids).size)throw Error("本頁有未完成卡片，不推進進度");
   await db("card_catalog_sync",{region,scope,next_page:page+1,last_page:last,last_sync_at:new Date().toISOString(),state:page===last?"complete":"pending",...(page===last?{quick_baseline:region==="jp"&&scope==="standard"&&validQuickBaseline(p.baseline,last)?p.baseline:null}: {})},"resolution=merge-duplicates,return=minimal");return reply({next_page:page+1,complete:page===last});
  }
  return reply({error:"Unknown action"},400);
 }catch(e){return reply({error:e instanceof Error?e.message:"Unknown error"},500);}
});
