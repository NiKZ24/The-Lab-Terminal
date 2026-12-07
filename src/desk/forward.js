import {ageStatus,positive,simulateSegment} from "./engine.js";

export const FORWARD_VERSION="breakout-v1-prospective-180";
import {TRIAL_INTERVALS} from "./window.js";
export const INTERVALS=TRIAL_INTERVALS;
export const FORWARD_BARS=180;
export const WARMUP_BARS=50;
export const FORWARD_COSTS=Object.freeze({feeBps:5,slipBps:3,fundingBps:2,riskPct:0.5});
export const MAX_TRIALS=50;
const validSymbol=/^[A-Z0-9]{2,30}USDT$/;
const integer=n=>Number.isSafeInteger(n)&&n>0;
const nextBoundary=(t,ms)=>(Math.floor(t/ms)+1)*ms;

// Always register strictly BEFORE the first scored bar. No retroactive enrollment.
export function registerTrial({symbol,interval,quote},now=Date.now()){
 const ms=INTERVALS[interval];
 if(!Object.hasOwn(INTERVALS,interval)||!validSymbol.test(symbol)||!integer(now)||quote?.symbol!==symbol||positive(quote.mark)===null||ageStatus(quote.markTime,now)!=="fresh"||quote.markTime>now)throw Error("Current matching market quote required");
 const start=nextBoundary(now,ms);
 return {version:FORWARD_VERSION,id:symbol+":"+interval+":"+start,symbol,interval,registeredAt:now,start,end:start+FORWARD_BARS*ms,result:null};
}

export function validateTrial(t){
 if(!t||t.version!==FORWARD_VERSION||typeof t.symbol!=="string"||!validSymbol.test(t.symbol)||!Object.hasOwn(INTERVALS,t.interval)||!integer(t.registeredAt))throw Error("Invalid trial record");
 const ms=INTERVALS[t.interval],start=nextBoundary(t.registeredAt,ms),end=start+FORWARD_BARS*ms,id=t.symbol+":"+t.interval+":"+start;
 if(t.start!==start||t.end!==end||t.id!==id)throw Error("Invalid frozen window");
 let result=null;
 if(t.result!==null){
  const r=t.result;
  if(!r||!integer(r.evaluatedAt)||r.evaluatedAt<end||!Number.isInteger(r.trades)||r.trades<0||r.trades>FORWARD_BARS-9||!Number.isFinite(r.netPct)||r.netPct< -100||!Number.isFinite(r.drawdownPct)||r.drawdownPct<0||r.drawdownPct>100||!(r.trades===0?r.expectancyR===null&&r.winRate===null&&r.netPct===0&&r.drawdownPct===0:Number.isFinite(r.expectancyR)&&Number.isFinite(r.winRate)&&r.winRate>=0&&r.winRate<=100))throw Error("Invalid saved result");
  result={evaluatedAt:r.evaluatedAt,trades:r.trades,netPct:r.netPct,drawdownPct:r.drawdownPct,expectancyR:r.expectancyR,winRate:r.winRate};
 }
 return {version:FORWARD_VERSION,id,symbol:t.symbol,interval:t.interval,registeredAt:t.registeredAt,start,end,result};
}
export function validateBook(raw){
 if(raw?.version!==1||!Array.isArray(raw.trials)||raw.trials.length>MAX_TRIALS)throw Error("Invalid trial book");
 const trials=raw.trials.map(validateTrial),ids=new Set();
 for(const t of trials){if(ids.has(t.id))throw Error("Duplicate trial");ids.add(t.id)}
 for(let i=0;i<trials.length;i++)for(let j=i+1;j<trials.length;j++){
  const a=trials[i],b=trials[j];if(a.symbol===b.symbol&&a.interval===b.interval&&a.start<b.end&&b.start<a.end)throw Error("Overlapping trial windows");
 }
 return {version:1,trials};
}
export function appendTrial(book,trial){
 const b=validateBook(book),t=validateTrial(trial);
 if(t.result)throw Error("Cannot register a completed trial");
 if(b.trials.some(x=>x.symbol===t.symbol&&x.interval===t.interval&&!x.result))throw Error("Evaluate the existing trial first");
 return validateBook({version:1,trials:[...b.trials,t]});
}

