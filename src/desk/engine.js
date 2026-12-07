export function number(v){return (typeof v!=="number"&&typeof v!=="string")||String(v).trim()===""||!Number.isFinite(Number(v))?null:Number(v)}

export function positive(v){const n=number(v);return n!==null&&n>0?n:null}

export function ageStatus(ts,now=Date.now(),maxAge=120000){return !Number.isFinite(ts)||ts<=0||ts>now+30000?"missing":now-ts>maxAge?"stale":"fresh"}

export function normalizeMarkets(info,tickers,marks,now=Date.now()){
 if(!Array.isArray(info?.symbols)||!Array.isArray(tickers)||!Array.isArray(marks))throw Error("Invalid Binance market response");
 const t=new Map(tickers.map(x=>[x.symbol,x])), m=new Map(marks.map(x=>[x.symbol,x]));
 return info.symbols.filter(x=>x.status==="TRADING"&&x.contractType==="PERPETUAL"&&x.quoteAsset==="USDT"&&x.marginAsset==="USDT").map(x=>{
  const a=t.get(x.symbol),b=m.get(x.symbol);return {symbol:x.symbol,coin:x.baseAsset,mark:positive(b?.markPrice),markTime:number(b?.time),funding:number(b?.lastFundingRate),fundingNext:number(b?.nextFundingTime),change:number(a?.priceChangePercent),quoteVolume:positive(a?.quoteVolume),tickerTime:number(a?.closeTime),source:"Binance USD-M REST",receivedAt:now};
 }).sort((a,b)=>(b.quoteVolume??-1)-(a.quoteVolume??-1));
}

export function parseCandles(raw,intervalMs,now=Date.now()){
 if(!Array.isArray(raw)||!Number.isFinite(intervalMs)||intervalMs<=0)throw Error("Invalid candle response");
 let rows=[];
 for(const r of raw){
  if(!Array.isArray(r)||r.length<7)throw Error("Malformed candle");
  const [time,open,high,low,close,volume,end]=r.slice(0,7).map(number);
  if(end!==null&&end>=now)continue;
  if([time,open,high,low,close,volume,end].some(x=>x===null)||time<0||open<=0||close<=0||low<=0||high<Math.max(open,close)||low>Math.min(open,close)||high<low||volume<0||end!==time+intervalMs-1)throw Error("Invalid closed candle");
  rows.push({time,open,high,low,close,volume,end});
 }
 rows.sort((a,b)=>a.time-b.time);
 if(rows.some((r,i)=>i>0&&r.time!==rows[i-1].time+intervalMs))throw Error("Candle history has a gap or duplicate");
 return rows;
}

export function setupAt(rows,i){
 if(i<49)return null;const r=rows[i];const past=rows.slice(i-20,i);
 const ceiling=Math.max(...past.map(x=>x.high)),floor=Math.min(...past.map(x=>x.low));
 const sma=rows.slice(i-49,i+1).reduce((s,x)=>s+x.close,0)/50;
 let atr=0;for(let j=i-13;j<=i;j++){const x=rows[j],last=rows[j-1].close;atr+=Math.max(x.high-x.low,Math.abs(x.high-last),Math.abs(x.low-last))/14}
 if(!(atr>0))return null;
 const side=r.close>ceiling&&r.close>sma?"LONG":r.close<floor&&r.close<sma?"SHORT":null;
 return side?{side,atr,time:r.end,close:r.close,sma,ceiling,floor}:null;
}

export function simulateSegment(rows,start,end,opts={}){
 const feeBps=number(opts.feeBps??5), slipBps=number(opts.slipBps??3), fundingBps=number(opts.fundingBps??2), riskPct=number(opts.riskPct??0.5), intervalMs=positive(opts.intervalMs??14400000);
 if([feeBps,slipBps,fundingBps,riskPct,intervalMs].some(x=>x===null)||Math.min(feeBps,slipBps,fundingBps)<0||Math.max(feeBps,slipBps,fundingBps)>1000||riskPct<=0||riskPct>5||start<50||end>rows.length||start>=end)throw Error("Invalid simulation configuration");
 const fee=feeBps/10000, slip=slipBps/10000;
 let equity=10000,peak=equity,dd=0;const trades=[],curve=[{time:rows[start].time,equity}];
 for(let i=start;i<=end-10;){
  const signal=setupAt(rows,i-1);if(!signal){i++;continue}
  const sign=signal.side==="LONG"?1:-1, entry=rows[i].open*(1+sign*slip), risk=1.5*signal.atr,stop=entry-sign*risk,target=entry+sign*2*risk;
  if(stop<=0||target<=0||!(risk>0)||equity<=0){i++;continue}
  const qty=Math.min(equity*(riskPct/100)/risk,equity/entry);
  let exitIndex=i+9,baseExit=rows[exitIndex].close,reason="time";
  for(let j=i;j<=i+9;j++){
   const b=rows[j];const stopHit=sign>0?b.low<=stop:b.high>=stop;const targetHit=sign>0?b.high>=target:b.low<=target;
   if(stopHit){baseExit=sign>0?Math.min(b.open,stop):Math.max(b.open,stop);exitIndex=j;reason=targetHit?"stop-first (ambiguous)":"stop";break}
   if(targetHit){baseExit=target;exitIndex=j;reason="target";break}
  }
  const exit=baseExit*(1-sign*slip);
  const funding=qty*entry*(fundingBps/10000)*Math.ceil((exitIndex-i+1)*intervalMs/28800000);
  const gross=sign*qty*(exit-entry),cost=qty*(entry+exit)*fee+funding,pnl=gross-cost;
  equity+=pnl;peak=Math.max(peak,equity);dd=Math.max(dd,100*(peak-equity)/peak);
  trades.push({side:signal.side,signalTime:signal.time,entryTime:rows[i].time,exitTime:rows[exitIndex].end,entry,exit,stop,target,qty,gross,cost,pnl,r:pnl/(qty*risk),reason});
  curve.push({time:rows[exitIndex].end,equity});
  i=exitIndex+1;
 }
 const wins=trades.filter(x=>x.pnl>0),losses=trades.filter(x=>x.pnl<0),gp=wins.reduce((s,x)=>s+x.pnl,0),gl=-losses.reduce((s,x)=>s+x.pnl,0);
 return {trades,curve,netPct:(equity/10000-1)*100,closedTradeDrawdownPct:dd,winRate:trades.length?100*wins.length/trades.length:null,profitFactor:gl>0?gp/gl:null,expectancyR:trades.length?trades.reduce((s,x)=>s+x.r,0)/trades.length:null,assumptions:{feeBps,slipBps,fundingBps,riskPct,intervalMs}};
}

