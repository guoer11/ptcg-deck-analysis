const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try {
  const page=await browser.newPage({acceptDownloads:false});
  // One standard browser visit; no spoofing, credentials, proxies or retries.
  // Limit this diagnostic to the list endpoint; don't query further on a refusal.
  let requests=0;
  await page.route('https://players.pokemon-card.com/**',route=>{
   const u=new URL(route.request().url());
   if(u.pathname==='/event_search' && route.request().method()==='GET' && requests++===0)return route.continue();
   return route.abort();
  });
  await page.goto('https://guoer11.github.io/ptcg-deck-analysis/',{waitUntil:'domcontentloaded',timeout:30000});
  const responsePromise=page.waitForResponse(r=>r.url().startsWith('https://players.pokemon-card.com/event_search?'),{timeout:20000}).catch(()=>null);
  await page.getByRole('button',{name:'開始連線測試'}).click();
  const response=await responsePromise;
  await page.waitForFunction(()=>{try{return !!JSON.parse(document.getElementById('list').textContent).結果;}catch{return false;}},{},{timeout:20000});
  const report=JSON.parse(await page.locator('#list').textContent());
  console.log(JSON.stringify({browser:'chromium-headless',http:response?.status()??null,report},null,2));
  if(report.HTTP!==200||report.API代碼!==200||report.結果!=='成功')throw Error('Source not accessible; stop without retry');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
