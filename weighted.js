"use strict";
const weightDefault=Object.freeze([10,6,4,2,1]),weightLabels=["冠軍","亞軍","第3–4名","第5–8名","第9–16名"],weightColors=["#b18a38","#788fa9","#b88369","#537eb1","#a5b4c5"];
function weightValid(w){return Array.isArray(w)&&w.length===5&&w.every((v,i)=>Number.isInteger(v)&&v>=1&&v<=100&&(i===0||v<=w[i-1]));}
let weightValues=weightDefault.slice(),weightRevision=0;
try{const w=JSON.parse(localStorage.getItem("ptcg-analysis-weights-v1"));if(weightValid(w))weightValues=w;}catch{}
function weightCounts(g){if(!g)return [0,0,0,0,0];const raw=[g.first_places,g.second_places,g.top4,g.top8,g.n];if(raw.some(v=>v==null||!Number.isSafeInteger(Number(v))||Number(v)<0))return null;const [a,b,c,d,n]=raw.map(Number);if(a+b>c||c>d||d>n)return null;return [a,b,c-a-b,d-c,n-d];}
function weightParts(g,w=weightValues){const counts=weightCounts(g);return counts?counts.map((v,i)=>v*w[i]):null;}
function weightScore(g,w=weightValues){const p=weightParts(g,w);return p?p.reduce((a,b)=>a+b,0):null;}
function weightTotal(d,w=weightValues){if(!d||!Array.isArray(d.groups))return null;let sum=0;for(const g of d.groups){const s=weightScore(g,w);if(s===null)return null;sum+=s;}return sum;}
function weightAverage(g,w=weightValues){const s=weightScore(g,w);return g&&Number(g.n)>0&&s!==null?s/Number(g.n):null;}
function weightText(w=weightValues){return w.join(" / ");}
function weightModeLabel(m){return m==="weighted"?"加權積分占比":m==="csp"?"CSP 積分占比":"入賞占比";}
function weightSyncInputs(){for(const prefix of ["tier","trend"]){for(let i=0;i<5;i++)$(prefix+"Weight"+i).value=String(weightValues[i]);$(prefix+"WeightStatus").textContent="目前權重："+weightText()+"（冠軍至16強）";}}
function weightSet(w){if(!weightValid(w))return false;weightValues=w.slice();weightRevision++;try{localStorage.setItem("ptcg-analysis-weights-v1",JSON.stringify(w));}catch{}weightSyncInputs();if(typeof tierExportReset==="function")tierExportReset();if(typeof trendExportReset==="function")trendExportReset();if(typeof tierData!=="undefined"&&tierData){if(tierGroup)tierCloseDetail();tierRender();}if(typeof trendData!=="undefined"&&trendData)trendRender();return true;}
function weightApply(prefix){const w=weightLabels.map((_,i)=>Number($(prefix+"Weight"+i).value));if(!weightSet(w))$(prefix+"WeightStatus").textContent="請輸入 1–100 的整數，且名次越高權重不得越低。";}
function weightBar(g){const parts=weightParts(g),counts=weightCounts(g);if(!parts||!counts)return null;const total=parts.reduce((a,b)=>a+b,0);if(!total)return null;const bar=elem("div",undefined,"weight-breakdown");bar.setAttribute("role","img");bar.setAttribute("aria-label",parts.map((p,i)=>weightLabels[i]+" "+counts[i]+"副 × "+weightValues[i]+" = "+p+"分").join("；"));bar.title=bar.getAttribute("aria-label");parts.forEach((p,i)=>{if(!p)return;const span=elem("span",undefined);span.style.flexGrow=String(p);span.style.background=weightColors[i];if(p/total>=.16)span.textContent=String(p);bar.append(span);});return bar;}
for(const prefix of ["tier","trend"]){$(prefix+"WeightApply").onclick=()=>weightApply(prefix);$(prefix+"WeightReset").onclick=()=>weightSet(weightDefault);}
weightSyncInputs();
