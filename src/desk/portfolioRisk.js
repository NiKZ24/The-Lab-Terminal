import {ageStatus,positive,number} from "./engine.js";
export const DAY=86400000;
export const SAMPLE=90;
export const MAX_SYMBOLS=12;
const sum=a=>a.reduce((s,v)=>s+v,0);
const mean=a=>sum(a)/a.length;
const symbolPattern=/^[A-Z0-9]{2,30}USDT$/;
export function riskExposure(rows,now){
 if(!Array.isArray(rows)||!rows.length)throw Error("Record at least one position");
 const groups=new Map();
 for(const p of rows){
  if(!symbolPattern.test(p.symbol)||!["LONG","SHORT"].includes(p.side)||p.status!=="fresh"||ageStatus(p.markTime,now)!=="fresh"||positive(p.notional)===null)throw Error("Missing current mark or invalid position: "+p.symbol);
  const g=groups.get(p.symbol)||{symbol:p.symbol,gross:0,net:0};
  g.gross+=p.notional;g.net+=(p.side==="LONG"?1:-1)*p.notional;groups.set(p.symbol,g);
 }
 const result=[...groups.values()].sort((a,b)=>a.symbol.localeCompare(b.symbol));
 if(result.length>MAX_SYMBOLS)throw Error("Maximum "+MAX_SYMBOLS+" distinct contracts; no partial portfolio calculation");
 if(result.some(g=>!Number.isFinite(g.gross)||!Number.isFinite(g.net)))throw Error("Exposure overflow");
 return result;
}
// Only mark closes and their exact daily UTC timestamps are consumed. Binance's other fields are ignored.
export function dailyReturns(raw,asOf){
 if(!Number.isFinite(asOf)||asOf<=0||!Array.isArray(raw))throw Error("Invalid history");
 const boundary=Math.floor(asOf/DAY)*DAY;
 const start=boundary-(SAMPLE+1)*DAY;
 const map=new Map();
 for(const row of raw){
  if(!Array.isArray(row)||row.length<7)throw Error("Malformed mark candle");
  const t=number(row[0]),end=number(row[6]),close=positive(row[4]);
  if(t===null||!Number.isSafeInteger(t)||t%DAY!==0||end!==t+DAY-1||close===null)throw Error("Invalid mark candle");
  if(t<start||t>=boundary)continue;
  if(map.has(t))throw Error("Duplicate daily candle");
  map.set(t,close);
 }
 const returns=[];
 for(let t=start+DAY;t<boundary;t+=DAY){
  if(!map.has(t-DAY)||!map.has(t))throw Error("Incomplete 91-close history ending on latest closed UTC day");
  const value=map.get(t)/map.get(t-DAY)-1;
  if(!Number.isFinite(value))throw Error("Invalid daily return");
  returns.push({time:t+DAY-1,value});
 }
 return returns;
}
export function portfolioHistory(exposures,histories,asOf,equity=null){
 if(!Array.isArray(exposures)||!exposures.length||exposures.length>MAX_SYMBOLS||new Set(exposures.map(g=>g.symbol)).size!==exposures.length||exposures.some(g=>!symbolPattern.test(g.symbol)||positive(g.gross)===null||typeof g.net!=="number"||!Number.isFinite(g.net)||Math.abs(g.net)>g.gross))throw Error("Invalid complete exposure set");
 if(!(histories instanceof Map))throw Error("Missing history");
 const series=exposures.map(g=>dailyReturns(histories.get(g.symbol),asOf));
 const returns=series.map(s=>s.map(x=>x.value));
 const centered=returns.map(s=>{const m=mean(s);return s.map(x=>x-m)});
 const covariance=centered.map(a=>centered.map(b=>sum(a.map((v,i)=>v*b[i]))/(SAMPLE-1)));
 const correlation=covariance.map((a,i)=>a.map((v,j)=>{
  const d=Math.sqrt(covariance[i][i]*covariance[j][j]);
  return d>0?Math.max(-1,Math.min(1,v/d)):null;
 }));
 const scenarios=series[0].map((row,i)=>({time:row.time,pnl:sum(exposures.map((g,j)=>g.net*returns[j][i]))}));
 if(scenarios.some(x=>!Number.isFinite(x.pnl)))throw Error("Scenario overflow");
 const ordered=[...scenarios].sort((a,b)=>a.pnl-b.pnl);
 const tailN=Math.ceil(SAMPLE*.05);
 const tail=ordered.slice(0,tailN);
 const pnl=scenarios.map(x=>x.pnl),m=mean(pnl);
 const sd=Math.sqrt(sum(pnl.map(x=>(x-m)**2))/(SAMPLE-1));
 if(!Number.isFinite(sd)||covariance.some(a=>a.some(v=>!Number.isFinite(v))))throw Error("Risk calculation overflow");
 const cap=positive(equity),tailMean=mean(tail.map(x=>x.pnl));
 return {asOf,sample:SAMPLE,from:scenarios[0].time,to:scenarios.at(-1).time,exposures,correlation,covariance,sd,tailN,tailMean,tailThreshold:tail.at(-1).pnl,worst:ordered[0],best:ordered.at(-1),tailMeanEquityPct:cap===null?null:100*tailMean/cap,equity:cap,scenarios};
}
