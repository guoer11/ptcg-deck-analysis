// Pure text parser and ranking schedule matching. No Facebook requests.
export const LEAGUES={Great:"超級球",Ultra:"高級球",Premier:"紀念球",Master:"大師球"};
export const BANDS={1:1,2:1,4:2,8:4,16:8};
export const norm=s=>String(s??"").normalize("NFKC").trim().toLowerCase().replace(/臺/g,"台").replace(/[\s\u200b\uFEFF]/g,"");
export const dateOK=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+"T00:00:00Z").toISOString().slice(0,10)===d;
export const todayTW=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
const dateLine=s=>{const m=s.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})(?:\s*[（(][^）)]{1,5}[）)])?$/);return m?m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0"):null;};
const country=s=>/^台灣(?:\s*[(（]Taiwan[)）])?\s*$/i.test(s);
const series=s=>/^\d{4}\s*[~～－-]\s*\d{2,4}\s*寶可夢.*系列賽/i.test(s);
const leagueOf=s=>Object.entries(LEAGUES).find(([k,v])=>s.includes(v+"聯盟賽")||new RegExp("\\b"+k+"\\s+Ball\\s+League","i").test(s))?.[0]||null;
const groupOf=s=>[["Junior",/孩童組|Junior/i],["Senior",/少年組|Senior/i],["Master",/大師組|Masters?\s+Division/i],["Open",/公開組|Open/i]].find(x=>x[1].test(s))?.[0]||null;
const rankHeader=s=>{const m=s.match(/^(冠軍|亞軍|四強|八強|十六強|16強|8強|4強|第\s*1\s*名|第\s*2\s*名|第\s*3\s*[~～–－-]\s*4\s*名|第\s*5\s*[~～–－-]\s*8\s*名|第\s*9\s*[~～–－-]\s*16\s*名)\s*(?:[:：]\s*(.*))?$/);if(!m)return null;const x=m[1].replace(/\s/g,"");return {band:x==="冠軍"||x==="第1名"?1:x==="亞軍"||x==="第2名"?2:/十六|16/.test(x)?16:/八強|8/.test(x)?8:4,tail:m[2]||""};};
function cleanDeck(line){return line.replace(/【.*$/,"").replace(/\s+\[.*$/,"").replace(/^\s*[-•●・]\s*/,"").replace(/\*\*/g,"").trim();}
const city=s=>norm(s).replace(/(?:市|縣)$/,"");
const venue=s=>norm(s).replace(/[－—–\-・·]/g,"").replace(/(?:桌上休閒館|桌遊複合式餐廳|桌遊空間|桌遊|卡牌店|玩具店)$/,"");
const rankKey=rows=>JSON.stringify(rows.map(r=>[r.band,norm(r.archetype)]).sort((a,b)=>a[0]-b[0]||a[1].localeCompare(b[1],"zh-Hant")));
export const signature=rankKey;
export function parseReports(raw){
 if(typeof raw!=="string"||raw.length>200000)throw Error("請貼上 20 萬字以內的戰報");
 const lines=raw.replace(/\r\n?/g,"\n").split("\n").map(x=>x.trim().replace(/^台灣[（(]Taiwan[）)]$/i,"台灣(Taiwan)")).filter(Boolean),blocks=[];
 let current=null;
 for(const s of lines){const d=dateLine(s.normalize("NFKC"));if(d){current={date:d,lines:[]};blocks.push(current);continue;}if(country(s)||series(s)){current=null;continue;}if(current)current.lines.push(s);}
 if(!blocks.length||blocks.length>50)throw Error("請貼上含獨立比賽日期的 1～50 場戰報");
 return blocks.map((block,index)=>{
  const issues=[],rows=[],head=[];let band=null,started=false;
  function add(line){const cleaned=cleanDeck(line);if(!cleaned)return;const m=cleaned.match(/^(.*?)(?:\s*[×xX]\s*(\d{1,2}))$/);const name=(m?m[1]:cleaned).trim(),count=m?Number(m[2]):1;if(!name||name.length>80||/[<>\[\]{}]|https?:\/\/|facebook\.com|^#|^@|^tw\d{8}$/i.test(name)||count<1||count>8){issues.push("牌型文字無法確認");return;}for(let i=0;i<count;i++)rows.push({band,archetype:name});}
  for(const s of block.lines){const rank=rankHeader(s.normalize("NFKC"));if(rank){band=rank.band;started=true;if(rank.tail)add(rank.tail);continue;}if(!started)head.push(s);else if(/^#|^資料來源|^投稿|^圖片來源/.test(s))continue;else add(s);}
  const league=leagueOf(head.join(" ")),division=groupOf(head.join(" ")),seasonLine=head.find(x=>/賽季/.test(x.normalize("NFKC"))),season=seasonLine?.normalize("NFKC").match(/賽季\s*(\d)/)?.[1]||null;
  const people=head.find(x=>/人數|參賽|名額/.test(x)),pm=people?.normalize("NFKC").match(/(\d+|[?？])\s*\/\s*(\d+)/);const attendance=pm&&pm[1]!=="?"?Number(pm[1]):null,capacity=pm?Number(pm[2]):null;
  const shops=head.filter(x=>!leagueOf(x)&&!/賽季|人數|參賽|名額|^[（(]?(?:公開|大師|少年|孩童)組|^#|^資料來源/.test(x));
  const shop=shops.length===1?shops[0]:"",sm=shop.match(/^([台臺]北|[台臺]中|[台臺]南|[台臺]東|新北|高雄|桃園|基隆|新竹|苗栗|彰化|南投|雲林|嘉義|屏東|宜蘭|花蓮|澎湖|金門|連江)(?:市|縣)?\s*[-－—–:：]\s*(.+)$/);
  if(!dateOK(block.date)||block.date>todayTW())issues.push("比賽日期無效或在未來");
  if(!league)issues.push("無法辨識賽事種類");
  if(!shop||shop.length>150)issues.push("店家名稱待確認");
  if(!rows.length||rows.length>16)issues.push("名次筆數無效");
  for(const [b,max] of Object.entries(BANDS)){if(rows.filter(x=>x.band===Number(b)).length>max)issues.push("名次 "+b+" 筆數超過上限");}
  if(attendance!==null&&(!Number.isInteger(attendance)||attendance<rows.length||attendance>capacity))issues.push("參賽人數待確認");
  return {index,date:block.date,league,division,season,shop,region:sm?sm[1]:null,venue:sm?sm[2]:shop,attendance,capacity,rows,issues:[...new Set(issues)]};
 });
}
export function candidateEvents(report,events){
 return events.filter(e=>e.date===report.date&&e.league===report.league&&(!report.division||e.division===report.division)&&(!report.season||!e.season||e.season===report.season));
}
export function matchReport(report,events){
 const candidates=candidateEvents(report,events);if(report.issues.length)return {status:"invalid",candidates};
 const matches=candidates.filter(e=>(!report.region||city(report.region)===city(e.region))&&venue(report.venue)&&venue(report.venue)===venue(e.venue)&&(!report.capacity||!e.capacity||report.capacity===e.capacity));
 return {status:matches.length===1?"matched":candidates.length?"review":"unmatched",event:matches.length===1?matches[0]:null,candidates};
}
export function scheduleEvents(json){
 if(!Array.isArray(json?.events)||!json.events.length)throw Error("排名站賽程格式異常");
 const out=[];
 for(const e of json.events){const id=String(e.event_id??""),league=e.league;if(!/^\d{3,12}$/.test(id)||!Object.hasOwn(LEAGUES,league)||!dateOK(e.date)||!["Open","Junior","Senior","Master"].includes(e.group)||!e.venue||!e.region||e.official_status&&e.official_status!=="active"||e.replaced_by_event_id||/waiting list|check-in|候補|報到/i.test(e.title||""))continue;
 const season=String(e.title||"").match(/(?:Season|賽季)\s*(\d)/i)?.[1]||null;
 out.push({event_id:id,date:e.date,league,division:e.group,venue:String(e.venue).slice(0,150),region:String(e.region).slice(0,30),title:String(e.title||"").slice(0,250),season,capacity:Number.isInteger(e.capacity)&&e.capacity>0?e.capacity:null,time:String(e.time||"").slice(0,50)});
 }
 if(!out.length||new Set(out.map(x=>x.event_id)).size!==out.length)throw Error("排名站賽程不完整或 ID 重複");
 return out;
}
