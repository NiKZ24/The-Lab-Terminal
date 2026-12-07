import {ageStatus} from "./engine.js";
const modes={"volume":{"key":"volume","dir":-1},"gainers":{"key":"change","dir":-1},"losers":{"key":"change","dir":1},"funding":{"key":"absoluteFunding","dir":-1},"fundingHigh":{"key":"funding","dir":-1},"fundingLow":{"key":"funding","dir":1}};
export function marketView(q,feedState,now){
 const ticker=feedState==="fresh"&&ageStatus(q.tickerTime,now)==="fresh";
 const mark=feedState==="fresh"&&ageStatus(q.markTime,now)==="fresh"&&Number.isFinite(q.mark)&&q.mark>0;
 const funding=mark&&Number.isFinite(q.funding)?q.funding:null;
 return {q,mark:mark?q.mark:null,change:ticker&&Number.isFinite(q.change)?q.change:null,volume:ticker&&Number.isFinite(q.quoteVolume)&&q.quoteVolume>0?q.quoteVolume:null,funding,absoluteFunding:funding===null?null:Math.abs(funding),markStatus:mark?"CURRENT":feedState!=="fresh"?"FEED UNAVAILABLE":!Number.isFinite(q.mark)||q.mark<=0?"MISSING":ageStatus(q.markTime,now).toUpperCase()};
}
export function scanMarkets(quotes,{filter="",sort="volume",minVolume=0,feedState="missing",now}={}){
 if(!Object.hasOwn(modes,sort)||![0,1000000,10000000,100000000].includes(minVolume)||!Number.isFinite(now))throw Error("Invalid market screen configuration");
 const mode=modes[sort],query=filter.trim().toUpperCase();
 const matched=quotes.filter(q=>q.symbol.includes(query)).map(q=>marketView(q,feedState,now));
 const eligible=matched.filter(v=>minVolume===0||(v.volume!==null&&v.volume>=minVolume));
 const ranked=eligible.filter(v=>v[mode.key]!==null).sort((a,b)=>mode.dir*(a[mode.key]-b[mode.key])||a.q.symbol.localeCompare(b.q.symbol));
 const missing=eligible.filter(v=>v[mode.key]===null).sort((a,b)=>a.q.symbol.localeCompare(b.q.symbol));
 return {matched:matched.length,eligible:eligible.length,ranked:ranked.length,unranked:missing.length,rows:[...ranked.map((v,i)=>({...v,rank:i+1})),...missing.map(v=>({...v,rank:null}))].slice(0,80)};
}
