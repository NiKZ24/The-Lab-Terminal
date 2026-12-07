import {latestClosedBar} from "./signal-freshness.js";
import { number,positive,ageStatus,simulateSegment,setupAt } from "./engine.js";
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const sum=a=>a.reduce((s,x)=>s+x,0);
export function benchmark(rows,start,end,opts={}){
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>rows.length||start>=end)throw Error("Invalid benchmark window");
 const fee=number(opts.feeBps??5),slip=number(opts.slipBps??3);
 if(fee===null||slip===null||fee<0||slip<0||fee>1000||slip>1000)throw Error("Invalid benchmark costs");
 const entry=rows[start].open*(1+slip/10000),exit=rows[end-1].close*(1-slip/10000);
 const qty=10000/(entry*(1+fee/10000));
 const final=qty*exit*(1-fee/10000);
 let peak=10000,drawdown=0;
 for(let i=start;i<end;i++){const e=qty*rows[i].close;peak=Math.max(peak,e);drawdown=Math.max(drawdown,100*(peak-e)/peak)}
 peak=Math.max(peak,final);drawdown=Math.max(drawdown,100*(peak-final)/peak);
 return {netPct:(final/10000-1)*100,barCloseDrawdownPct:drawdown,cashPct:0,description:"Unlevered long price proxy; two-sided costs, no funding. Not an executable spot instrument or equal-risk comparison."};
}
export function robustness(rows,opts={}){
 if(!Array.isArray(rows)||rows.length<180)throw Error("Need 180 or more closed bars");
 const cut=Math.floor(rows.length*.6),n=rows.length;
 const base=simulateSegment(rows,cut,n,opts);
 const stressed=simulateSegment(rows,cut,n,{...opts,feeBps:Math.min(1000,(opts.feeBps??5)*2),slipBps:Math.min(1000,(opts.slipBps??3)*2),fundingBps:Math.min(1000,(opts.fundingBps??2)*2)});
 const long=benchmark(rows,cut,n,opts);
 // Fixed-rule temporal subperiod stability, not model refitting or independent trials.
 const boundaries=Array.from({length:4},(_,i)=>cut+Math.floor((n-cut)*i/3));
 const blocks=boundaries.slice(0,-1).map((start,i)=>{
  const end=boundaries[i+1],r=simulateSegment(rows,start,end,opts);
  return {from:rows[start].time,to:rows[end-1].end,trades:r.trades.length,netPct:r.netPct,expectancyR:r.expectancyR};
 });
 const rs=base.trades.map(x=>x.r),avg=mean(rs);
 // Descriptive uncertainty only. Serial dependence invalidates an IID confidence interpretation.
 const sampleSD=rs.length>1?Math.sqrt(sum(rs.map(x=>(x-avg)**2))/(rs.length-1)):null;
 const se=sampleSD===null?null:sampleSD/Math.sqrt(rs.length);
 const positiveBlocks=blocks.filter(x=>x.trades>0&&x.netPct>0).length;
 const reasons=[];
 if(base.trades.length<30)reasons.push("Fewer than 30 holdout trades (minimum screening floor, not statistical proof)");
 if(base.expectancyR===null||base.expectancyR<=0)reasons.push("Holdout net expectancy is not positive");
 if(stressed.expectancyR===null||stressed.expectancyR<=0)reasons.push("Double-cost holdout is not positive");
 if(positiveBlocks<2)reasons.push("Fewer than two profitable temporal blocks");
 return {cutTime:rows[cut].time,baseNetPct:base.netPct,stressedNetPct:stressed.netPct,stressedExpectancyR:stressed.expectancyR,benchmark:long,blocks,positiveBlocks,tradeCount:base.trades.length,descriptiveMeanR:avg,descriptiveSER:se,gate:reasons.length?"RESEARCH GATE NOT MET":"FORWARD TEST REQUIRED",reasons,limitations:"Repeated symbol selection and repeated holdout inspection can overfit. No actual funding, delisting, portfolio covariance or independent prospective test. Not a validated trading edge."};
}
export function scanCandidate(rows,quote,intervalMs,now=Date.now(),opts={}){
 if(!quote||positive(quote.mark)===null||ageStatus(quote.markTime,now)!=="fresh"||!Array.isArray(rows)||rows.length<180)return {state:"DATA UNAVAILABLE",side:null};
 const last=rows[rows.length-1];if(!latestClosedBar(last.end,intervalMs,now))return {state:"STALE CANDLES",side:null};
 const s=setupAt(rows,rows.length-1);
 if(!s)return {state:"NO SETUP",side:null,signalTime:last.end,markTime:quote.markTime};
 const r=robustness(rows,{...opts,intervalMs});
 return {state:r.gate==="FORWARD TEST REQUIRED"?"RESEARCH CANDIDATE":"RESEARCH GATE NOT MET",side:s.side,signalTime:s.time,signalClose:s.close,atr:s.atr,mark:quote.mark,markTime:quote.markTime,holdoutTrades:r.tradeCount,holdoutNetPct:r.baseNetPct,doubleCostNetPct:r.stressedNetPct,positiveBlocks:r.positiveBlocks,reasons:r.reasons};
}
export function derivativeSnapshot(oi,funding,now=Date.now(),symbol=null){
 if(!Array.isArray(oi)||!Array.isArray(funding)||!Number.isSafeInteger(now)||now<=0)throw Error("Invalid derivatives payload");
 function unique(raw,parse){
  const seen=new Map();
  for(const x of raw){
   if(!x||typeof x!=="object"||Array.isArray(x)||(symbol!==null&&x.symbol!==symbol))throw Error("Invalid derivatives record or symbol");
   const row=parse(x);
   if(!Number.isSafeInteger(row.t)||row.t<=0||row.t>now||Object.values(row).some(v=>v===null))throw Error("Invalid derivatives timestamp or value");
   const prior=seen.get(row.t);
   if(prior&&Object.keys(row).some(k=>row[k]!==prior[k]))throw Error("Conflicting derivatives samples");
   seen.set(row.t,row);
  }
  return [...seen.values()].sort((a,b)=>a.t-b.t);
 }
 const cleanOI=unique(oi,x=>({t:number(x.timestamp),units:positive(x.sumOpenInterest),value:positive(x.sumOpenInterestValue)}));
 const cleanFunding=unique(funding,x=>({t:number(x.fundingTime),rate:number(x.fundingRate)}));
 const last=cleanOI.at(-1),first=last&&cleanOI.find(x=>x.t===last.t-86400000);
 const latestFunding=cleanFunding.at(-1);
 const recentFunding=latestFunding?cleanFunding.filter(x=>x.t>latestFunding.t-86400000):[];
 const oiFresh=last&&now-last.t<=28800000;
 return {oiUnits:oiFresh?last.units:null,oiValue:oiFresh?last.value:null,oiAt:last?.t??null,oiChange24hPct:oiFresh&&first?100*(last.units/first.units-1):null,oiNotionalChange24hPct:oiFresh&&first?100*(last.value/first.value-1):null,fundingAt:latestFunding?.t??null,lastSettledFunding:latestFunding&&now-latestFunding.t<=86400000?latestFunding.rate:null,fundingSamples:recentFunding.length,observedFundingSum:recentFunding.length?sum(recentFunding.map(x=>x.rate)):null,source:"Binance USD-M public REST; OI statistics 4h and settled funding history"};
}

export function derivativeDisplay(snapshot,now){
 function status(t,value,maxAge){
  if(!Number.isSafeInteger(now)||!Number.isSafeInteger(t)||t<=0||t>now)return "missing";
  if(now-t>maxAge)return "expired";
  return Number.isFinite(value)?"snapshot":"missing";
 }
 const oiStatus=status(snapshot.oiAt,snapshot.oiUnits,28800000);
 const fundingStatus=status(snapshot.fundingAt,snapshot.lastSettledFunding,86400000);
 return {...snapshot,oiStatus,fundingStatus,oiUnits:oiStatus==="snapshot"?snapshot.oiUnits:null,oiValue:oiStatus==="snapshot"?snapshot.oiValue:null,oiChange24hPct:oiStatus==="snapshot"?snapshot.oiChange24hPct:null,oiNotionalChange24hPct:oiStatus==="snapshot"?snapshot.oiNotionalChange24hPct:null,lastSettledFunding:fundingStatus==="snapshot"?snapshot.lastSettledFunding:null,fundingSamples:fundingStatus==="snapshot"?snapshot.fundingSamples:null,observedFundingSum:fundingStatus==="snapshot"?snapshot.observedFundingSum:null};
}
