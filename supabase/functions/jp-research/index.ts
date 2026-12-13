// v1.1.0 read-only research plus admin environment configuration; does not touch legacy writers.
const ORIGIN="https://guoer11.github.io",BASE=Deno.env.get("SUPABASE_URL")!,KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"content-type,authorization,apikey","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:cors});
const idOK=(x:unknown)=>typeof x==="string"&&/^\d{1,10}$/.test(x);
const envOK=(x:unknown)=>typeof x==="string"&&(x===""||x==="unassigned"||/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x));
const str=(x:unknown,max:number)=>typeof x==="string"&&x.length<=max?x:null;
async function db(path:string,body?:unknown,prefer?:string){
 const r=await fetch(BASE+"/rest/v1/"+path,{method:body===undefined?"GET":"POST",headers:{apikey:KEY,Authorization:"Bearer "+KEY,"Content-Type":"application/json",...(prefer?{Prefer:prefer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(25000)});
 if(!r.ok){const detail=await r.json().catch(()=>null);if(detail?.code==="57014")throw Error("資料庫查詢逾時，請稍後重新分析或縮小統計範圍。");throw Error("資料庫 HTTP "+r.status);}
 const s=await r.text();return s?JSON.parse(s):null;
}
async function admin(req:Request){
 const auth=req.headers.get("authorization");if(!auth?.startsWith("Bearer "))return false;
 const r=await fetch(BASE+"/auth/v1/user",{headers:{apikey:KEY,Authorization:auth},signal:AbortSignal.timeout(10000)});
 if(!r.ok)return false;const u=await r.json();const role=await db("rpc/analysis_role_v500",{p_user:u.id});return {role,id:u.id};
}

// Official product discovery is intentionally conservative: never invent a date or use card collection time.
function envClean(text){return String(text).replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/\s+/g," ").trim();}
function envPackLabel(market,text){
 const re=market==="JP"?/((?:強化)?拡張パック|ハイクラスパック)\s*「\s*([^」]+?)\s*」/:/((?:強化|高級)?擴充包)\s*「\s*([^」]+?)\s*」/;
 const m=envClean(text).match(re);return m?m[1]+"「"+m[2].trim()+"」":"";
}
function envProductUrl(market,code){return market==="JP"?"https://www.pokemon-card.com/ex/"+code.toLowerCase()+"/":"https://asia.pokemon-card.com/tw/archive/special/card/"+code.toLowerCase()+"/";}
function envIso(y,m,d){const v=y+"-"+String(Number(m)).padStart(2,"0")+"-"+String(Number(d)).padStart(2,"0"),t=Date.parse(v+"T00:00:00Z");return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v?v:"";}
function envParseProduct(market,code,html,expected=""){
 const title=envClean(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"");
 const label=envPackLabel(market,title);
 if(!label||label.length>200||expected&&envPackLabel(market,expected)!==label)return null;
 const dateFields=new Set(),heroDates=new Set(),plain=envClean(html.replace(/<script\b[\s\S]*?<\/script>/gi," ").replace(/<style\b[\s\S]*?<\/style>/gi," "));
 for(const m of plain.matchAll(/(?:発売日|販売日|發售日)\s*[:：]?\s*(20\d{2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/g)){const d=envIso(m[1],m[2],m[3]);if(d)dateFields.add(d);}
 const name=label.slice(label.indexOf("「")+1,-1);
 for(const m of html.matchAll(/\balt\s*=\s*["']([^"']+)["']/gi)){const alt=envClean(m[1]);if(!alt.includes(name))continue;for(const x of alt.matchAll(/(20\d{2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?\s*(?:[（(][^）)]{1,4}[）)])?\s*(?:発売|發售)/g)){const d=envIso(x[1],x[2],x[3]);if(d)heroDates.add(d);}}
 // A full date in the product's own banner can corroborate pages that omit year in the spec table.
 const dates=new Set([...dateFields,...heroDates]);if(dates.size!==1&&market!=="TW")return null;
 return {code,label,release_date:dates.size===1?[...dates][0]:null,source_url:envProductUrl(market,code)};
}
function envListCodes(market,html){
 const path=market==="JP"?/\/ex\/([a-z]{1,4}\d{1,3}[a-z]?)\/(?=["'#?\s<]|$)/gi:/\/tw\/archive\/special\/card\/([a-z]{1,4}\d{1,3}[a-z]?)\/(?=["'#?\s<]|$)/gi;
 return [...new Set([...html.matchAll(path)].map(m=>m[1].toUpperCase()))];
}
function envCandidateCodes(market,listed,series,products,environments){
 const known=new Set(products.filter(p=>p.release_date).map(p=>String(p.series_code||"").toUpperCase()));
 const recent=environments.filter(e=>e.market_code===market).sort((a,b)=>b.effective_from.localeCompare(a.effective_from))[0];
 const current=String(recent?.series_code||"").match(/^([A-Z]+)(\d+)/);
 const historical=new Set(["DP","SM","SV","S","XY","CP","EP","SP","SC","AC","AS","WCS","MP"]);
 // Legacy 2014 XY starter decks, not new expansion environments. Keep card records intact.
 const legacyStarter=market==="JP"?new Set(["X30","Y30"]):new Set();
 const codeOK=code=>/^[A-Z]{1,4}[0-9]{1,3}[A-Z]?$/.test(code)&&!known.has(code)&&!legacyStarter.has(code);
 const eligible=code=>{if(!codeOK(code))return false;const m=code.match(/^([A-Z]+)(\d+)/);if(!m)return false;if(current&&m[1]===current[1])return Number(m[2])>=Number(current[2]);return !historical.has(m[1]);};
 const catalog=series.filter(x=>eligible(x.set_code)&&(market==="JP"||!x.product_name||!!envPackLabel(market,x.product_name))).sort((a,b)=>Number(b.n)-Number(a.n)).map(x=>x.set_code);
 return [...new Set([...listed.filter(eligible),...catalog])];
}
async function envOfficialHtml(url:string){
 const res=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(6500),headers:{Accept:"text/html"}});
 if(!res.ok){await res.body?.cancel();throw Error("官方 HTTP "+res.status);}
 const html=await res.text();if(html.length>4000000)throw Error("官方頁面過大");return html;
}
async function syncOfficialEnvironment(market:string){
 const [series,products,environments]=await Promise.all([db("research_series?select=set_code,product_name,n&market=eq."+market+"&limit=1000"),db("catalog_product?select=series_code,release_date&source_system=eq.official&market_code=eq."+market+"&limit=1000"),db("research_environment?select=market_code,series_code,effective_from&market_code=eq."+market+"&limit=1000")]);
 const warnings:string[]=[];let listed:string[]=[];
 try{const html=await envOfficialHtml(market==="JP"?"https://www.pokemon-card.com/products/index.html?productType=expansion":"https://asia.pokemon-card.com/tw/products/");listed=envListCodes(market,html);if(!listed.length)warnings.push("商品頁未取得可辨識的系列連結，改用已收錄卡牌系列檢查。");}catch(e){warnings.push("商品清單讀取失敗："+(e instanceof Error?e.message:"未知錯誤")+"；改用已收錄卡牌系列檢查。");}
 // The Japanese official series is also a discovery hint for Taiwan's matching official product page, even before TW card imports.
 if(market==="TW"){const jp=await db("catalog_product?select=series_code&source_system=eq.official&market_code=eq.JP&release_date=not.is.null&order=release_date.desc&limit=16");listed.push(...jp.map(x=>x.series_code));}
 const candidates=envCandidateCodes(market,listed,series,products,environments);
 if(candidates.length>8)warnings.push("尚有 "+(candidates.length-8)+" 個系列未檢查，請由環境管理再同步。");
 const rows:any[]=[];let next=0;const queue=candidates.slice(0,8);
 async function worker(){while(next<queue.length){const code=queue[next++];try{const expected=market==="TW"?series.find(x=>x.set_code===code)?.product_name||"":"",html=await envOfficialHtml(envProductUrl(market,code)),row=envParseProduct(market,code,html,expected);if(row){rows.push(row);if(!row.release_date)warnings.push(code+"：已取得官方中文名稱，發售日期待確認，暫不建立環境。");}else warnings.push(code+"：未能確認擴充包名稱或唯一完整發售日，未自動建立。");}catch(e){warnings.push(code+"："+(e instanceof Error?e.message:"讀取失敗")+"，未自動建立。");}}}
 await Promise.all(Array.from({length:Math.min(4,queue.length)},()=>worker()));
 const saved=await db("rpc/research_sync_environments_v1110",{p_market:market,p_products:rows});
 const added=new Set((saved.environments_added||[]).flatMap(x=>String(x.series_code||"").split("+")));
 for(const row of rows)if(row.release_date&&!added.has(row.code))warnings.push(row.code+"：已存在、較舊或與既有環境日期衝突，保留原設定。");
 return {...saved,checked:queue.length,warnings};
}


const TW_DECK="https://asia.pokemon-card.com/tw/deck-build/";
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
function officialCookie(r:Response,previous=""){const cookies=new Map<string,string>();for(const part of previous.split("; ")){const i=part.indexOf("=");if(i>0)cookies.set(part.slice(0,i),part.slice(i+1));}const list=typeof r.headers.getSetCookie==="function"?r.headers.getSetCookie():[r.headers.get("set-cookie")||""];for(const raw of list){const m=raw.match(/^([A-Za-z0-9_-]+)=([^;\r\n]*)/);if(m){if(m[2])cookies.set(m[1],m[2]);else cookies.delete(m[1]);}}return [...cookies].map(([k,v])=>k+"="+v).join("; ");}
async function officialPage(path="",cookie=""){
 const response=await fetch(TW_DECK+path,{redirect:"manual",headers:{Accept:"text/html",...(cookie?{Cookie:cookie}:{})},signal:AbortSignal.timeout(12000)});
 if(response.status!==200){await response.body?.cancel();throw Error("台灣官網 HTTP "+response.status+"，請稍後再試");}
 const html=await response.text();if(html.length>6000000)throw Error("官方組牌回應異常");return {html,cookie:officialCookie(response,cookie)};
}
async function standardSession(){
 const page=await officialPage();const names=officialStandardList(page.html),checked_at=new Date().toISOString();
 // Atomic replacement of a complete list from the official deck builder itself, not card-search timestamps.
 await db("tw_standard_snapshot",{singleton:true,scan_id:crypto.randomUUID(),ids:[...names.keys()],checked_at,page_count:1},"resolution=merge-duplicates,return=minimal");
 return {...page,names,checked_at};
}
async function officialPost(path:string,body:URLSearchParams,cookie:string,ajax:boolean){
 const r=await fetch(TW_DECK+path,{method:"POST",redirect:"manual",headers:{"Content-Type":"application/x-www-form-urlencoded; charset=UTF-8",Origin:"https://asia.pokemon-card.com",Referer:TW_DECK,...(cookie?{Cookie:cookie}:{}),...(ajax?{"X-Requested-With":"XMLHttpRequest",Accept:"application/json"}:{Accept:"text/html"})},body:body.toString(),signal:AbortSignal.timeout(12000)});
 const data=await r.text();if(data.length>6000000)throw Error("官方回應異常");
 return {status:r.status,data,location:r.headers.get("location")||"",cookie:officialCookie(r,cookie)};
}
function officialCheckPayload(deck:any[]){const p=new URLSearchParams();deck.forEach((c,i)=>{for(const key of ["cardId","cardName","count"])p.set("deckData["+i+"]["+key+"]",String(c[key]));});return p;}
function officialCheckResult(r:any,standard:boolean){
 if(r.status!==200)throw Error("官網賽制檢查 HTTP "+r.status);
 let success;try{success=JSON.parse(r.data).success;}catch{throw Error("官網賽制檢查回應異常");}
 if(!success||!Array.isArray(success.errors))throw Error("官網賽制檢查格式異常");
 const errors=success.errors.filter(x=>typeof x==="string").slice(0,10).map(x=>x.slice(0,250));
 if(success.errors.length)throw Error("官網檢查未通過："+(errors.join("；")||"請檢查牌組"));
 if(standard&&success.regulationCheck?.["標準"]!==true)throw Error("官網標準賽制檢查未通過"+(Array.isArray(success.regulationMsg)?"："+success.regulationMsg.filter(x=>typeof x==="string").slice(0,6).join("；"):""));
}
function officialCode(location:string,html:string){
 const a=location.match(/^(?:https:\/\/asia\.pokemon-card\.com)?\/tw\/deck-build\/code\/\?deckCode=([A-Za-z0-9]{6}(?:-[A-Za-z0-9]{6}){2})$/)?.[1];
 const b=html.match(/\/tw\/deck-build\/recipe\/([A-Za-z0-9]{6}(?:-[A-Za-z0-9]{6}){2})\//)?.[1];
 if(a&&b&&a!==b)throw Error("官方回傳代碼不一致");return a||b||"";
}
function officialDeckCounts(html:string){
 const value=html.match(/<input\b[^>]*\bid=["']formDeckList["'][^>]*\bvalue="([^"]*)"/i)?.[1];
 if(!value)throw Error("未能從官網重新確認牌組");
 const rows=JSON.parse(officialUnescape(value));if(!Array.isArray(rows))throw Error("官方牌組格式異常");
 const out=new Map<string,number>();for(const c of rows){const id=String(c.cardId),n=Number(c.count);if(!idOK(id)||!Number.isInteger(n)||n<1||n>60)throw Error("官網牌組卡牌異常");out.set(id,(out.get(id)||0)+n);}return out;
}
function sameOfficialDeck(expected:Map<string,number>,actual:Map<string,number>){return expected.size===actual.size&&[...expected].every(([id,n])=>actual.get(id)===n);}


const importCategories={pke:"pke",gds:"gds",tool:"tool",tech:"tool",sup:"sup",sta:"sta",ene:"ene",ajs:"unknown"};
function importCategory(kind){return ({pokemon:"pke","グッズ":"gds","物品卡":"gds","サポート":"sup","支援者卡":"sup","スタジアム":"sta","競技場卡":"sta","ポケモンのどうぐ":"tool","寶可夢道具":"tool","寶可夢道具卡":"tool","基本エネルギー":"ene","特殊エネルギー":"ene","基本能量":"ene","基本能量卡":"ene","特殊能量":"ene","特殊能量卡":"ene"})[kind]||"unknown";}
function importedJpCounts(html){
 const form=html.match(/<form\b[^>]*\bid=["']inputArea["'][^>]*>([\s\S]*?)<\/form>/i)?.[1];
 if(!form)throw Error("日本官網未提供有效牌表，請確認代碼");
 const out=new Map(),seen=new Set();
 for(const m of form.matchAll(/<input\b[^>]*>/gi)){
  const field=m[0].match(/\bname=["']deck_([a-z]+)["']/i)?.[1];if(!field)continue;
  const value=m[0].match(/\bvalue=["']([^"']*)["']/i)?.[1];if(value===undefined||seen.has(field))throw Error("日本官方牌表欄位異常");seen.add(field);
  if(!value)continue;if(!Object.hasOwn(importCategories,field))throw Error("日本官方新增未知卡牌類別");
  for(const item of value.split("-")){const parts=item.match(/^(\d{1,10})_(\d{1,2})_\d+$/);if(!parts)throw Error("日本官方牌表格式異常");const id=parts[1],n=Number(parts[2]),old=out.get(id);if(n<1||n>60||old&&old.category!==importCategories[field])throw Error("日本官方牌表張數或類別異常");out.set(id,{count:(old?.count||0)+n,category:importCategories[field]});}
 }
 if(!["pke","gds","sup","sta","ene"].every(k=>seen.has(k)))throw Error("日本官方牌表欄位缺漏");
 if([...out.values()].reduce((n,c)=>n+c.count,0)!==60)throw Error("日本官網未提供完整60張牌組");
 return out;
}
async function officialImportDeck(market,code){
 let source;
 if(market==="JP"){
  const res=await fetch("https://www.pokemon-card.com/deck/confirm.html/deckID/"+code+"/",{redirect:"error",headers:{Accept:"text/html"},signal:AbortSignal.timeout(15000)});
  if(!res.ok){await res.body?.cancel();throw Error("日本官網 HTTP "+res.status+"；請確認代碼或稍後再試");}const html=await res.text();if(html.length>3000000)throw Error("日本官網回應異常");source=importedJpCounts(html);
 }else{
  const page=await officialPage("?deckCode="+encodeURIComponent(code));const counts=officialDeckCounts(page.html);
  if([...counts.values()].reduce((n,c)=>n+c,0)!==60)throw Error("台灣官網未提供完整60張牌組，請確認代碼");
  source=new Map([...counts].map(([id,count])=>[id,{count,category:"unknown"}]));
 }
 const ids=[...source.keys()];if(!ids.length||ids.length>60)throw Error("官方牌表卡牌數量異常");
 const tbl=market==="JP"?"jp_card_catalog":"tw_card_catalog",rows=await db(tbl+"?card_id=in.("+ids.join(",")+")&select=card_id,name,image_url,set_code,collector_number,gameplay");
 const byId=new Map(rows.map(x=>[String(x.card_id),x])),missing=ids.filter(id=>!byId.has(id));
 if(missing.length)return {missing};
 return {market,code,total:60,cards:ids.map(id=>{const c=byId.get(id),src=source.get(id),kind=importCategory(c.gameplay?.kind||"");return {market,card_id:id,name:c.name,category:kind!=="unknown"?kind:src.category,image_url:c.image_url,set_code:c.set_code,collector_number:c.collector_number,count:src.count,ace:/ACE\s*SPEC/i.test([c.name,...(c.gameplay?.lines||[])].join(" "))};})};
}


// Resolve print categories by market and official card ID, never by HP or the replaced card.
async function officialCategoryRows(market,ids){
 const unique=[...new Set(ids.map(String).filter(idOK))],out=new Map();
 for(let i=0;i<unique.length;i+=100){
  const table=market==="JP"?"jp_card_catalog":"tw_card_catalog";
  const rows=await db(table+"?select=card_id,gameplay&card_id=in.("+unique.slice(i,i+100).join(",")+")");
  for(const row of rows){const category=importCategory(row.gameplay?.kind||"");if(category!=="unknown")out.set(String(row.card_id),category);}
 }
 return out;
}
async function categoryEnrich(rows){
 const [jp,tw]=await Promise.all(["JP","TW"].map(m=>officialCategoryRows(m,rows.filter(x=>x.market===m).map(x=>x.card_id))));
 return rows.map(x=>({...x,category:(x.market==="JP"?jp:tw).get(String(x.card_id))||x.category||"unknown"}));
}

Deno.serve(async(req)=>{
 const origin=req.headers.get("origin");if(origin&&origin!==ORIGIN)return reply({error:"Forbidden"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply({error:"Forbidden"},403);
 try{
  const account=await admin(req);const access=account&&account.role;if(!["admin","member"].includes(access))return reply({error:"尚未取得網站授權"},401);
  const body=await req.text();if(body.length>10000)return reply({error:"Payload too large"},413);
  const p=JSON.parse(body);
  if(await db("rpc/analysis_api_rate_allow",{p_user:account.id,p_scope:"jp-research",p_cost:["tier","usage","card_trend","environment_trend","deck_usage","deck_usage_details","tier_export_art"].includes(p.action)?5:1})!==true)return reply({error:"查詢頻率過高，請稍後再試"},429);
  if(access==="member"&&!["tier_export_art","series","search","usage","environments","event_deck_labels","card_gameplay","effect_versions","editor_import_official","editor_standard_mapping","editor_issue_official","deck_detail","deck_display_images","deck_browser","environment_trend","tier","card_trend","deck_usage","deck_usage_details","stats"].includes(p.action))return reply({error:"此功能僅限管理者"},403);
  // Authenticated, narrowly allowlisted public card art for canvas export.
  if(p.action==="tier_export_art"){
   const url=p.url;
   if(typeof url!=="string"||url.length>500||!(/^https:\/\/www\.pokemon-card\.com\/assets\/images\/card_images\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:jpg|jpeg|png)$/i.test(url)||/^https:\/\/asia\.pokemon-card\.com\/tw\/card-img\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png)$/i.test(url)))return reply({error:"不支援的官方卡圖網址"},400);
   const r=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(8000),headers:{Accept:"image/png,image/jpeg"}});
   const type=(r.headers.get("content-type")||"").split(";")[0].trim().toLowerCase(),limit=2*1024*1024;
   if(!r.ok||!["image/png","image/jpeg"].includes(type)||!r.body||Number(r.headers.get("content-length")||0)>limit){await r.body?.cancel();return reply({error:"官方卡圖暫時無法取得"},502);}
   const reader=r.body.getReader(),chunks:Uint8Array[]=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();return reply({error:"卡圖過大"},413);}chunks.push(value);}}finally{reader.releaseLock();}
   const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
   if(!(type==="image/png"?size>=8&&data[0]===137&&data[1]===80&&data[2]===78&&data[3]===71:size>=3&&data[0]===255&&data[1]===216&&data[2]===255))return reply({error:"卡圖格式異常"},502);
   return new Response(data,{headers:{...cors,"Content-Type":type,"X-Content-Type-Options":"nosniff"}});
  }
  if(p.action==="series"){
   const [series,products]=await Promise.all([db("research_series?select=*&order=release_date.desc.nullslast,set_code.asc&limit=1000"),db("catalog_product?select=market_code,series_code,product_name,release_date,image_url,source_url&source_system=eq.official&market_code=in.(JP,TW)&order=release_date.desc.nullslast&limit=1000")]);return reply({series,products});
  }
  if(p.action==="search"){
   const market=p.market,query=str(p.query,120),series=str(p.series,40),category=str(p.category,12),family=p.family??null,offset=p.offset??0;
   if(!["JP","TW","ALL"].includes(market)||query===null||series===null||!["","pke","gds","tool","sup","sta","ene","unknown"].includes(category??"!")||family!==null&&(!Number.isInteger(family)||family<1||family>10000)||!Number.isInteger(offset)||offset<0||offset>100000)return reply({error:"查詢條件錯誤"},400);
   return reply(await db("rpc/research_search_v513",{p_market:market,p_query:query.trim(),p_series:series,p_family:family,p_category:category,p_offset:offset}));
  }
  if(p.action==="usage"){
   if(!["JP","TW"].includes(p.market)||!idOK(p.card_id))return reply({error:"Invalid card"},400);
   return reply(await db("rpc/research_usage",{p_market:p.market,p_card_id:p.card_id}));
  }
  if(p.action==="environment_sync"){if(!["JP","TW"].includes(p.market))return reply({error:"市場錯誤"},400);return reply(await syncOfficialEnvironment(p.market));}
  if(p.action==="environments"){const [rows,products]=await Promise.all([db("research_environment?select=*&order=effective_from.desc,market_code.asc&limit=1000"),db("catalog_product?select=series_code,product_name,release_date&source_system=eq.official&market_code=eq.TW&language_code=eq.zh-TW&order=series_code.asc&limit=1000")]);return reply({rows,products});}
  if(p.action==="environment_save"){
   const market=p.market,date=str(p.date,10),label=str(p.label,200),series=str(p.series??"",40);
   if(!["JP","TW","INT"].includes(market)||!date||!(/^\d{4}-\d{2}-\d{2}$/).test(date)||!label?.trim()||series===null)return reply({error:"請確認市場、環境日期、名稱"},400);
   const d=new Date(date+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==date||date<"2000-01-01"||date>"2100-12-31")return reply({error:"日期格式異常"},400);
   const saved=await db("research_environment?on_conflict=market_code,effective_from",{market_code:market,effective_from:date,label:label.trim(),series_code:series.trim()||null,source_url:null},"resolution=merge-duplicates,return=representation");
   return reply({saved:saved[0]});
  }
  if(p.action==="rule_list"){
   return reply({types:await db("research_deck_type?select=*&order=label.asc&limit=1000"),rules:await db("research_deck_rule?select=*&order=priority.desc&limit=1000"),builtin:await db("research_builtin_deck_rules?select=*&limit=1000")});
  }
  const groupOK=(x:unknown)=>typeof x==="string"&&/^[a-z0-9-]{1,40}$/.test(x)&&!["mixed","unknown","pending"].includes(x);
  const deckOK=(x:unknown)=>typeof x==="string"&&/^[A-Za-z0-9]{6}-[A-Za-z0-9]{6}-[A-Za-z0-9]{6}$/.test(x);
  if(p.action==="tier_family_list"){
   const [families,members]=await Promise.all([db("research_tier_family?select=*&order=label.asc&limit=1000"),db("research_tier_family_member?select=*&limit=1000")]);return reply({families,members});
  }
  if(p.action==="tier_family_save"){
   const key=p.key||"tf-"+crypto.randomUUID(),label=str(p.label??"",80),members=p.members??[],image=p.image??null,secondary=p.secondary??null,remove=p.remove??false;
   if(!/^tf-[a-f0-9-]{36}$/.test(key)||typeof remove!=="boolean"||!remove&&(!label?.trim()||!Array.isArray(members)||members.length<1||members.length>100||!members.every(groupOK))||[image,secondary].some(x=>x!==null&&(typeof x!=="string"||x.length>500)))return reply({error:"主分類設定錯誤"},400);
   return reply(await db("rpc/research_tier_family_save_v290",{p_key:key,p_label:label,p_members:members,p_image:image,p_secondary:secondary,p_delete:remove}));
  }
  if(p.action==="rule_retire"){
   if(!groupOK(p.key)||typeof p.retired!=="boolean")return reply({error:"分類設定錯誤"},400);
   const v=await db("rpc/research_rule_retire",{p_key:p.key,p_retired:p.retired});
   if(!v.ok)return reply({error:v.error||"無法變更分類"},409);
   return reply(v);
  }
  if(p.action==="rule_save"){
   const key=p.key||"c-"+crypto.randomUUID(),label=str(p.label,80),parent=p.parent??null,market=p.image_market??"KEEP",image=p.image_id??null;
   const validCond=(x:any)=>x&&["name","print"].includes(x.kind)&&typeof x.value==="string"&&x.value.length>=1&&x.value.length<=160&&Number.isInteger(x.min)&&x.min>=1&&x.min<=60;
   if(!groupOK(key)||!label?.trim()||parent!==null&&!groupOK(parent)||!["JP","TW","KEEP","NONE"].includes(market)||image!==null&&(!idOK(image)||!["JP","TW"].includes(market))||!Number.isInteger(p.priority)||p.priority<0||p.priority>10000||typeof p.enabled!=="boolean"||!Array.isArray(p.required)||p.required.length<1||p.required.length>20||!p.required.every(validCond)||!Array.isArray(p.excluded)||p.excluded.length>20||!p.excluded.every(validCond))return reply({error:"請檢查名稱、優先度及必要／排除卡牌"},400);
   const sm=p.secondary_market??"KEEP",si=p.secondary_id??null;
   if(!["JP","TW","KEEP","NONE"].includes(sm)||(["JP","TW"].includes(sm)?!idOK(si):si!==null))return reply({error:"副圖設定錯誤"},400);
   return reply(await db("rpc/research_rule_save_v140",{p_secondary_market:sm,p_secondary_id:si,p_key:key,p_label:label.trim(),p_parent:parent,p_image_market:market,p_image_id:image,p_priority:p.priority,p_enabled:p.enabled,p_required:p.required.map(({kind,value,min}:any)=>({kind,value,min})),p_excluded:p.excluded.map(({kind,value,min}:any)=>({kind,value,min}))}));
  }
  if(p.action==="event_deck_labels"){
   if(!Array.isArray(p.codes)||p.codes.length>64||!p.codes.every(deckOK))return reply({error:"牌組代碼格式錯誤"},400);
   const codes=[...new Set<string>(p.codes)];
   if(!codes.length)return reply({rows:[]});
   return reply({rows:await db("research_deck_classified?deck_code=in.("+codes.join(",")+")&select=deck_code,leaf_label,group_label,method")});
  }
  if(p.action==="card_gameplay"){
   if(!["JP","TW"].includes(p.market)||!idOK(p.card_id))return reply({error:"卡牌條件錯誤"},400);
   const table=p.market==="JP"?"jp_card_catalog":"tw_card_catalog",fields="card_id,name,hp,gameplay,detail_checked_at,standard_seen_at,effect_key",rows=await db(table+"?card_id=eq."+p.card_id+"&select="+fields);
   if(rows.length!==1)return reply({error:"尚未收錄此卡牌"},404);
   const card=rows[0];return reply({gameplay:card.gameplay,hp:card.hp,checked:card.detail_checked_at,standard_seen_at:card.standard_seen_at,ready:!!card.effect_key});
  }
  if(p.action==="effect_versions"){
   if(!["JP","TW"].includes(p.market)||!idOK(p.card_id))return reply({error:"卡牌條件錯誤"},400);
   const table=p.market==="JP"?"jp_card_catalog":"tw_card_catalog",fields="card_id,name,hp,image_url,set_code,collector_number,standard_seen_at",rows=await db(table+"?card_id=eq."+p.card_id+"&select=effect_key");
   if(rows.length!==1||!rows[0].effect_key)return reply({ready:false,rows:[]});
   const key=rows[0].effect_key;if(!/^[a-f0-9]{64}$/.test(key))return reply({ready:false,rows:[]});
   const items=await db(table+"?effect_key=eq."+key+"&select="+fields+"&order=card_id.asc&limit=100");
   const equivalents=items.map(x=>({...x,market:p.market,match_method:"same_language"}));
   if(p.market==="JP"){const tw=await db("rpc/research_effect_candidates_v210",{p_ids:[p.card_id],p_pref:"all"});for(const x of tw)equivalents.push({market:"TW",card_id:x.tw_card_id,name:x.zh_name,image_url:x.tw_image_url,set_code:x.set_code,collector_number:x.collector_number,standard_seen_at:x.standard_seen_at,match_method:x.match_method});}
   return reply({ready:true,rows:await categoryEnrich(equivalents)});
  }
  // Only resolve existing official catalog records. Never substitute Pokemon by name alone.

  if(p.action==="editor_mapping")return reply({error:"舊版轉換已停用，請重新讀取 v2.2.0（標準賽制轉換）。"},409);
  if(p.action==="editor_import_official"){if(!["JP","TW"].includes(p.market)||!deckOK(p.deck_code))return reply({error:"請確認市場及官方牌組代碼"},400);return reply(await officialImportDeck(p.market,p.deck_code));}
  if(p.action==="editor_standard_mapping"){
   if(!Array.isArray(p.jp)||!Array.isArray(p.tw)||p.jp.length+p.tw.length>120||![...p.jp,...p.tw].every(idOK))return reply({error:"卡牌對照條件錯誤"},400);
   const jp=[...new Set<string>(p.jp)],tw=[...new Set<string>(p.tw)],known=jp.length?await db("jp_card_catalog?select=card_id&card_id=in.("+jp.join(",")+")"):[];
   const present=new Set(known.map(x=>x.card_id)),missing=jp.filter(x=>!present.has(x));
   if(missing.length)return reply({missing});
   const session=await standardSession();
   const pref=["normal","original","newest","rare"].includes(p.preference)?p.preference:"normal";
   const rows=await db("rpc/research_standard_candidates_v220",{p_jp:jp,p_tw:tw,p_pref:pref});
   const eligible=rows.filter(x=>session.names.has(String(x.tw_card_id))),cats=await officialCategoryRows("TW",eligible.map(x=>x.tw_card_id));
   const [jpCats,twCats]=await Promise.all([officialCategoryRows("JP",jp),officialCategoryRows("TW",tw)]);
   return reply({rows:eligible.map(x=>({...x,category:cats.get(String(x.tw_card_id))||"unknown"})),categories:[...jpCats].map(([card_id,category])=>({market:"JP",card_id,category})).concat([...twCats].map(([card_id,category])=>({market:"TW",card_id,category}))),checked_at:session.checked_at,standard_count:session.names.size});
  }
  if(p.action==="editor_issue_official"){
   if(!Array.isArray(p.cards)||p.cards.length<1||p.cards.length>60)return reply({error:"正式牌組必須為 60 張台灣卡牌"},400);
   const expected=new Map<string,number>();
   for(const c of p.cards){if(!c||!idOK(c.card_id)||!Number.isInteger(c.count)||c.count<1||c.count>60)return reply({error:"卡牌 ID 或張數錯誤"},400);expected.set(c.card_id,(expected.get(c.card_id)||0)+c.count);}
   if([...expected.values()].reduce((n,c)=>n+c,0)!==60)return reply({error:"正式牌組必須為60張"},400);
   const session=await standardSession(),missing=[...expected.keys()].filter(id=>!session.names.has(id));
   if(missing.length)return reply({error:"有 "+missing.length+" 種卡牌不在台灣官方現行標準清單，請重新轉換。",missing},422);
   const deck=[...expected].map(([cardId,count])=>({cardId,cardName:session.names.get(cardId),count:String(count)}));
   const token=officialUnescape(session.html.match(/<input\b[^>]*\bname=["']token["'][^>]*\bvalue=["']([^"']+)["']/i)?.[1]||"");
   if(!token||token.length>500)throw Error("官網發行表單驗證資訊缺漏");
   const check=await officialPost("check/",officialCheckPayload(deck),session.cookie,true);officialCheckResult(check,true);
   const before=await officialPost("beforecheck/",officialCheckPayload(deck),check.cookie,true);officialCheckResult(before,false);
   // This is a user-requested public anonymous deck registration. Do not automatically retry it.
   const register=await officialPost("register/",new URLSearchParams({token,deckData:JSON.stringify(deck)}),before.cookie,false);
   if(![200,302,303].includes(register.status))throw Error("官網發行編碼 HTTP "+register.status);
   const code=officialCode(register.location,register.data);if(!code)throw Error("官網未回傳可確認的牌組編碼，請先至官網確認，勿重複送出");
   const page=await officialPage("?deckCode="+encodeURIComponent(code),register.cookie);
   if(!sameOfficialDeck(expected,officialDeckCounts(page.html)))throw Error("官方已發行編碼 "+code+"，但回讀張數或卡牌不一致，請勿直接使用");
   return reply({code,url:TW_DECK+"recipe/"+code+"/",total:60,standard:true,verified:true});
  }
  if(p.action==="deck_display_images"){
   if(!Array.isArray(p.ids)||p.ids.length<1||p.ids.length>60||!p.ids.every(idOK))return reply({error:"卡圖查詢條件錯誤"},400);
   const ids=[...new Set<string>(p.ids)];
   return reply({rows:await db("rpc/research_display_images_v520",{p_ids:ids})});
  }
  if(p.action==="deck_detail"){
   if(!deckOK(p.deck_code))return reply({error:"牌組代碼格式錯誤"},400);
   const rows=await db("jp_decks?deck_code=eq."+p.deck_code+"&total_cards=eq.60&select=deck_code,total_cards,cards&limit=1");
   if(!rows.length)return reply({error:"尚未收錄此完整牌組"},404);
   const deck=rows[0];
   const ids=[...new Set<string>(deck.cards.map((x:any)=>String(x.card_id)).filter((x:string)=>idOK(x)))];
   const names=[...new Set<string>(deck.cards.map((x:any)=>x.name_jp).filter((x:unknown)=>typeof x==="string"&&x.length>0&&x.length<=200))];
   const filter=encodeURIComponent("in.("+names.map(x=>'"'+x.replaceAll("\\","\\\\").replaceAll('"','\\"')+'"').join(",")+")");
   const results=await Promise.allSettled([
    ids.length?db("card_name_mapping_cache_v501?jp_card_id=in.("+ids.join(",")+")&select=jp_card_id,jp_name,zh_name,tw_image_url"):Promise.resolve([]),
    names.length?db("card_name_by_name_cache_v501?jp_name="+filter+"&select=jp_name,zh_name"):Promise.resolve([]),
    names.length?db("card_name_overrides?jp_name="+filter+"&select=jp_name,zh_name"):Promise.resolve([])
   ]);
   const values=results.map(x=>x.status==="fulfilled"?x.value:[]);
   const cats=await officialCategoryRows("JP",ids);
   return reply({deck:{...deck,cards:deck.cards.map(x=>({...x,category:cats.get(String(x.card_id))||x.category}))},exact:values[0],officialNames:values[1],manual:values[2],mappingIncomplete:results.some(x=>x.status==="rejected")});
  }
  if(p.action==="deck_test"){
   if(!deckOK(p.deck_code))return reply({error:"請輸入有效的官方 Deck Code"},400);
   const v=await db("rpc/research_deck_test",{p_deck:p.deck_code});
   if(!v)return reply({error:"尚未收錄此完整牌組"},404);return reply(v);
  }
  if(p.action==="override_save"){
   if(!deckOK(p.deck_code)||p.key!==null&&!groupOK(p.key))return reply({error:"分類或牌組代碼錯誤"},400);
   return reply(await db("rpc/research_override_save",{p_deck:p.deck_code,p_key:p.key}));
  }
  if(p.action==="deck_browser"){
   const division=p.division??"",type=p.type??0,group=str(p.group??"",40),offset=p.offset??0;
   if(!envOK(p.environment)||!["","ジュニア","シニア","オープン","マスター"].includes(division)||![0,1,2].includes(type)||group===null||!/^[a-z0-9-]*$/.test(group)||!Number.isInteger(offset)||offset<0||offset>100000)return reply({error:"查詢條件錯誤"},400);
   const sub=str(p.subgroup??"",40);if(sub===null||!/^[a-z0-9-]*$/.test(sub))return reply({error:"子類型錯誤"},400);
   const rank=p.rank??"";if(typeof rank!=="string"||!["","1","2","4","8","16","other"].includes(rank))return reply({error:"名次篩選錯誤"},400);
   const [data,types]=await Promise.all([db("rpc/research_deck_browser_rank_v540",{p_environment:p.environment,p_division:division,p_type:type,p_group:group,p_offset:offset,p_subgroup:sub,p_rank:rank}),db("research_deck_type?select=key,secondary_image_url&secondary_image_url=not.is.null&retired=eq.false&limit=1000")]);
   const secondary=new Map(types.map((t:any)=>[t.key,t.secondary_image_url]));
   if(Array.isArray(data.groups))for(const g of data.groups)g.secondary_image=secondary.get(g.group_key)||null;
   return reply(data);
  }
  if(p.action==="environment_trend"){
   const division=p.division??"",level=p.level??"group",periods=p.periods;
   const validDate=(x:unknown):x is string=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
   const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   if(!envOK(p.environment)||!["","ジュニア","シニア","オープン","マスター"].includes(division)||!["group","leaf"].includes(level)||!Array.isArray(periods)||periods.length<2||periods.length>10||!periods.every((q:any)=>q&&validDate(q.start)&&validDate(q.end)&&q.start<=q.end&&q.end<=today&&q.start>="2000-01-01"&&(Date.parse(q.end)-Date.parse(q.start))/86400000<=366))return reply({error:"趨勢分析日期或條件錯誤"},400);
   return reply(await db("rpc/research_trend_v2100",{p_environment:p.environment,p_division:division,p_periods:periods.map((q:any)=>({start:q.start,end:q.end})),p_level:level}));
  }
  if(p.action==="tier"){
   const division=p.division??"",days=p.days??14,group=str(p.group??"",40),leaf=str(p.leaf??"",40),offset=p.offset??0,rank=p.rank??"",top=p.top??16;
   if(![4,8,16].includes(top)||!["","1","2","3-4","5-8","9-16"].includes(rank)||!envOK(p.environment)||!["","ジュニア","シニア","オープン","マスター"].includes(division)||![0,7,14,30].includes(days)||group===null||!/^[a-z0-9-]*$/.test(group)||leaf===null||!/^[a-z0-9-]*$/.test(leaf)||!Number.isInteger(offset)||offset<0||offset>100000)return reply({error:"Tier 查詢條件錯誤"},400);
   const start=p.start_date??null,end=p.end_date??null;
   const validDate=(x:unknown):x is string=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
   const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   if(start!==null||end!==null){
    if(days!==0||!validDate(start)||!validDate(end)||start>end||end>today)return reply({error:"請選擇有效日期，開始日不得晚於結束日，且不得晚於日本今日。"},400);
    return reply(await db("rpc/research_tier_scope_v550",{p_environment:p.environment,p_division:division,p_days:0,p_group:group,p_offset:offset,p_start:start,p_end:end,p_leaf:leaf,p_rank:rank,p_top:top}));
   }
   return reply(await db("rpc/research_tier_scope_v550",{p_environment:p.environment,p_division:division,p_days:days,p_group:group,p_offset:offset,p_start:null,p_end:null,p_leaf:leaf,p_rank:rank,p_top:top}));
  }
  if(p.action==="card_trend"){
   const division=p.division??"",type=p.type??0,deck=p.deck??"",print=p.print??false,periods=p.periods;
   const dateOK=(x:unknown):x is string=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
   const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   if(!envOK(p.environment)||!["","ジュニア","シニア","オープン","マスター"].includes(division)||![0,1,2].includes(type)||typeof deck!=="string"||! /^(?:[gl]:[a-z0-9-]{1,40})?$/.test(deck)||typeof print!=="boolean"||!Array.isArray(periods)||periods.length!==6||!periods.every((q:any)=>q&&dateOK(q.start)&&dateOK(q.end)&&q.start<=q.end&&q.end<=today&&q.start>="2000-01-01"&&(Date.parse(q.end)-Date.parse(q.start))/86400000<=90))return reply({error:"單卡趨勢條件錯誤（每期最多91天）"},400);
   return reply(await db("rpc/research_card_trend_v2130",{p_environment:p.environment,p_division:division,p_event_type:type,p_deck:deck,p_print:print,p_periods:periods.map((q:any)=>({start:q.start,end:q.end}))}));
  }
  if(p.action==="deck_usage"||p.action==="deck_usage_details"){
   const division=p.division??"",days=p.days??0,type=p.type??0,deck=p.deck??"",print=p.print??false,start=p.start_date??null,end=p.end_date??null;
   const validDate=(x:unknown):x is string=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
   const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   if(!envOK(p.environment)||!["","ジュニア","シニア","オープン","マスター"].includes(division)||![0,7,14,30].includes(days)||![0,1,2].includes(type)||typeof deck!=="string"||! /^(?:[gl]:[a-z0-9-]{1,40})?$/.test(deck)||typeof print!=="boolean"||((start!==null||end!==null)&&(days!==0||!validDate(start)||!validDate(end)||start>end||end>today)))return reply({error:"牌組構築分析條件錯誤"},400);
   const filters={p_environment:p.environment,p_division:division,p_days:days,p_start:start,p_end:end,p_event_type:type,p_deck:deck,p_print:print};
   if(p.action==="deck_usage_details"){
    const name=str(p.name,200),category=p.category??null,cardId=p.card_id??null,sort=p.sort??"copies",offset=p.offset??0;
    if(!name||!name.trim()||(category!==null&&(typeof category!=="string"||category.length>40))||(cardId!==null&&!idOK(cardId))||(!print&&cardId!==null)||!["copies","date","rank"].includes(sort)||!Number.isSafeInteger(offset)||offset<0||offset>1000000||offset%24!==0)return reply({error:"卡牌使用牌組查詢條件錯誤"},400);
    return reply(await db("rpc/research_deck_usage_details_v290",{...filters,p_name:name,p_category:category,p_card_id:cardId,p_sort:sort,p_offset:offset}));
   }
   return reply(await db("rpc/research_deck_usage_v290",filters));
  }
  if(p.action==="stats"){
   const q=str(p.query??"",120);if(!envOK(p.environment)||q===null)return reply({error:"Invalid query"},400);
   return reply(await db("rpc/research_stats",{p_environment:p.environment,p_query:q.trim()}));
  }
  return reply({error:"Unknown action"},400);
 }catch(e){return reply({error:e instanceof Error?e.message:"研究資料暫時無法讀取"},500);}
});
