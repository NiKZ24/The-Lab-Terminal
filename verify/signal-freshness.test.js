import assert from "node:assert/strict";
import {latestClosedBar,scanSnapshotStatus} from "../src/desk/signal-freshness.js";
function checks(latest,status,assert){
 const ms=14400000,now=1800000000000,day=86400000,dayStart=Math.floor(now/day)*day;
 const row={state:"RESEARCH CANDIDATE",signalTime:now-1,markTime:now};
 assert(latest(now-1,ms,now),"latest bar at boundary");
 assert(latest(now-1,ms,now+ms-1),"latest bar before next boundary");
 assert(!latest(now-1,ms,now+ms),"prior bar at new boundary");
 assert(!latest(now-ms-1,ms,now),"missing latest bar");
 assert(!latest(now,ms,now),"open bar");
 assert(!latest(now-2,ms,now),"misaligned close");
 assert(latest(dayStart-1,day,now),"UTC daily close");
 assert(!latest(now-1,60000,now),"unsupported timeframe");
 assert(!latest(now-1,ms,NaN),"bad clock");
 assert(status(row,ms,"fresh",now)==="RESEARCH CANDIDATE","current snapshot");
 assert(status(row,ms,"fresh",now+120000)==="RESEARCH CANDIDATE","quote age boundary");
 assert(status(row,ms,"fresh",now+120001)==="HISTORICAL · QUOTE EXPIRED","expired mark");
 assert(status(row,ms,"fresh",now+ms)==="HISTORICAL · NEW BAR","new candle");
 assert(status(row,ms,"unavailable",now)==="HISTORICAL · FEED UNAVAILABLE","outage");
 assert(status({...row,markTime:now+30001},ms,"fresh",now)==="HISTORICAL · QUOTE EXPIRED","future quote");
 assert(status({...row,markTime:null},ms,"fresh",now)==="HISTORICAL · QUOTE EXPIRED","missing quote");
 assert(status({state:"DATA ERROR"},ms,"fresh",now)==="DATA ERROR","error preserved");
 assert(status({...row,state:"NO SETUP"},ms,"fresh",now+ms)==="HISTORICAL · NEW BAR","old no-setup suppressed");
 assert(row.state==="RESEARCH CANDIDATE","input not mutated");
}
let n=0;checks(latestClosedBar,scanSnapshotStatus,(ok,label)=>{assert.ok(ok,label);n++});console.log(n+" signal freshness checks passed");
