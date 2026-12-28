const assert=require("node:assert/strict"),fs=require("node:fs");
const code=fs.readFileSync("supabase/functions/tw-report-images/index.ts","utf8");
let handler,role="admin",bucket=null,files=new Map(),calls=[],listFailure=false,overrides={},source=null,sourceFailure=false;
const response=(data,status=200)=>Response.json(data,{status});
const mock=async(url,opt={})=>{const path=url.replace("https://mock.invalid",""),method=opt.method||"GET";calls.push([path,method]);
 if(path==="/auth/v1/user")return response({id:"test"});
 if(path.endsWith("/analysis_access_v530"))return response({role});
 if(path.endsWith("/analysis_api_rate_allow"))return response(true);
 if(path.endsWith("/tw_report_rename_v610")){const p=JSON.parse(opt.body);if(p.p_name===null||p.p_name==="test")delete overrides[p.p_slot];else overrides[p.p_slot]=p.p_name;return response(true);}
 if(path.startsWith("/rest/v1/tw_report_source_v630?")){
  if(method==="GET")return sourceFailure?response({},503):response(source?[{facebook_url:source}]:[]);
  if(method==="POST"){source=JSON.parse(opt.body).facebook_url;return response({});}
  if(method==="DELETE"){source=null;return response({});}
 }
 if(path.startsWith("/rest/v1/tw_battle_report_v600?"))return response([{event_id:"72712",name_overrides:overrides,rows:[{band:1,archetype:"test"},{band:4,archetype:"test"},{band:4,archetype:"test"}]}]);
 if(path==="/storage/v1/bucket/tw-battle-report-images")return response({message:"Bucket not found"},400);
 if(path==="/storage/v1/bucket"&&method==="GET")return listFailure?response({},503):response(bucket?[bucket]:[]);
 if(path==="/storage/v1/bucket"&&method==="POST"){bucket=JSON.parse(opt.body);return response({});}
 if(path==="/storage/v1/object/list/tw-battle-report-images")return response([...files.keys()].map(name=>({name,metadata:{size:8}})));
 if(path.startsWith("/storage/v1/object/authenticated/")){const name=path.split("/").pop();return files.has(name)?new Response(files.get(name),{headers:{"Content-Type":"image/jpeg"}}):response({},404);}
 if(path==="/storage/v1/object/tw-battle-report-images"&&method==="DELETE"){for(const p of JSON.parse(opt.body).prefixes)files.delete(p.split("/").pop());return response([]);}
 if(path.startsWith("/storage/v1/object/tw-battle-report-images/")){const name=path.split("/").pop();if(files.has(name)&&opt.headers["x-upsert"]!=="true")return response({},409);files.set(name,opt.body);return response({});}
 throw Error("Unexpected path "+path);
};
new Function("Deno","fetch",code)({env:{get:k=>k==="SUPABASE_URL"?"https://mock.invalid":"mock-key"},serve:fn=>handler=fn},mock);
const request=(action,p={},auth=true)=>handler(new Request("https://mock.invalid",{method:"POST",headers:auth?{Authorization:"Bearer test","Content-Type":"application/json"}:{"Content-Type":"application/json"},body:JSON.stringify({action,event_id:"72712",...p})}));
(async()=>{
 assert.equal((await request("detail",{},false)).status,401);
 let r=await request("detail");assert.equal(r.status,200);assert.deepEqual((await r.json()).images,[]);assert.equal(bucket,null);
 listFailure=true;r=await request("detail");assert.equal(r.status,200);let failed=await r.json();assert.equal(failed.event.rows.length,3);assert.match(failed.image_error,/503/);assert.equal(bucket,null);listFailure=false;
 assert(!calls.some(([p])=>p==="/storage/v1/bucket/tw-battle-report-images"));
 const image=Buffer.from([255,216,255,0,0,0,255,217]).toString("base64");
 role="member";assert.equal((await request("save",{slot:1,image,replace:false,confirm:true})).status,403);assert.equal(bucket,null);
 role="admin";assert.equal((await request("save",{slot:3,image,replace:false,confirm:true})).status,400);assert.equal((await request("save",{slot:1,image:"PHN2Zz4=",replace:false,confirm:true})).status,400);assert.equal(bucket,null);
 assert.equal((await request("save",{slot:1,image,replace:false,confirm:true})).status,200);assert.equal(bucket.public,false);assert.equal(bucket.file_size_limit,2097152);
 bucket.public=true;r=await request("detail");assert.match((await r.json()).image_error,/設定不符/);assert.equal((await request("save",{slot:0,image,replace:false,confirm:true})).status,502);bucket.public=false;
 assert.equal((await request("save",{slot:2,image,replace:false,confirm:true})).status,200);assert.equal(files.size,2);assert.equal((await request("save",{slot:1,image,replace:false,confirm:true})).status,409);
 assert.equal((await request("save",{slot:1,image,replace:true,confirm:true})).status,200);
 role="member";r=await request("detail");assert.equal((await r.json()).images.length,2);r=await request("read",{slot:1});assert.equal(r.headers.get("content-type"),"image/jpeg");assert.equal((await request("remove",{slot:1,confirm:true})).status,403);
 role="admin";assert.equal((await request("remove",{slot:1,confirm:true})).status,200);assert.equal(files.size,1);assert(files.has("2.jpg"));
 role="member";assert.equal((await request("rename",{slot:1,name:"紅錘多龍",confirm:true})).status,403);
 role="admin";assert.equal((await request("rename",{slot:3,name:"紅錘多龍",confirm:true})).status,400);assert.equal((await request("rename",{slot:1,name:" ",confirm:true})).status,400);assert.equal((await request("rename",{slot:1,name:"紅錘多龍",confirm:true})).status,200);
 r=await request("detail");let renamed=await r.json();assert.equal(renamed.event.rows[1].archetype,"紅錘多龍");assert.equal(renamed.event.rows[1].original_archetype,"test");assert.equal(renamed.event.rows[2].archetype,"test");assert.equal(renamed.images.length,1);
 assert.equal((await request("rename",{slot:1,name:null,confirm:true})).status,200);r=await request("detail");assert.equal((await r.json()).event.rows[1].archetype,"test");
 role="member";assert.equal((await request("source",{url:"https://www.facebook.com/share/p/example/",confirm:true})).status,403);
 role="admin";for(const url of ["https://facebook.com.evil.invalid/post","javascript:alert(1)","https://evil@facebook.com/post","http://facebook.com/post"])assert.equal((await request("source",{url,confirm:true})).status,400);
 const sourceUrl="https://www.facebook.com/share/p/example/";assert.equal((await request("source",{url:sourceUrl,confirm:true})).status,200);
 role="member";r=await request("detail");assert.equal((await r.json()).facebook_url,sourceUrl);
 sourceFailure=true;r=await request("detail");const sourceFailed=await r.json();assert.equal(r.status,200);assert.equal(sourceFailed.event.rows.length,3);assert(sourceFailed.source_error);sourceFailure=false;
 role="admin";assert.equal((await request("source",{url:null,confirm:true})).status,200);assert.equal(source,null);
 console.log("PASS: auth, private bucket, no creation on read, same-rank separate slots, duplicate guard, replacement, read and removal");
})().catch(e=>{console.error(e);process.exitCode=1;});