export function research(rows,opts={}){
 if(!Array.isArray(rows)||rows.length<180)throw Error("At least 180 uninterrupted closed candles required");
 const cut=Math.floor(rows.length*.6);
 const development=simulateSegment(rows,50,cut,opts),holdout=simulateSegment(rows,cut,rows.length,opts);
 return {strategy:"20-bar breakout / SMA50 / ATR14, v1",development,holdout,cutTime:rows[cut].time,from:rows[0].time,to:rows[rows.length-1].end,n:rows.length,assessment:holdout.trades.length<30?"INSUFFICIENT SAMPLE":holdout.expectancyR<=0?"NEGATIVE HOLDOUT":"FORWARD TEST REQUIRED"};
}

export function positionInput(p){
 const symbol=String(p.symbol??"").trim().toUpperCase();
 const side=p.side;const qty=positive(p.qty),entry=positive(p.entry),leverage=positive(p.leverage),stop=positive(p.stop),target=positive(p.target),liquidation=positive(p.liquidation);
 if(!/^[A-Z0-9]{2,30}USDT$/.test(symbol)||!["LONG","SHORT"].includes(side)||qty===null||entry===null||leverage===null||leverage<1||leverage>125)throw Error("Symbol, direction, base quantity, entry and leverage are required");
 for(const key of ["stop","target","liquidation"])if(p[key]!==null&&p[key]!==undefined&&String(p[key]).trim()!==""&&positive(p[key])===null)throw Error(key+" must be positive or blank");
 return {symbol,side,qty,entry,leverage,stop,target,liquidation,notes:String(p.notes??"").slice(0,500)};
}

export function riskSummary(positions,quotes,equity,now=Date.now()){
 const cap=positive(equity);const map=new Map(quotes.map(q=>[q.symbol,q]));
 const rows=positions.map(p=>{
  const q=map.get(p.symbol),mark=positive(q?.mark),status=mark===null?"missing":ageStatus(q?.markTime,now),sign=p.side==="LONG"?1:-1;
  const current=mark!==null&&status==="fresh";
  const crossed=current&&positive(p.stop)!==null&&(sign>0?mark<=p.stop:mark>=p.stop);
  const liqCrossed=current&&positive(p.liquidation)!==null&&(sign>0?mark<=p.liquidation:mark>=p.liquidation);
  return {...p,mark,markTime:q?.markTime??null,status,notional:current?p.qty*mark:null,pnl:current?sign*p.qty*(mark-p.entry):null,stopCrossed:crossed,liqCrossed,stopRisk:current&&positive(p.stop)!==null&&!crossed?Math.max(0,sign*p.qty*(mark-p.stop)):null,liqDistancePct:current&&positive(p.liquidation)!==null?100*sign*(mark-p.liquidation)/mark:null};
 });
 const known=rows.filter(x=>x.notional!==null);
 const gross=known.reduce((s,x)=>s+x.notional,0),net=known.reduce((s,x)=>s+(x.side==="LONG"?1:-1)*x.notional,0),pnl=known.reduce((s,x)=>s+x.pnl,0);
 const missingMarks=rows.length-known.length,missingStops=rows.filter(x=>positive(x.stop)===null).length,crossed=rows.filter(x=>x.stopCrossed).length,knownStopRisk=rows.reduce((s,x)=>s+(x.stopRisk??0),0),unknownStopRisk=rows.filter(x=>x.stopRisk===null).length;
 const bySymbol={};for(const x of known)bySymbol[x.symbol]=(bySymbol[x.symbol]??0)+x.notional;
 return {rows,gross,net,pnl,missingMarks,missingStops,crossed,knownStopRisk,unknownStopRisk,grossLeverage:cap!==null&&missingMarks===0?gross/cap:null,stopRiskPct:cap!==null&&unknownStopRisk===0?100*knownStopRisk/cap:null,largestConcentration:gross>0?100*Math.max(...Object.values(bySymbol))/gross:null,stress:[-20,-10,-5,5,10,20].map(shock=>({shock,pnl:net*shock/100,allAdverse:-gross*Math.abs(shock)/100})),partial:missingMarks>0};
}

export function closeRecord(p,exit,fees,closedAt=Date.now()){
 const x=positive(exit),f=number(fees);if(x===null||f===null||f<0)throw Error("Actual exit and non-negative fees required; use 0 only if known");
 return {...p,exit:x,fees:f,closedAt,grossPnl:(p.side==="LONG"?1:-1)*p.qty*(x-p.entry),netBeforeFunding:(p.side==="LONG"?1:-1)*p.qty*(x-p.entry)-f};
}
