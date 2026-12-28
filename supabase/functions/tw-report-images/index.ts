// Private Taiwan report images, one JPEG per immutable placing-row index.
const ORIGIN="https://guoer11.github.io",BASE=Deno.env.get("SUPABASE_URL"),KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),BUCKET="tw-battle-report-images",MAX=2*1024*1024;
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"content-type,apikey,authorization","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const reply=(data,status=200)=>Response.json(data,{status,headers:cors});
const serviceHeaders={apikey:KEY,Authorization:"Bearer "+KEY};
async function request(path,method="GET",body,extra={}){
 return fetch(BASE+path,{method,headers:{...serviceHeaders,...extra},...(body===undefined?{}:{body}),signal:AbortSignal.timeout(20000)});
}
async function json(path,body){const r=await request(path,body===undefined?"GET":"POST",body===undefined?undefined:JSON.stringify(body),{"Content-Type":"application/json"});if(!r.ok){await r.body?.cancel();throw Error("資料服務 HTTP "+r.status);}return r.json();}
async function authenticate(req){const bearer=req.headers.get("authorization");if(!bearer?.startsWith("Bearer "))return null;const r=await request("/auth/v1/user","GET",undefined,{Authorization:bearer});if(!r.ok){await r.body?.cancel();return null;}const u=await r.json(),a=await json("/rest/v1/rpc/analysis_access_v530",{p_user:u.id});return ["admin","member"].includes(a?.role)?{id:u.id,role:a.role}:null;}
async function bucketInfo(){
 // List buckets using server credentials: an absent bucket is a successful empty match,
 // not a guess based on a generic 400 or 404 from the individual bucket endpoint.
 const r=await request("/storage/v1/bucket");if(!r.ok){await r.body?.cancel();throw Error("圖片儲存空間 HTTP "+r.status);}
 const list=await r.json();if(!Array.isArray(list))throw Error("圖片儲存空間清單異常");
 const b=list.find(x=>x.id===BUCKET);if(!b)return null;
 if(b.public!==false||Number(b.file_size_limit)!==MAX||!Array.isArray(b.allowed_mime_types)||b.allowed_mime_types.length!==1||b.allowed_mime_types[0]!=="image/jpeg")throw Error("圖片儲存空間設定不符，已停止");
 return b;
}
async function ensureBucket(){
 if(await bucketInfo())return;
 const r=await request("/storage/v1/bucket","POST",JSON.stringify({id:BUCKET,name:BUCKET,public:false,file_size_limit:MAX,allowed_mime_types:["image/jpeg"]}),{"Content-Type":"application/json"});
 const status=r.status;await r.body?.cancel();
 // A parallel creation may return 400 or 409; only accept a separately verified private bucket.
 if(!r.ok&&status!==400&&status!==409)throw Error("建立私人圖片空間 HTTP "+status);
 if(!await bucketInfo())throw Error("私人圖片空間未建立（HTTP "+status+"）");
}
function jpeg(s){if(typeof s!=="string"||s.length>Math.ceil(MAX/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))return null;let b;try{b=Uint8Array.from(atob(s),x=>x.charCodeAt(0));}catch{return null;}if(b.length<8||b.length>MAX||b[0]!==255||b[1]!==216||b[2]!==255||b[b.length-2]!==255||b[b.length-1]!==217)return null;return b;}
function effectiveReport(event){
 const {name_overrides,...rest}=event;
 return {...rest,rows:event.rows.map((row,slot)=>{const name=name_overrides?.[String(slot)];return typeof name==="string"&&name!==row.archetype?{...row,original_archetype:row.archetype,archetype:name}:row;})};
}
function facebookUrl(value){
 if(typeof value!=="string"||value.length>1500||!/^[^\s<>]+$/.test(value))return null;
 try{const u=new URL(value);if(u.protocol!=="https:"||!["www.facebook.com","facebook.com"].includes(u.hostname)||u.username||u.password||u.port||u.pathname==="/")return null;return u.href.length<=1500?u.href:null;}catch{return null;}
}
async function sourceLink(id){const rows=await json("/rest/v1/tw_report_source_v630?select=facebook_url&event_id=eq."+id+"&limit=1");return rows[0]?.facebook_url||null;}
async function report(eventId){const rows=await json("/rest/v1/tw_battle_report_v600?select=event_id,event_date,league,division,venue,region,title,capacity,attendance,rows,name_overrides,created_at&event_id=eq."+eventId+"&limit=1");return rows[0]||null;}
async function imageSlots(id,len){if(!await bucketInfo())return [];const rows=await json("/storage/v1/object/list/"+BUCKET,{prefix:id,limit:100,offset:0,sortBy:{column:"name",order:"asc"}});if(!Array.isArray(rows))throw Error("圖片清單異常");return rows.filter(x=>/^(?:[0-9]|1[0-5])\.jpg$/.test(x.name)&&Number(x.name.slice(0,-4))<len).map(x=>({slot:Number(x.name.slice(0,-4)),updated_at:x.updated_at||null,bytes:Number(x.metadata?.size)||null}));}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST"||(req.headers.get("origin")&&req.headers.get("origin")!==ORIGIN))return reply({error:"Forbidden"},403);
 try{
  const a=await authenticate(req);if(!a)return reply({error:"需授權會員登入"},401);
  const cap=Math.ceil(MAX/3)*4+4096;if(Number(req.headers.get("content-length")||0)>cap)return reply({error:"圖片超過 2 MB"},413);
  const text=await req.text();if(text.length>cap)return reply({error:"圖片超過 2 MB"},413);
  let p;try{p=JSON.parse(text);}catch{return reply({error:"格式錯誤"},400);}
  if(!p||typeof p!=="object"||typeof p.event_id!=="string"||!/^\d{3,12}$/.test(p.event_id)||!["detail","read","save","remove","rename","source"].includes(p.action))return reply({error:"賽事或操作無效"},400);
  if(["save","remove","rename","source"].includes(p.action)&&a.role!=="admin")return reply({error:"僅管理者可修改牌組名稱及圖片"},403);
  if(await json("/rest/v1/rpc/analysis_api_rate_allow",{p_user:a.id,p_scope:"jp-research",p_cost:5})!==true)return reply({error:"查詢頻率過高"},429);
  const id=p.event_id,event=await report(id);if(!event)return reply({error:"查無已收錄賽事"},404);
  if(p.action==="detail"){
   const display=effectiveReport(event),[src,img]=await Promise.allSettled([sourceLink(id),imageSlots(id,event.rows.length)]);
   return reply({event:display,facebook_url:src.status==="fulfilled"?src.value:null,source_error:src.status==="rejected"?"戰報連結暫時無法讀取":null,images:img.status==="fulfilled"?img.value:[],image_error:img.status==="rejected"?String(img.reason?.message||"圖片清單暫時無法讀取").slice(0,180):null});
  }
  if(p.action==="source"){
   const url=p.url===null?null:facebookUrl(p.url);
   if(p.confirm!==true||(p.url!==null&&!url))return reply({error:"請輸入有效的 Facebook HTTPS 貼文網址"},400);
   const path="/rest/v1/tw_report_source_v630";
   const r=url?await request(path+"?on_conflict=event_id","POST",JSON.stringify({event_id:id,facebook_url:url,updated_at:new Date().toISOString()}),{"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"}):await request(path+"?event_id=eq."+id,"DELETE",undefined,{Prefer:"return=minimal"});
   if(!r.ok){await r.body?.cancel();throw Error("戰報連結儲存失敗 HTTP "+r.status);}await r.body?.cancel();
   return reply({saved:true,facebook_url:url});
  }
  if(!Number.isInteger(p.slot)||p.slot<0||p.slot>=event.rows.length||p.slot>15)return reply({error:"入賞牌組位置錯誤"},400);
  if(p.action==="rename"){
   if(p.confirm!==true||p.name!==null&&(typeof p.name!=="string"||p.name.trim().length<1||Array.from(p.name.trim()).length>80||/[\x00-\x1f\x7f-\x9f<>]/.test(p.name)))return reply({error:"請輸入 1～80 字的牌組名稱"},400);
   const name=p.name===null?null:p.name.trim();
   const ok=await json("/rest/v1/rpc/tw_report_rename_v610",{p_event_id:id,p_slot:p.slot,p_name:name});
   if(ok!==true)return reply({error:"未找到該筆牌組"},404);
   return reply({saved:true,slot:p.slot});
  }
  const path=BUCKET+"/"+id+"/"+p.slot+".jpg";
  if(p.action==="read"){
   if(!await bucketInfo())return reply({error:"尚未匯入卡表圖片"},404);
   const r=await request("/storage/v1/object/authenticated/"+path);if(!r.ok){await r.body?.cancel();return reply({error:"圖片不存在或讀取失敗"},r.status===404?404:502);}
   if(!/^image\/jpeg(?:;|$)/i.test(r.headers.get("content-type")||"")){await r.body?.cancel();return reply({error:"圖片格式異常"},502);}
   return new Response(r.body,{headers:{...cors,"Content-Type":"image/jpeg"}});
  }
  if(p.action==="remove"){
   if(p.confirm!==true)return reply({error:"請確認刪除"},400);
   if(!await bucketInfo())return reply({removed:true});
   const r=await request("/storage/v1/object/"+BUCKET,"DELETE",JSON.stringify({prefixes:[id+"/"+p.slot+".jpg"]}),{"Content-Type":"application/json"});if(!r.ok){await r.body?.cancel();return reply({error:"圖片移除失敗"},502);}await r.body?.cancel();return reply({removed:true});
  }
  if(p.confirm!==true||typeof p.replace!=="boolean")return reply({error:"請先確認圖片及對應名次"},400);
  const bytes=jpeg(p.image);if(!bytes)return reply({error:"僅接受 2 MB 以內的 JPEG 圖片"},400);
  await ensureBucket();
  const r=await request("/storage/v1/object/"+path,"POST",bytes,{"Content-Type":"image/jpeg","x-upsert":p.replace?"true":"false","cache-control":"private, max-age=0"});
  if(!r.ok){await r.body?.cancel();return reply({error:p.replace?"圖片更新失敗":"圖片儲存失敗；如已有圖片，請重新讀取後確認更換"},r.status===409?409:502);}
  await r.body?.cancel();return reply({saved:true,slot:p.slot,bytes:bytes.length});
 }catch(e){return reply({error:String(e?.message||"圖片操作失敗").slice(0,180)},502);}
});
