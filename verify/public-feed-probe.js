// No secrets, no account access. Separate from fixture CI. Does not retry restrictions.
import handler from "../api/binance.js";
import {inspectCandles,inspectDepth} from "./public-feed-validation.js";
const symbol="BTCUSDT";
const tasks=[...["4h","1d","1w"].map(interval=>({mode:"candles",symbol,interval})),{mode:"depth",symbol,limit:"100"}];
let failed=false;
for(const query of tasks){
 const res={code:null,body:null,status(n){this.code=n;return this},setHeader(){},json(b){this.body=b;return this}};
 try{
  await handler({method:"GET",query},res);
  if(res.code!==200){
   console.error(JSON.stringify({query,status:"UNAVAILABLE",http:res.code,error:res.body?.error}));
   failed=true;
   if([403,418,429,451].includes(res.code)){console.error("Provider restriction: remaining probes skipped");break}
   continue;
  }
  const now=Date.now();
  if(res.body.source!=="Binance USD-M REST")throw Error("Unexpected source");
  const details=query.mode==="depth"?inspectDepth(res.body.data,now,100):inspectCandles(res.body.data,query.interval,now);
  console.log(JSON.stringify({query,status:"LIVE_PAYLOAD_VALIDATED",source:res.body.source,receivedAt:new Date(res.body.receivedAt).toISOString(),...details}));
 }catch(e){failed=true;console.error(JSON.stringify({query,status:"UNAVAILABLE",error:e.message}))}
}
if(failed)process.exitCode=1;
