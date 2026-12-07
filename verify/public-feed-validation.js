// Validate actual Binance payloads, not relay-receipt time alone.
const PERIODS={"4h":14400000,"1d":86400000,"1w":604800000};
const validNumber=(x)=>typeof x==="string"&&x.trim()!==""&&Number.isFinite(Number(x));
const positive=x=>validNumber(x)&&Number(x)>0;
function requireValue(ok,msg){if(!ok)throw Error(msg)}
export function inspectCandles(data,interval,now){
 const ms=PERIODS[interval];
 requireValue(ms&&Array.isArray(data)&&data.length>=2,"Missing candle history");
 const closed=data.filter(r=>Array.isArray(r)&&Number.isSafeInteger(r[6])&&r[6]<now);
 requireValue(closed.length>=2,"Missing closed candles");
 let previous;
 for(const r of closed){
  requireValue(r.length>=7&&Number.isSafeInteger(r[0])&&r[6]===r[0]+ms-1,"Invalid candle bounds");
  requireValue([r[1],r[2],r[3],r[4]].every(positive)&&validNumber(r[5])&&Number(r[5])>=0,"Invalid OHLCV");
  const [o,h,l,c]=r.slice(1,5).map(Number);
  requireValue(h>=Math.max(o,c,l)&&l<=Math.min(o,c),"Invalid high/low");
  // Check the two most recent closed bars for continuity; older data may predate a listing pause.
  if(previous&&r===closed[closed.length-1])requireValue(r[0]===previous[0]+ms,"Recent candle gap");
  previous=r;
 }
 const last=closed.at(-1);
 requireValue(now-last[6]<=ms+120000,"Stale closed candle");
 return {closedBars:closed.length,lastClosedAt:new Date(last[6]).toISOString()};
}
export function inspectDepth(data,now,limit=100){
 requireValue(data&&Number.isSafeInteger(data.lastUpdateId)&&data.lastUpdateId>0,"Missing depth update ID");
 requireValue(Number.isSafeInteger(data.E)&&Number.isSafeInteger(data.T)&&data.T<=data.E&&data.E<=now+5000&&data.T>0&&now-data.T<=30000,"Stale or missing exchange depth timestamp");
 for(const [side,direction] of [["bids",-1],["asks",1]]){
  const levels=data[side];
  requireValue(Array.isArray(levels)&&levels.length>0&&levels.length<=limit,"Invalid depth size");
  let previous;
  for(const level of levels){
   requireValue(Array.isArray(level)&&level.length===2&&level.every(positive),"Invalid order-book level");
   const price=Number(level[0]);
   if(previous!==undefined)requireValue((price-previous)*direction>0,"Unsorted or duplicate order-book level");
   previous=price;
  }
 }
 const bid=Number(data.bids[0][0]),ask=Number(data.asks[0][0]);
 requireValue(ask>bid,"Crossed order book");
 return {bidLevels:data.bids.length,askLevels:data.asks.length,spreadBps:(ask-bid)/((ask+bid)/2)*10000,exchangeTime:new Date(data.T).toISOString()};
}
