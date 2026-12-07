import assert from "node:assert/strict";
import {createProviderBackoff,retrySeconds} from "../src/desk/provider-backoff.js";
import {createHandler} from "../api/binance.js";
let now=1800000000000;
assert.equal(retrySeconds(429,"20",now),300);
assert.equal(retrySeconds(429,"900",now),900);
assert.equal(retrySeconds(418,null,now),259200);
assert.equal(retrySeconds(451,"invalid",now),86400);
assert.equal(retrySeconds(418,"600",now),600);
assert.equal(retrySeconds(429,new Date(now+900000).toUTCString(),now),900);
assert.equal(retrySeconds(429,"1e3",now),300);
assert.equal(retrySeconds(429,"999999999999999999999999999",now),300);
assert.equal(retrySeconds(500,"900",now),0);
const guard=createProviderBackoff(()=>now);
guard.assertOpen();
guard.record(429,"900");
guard.record(403,"300");
assert.equal(guard.current().retryAfter,900);
assert.throws(()=>guard.assertOpen(),e=>e.status===429&&e.retryAfter===900);
now+=900000;
guard.assertOpen();
assert.equal(guard.current(),null);
const handle=createHandler(()=>now),original=globalThis.fetch;
function response(){return {code:null,headers:{},body:null,status(n){this.code=n;return this},setHeader(k,v){this.headers[k]=v},json(b){this.body=b;return this}}}
async function req(query){const r=response();await handle({method:"GET",query},r);return r}
let calls=0;
try{
 globalThis.fetch=async()=>{calls++;return {ok:false,status:429,headers:{get:()=> "900"}}};
 const a=await req({mode:"depth",symbol:"BTCUSDT"});
 assert.equal(a.code,429);assert.equal(a.headers["Retry-After"],"900");assert.equal(a.headers["Cache-Control"],"no-store");
 now+=1000;
 const b=await req({mode:"markets"});
 assert.equal(b.code,429);assert.equal(b.headers["Retry-After"],"899");assert.equal(calls,1);
 const invalid=await req({mode:"depth",symbol:"bad"});
 assert.equal(invalid.code,400);assert.equal(calls,1);
 now+=899000;
 globalThis.fetch=async()=>{calls++;return {ok:true,json:async()=>({fixture:true})}};
 const c=await req({mode:"depth",symbol:"ETHUSDT"});
 assert.equal(c.code,200);assert.equal(calls,2);
}finally{globalThis.fetch=original}
console.log("PASS provider backoff, retry header, no upstream during cooldown, expiry and isolation");
