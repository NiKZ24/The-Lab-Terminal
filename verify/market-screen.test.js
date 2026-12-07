import assert from "node:assert/strict";
import {scanMarkets,marketView} from "../src/desk/market-screen.js";
function checks(scan,view,assert){
 const now=1700000000000, fresh={now,feedState:"fresh"},q=(symbol,change,funding,quoteVolume,extra={})=>({symbol,change,funding,quoteVolume,mark:1,markTime:now,tickerTime:now,...extra});
 const a=q("AAAUSDT",3,0,1000000),b=q("BBBUSDT",-8,-.001,10000000),c=q("CCCUSDT",90,.02,100000000,{tickerTime:now-120001,markTime:now-120001}),d=q("DDDUSDT",-2,null,2000000),e=q("EEEUSDT",3,.002,3000000),all=[a,b,c,d,e];
 const names=(opts)=>scan(all,{...fresh,...opts}).rows.map(v=>v.q.symbol).join(",");
 assert(names({sort:"gainers"})==="AAAUSDT,EEEUSDT,DDDUSDT,BBBUSDT,CCCUSDT","gainers and stable ties");
 assert(names({sort:"losers"})==="BBBUSDT,DDDUSDT,AAAUSDT,EEEUSDT,CCCUSDT","losers");
 assert(names({sort:"fundingLow"})==="BBBUSDT,AAAUSDT,EEEUSDT,CCCUSDT,DDDUSDT","signed negative funding, zero and missing");
 assert(names({sort:"fundingHigh"})==="EEEUSDT,AAAUSDT,BBBUSDT,CCCUSDT,DDDUSDT","signed positive funding");
 assert(names({sort:"funding"})==="EEEUSDT,BBBUSDT,AAAUSDT,CCCUSDT,DDDUSDT","absolute funding");
 assert(names({sort:"volume"})==="BBBUSDT,EEEUSDT,DDDUSDT,AAAUSDT,CCCUSDT","volume excludes stale ticker");
 const filtered=scan(all,{...fresh,minVolume:10000000});assert(filtered.rows.length===1&&filtered.rows[0].q.symbol==="BBBUSDT"&&filtered.matched===5&&filtered.eligible===1,"fresh volume threshold");
 const offline=scan(all,{...fresh,feedState:"unavailable"});assert(offline.ranked===0&&offline.unranked===5&&offline.rows.every(v=>v.rank===null&&v.mark===null&&v.change===null&&v.funding===null),"outage no rank or values");
 assert(scan(all,{...fresh,filter:" ccc "}).rows[0].rank===null,"search retains explicit unranked row");
 assert(view(q("BADUSDT",1,.02,5,{mark:null}),"fresh",now).markStatus==="MISSING","missing mark status");
 assert(view(q("FUTUSDT",1,.02,5,{tickerTime:now+30001}),"fresh",now).change===null,"future ticker suppressed");
 assert(view(a,"fresh",now).funding===0,"zero funding is valid");
 const many=Array.from({length:100},(_,i)=>q(String(i).padStart(3,"0")+"USDT",i,0,100));const cap=scan(many,{...fresh,sort:"gainers"});assert(cap.rows.length===80&&cap.ranked===100&&cap.rows[79].rank===80,"display cap and true counts");
 assert(all[0]===a&&all[1]===b,"input order unchanged");
 let rejected=0;for(const opts of [{sort:"constructor"},{minVolume:1},{now:NaN}]){try{scan(all,{...fresh,...opts})}catch{rejected++}}assert(rejected===3,"invalid config");
}
let n=0;checks(scanMarkets,marketView,(condition,message)=>{assert.ok(condition,message);n++});console.log("Market screen: "+n+" assertions passed");
