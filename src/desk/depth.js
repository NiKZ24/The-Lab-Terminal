// Public USD-M REST depth snapshot. Not a live executable order or liquidation map.
const MAX_AGE=30000;
function positiveText(x){
 if(typeof x!=="string"||!/^\d+(\.\d+)?$/.test(x)||!(Number(x)>0)||!Number.isFinite(Number(x)))throw Error("Invalid depth price or quantity");
 return Number(x);
}
export function depthFresh(book,now=Date.now()){
 return !!book&&Number.isSafeInteger(now)&&Number.isSafeInteger(book.transactionTime)&&Number.isSafeInteger(book.eventTime)&&book.transactionTime>0&&book.transactionTime<=book.eventTime&&book.eventTime<=now+5000&&now-book.transactionTime<=MAX_AGE;
}
export function parseDepth(raw,now=Date.now(),limit=100){
 if(![100,500,1000].includes(limit)||!raw||!Number.isSafeInteger(raw.lastUpdateId)||raw.lastUpdateId<=0)throw Error("Invalid depth update ID or limit");
 const book={updateId:raw.lastUpdateId,transactionTime:raw.T,eventTime:raw.E};
 if(!depthFresh(book,now))throw Error("Stale or invalid exchange depth timestamp");
 for(const [side,dir] of [["bids",-1],["asks",1]]){
  if(!Array.isArray(raw[side])||!raw[side].length||raw[side].length>limit)throw Error("Invalid depth side size");
  let previous=null;
  book[side]=raw[side].map(x=>{
   if(!Array.isArray(x)||x.length!==2)throw Error("Malformed depth level");
   const price=positiveText(x[0]),qty=positiveText(x[1]),notional=price*qty;
   if(!Number.isFinite(notional)||notional<=0)throw Error("Invalid level notional");
   if(previous!==null&&(price-previous)*dir<=0)throw Error("Unsorted or duplicate depth prices");
   previous=price;return {price,qty,notional};
  });
 }
 const bid=book.bids[0].price,ask=book.asks[0].price;
 if(!(ask>bid))throw Error("Crossed or locked order book");
 const mid=bid+(ask-bid)/2;
 return {...book,bid,ask,mid,spreadBps:(ask-bid)/mid*10000};
}
export function depthBand(book,bps,now=Date.now()){
 if(!depthFresh(book,now))throw Error("Depth snapshot expired");
 if(![10,25,50,100].includes(bps))throw Error("Unsupported depth band");
 const lo=book.mid*(1-bps/10000),hi=book.mid*(1+bps/10000);
 const bid=book.bids.filter(x=>x.price>=lo).reduce((s,x)=>s+x.notional,0);
 const ask=book.asks.filter(x=>x.price<=hi).reduce((s,x)=>s+x.notional,0);
 if(!Number.isFinite(bid+ask))throw Error("Invalid aggregate depth");
 return {bps,bid,ask,bidCovered:book.bids.at(-1).price<=lo,askCovered:book.asks.at(-1).price>=hi};
}
export function estimateSweep(book,side,qty,now=Date.now()){
 if(!depthFresh(book,now))throw Error("Depth snapshot expired");
 if(!["BUY","SELL"].includes(side)||typeof qty!=="number"||!Number.isFinite(qty)||qty<=0)throw Error("Invalid hypothetical size or side");
 const levels=side==="BUY"?book.asks:book.bids,dir=side==="BUY"?1:-1;
 let remaining=qty,filled=0,value=0,count=0;
 for(const x of levels){
  if(remaining<=0)break;
  const take=Math.min(remaining,x.qty);
  value+=take*x.price;filled+=take;remaining-=take;count++;
 }
 if(!Number.isFinite(value)||value<=0||filled<=0)throw Error("Invalid hypothetical fill");
 // Never imply full execution if depth is exhausted. Tolerance only removes floating point roundoff.
 const complete=remaining===0||remaining<=qty*Number.EPSILON*4;
 const avg=value/filled;
 const midBps=dir*(avg-book.mid)/book.mid*10000;
 const bestBps=dir*(avg-levels[0].price)/levels[0].price*10000;
 return {side,requestedQty:qty,filledQty:complete?qty:filled,remainingQty:complete?0:remaining,visibleNotional:value,complete,levels:count,averagePrice:complete?avg:null,midCostBps:complete?midBps:null,sweepCostBps:complete?Math.max(0,bestBps):null};
}
