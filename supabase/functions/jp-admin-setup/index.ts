// One-time administrator setup expired on 2026-12-02. Permanently disabled.
Deno.serve(()=>new Response(JSON.stringify({error:"管理員開通已停用"}),{status:410,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}}));
