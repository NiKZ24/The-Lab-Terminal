import assert from "node:assert/strict";
import handler,{createHandler} from "../api/binance.js";
import {inspectCandles,inspectDepth} from "./public-feed-validation.js";
const original=globalThis.fetch;
function res(){return {code:null,headers:{},body:null,status(n){this.code=n;return this},setHeader(k,v){this.headers[k]=v},json(b){this.body=b;return this}}}
async function request(query,method="GET",handle=handler){const r=res();await handle({method,query},r);return r}
try{
 let urls=[];
 globalThis.fetch=async url=>{urls.push(url);return {ok:true,json:async()=>({fixture:true})}};
 const w=await request({mode:"candles",symbol:"BTCUSDT",interval:"1w"});
 assert.equal(w.code,200);assert.equal(urls.at(-1),"https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT&interval=1w&limit=500");
 for(const limit of [undefined,"100","500","1000"]){
  const d=await request({mode:"depth",symbol:"BTCUSDT",limit});
  assert.equal(d.code,200);assert.equal(d.headers["Cache-Control"],"no-store");assert.equal(urls.at(-1),"https://fapi.binance.com/fapi/v1/depth?symbol=BTCUSDT&limit="+(limit??"100"));
 }
 const count=urls.length;
 for(const limit of ["1","1001","1e3",["100"],"100&symbol=ETHUSDT",null])assert.equal((await request({mode:"depth",symbol:"BTCUSDT",limit})).code,400);
 assert.equal((await request({mode:"depth",symbol:"BTCUSDT&limit=100"})).code,400);
 assert.equal((await request({mode:"candles",symbol:"BTCUSDT",interval:"1m"})).code,400);
 assert.equal((await request({mode:"depth",symbol:"BTCUSDT"},"POST")).code,405);
 assert.equal(urls.length,count);
 for(const status of [403,418,429,451,500]){
  let calls=0;globalThis.fetch=async()=>{calls++;return {ok:false,status}};
  const r=await request({mode:"depth",symbol:"BTCUSDT"},"GET",createHandler());
  assert.equal(r.code,status===500?502:status);assert.equal(calls,1);assert.equal(r.headers["Cache-Control"],"no-store");
 }
}finally{globalThis.fetch=original}
const now=1800000000000,ms=604800000,start=now-2*ms-1000;
const bar=t=>[t,"100","110","90","105","1",t+ms-1];
const bars=[bar(start),bar(start+ms),bar(start+2*ms)];
assert.equal(inspectCandles(bars,"1w",now).closedBars,2);
assert.throws(()=>inspectCandles(bars,"1w",now+3*ms));
assert.throws(()=>inspectCandles([bar(start),bar(start+ms-1)],"1w",now));
assert.throws(()=>inspectCandles([bar(start),[start+ms,"100","90","80","105","1",start+2*ms-1]],"1w",now));
const book={lastUpdateId:1,E:now-100,T:now-200,bids:[["100","2"],["99","1"]],asks:[["101","1"],["102","2"]]};
assert.equal(inspectDepth(book,now).bidLevels,2);
assert.throws(()=>inspectDepth({...book,T:now-31000},now));
assert.throws(()=>inspectDepth({...book,bids:[["102","1"]]},now));
assert.throws(()=>inspectDepth({...book,asks:[["101","1"],["101","2"]]},now));
assert.throws(()=>inspectDepth({...book,bids:[["100","NaN"]]},now));
console.log("PASS weekly candles, bounded depth, read-only restrictions, stale-data and payload validation");
