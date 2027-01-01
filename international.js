"use strict";
// Presentation-only labels. Original source keys and statistics remain unchanged.
const INT_COUNTRIES={"US":"美國","NZ":"紐西蘭","BR":"巴西","GB":"英國","UK":"英國","CO":"哥倫比亞","IT":"義大利","AU":"澳洲","AR":"阿根廷","DE":"德國","PL":"波蘭","FR":"法國","PE":"秘魯","MX":"墨西哥","CZ":"捷克","PR":"波多黎各","CL":"智利","ES":"西班牙","SE":"瑞典","CA":"加拿大","NL":"荷蘭","JP":"日本","KR":"韓國","TW":"台灣","SG":"新加坡","PT":"葡萄牙","AT":"奧地利","BE":"比利時","CH":"瑞士","FI":"芬蘭","NO":"挪威","DK":"丹麥","IE":"愛爾蘭"};
const INT_CITIES={"Anaheim":"安那翰","Atlanta":"亞特蘭大","Auckland":"奧克蘭","Baltimore":"巴爾的摩","Belo Horizonte":"貝洛奧里藏特","Birmingham":"伯明罕","Bogotá":"波哥大","Bologna":"波隆那","Brisbane":"布里斯本","Buenos Aires":"布宜諾斯艾利斯","Campinas":"坎皮納斯","Curitiba":"庫里奇巴","Dortmund":"多特蒙德","Fortaleza":"福塔萊薩","Frankfurt":"法蘭克福","Gdańsk":"格但斯克","Houston":"休士頓","Indianapolis":"印第安納波利斯","Joinville":"若因維利","Las Vegas":"拉斯維加斯","Lille":"里爾","Lima":"利馬","London":"倫敦","Los Angeles":"洛杉磯","Louisville":"路易維爾","Melbourne":"墨爾本","Mérida":"梅里達","Milwaukee":"密爾瓦基","Monterrey":"蒙特雷","New Orleans":"紐奧良","Nice":"尼斯","Orlando":"奧蘭多","Perth":"伯斯","Pittsburgh":"匹茲堡","Portland":"波特蘭","Prague":"布拉格","Puebla":"普埃布拉","Querétaro":"克雷塔羅","Recife":"累西腓","Rio de Janeiro":"里約熱內盧","Sacramento":"沙加緬度","San Antonio":"聖安東尼奧","San Francisco":"舊金山","San Juan":"聖胡安","Santiago":"聖地牙哥","São Paulo":"聖保羅","Seattle":"西雅圖","Seville":"塞維亞","Stockholm":"斯德哥爾摩","Stuttgart":"斯圖加特","Sydney":"雪梨","Toronto":"多倫多","Turin":"杜林","Utrecht":"烏特勒支","Vancouver":"溫哥華","Tokyo":"東京","Paris":"巴黎","Berlin":"柏林","Madrid":"馬德里","Barcelona":"巴塞隆納","Lisbon":"里斯本","Vienna":"維也納","Helsinki":"赫爾辛基","Copenhagen":"哥本哈根","Oslo":"奧斯陸","Dublin":"都柏林","Honolulu":"檀香山"};
const INT_DECKS={"Alakazam Dudunsparce":"胡地土龍","Alakazam Dusknoir":"胡地魔靈","Alakazam":"胡地","Basic Box":"基礎 BOX","Beedrill":"大針蜂","Crustle":"岩殿居蟹","Cynthia's Garchomp":"竹蘭的烈咬陸鯊","Dhelmise":"破破舵輪","Dragapult":"多龍","Dragapult Blaziken":"火焰雞多龍","Dragapult Dudunsparce":"土龍多龍","Dragapult Dusknoir":"魔靈多龍","Ethan's Typhlosion":"響的火暴獸","Festival Lead":"祭典牌組","Greninja":"甲賀忍蛙","Igglybuff":"寶寶丁","Lopunny Dusknoir":"長耳兔魔靈","Lucario Hariyama":"路卡鐵掌力士","Mega Charizard Y":"超級噴火龍Y","Mega Excadrill":"超級龍頭地鼠","Mega Greninja":"超級甲賀忍蛙","Mega Lucario":"超級路卡利歐","Mega Rayquaza":"超級烈空坐","Mega Starmie":"超級寶石海星","Mega Lopunny":"超級長耳兔","Ogerpon Meganium Arboliva":"厄鬼椪大竺葵奧利瓦","Ogerpon Meganium Hydrapple":"厄鬼椪大竺葵蜜集大蛇","Ogerpon Meganium":"厄鬼椪大竺葵","Other":"其他","Raging Bolt Ogerpon":"猛雷鼓厄鬼椪","Raging Bolt":"猛雷鼓","Rocket's Honchkrow":"火箭隊的烏鴉頭頭","Rocket's Mewtwo":"火箭隊的超夢","Seaking Festival Lead":"金魚王祭典","Sharpedo Toxtricity":"巨牙鯊顫弦蠑螈","Mega Sharpedo":"超級巨牙鯊","Slowking":"呆呆王","Starmie Froslass":"寶石海星雪妖女","Talonflame Dusknoir":"烈箭鷹魔靈","Ursaluna Lunatone":"月月熊月石","Bloodmoon Ursaluna":"月月熊（赫月）","Dragapult Hammer":"錘子多龍","Dragapult Crushing Hammer":"錘子多龍","Mega Lucario Z":"超級路卡利歐Z","Lucario Z Metagross":"金屬路卡（鋼）","Lucario Z Dusknoir":"魔靈路卡（鋼）","Gardevoir":"沙奈朵","Gholdengo":"賽富豪","Gholdengo Solrock":"賽富豪太陽岩","Gholdengo Lunatone":"賽富豪月石","Charizard Pidgeot":"噴火龍大比鳥","N's Zoroark":"N的索羅亞克","Grimmsnarl Froslass":"長毛巨魔雪妖女","Joltik Box":"電電蟲 BOX","Tera Box":"太晶 BOX","Miraidon":"密勒頓","Marnie's Grimmsnarl":"瑪俐的長毛巨魔","Pultnoir":"魔靈多龍","Absol Box":"阿勃梭魯 BOX","Mega Absol":"超級阿勃梭魯","Mega Absol Z":"超級阿勃梭魯Z"};
const INT_CARDS={"Area Zero Underdepths":"零之大空洞","Boss's Orders":"老大的指令","Chien-Pao":"古劍豹","Ciphermaniac's Codebreaking":"暗碼迷的解讀","Crispin":"赤松","Cyrano":"席藍","Energy Switch":"能量轉移","Fezandipiti ex":"吉雉雞ex","Fighting Energy":"基本鬥能量","Glass Trumpet":"玻璃喇叭","Grass Energy":"基本草能量","Hero's Cape":"英雄斗篷","Iron Crown ex":"鐵頭殼ex","Iron Leaves ex":"鐵斑葉ex","Koraidon ex":"故勒頓ex","Latias ex":"拉帝亞斯ex","Lightning Energy":"基本雷能量","Lillie's Clefairy ex":"莉莉艾的皮皮ex","Mega Kangaskhan ex":"超級袋獸ex","Meowth ex":"喵喵ex","Night Stretcher":"夜間擔架","Psychic Energy":"基本超能量","Raging Bolt ex":"猛雷鼓ex","Special Red Card":"特殊紅牌","Talonflame ex":"烈箭鷹ex","Teal Mask Ogerpon ex":"厄鬼椪 碧草面具ex","Ultra Ball":"高級球","Water Energy":"基本水能量","Wellspring Mask Ogerpon ex":"厄鬼椪 水井面具ex","Fire Energy":"基本火能量","Darkness Energy":"基本惡能量","Metal Energy":"基本鋼能量","Fairy Energy":"基本妖精能量","Buddy-Buddy Poffin":"好友寶芬","Nest Ball":"巢穴球","Rare Candy":"神奇糖果","Switch":"寶可夢交替","Pokémon Catcher":"寶可夢捕捉器","Counter Catcher":"反擊捕捉器","Crushing Hammer":"粉碎之錘","Unfair Stamp":"不公印章","Secret Box":"秘密箱","Prime Catcher":"頂尖捕捉器","Maximum Belt":"最大腰帶","Iono":"奇樹","Judge":"裁判","Professor's Research":"博士的研究","Arven":"派帕","Dawn":"小光","Lillie's Determination":"莉莉艾的決意","Lysandre's Trump Card":"弗拉達利的王牌","Brock's Scouting":"小剛的發掘","Team Rocket's Petrel":"火箭隊的拉姆達","Power Protein":"力量蛋白飲","Poké Pad":"寶可平板","Pokégear 3.0":"寶可裝置3.0","Battle Cage":"對戰圓形競技場","Forest of Vitality":"活力森林","Team Rocket's Watchtower":"火箭隊的監視塔","Dragapult ex":"多龍巴魯托ex","Dreepy":"多龍梅西亞","Drakloak":"多龍奇","Duskull":"夜巡靈","Dusclops":"彷徨夜靈","Dusknoir":"黑夜魔靈","Dunsparce":"土龍弟弟","Dudunsparce":"土龍節節","Torchic":"火稚雞","Combusken":"力壯雞","Blaziken":"火焰雞","Blaziken ex":"火焰雞ex","Riolu":"利歐路","Mega Lucario ex":"超級路卡利歐ex","Mega Lucario Z ex":"超級路卡利歐Zex","Beldum":"鐵啞鈴","Metang":"金屬怪","Metagross":"巨金怪","Steven's Beldum":"大吾的鐵啞鈴","Steven's Metang":"大吾的金屬怪","Steven's Metagross ex":"大吾的巨金怪ex","Drilbur":"螺釘地鼠","Mega Excadrill ex":"超級龍頭地鼠ex","Genesect ex":"蓋諾賽克特ex","Shaymin":"謝米","Abra":"凱西","Kadabra":"勇基拉","Alakazam":"胡地","Slowpoke":"呆呆獸","Slowking":"呆呆王","Solrock":"太陽岩","Lunatone":"月石","Mega Greninja ex":"超級甲賀忍蛙ex","Mega Absol ex":"超級阿勃梭魯ex","Mega Absol Z ex":"超級阿勃梭魯Zex","Mega Starmie ex":"超級寶石海星ex","Mega Charizard Y ex":"超級噴火龍Yex","Mega Rayquaza ex":"超級烈空坐ex","Mega Lopunny ex":"超級長耳兔ex","Mega Sharpedo ex":"超級巨牙鯊ex","Mew ex":"夢幻ex","Mimikyu":"謎擬Ｑ","Pikachu ex":"皮卡丘ex","Miraidon ex":"密勒頓ex","Gholdengo ex":"賽富豪ex","Gimmighoul":"索財靈","Charizard ex":"噴火龍ex","Pidgeot ex":"大比鳥ex","Gardevoir ex":"沙奈朵ex","Greninja ex":"甲賀忍蛙ex","N's Zoroark ex":"N的索羅亞克ex","Bloodmoon Ursaluna ex":"月月熊 赫月ex","Academy at Night":"夜間學院","Adventure Lantern":"冒險提燈","Air Balloon":"氣球","Annihilape":"棄世猴","Applin":"啃果蟲","AZ's Tranquility":"AZ的平和","Bayleef":"月桂葉","Bianca's Devotion":"白露的真心","Black Belt's Training":"空手道王的演練","Boomerang Energy":"回力鏢能量","Brave Bangle":"猛攻手鐲","Briar":"白蕾雅","Budew":"含羞苞","Bug Catching Set":"捕蟲組合","Celebi":"時拉比","Chi-Yu":"古玉魚","Chikorita":"菊草葉","Cook":"西餐廚師","Cornerstone Mask Ogerpon ex":"厄鬼椪 礎石面具ex","Crustle":"岩殿居蟹","Dipplin":"裹蜜蟲","Drapion":"龍王蠍","Dudunsparce ex":"土龍節節ex","Dwebble":"石居蟹","Enamorus":"眷戀雲","Energy Recycler":"能量回收器","Enriching Energy":"富裕能量","Eri":"枇琶","Ethan's Ho-Oh ex":"阿響的鳳王ex","Festival Grounds":"祭典會場","Flutter Mane":"振翼髮","Genesect":"蓋諾賽克特","Gladion's Final Battle":"格拉吉歐的決戰","Goldeen":"角金魚","Gravity Gemstone":"重力之玉","Gravity Mountain":"引力山岳","Grookey":"敲音猴","Growing Grass Energy":"增強【草】能量","Hand Trimmer":"手部修剪器","Handheld Fan":"手持循環扇","Hydrapple ex":"蜜集大蛇ex","Iron Thorns ex":"鐵荊棘ex","Jamming Tower":"阻礙之塔","Jirachi ex":"基拉祈ex","Jumbo Ice Cream":"超大冰淇淋","Kieran":"烏栗","Kyurem":"酋雷姆","Lana's Aid":"水蓮的照顧","Legendary Pyroduct":"傳說的熔岩洞","Lillie's Pearl":"莉莉艾的珍珠","Lucky Helmet":"幸運頭盔","Lumiose City":"密阿雷市","Mega Skarmory ex":"超級盔甲鳥ex","Meganium":"大竺葵","Mist Energy":"薄霧能量","Moltres":"火焰鳥","Munkidori":"願增猿","Nighttime Mine":"夜間礦山","Passimian":"投擲猴","Pecharunt":"桃歹郎","Pokémon Center Lady":"寶可夢中心的姐姐","Precious Trolley":"貴重手推車","Prism Energy":"稜鏡能量","Psyduck":"可達鴨","Rabsca":"蟲甲聖","Rellor":"蟲滾泥","Risky Ruins":"險惡廢墟","Rosa's Encouragement":"鳴依的勉勵","Sacred Ash":"聖灰","Seaking":"金魚王","Smoochum":"迷唇娃","Spiky Energy":"扣殺能量","Surfer":"衝浪手","Tapu Bulu":"卡璞・哞哞","Tapu Koko ex":"卡璞・鳴鳴ex","Tasty Rice Ball":"美味飯糰","Team Rocket's Factory":"火箭隊的工廠","Team Rocket's Transceiver":"火箭隊的接收器","Telepathic Psychic Energy":"感應【超】能量","Tera Orb":"太晶珠","Thwackey":"啪咚猴","Tool Scrapper":"道具拆除器","Wondrous Patch":"奇跡修正檔","Xerosic's Machinations":"庫瑟洛斯奇的企圖","Zeraora":"捷拉奧拉","Hilda":"鬥子","N's Plan":"N的謀劃"};
const INT_TYPES={regional:"區域賽（R賽）",special:"特別賽（SPE）",worlds:"世界賽（WCS）",international:"國際賽（IC）"};
const INT_DIVISIONS={JR:"孩童組",SR:"少年組",MA:"大師組"};
const intNorm=s=>String(s??"").trim().replace(/[’‘]/g,"'").replace(/\s+/g," ");
const intLookup=(dict,s)=>{const k=intNorm(s);return Object.hasOwn(dict,k)?dict[k]:null;};
function intDeckLabel(s){const k=intNorm(s);return intLookup(INT_DECKS,k)||k||"尚未辨識";}
function intCardLabel(s){const k=intNorm(s),basic=k.replace(/^Basic /i,"");return intLookup(INT_CARDS,k)||intLookup(INT_CARDS,basic)||(k?k+"（待對照）":"未知卡名");}
function intEventLabel(e){const city=intNorm(e.city),country=intNorm(e.country).toUpperCase(),type=intNorm(e.type).toLowerCase();const cn=intLookup(INT_COUNTRIES,country)||(country?country+"（待對照）":""),ct=intLookup(INT_CITIES,city)||(city?city+"（待對照）":"未知城市");let kind=intLookup(INT_TYPES,type)||(type?type+"（待對照）":"賽事");if(type==="international"){if(city==="São Paulo")kind="拉丁美洲國際賽（LAIC）";else if(city==="London")kind="歐洲國際賽（EUIC）";else if(country==="US")kind="北美洲國際賽（NAIC）";else if(country==="AU")kind="大洋洲國際賽（OCIC）";}return (cn?cn+"－":"")+ct+kind;}
let intEvents=[],intData=null,intRounds=new Map(),intNames=[],intTicket=0,intBusy=false,intRankLimit=100;
let intBrowse=null,intBrowsePage=0,intPreviewCache=new Map(),intReturnScroll=0;
const INT_PREVIEW_PAGE=16;
let intPreviewSerial=0,intPreviewQueue=Promise.resolve(),intPreviewInflight=new WeakMap(),intPreviewBatchAbort=null;
const ipct=(n,d)=>d>0&&Number.isFinite(n)?(100*n/d).toFixed(1)+"%":"—";
const inum=n=>n==null?"—":Number(n).toLocaleString("zh-TW");
const iwlt=r=>[r.wins,r.losses,r.ties].map(inum).join("／");
const intPlaceOrder=x=>x.placement==null?Number.POSITIVE_INFINITY:Number(x.placement);
const intPlaceLabel=x=>x.placement==null?(Number(x.dqed)===1?"取消資格（DQ）":"尚無名次"):inum(x.placement);
const intPlaceTitle=x=>x.placement==null?intPlaceLabel(x):"第 "+inum(x.placement)+" 名";
function intPlayerName(x){return intNorm(x.name)||"來源未提供姓名";}
function intPlayerCountry(x){const code=intNorm(x.country).toUpperCase();if(!code)return "國家未提供";if(Object.hasOwn(INT_COUNTRIES,code))return INT_COUNTRIES[code];try{if(/^[A-Z]{2}$/.test(code)){const label=new Intl.DisplayNames(["zh-TW"],{type:"region",fallback:"none"}).of(code);if(label)return label;}}catch{}return code;}
function intPlayerSearch(x,q){return !q||[x.name,x.country,intPlayerCountry(x),intPlayerName(x),x.placement,intPlaceLabel(x),x.deck_name,x.deck_id,intDeckLabel(x.deck_name)].join(" ").toLowerCase().includes(q);}
function intBrowseRows(){const q=$("intBrowseSearch").value.trim().toLowerCase();return intMembers(intData,intBrowse).filter(x=>intPlayerSearch(x,q));}
function intSyncBrowsePager(count){if(count===undefined)count=intData&&intBrowse?intBrowseRows().length:0;const max=Math.max(1,Math.ceil(count/INT_PREVIEW_PAGE));intBrowsePage=Math.max(0,Math.min(intBrowsePage,max-1));const label="第 "+(intBrowsePage+1)+"／"+max+" 頁";for(const id of ["intBrowsePage","intBrowsePageBottom"])$(id).textContent=label;for(const id of ["intBrowsePrev","intBrowsePrevBottom"])$(id).disabled=intBusy||intBrowsePage===0;for(const id of ["intBrowseNext","intBrowseNextBottom"])$(id).disabled=intBusy||intBrowsePage>=max-1;$("intBrowseSearch").disabled=intBusy;}
function iwin(r){const w=Number(r.wins),l=Number(r.losses),t=Number(r.ties);return w+l+t>0?(w+t/2)/(w+l+t):null;}
function igroups(rows,main){const m=new Map();for(const r of rows){const k=main?(r.sup_identifier||r.identifier):r.identifier;if(!m.has(k))m.set(k,{id:k,name:main?(r.sup_name||r.name):r.name,players:0,day2s:0,wins:0,losses:0,ties:0});for(const key of ["players","day2s","wins","losses","ties"])m.get(k)[key]+=Number(r[key]||0);}return [...m.values()];}
function imatches(rounds,byId){const m=new Map();let valid=0,ignored=0;const push=(a,b,k)=>{const id=JSON.stringify([a,b]);if(!m.has(id))m.set(id,{a,b,wins:0,losses:0,ties:0});m.get(id)[k]++;};for(const rs of rounds)for(const r of rs){const a=String(r.player1??""),b=String(r.player2??""),w=String(r.winner??""),ad=byId.get(a),bd=byId.get(b);if(Number(r.completed)!==1||!a||!b||b==="0"||a===b||!ad||!bd||!["0",a,b].includes(w)){ignored++;continue;}valid++;push(ad,bd,w==="0"?"ties":w===a?"wins":"losses");push(bd,ad,w==="0"?"ties":w===b?"wins":"losses");}return {rows:[...m.values()],valid,ignored};}
async function intCall(action,p={},signal=null){await refreshCredential();if(!canResearch()||!credential?.Authorization)throw Error("需要授權會員登入");const r=await fetch(BASE+"/functions/v1/international-research",{method:"POST",headers:{apikey:PUB,"Content-Type":"application/json",...credential},body:JSON.stringify({action,...p}),signal:signal&&typeof AbortSignal.any==="function"?AbortSignal.any([signal,AbortSignal.timeout(40000)]):AbortSignal.timeout(40000)});const v=await r.json();if(!r.ok)throw Error(v.error||"HTTP "+r.status);return v;}
function intLock(v){intBusy=v;for(const id of ["intReload","intSeason","intEvent","intDivision","intLoad","intRefresh","intRoundLoad","intAllRounds","intBrowsePrev","intBrowseNext","intBrowseBack","intBrowseRetry","intBrowseSearch"])$(id).disabled=v;intSyncBrowsePager();for(const b of $("intBrowseGrid").querySelectorAll("button[data-published]"))b.disabled=v||b.dataset.published!=="1";}
function intClear(){if(typeof visitDetailClear==="function")visitDetailClear("INT");intPreviewSerial++;intPreviewBatchAbort?.abort();intPreviewBatchAbort=null;$("intUnavailable").hidden=true;$("intUnavailableLinks").replaceChildren();$("intBrowseSearch").value="";$("intSearch").value="";intTicket++;intData=null;intRounds.clear();intNames=[];intRankLimit=100;intBrowse=null;intBrowsePage=0;intPreviewCache.clear();$("intBrowsePanel").hidden=true;$("intRankTable").hidden=false;$("intBrowseGrid").replaceChildren();$("intBrowseStatus").textContent="";$("intResult").hidden=true;$("intCardPanel").hidden=true;for(const id of ["intMetrics","intLinks","intMetaRows","intRankRows","intMatchRows","intCardRows","intRound","intDeck"])$(id).replaceChildren();$("intStatus").textContent="請讀取所選賽事。";}
function intReset(){intZoomClose();intClear();intEvents=[];$("intSeason").replaceChildren();$("intEvent").replaceChildren();$("intStatus").textContent="";intLock(false);}
function intOptions(prefer){const rows=intEvents.filter(x=>x.season===Number($("intSeason").value)).sort((a,b)=>String(b.utc_start).localeCompare(String(a.utc_start)));$("intEvent").replaceChildren(...rows.map(x=>new Option(intEventLabel(x)+" ｜ "+x.date,String(x.id))));if(rows.some(x=>x.id===Number(prefer)))$("intEvent").value=String(prefer);}
async function intList(refresh=false){if(intBusy||!canResearch())return;const t=++intTicket,e=sessionEpoch,ok=()=>t===intTicket&&e===sessionEpoch&&canResearch();intLock(true);$("intStatus").textContent="讀取賽事清單…";try{const v=await intCall("tournaments",{refresh});if(!ok())return;const old=$("intEvent").value,season=$("intSeason").value;intEvents=v.data.filter(x=>Number(x.started)===1||Number(x.completed)===1);const ss=[...new Set(intEvents.map(x=>x.season))].sort((a,b)=>b-a);$("intSeason").replaceChildren(...ss.map(x=>new Option(x+" 賽季",String(x))));if(ss.includes(Number(season)))$("intSeason").value=season;intOptions(old||82);if(intData&&Number($("intEvent").value)!==intData.id)intClear();$("intStatus").textContent=(v.warning||"已收錄 "+intEvents.length+" 場")+"｜"+new Date(v.fetched_at).toLocaleString("zh-TW");}catch(e){if(ok())$("intStatus").textContent=e.message;}finally{if(ok())intLock(false);}}
function internationalOnPage(){if(canResearch()&&!intEvents.length&&!intBusy)intList();}
function intMetric(label,value){const d=elem("div",undefined,"metric");d.append(elem("span",label),elem("strong",value));return d;}
function intLink(label,url){const a=elem("a",label);try{const u=new URL(url);if(u.protocol==="https:"&&!u.username&&!u.password&&["labs.limitlesstcg.com","rk9.gg"].includes(u.hostname))a.href=u.href;}catch{}a.target="_blank";a.rel="noopener noreferrer";return a;}
function intTab(tab){if(intBusy)return;intSetTab(tab);}
function intSetTab(tab){for(const k of ["Meta","Rank","Match"])$("int"+k+"Panel").hidden=k!==tab;document.querySelectorAll("[data-int-tab]").forEach(b=>b.classList.toggle("active",b.dataset.intTab===tab));}
async function intLoad(refresh=false,markVisit=false){if(intBusy||!canResearch())return;const id=Number($("intEvent").value),division=$("intDivision").value;if(!id)return;intClear();const t=intTicket,e=sessionEpoch,ok=()=>t===intTicket&&e===sessionEpoch&&canResearch();intLock(true);$("intStatus").textContent="讀取國際賽事…";try{const p={id,division,refresh},d=await intCall("details",p);if(!ok())return;const missing=d.data?.players===null&&d.data?.round===null;const s=await intCall("standings",missing?{...p,refresh:true}:p);if(!ok())return;if(missing){intShowUnavailable(id,division,d.data,s.data);return;}const a=Number(d.data.decklists)===1?await intCall("decks",p):{data:[],fetched_at:d.fetched_at};if(!ok())return;intData={id,division,detail:d.data,standings:s.data,decks:a.data,at:[d.fetched_at,s.fetched_at,a.fetched_at].sort()[0]};intRender();if(activePage==="internationalDetail"&&String(id)===$("intEvent").value&&division===$("intDivision").value&&typeof visitDetail==="function")visitDetail("INT",id,division,markVisit);$("intStatus").textContent=[d.warning,s.warning,a.warning].filter(Boolean).join("；")||"讀取完成";}catch(e){if(ok())$("intStatus").textContent="讀取失敗："+e.message;}finally{if(ok())intLock(false);}}
function intShowUnavailable(id,division,d,standings){const event=intEvents.find(x=>x.id===id)||d;const title=intEventLabel({...d,...event})+"｜"+INT_DIVISIONS[division];$("intUnavailableTitle").textContent=title;$("intUnavailableText").textContent=standings.length?"來源有部分排名，但未提供本組參賽人數與輪次；為避免錯誤統計，暫不顯示分析。可查看原始排名。":"來源目前未提供本組排名、參賽人數及輪次，不代表本組未舉辦。請切換其他組別，或稍後重新讀取。";$("intStatus").textContent="本組來源資料尚未收錄";$("intUnavailableLinks").replaceChildren(intLink("Limitless Labs 原始排名","https://labs.limitlesstcg.com/"+String(id).padStart(4,"0")+"/"+division+"/standings"));$("intUnavailable").hidden=false;$("intResult").hidden=true;}
function intRender(){const s=intData,d=s.detail,published=s.standings.filter(x=>Number(x.decklist)===1).length,classified=s.decks.reduce((n,x)=>n+Number(x.players||0),0);$("intMetrics").replaceChildren(intMetric("參賽人數（來源）",inum(d.players)),intMetric("排名收錄",inum(s.standings.length)),intMetric("牌組公開",Number(d.decklists)===1?inum(published):"尚未公布"),intMetric("第二天晉級",inum(s.standings.filter(x=>Number(x.day2)===1).length)));$("intMeta").textContent=[intEventLabel({...d,...(intEvents.find(x=>x.id===s.id)||{})}),INT_DIVISIONS[s.division],d.date,Number(d.completed)===1?"賽事已結束":"尚未結束","快取最早更新："+new Date(s.at).toLocaleString("zh-TW")].join(" ｜ ");$("intCoverage").textContent=Number(d.decklists)!==1?"來源尚未公布牌組，暫不推算使用率。":"已辨識 "+classified+"／"+d.players+" 人；使用率分母為來源參賽人數。";$("intLinks").replaceChildren(intLink("Limitless Labs 原始資料","https://labs.limitlesstcg.com/"+String(s.id).padStart(4,"0")+"/"+s.division+"/standings"));if(/^[A-Za-z0-9-]{1,60}$/.test(d.rk9_id||""))$("intLinks").append(intLink("RK9 原始配對","https://rk9.gg/pairings/"+d.rk9_id));$("intRound").replaceChildren(...Array.from({length:d.round},(_,i)=>new Option("第 "+(i+1)+" 輪",String(i+1))));$("intResult").hidden=false;intMeta();intRanks();intMatch();intSetTab("Meta");}
function intRow(root,values){const tr=elem("tr");for(const v of values)tr.append(elem("td",String(v)));root.append(tr);return tr;}
function intMeta(){if(!intData)return;const rows=igroups(intData.decks,$("intGroup").value==="main"),sort=$("intSort").value;const k=x=>sort==="win"?(iwin(x)??-1):sort==="day2"?(x.players?x.day2s/x.players:-1):x.players;rows.sort((a,b)=>k(b)-k(a)||b.players-a.players);const root=$("intMetaRows");root.replaceChildren();for(const x of rows){const tr=intRow(root,["",inum(x.players),ipct(x.players,intData.detail.players),inum(x.day2s),ipct(x.day2s,x.players),iwlt(x),iwin(x)==null?"—":ipct(iwin(x),1)]);const b=elem("button",intDeckLabel(x.name)+" ↗","intl-deck-link");b.type="button";b.title="查看此類型的個別牌組";b.onclick=()=>intBrowseOpen(x,$("intGroup").value==="main");tr.firstElementChild.append(b);if(x.players<10)tr.firstElementChild.append(elem("small","（小樣本）","muted"));}}
function intMembers(data,group){if(group.all)return [...data.standings].sort((a,b)=>intPlaceOrder(a)-intPlaceOrder(b));const ids=new Set(data.decks.filter(r=>String(group.main?(r.sup_identifier||r.identifier):r.identifier)===String(group.id)).map(r=>String(r.identifier)));return data.standings.filter(x=>ids.has(String(x.deck_id))).sort((a,b)=>intPlaceOrder(a)-intPlaceOrder(b));}
function intImageURL(c,size=""){const set=String(c.set??"").toUpperCase(),number=String(c.number??"").trim();if(!/^[A-Z0-9]{2,10}$/.test(set)||!/^[A-Za-z0-9]{1,12}$/.test(number))return "";const n=/^\d+$/.test(number)?number.padStart(3,"0"):number;return "https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/"+set+"/"+set+"_"+n+"_R_EN"+size+".png";}
function intCardImage(c,small=false){const image=elem("img");image.alt=intCardLabel(c.name);image.loading="lazy";image.decoding="async";const u=intImageURL(c,small?"_XS":"");const holder=elem("div",undefined,"intl-image-wrap");if(u){image.src=u;image.onerror=()=>{if(!small&&image.dataset.tried!=="1"){image.dataset.tried="1";image.src=intImageURL(c,"_XS");return;}image.remove();holder.classList.add("intl-image-missing");holder.prepend(elem("small",intCardLabel(c.name)));};holder.append(image);}else{holder.classList.add("intl-image-missing");holder.append(elem("small",intCardLabel(c.name)));}holder.append(elem("span","×"+c.count,"intl-card-qty"));return holder;}
function intCompleteDeck(d){const kinds=["pokemon","trainer","energy"];return kinds.every(k=>Array.isArray(d?.[k])&&d[k].every(c=>typeof c.name==="string"&&Number.isInteger(c.count)&&c.count>0))&&kinds.flatMap(k=>d[k]).reduce((n,c)=>n+c.count,0)===60;}
async function intFetchDeck(x,s){
 const id=String(x.tp_id);if(s===intData&&intPreviewCache.has(id))return intPreviewCache.get(id);
 let pending=intPreviewInflight.get(s);if(!pending){pending=new Map();intPreviewInflight.set(s,pending);}
 if(pending.has(id))return pending.get(id);
 const job=(async()=>{const v=await intCall("deck",{id:s.id,division:s.division,player:Number(x.tp_id)}),d=v.data;
 if(!intCompleteDeck(d))throw Error("來源未提供完整60張牌組");
 if(s===intData&&canResearch())intPreviewCache.set(id,d);return d;})();
 pending.set(id,job);try{return await job;}finally{if(pending.get(id)===job)pending.delete(id);}
}
function intBrowseOpen(x,main){if(intBusy||!intData)return;intBrowse={id:x.id,name:x.name,main};intBrowsePage=0;$("intBrowsePanel").hidden=false;$("intRankTable").hidden=true;$("intCardPanel").hidden=true;intSetTab("Rank");intBrowseRender();$("intBrowsePanel").scrollIntoView({block:"start"});intBrowseLoad();}
function intBrowseClose(){if(intBusy)return;intBrowse=null;$("intBrowsePanel").hidden=true;$("intBrowseGrid").replaceChildren();$("intRankTable").hidden=false;$("intCardPanel").hidden=true;intSetTab("Meta");$("intMetaPanel").scrollIntoView({block:"start"});}
function intBrowseRender(){
 if(!intBrowse||!intData)return [];
 const all=intBrowseRows(),count=all.length,published=all.filter(x=>Number(x.decklist)===1).length;
 intSyncBrowsePager(count);
 const rows=all.slice(intBrowsePage*INT_PREVIEW_PAGE,(intBrowsePage+1)*INT_PREVIEW_PAGE);
 $("intBrowseTitle").textContent=intBrowse.all?"排名與牌組":intDeckLabel(intBrowse.name)+"｜個別牌組";
 $("intBrowseInfo").textContent="共 "+inum(count)+" 位選手，"+inum(published)+" 副已公布；依排名排列。每頁 "+INT_PREVIEW_PAGE+" 位。";
 const grid=$("intBrowseGrid");grid.replaceChildren();
 for(const x of rows){
  const d=elem("article",undefined,"intl-deck-tile");
  const header=elem("div",undefined,"intl-deck-tile-header");header.append(elem("strong",intPlaceTitle(x)),elem("span",intDeckLabel(x.deck_name),"muted"));
  const identity=elem("div",undefined,"intl-player-identity"),name=elem("strong",intPlayerName(x),"intl-player-name"),country=elem("span",intPlayerCountry(x),"intl-player-country");
  country.title=intNorm(x.country)||"來源未提供國家";identity.append(name,country);
  d.append(header,identity,elem("div",iwlt(x)+"（勝／敗／和）","muted"));
  const preview=elem("div",undefined,"intl-deck-mini");preview.dataset.player=String(x.tp_id);preview.dataset.editorName=intEventEditorName(x,intData);preview.dataset.zoomTitle=intPlaceTitle(x)+"｜"+intPlayerName(x)+"｜"+intDeckLabel(x.deck_name);
  const cards=intPreviewCache.get(String(x.tp_id));if(cards)intMiniFill(preview,cards);else{preview.append(elem("small",Number(x.decklist)===1?"等待載入縮圖（可點擊讀取）":"牌組尚未公布","muted"));if(Number(x.decklist)===1)intBindZoom(preview,()=>intZoomPending(preview,x,intData));}
  d.append(preview);if(typeof prAction==="function")d.append(prAction(x,{event_id:intData.id,division:intData.division,event:intEvents.find(e=>Number(e.id)===Number(intData.id))||intData.detail,standing:x}));grid.append(d);
 }
 if(!rows.length)grid.append(elem("p","沒有符合搜尋條件的選手","muted browser-empty"));return rows;
}
let intZoomRequest=0;
function intZoomClose(){intZoomRequest++;const dialog=$("intDeckZoom");if(dialog.open)dialog.close();intZoomClear();$("intDeckZoomTitle").textContent="牌組構圖";}
function intZoomClear(){for(const id of ["intDeckZoomGrid","intDeckZoomActions","intDeckZoomCards","intDeckZoomRows"])$(id).replaceChildren();}
function intBindZoom(root,action){root.classList.add("intl-zoom-trigger");root.setAttribute("role","button");root.tabIndex=0;root.setAttribute("aria-label","放大牌組構圖："+(root.dataset.zoomTitle||"完整牌組"));root.title="點擊放大整副牌組";root.onclick=action;root.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();action();}};}
async function intZoomPending(root,x,s){
 if(!s||s!==intData||!canResearch()||intBusy||Number(x.decklist)!==1||root.dataset.zoomPending==="1")return;
 const ticket=++intZoomRequest,epoch=sessionEpoch;
 const ok=()=>ticket===intZoomRequest&&epoch===sessionEpoch&&s===intData&&canResearch()&&activePage==="internationalDetail"&&root.isConnected;
 root.dataset.zoomPending="1";root.replaceChildren(elem("small","讀取完整牌組…","muted"));
 try{const d=await intFetchDeck(x,s);if(!ok())return;intMiniFill(root,d);intZoomOpen(d,root.dataset.zoomTitle,root.dataset.editorName);}
 catch(e){if(ok())root.replaceChildren(elem("small","讀取失敗："+e.message+"；可再點擊讀取","muted"));}
 finally{delete root.dataset.zoomPending;}
}
function intEventEditorName(x,s){
 return edEventName(intDeckLabel(x.deck_name),s.division,x.placement,s.detail?.date||s.detail?.utc_start);
}
function intZoomOpen(d,label,editorName){
 if(!canResearch()||!intCompleteDeck(d))return;
 intZoomRequest++;const epoch=sessionEpoch,open=()=>{
  if(epoch!==sessionEpoch||!canResearch())return;
  const dialog=$("intDeckZoom"),grid=$("intDeckZoomGrid");
  $("intDeckZoomTitle").textContent=label||"完整牌組構圖";
  const cards=[...d.pokemon,...d.trainer,...d.energy];intZoomClear();
  for(const c of cards){
   const name=intCardLabel(c.name),print=[c.set,c.number].filter(Boolean).join(" ");
   const art=intCardImage(c);art.title=name+"｜"+c.count+" 張";grid.append(art);
   const tile=elem("div",undefined,"cardline intl-zoom-card"),individual=intCardImage(c);
   const image=individual.querySelector("img");
   if(image){image.title="放大卡圖";image.tabIndex=0;image.setAttribute("role","button");image.setAttribute("aria-label","放大 "+name);image.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();image.click();}};}
   tile.append(individual,elem("strong",name,"card-name"),elem("span",print,"intl-zoom-print"));
   $("intDeckZoomCards").append(tile);intRow($("intDeckZoomRows"),[name,print,c.count]);
  }
  $("intDeckZoomDetails").open=false;
  if(typeof liveSourceActions==="function")liveSourceActions($("intDeckZoomActions"),d,editorName||label||"國際賽事牌組");
  $("intDeckZoomCount").textContent=cards.reduce((n,c)=>n+c.count,0)+"／60 張｜"+cards.length+" 種卡牌";
  if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
 };
 return typeof navDialog==="function"?navDialog("intDeckZoom",open):open();
}
function intMiniFill(root,d){
 root.replaceChildren();for(const c of [...d.pokemon,...d.trainer,...d.energy])root.append(intCardImage(c,true));
 intBindZoom(root,()=>intZoomOpen(d,root.dataset.zoomTitle,root.dataset.editorName));
}
$("intDeckZoomClose").onclick=intZoomClose;
$("intDeckZoom").addEventListener("click",e=>{if(e.target===$("intDeckZoom")){const r=$("intDeckZoom").getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)intZoomClose();}});
$("intDeckZoom").addEventListener("close",()=>{if(!$("intDeckZoom").open){intZoomRequest++;intZoomClear();}});
function intBrowseLoad(){
 if(intBusy||!intData||!intBrowse||activePage!=="internationalDetail")return;
 intPreviewBatchAbort?.abort();const controller=new AbortController();intPreviewBatchAbort=controller;
 const s=intData,t=intTicket,g=intBrowse,p=intBrowsePage,e=sessionEpoch,serial=++intPreviewSerial;
 const rows=intBrowseRender(),ok=()=>serial===intPreviewSerial&&s===intData&&t===intTicket&&g===intBrowse&&p===intBrowsePage&&e===sessionEpoch&&canResearch()&&activePage==="internationalDetail"&&!$("intBrowsePanel").hidden&&!$("intRankPanel").hidden;
 const wanted=rows.filter(x=>Number(x.decklist)===1),status=$("intBrowseStatus");
 if(!wanted.length){status.textContent="本頁沒有已公開牌組。";return;}
 const previews=new Map([...$("intBrowseGrid").querySelectorAll("[data-player]")].map(el=>[el.dataset.player,el]));
 const done=()=>wanted.filter(x=>intPreviewCache.has(String(x.tp_id))).length;
 const work=async()=>{
  if(!ok())return;
  let failed=0,stopped=false;
  const missing=wanted.filter(x=>!intPreviewCache.has(String(x.tp_id))),unpublished=new Set();
  if(missing.length){
   status.textContent="批次讀取已收錄牌組…";
   while(intBusy&&ok())await new Promise(r=>setTimeout(r,150));
   if(!ok())return;
   try{
    const players=missing.map(x=>Number(x.tp_id)),allowed=new Set(players);
    const v=await intCall("deck_batch_cached",{id:s.id,division:s.division,players},controller.signal);
    if(!ok())return;
    if(!Array.isArray(v.data)||!Array.isArray(v.missing)||!Array.isArray(v.unpublished))throw Error("批次回應格式異常");
    for(const row of v.data){if(!allowed.has(row.player)||!intCompleteDeck(row.deck))continue;const key=String(row.player);intPreviewCache.set(key,row.deck);const preview=previews.get(key);if(preview)intMiniFill(preview,row.deck);}
    for(const id of v.unpublished){if(!allowed.has(id))continue;const key=String(id);unpublished.add(key);const preview=previews.get(key);if(preview)preview.replaceChildren(elem("small","牌組尚未確認公開","muted"));}
   }catch(err){if(ok())status.textContent="批次快取讀取失敗："+err.message+"；可按重新讀取縮圖。";return;}
  }
  if(!ok())return;
  status.textContent="已載入 "+done()+"／"+wanted.length+" 副牌組；未收錄牌組每批最多 4 副補讀。";
  // Only actual cache misses reach the bounded, paced source lookup.
  const pending=wanted.filter(x=>!intPreviewCache.has(String(x.tp_id))&&!unpublished.has(String(x.tp_id)));
  if(!pending.length){status.textContent="本頁已載入 "+done()+"／"+wanted.length+" 副牌組。"+(done()<wanted.length?"可按重新讀取縮圖。":"");return;}
  const sourceWork=async()=>{
   const batchSize=4;
   for(let i=0;i<pending.length;i+=batchSize){
    if(!ok()||stopped)return;
    while(intBusy&&ok())await new Promise(r=>setTimeout(r,150));
    if(!ok())return;
    const batch=pending.slice(i,i+batchSize);
    // One row at a time: at most four automatic source requests in flight.
    await Promise.all(batch.map(async x=>{
     const key=String(x.tp_id),preview=previews.get(key);
     if(!ok()||!preview||stopped)return;
     if(intPreviewCache.has(key)){intMiniFill(preview,intPreviewCache.get(key));return;}
     preview.replaceChildren(elem("small","讀取未收錄牌組…","muted"));
     try{const d=await intFetchDeck(x,s);if(!ok())return;intMiniFill(preview,d);}
     catch(err){
      if(!ok())return;
      failed++;const message=String(err?.message||err);
      preview.replaceChildren(elem("small","縮圖讀取失敗："+message,"muted"));
      if(/429|timeout|aborted|逾時|HTTP 403|HTTP 503|正在更新|容量保護|Too Many Requests|rate.limit|Forbidden|Service Unavailable/i.test(message))stopped=true;
     }
     if(ok())status.textContent="已載入 "+done()+"／"+wanted.length+" 副牌組"+(failed?"，"+failed+" 副失敗":"")+"。";
    }));
    if(!ok()||stopped)break;
    if(i+batchSize<pending.length)await new Promise(r=>setTimeout(r,900));
   }
   if(ok()){
    if(stopped)for(const x of pending){const key=String(x.tp_id),preview=previews.get(key);if(preview&&!intPreviewCache.has(key)&&preview.textContent.includes("等待載入縮圖"))preview.replaceChildren(elem("small","來源暫時限制，已暫停補讀","muted"));}
    status.textContent="本頁已載入 "+done()+"／"+wanted.length+" 副牌組。"+(stopped?"來源暫時限制、更新中或逾時；已停止後續批次。":failed?"部分縮圖未能讀取；":"")+(done()<wanted.length?"可按重新讀取縮圖。":"");
   }
  };
  // Only external/missing deck reads share the paced queue. Cache-only batches never wait behind them.
  intPreviewQueue=intPreviewQueue.catch(()=>{}).then(sourceWork);
  return intPreviewQueue;
 };
 return work().catch(err=>{if(ok())status.textContent="縮圖讀取失敗："+err.message;}).finally(()=>{if(intPreviewBatchAbort===controller)intPreviewBatchAbort=null;});
}
function intRanks(){if(!intData)return;const q=$("intSearch").value.trim().toLowerCase(),rows=intData.standings.filter(x=>!q||intPlayerSearch(x,q)).sort((a,b)=>intPlaceOrder(a)-intPlaceOrder(b));const root=$("intRankRows");root.replaceChildren();for(const x of rows.slice(0,intRankLimit)){const tr=intRow(root,[intPlaceLabel(x),intPlayerName(x),intPlayerCountry(x),intDeckLabel(x.deck_name),iwlt(x),inum(x.points),Number(x.day2)===1?"是":"—"]);const td=elem("td");if(typeof prAction==="function")td.append(prAction(x,{event_id:intData.id,division:intData.division,event:intEvents.find(e=>Number(e.id)===Number(intData.id))||intData.detail,standing:x}));if(Number(x.decklist)===1&&Number(intData.detail.decklists)===1){const b=elem("button","查看牌組");b.onclick=()=>intCard(x);td.append(b);}else td.textContent="未公布";tr.append(td);}$("intMore").hidden=rows.length<=intRankLimit;}
async function intCard(x){if(intBusy||!intData)return;const s=intData,t=intTicket,e=sessionEpoch,ok=()=>t===intTicket&&s===intData&&e===sessionEpoch&&canResearch();intReturnScroll=window.scrollY;intLock(true);$("intCardPanel").hidden=false;$("intCardRows").replaceChildren();$("intCardTitle").textContent=intPlaceTitle(x)+"｜"+intPlayerName(x)+"｜"+intPlayerCountry(x)+"｜"+intDeckLabel(x.deck_name);$("intCardStatus").textContent="讀取中…";try{const d=await intFetchDeck(x,s);if(!ok())return;let total=0;for(const [key,label] of [["pokemon","寶可夢"],["trainer","訓練家"],["energy","能量"]]){const rows=d[key]||[],n=rows.reduce((sum,c)=>sum+Number(c.count),0);total+=n;$("intCardRows").append(elem("h4",label+"（"+n+" 張）"));const box=elem("div",undefined,"intl-card-grid");for(const c of rows){const d=elem("div",undefined,"intl-card-line");d.append(intCardImage(c),elem("strong",intCardLabel(c.name)),elem("div",[c.set,c.number].filter(Boolean).join(" "),"muted"));d.title=c.name;box.append(d);}$("intCardRows").append(box);}if(typeof liveSourceActions==="function")liveSourceActions($("intCardRows"),d,intEventEditorName(x,s));$("intCardStatus").textContent=total+"／60 張｜英文原始印刷卡圖＋繁中卡名；缺圖保留卡名及張數。名稱翻譯不代表卡牌效果或印刷版本已核對。";$("intCardPanel").scrollIntoView({block:"start"});}catch(e){if(ok())$("intCardStatus").textContent=e.message;}finally{if(ok())intLock(false);}}
async function intRoundsLoad(all=false){if(intBusy||!intData)return;const s=intData,t=intTicket,e=sessionEpoch,ok=()=>t===intTicket&&e===sessionEpoch&&s===intData&&canResearch();const rounds=all?Array.from({length:s.detail.round},(_,i)=>i+1):[Number($("intRound").value)];intLock(true);try{for(const round of rounds){if(!ok())return;if(!round||intRounds.has(round))continue;$("intMatchStatus").textContent="讀取第 "+round+" 輪…";const v=await intCall("round",{id:s.id,division:s.division,round});if(!ok())return;intRounds.set(round,v.data);intMatch();if(all)await new Promise(r=>setTimeout(r,900));}}catch(e){if(ok())$("intMatchStatus").textContent+="；停止："+e.message;}finally{if(ok())intLock(false);}}
function intMatch(){if(!intData)return;const s=intData,ids=new Map(s.decks.filter(x=>x.identifier!=="other").map(x=>[String(x.identifier),x.name])),map=new Map();for(const x of s.standings)if(ids.has(String(x.deck_id)))map.set(String(x.tp_id),ids.get(String(x.deck_id)));const z=imatches([...intRounds.values()],map);intNames=z.rows;const old=$("intDeck").value,names=[...new Set(z.rows.map(x=>x.a))].sort();$("intDeck").replaceChildren(...names.map(x=>new Option(intDeckLabel(x),x)));if(names.includes(old))$("intDeck").value=old;$("intMatchStatus").textContent=intRounds.size?"已讀取 "+intRounds.size+"／"+s.detail.round+" 輪；有效對戰 "+z.valid+" 場，排除 "+z.ignored+" 場":"尚未讀取輪次。";intMatchRows();}
function intMatchRows(){const root=$("intMatchRows");root.replaceChildren();for(const x of intNames.filter(x=>x.a===$("intDeck").value).sort((a,b)=>(b.wins+b.losses+b.ties)-(a.wins+a.losses+a.ties))){const n=x.wins+x.losses+x.ties;intRow(root,[intDeckLabel(x.b),x.wins,x.losses,x.ties,n+(n<10?"（小樣本）":""),ipct(x.wins+x.ties/2,n)]);}}
$("intReload").onclick=()=>intList(role==="admin");$("intLoad").onclick=()=>intLoad();$("intRefresh").onclick=()=>intLoad(true);$("intSeason").onchange=()=>{intOptions();intClear();};$("intEvent").onchange=intClear;$("intDivision").onchange=intClear;document.querySelectorAll("[data-int-tab]").forEach(b=>b.onclick=()=>intTab(b.dataset.intTab));$("intGroup").onchange=intMeta;$("intSort").onchange=intMeta;$("intSearch").oninput=()=>{intRankLimit=100;intRanks();};$("intMore").onclick=()=>{intRankLimit+=100;intRanks();};$("intRoundLoad").onclick=()=>intRoundsLoad();$("intAllRounds").onclick=()=>intRoundsLoad(true);$("intDeck").onchange=intMatchRows;$("intCardClose").onclick=()=>{$("intCardPanel").hidden=true;window.scrollTo({top:intReturnScroll,behavior:"auto"});};$("intBrowseBack").onclick=intBrowseClose;$("intBrowsePrev").onclick=()=>{if(!intBusy&&intBrowsePage>0){intBrowsePage--;$("intBrowseStatus").textContent="";intBrowseLoad();}};$("intBrowseNext").onclick=()=>{if(!intBusy&&intBrowse){intBrowsePage++;$("intBrowseStatus").textContent="";intBrowseLoad();}};$("intBrowseRetry").onclick=intBrowseLoad;
$("intBrowsePrevBottom").onclick=()=>{if(!$("intBrowsePrev").disabled){$("intBrowsePrev").click();$("intBrowsePanel").scrollIntoView({block:"start"});}};
$("intBrowseNextBottom").onclick=()=>{if(!$("intBrowseNext").disabled){$("intBrowseNext").click();$("intBrowsePanel").scrollIntoView({block:"start"});}};
$("intBrowseSearch").oninput=()=>{if(!intBusy&&intBrowse){intBrowsePage=0;intBrowseLoad();}};