// Request exactly the frozen window, independent of how late evaluation occurs.
export function trialHistoryQuery(trial,now=Date.now()){
 const t=validateTrial(trial);
 if(t.result)throw Error("Result already recorded");
 if(!integer(now)||now<t.end)throw Error("Full prospective window has not closed");
 const from=t.start-WARMUP_BARS*INTERVALS[t.interval];
 if(from<0)throw Error("Invalid warmup start");
 return {mode:"trial-history",symbol:t.symbol,interval:t.interval,from:String(from),to:String(t.end)};
}

// A score is only emitted after the WHOLE locked window has closed. The same
// simulator, frozen costs and fixed rule are used regardless of observed returns.
// A missing candle or expired history is an error, never a zero-return result.
export function evaluateTrial(trial,rows,now=Date.now()){
 const t=validateTrial(trial);
 if(t.result)throw Error("Result already recorded");
 if(!integer(now)||now<t.end)throw Error("Full prospective window has not closed");
 if(!Array.isArray(rows))throw Error("Missing candles");
 const ms=INTERVALS[t.interval],from=t.start-WARMUP_BARS*ms;
 const slice=rows.filter(b=>b.time>=from&&b.time<t.end);
 if(slice.length!==WARMUP_BARS+FORWARD_BARS||slice.some((b,i)=>b.time!==from+i*ms||b.end!==b.time+ms-1||b.end>=now||![b.open,b.high,b.low,b.close].every(x=>typeof x==="number"&&Number.isFinite(x)&&x>0)||b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close)))throw Error("Required uninterrupted warmup and trial candles unavailable");
 const s=simulateSegment(slice,WARMUP_BARS,slice.length,{...FORWARD_COSTS,intervalMs:ms});
 return validateTrial({...t,result:{evaluatedAt:now,trades:s.trades.length,netPct:s.netPct,drawdownPct:s.closedTradeDrawdownPct,expectancyR:s.expectancyR,winRate:s.winRate}});
}
export function recordTrialResult(book,trial,rows,now=Date.now()){
 const b=validateBook(book),registered=b.trials.find(x=>x.id===trial.id);
 if(!registered)throw Error("Trial not found");
 // Reuse the saved registration, not the caller's possibly modified snapshot.
 const next=evaluateTrial(registered,rows,now);
 return validateBook({version:1,trials:b.trials.map(x=>x.id===next.id?next:x)});
}

// Descriptive coverage over the validated local trial book, not a performance gate.
export function trialCoverage(trials,now){
 if(!Array.isArray(trials)||!Number.isSafeInteger(now)||now<=0)return null;
 return ["4h","1d"].map(interval=>{
  const group=trials.filter(t=>t.interval===interval);
  const counts={interval,registered:group.length,awaiting:0,running:0,due:0,scored:0,positive:0,negative:0,flat:0,noTrades:0,trades:0,clockConflict:0};
  for(const t of group){
   if(t.registeredAt>now||(t.result&&t.result.evaluatedAt>now)){counts.clockConflict++;continue}
   if(t.result){
    counts.scored++;counts.trades+=t.result.trades;
    if(t.result.trades===0)counts.noTrades++;
    else if(t.result.netPct>0)counts.positive++;
    else if(t.result.netPct<0)counts.negative++;
    else counts.flat++;
   }else if(now<t.start)counts.awaiting++;
   else if(now<t.end)counts.running++;
   else counts.due++;
  }
  const matured=counts.scored+counts.due;
  return {...counts,matured,coveragePct:matured?100*counts.scored/matured:null};
 });
}
