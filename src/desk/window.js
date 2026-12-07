// Shared request bounds; no credentials, orders, or arbitrary upstream URLs.
export const TRIAL_INTERVALS=Object.freeze({"4h":14400000,"1d":86400000});
export const TRIAL_HISTORY_BARS=230;
function timestamp(s){
 if(typeof s!=="string"||!/^(0|[1-9][0-9]{0,15})$/.test(s))throw Error("Invalid window timestamp");
 const n=Number(s);if(!Number.isSafeInteger(n))throw Error("Invalid window timestamp");return n;
}
export function trialHistoryPath({symbol,interval,from,to},now=Date.now()){
 if(typeof symbol!=="string"||!/^[A-Z0-9]{2,30}USDT$/.test(symbol)||typeof interval!=="string"||!Object.hasOwn(TRIAL_INTERVALS,interval))throw Error("Invalid trial market");
 const start=timestamp(from),end=timestamp(to),ms=TRIAL_INTERVALS[interval];
 if(!Number.isSafeInteger(now)||start%ms!==0||end%ms!==0||end-start!==TRIAL_HISTORY_BARS*ms||end>now)throw Error("Expected exactly 230 complete aligned bars");
 return "/fapi/v1/klines?"+new URLSearchParams({symbol,interval,startTime:String(start),endTime:String(end-1),limit:String(TRIAL_HISTORY_BARS)});
}
