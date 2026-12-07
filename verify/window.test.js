import assert from "node:assert/strict";
import {trialHistoryPath,TRIAL_HISTORY_BARS,TRIAL_INTERVALS} from "../src/desk/window.js";
import {registerTrial,trialHistoryQuery,evaluateTrial,FORWARD_BARS,WARMUP_BARS} from "../src/desk/forward.js";
import handler,{createHandler} from "../api/binance.js";
const now=1800000000000,quote={symbol:"BTCUSDT",mark:100,markTime:now};
const t=registerTrial({symbol:quote.symbol,interval:"4h",quote},now);
const q=trialHistoryQuery(t,t.end),ms=TRIAL_INTERVALS[t.interval];
let count=0;async function check(name,f){await f();console.log("PASS "+name);count++}
await check("exact frozen window and inclusive exchange end",()=>{const path=trialHistoryPath(q,t.end),p=new URL(path,"https://fapi.binance.com").searchParams;assert.equal(p.get("startTime"),String(t.start-50*ms));assert.equal(p.get("endTime"),String(t.end-1));assert.equal(p.get("limit"),String(WARMUP_BARS+FORWARD_BARS));assert.equal(TRIAL_HISTORY_BARS,230)});
await check("late evaluation never shifts historical query",()=>assert.deepEqual(trialHistoryQuery(t,t.end+2000*ms),q));
await check("not before the complete window",()=>{assert.throws(()=>trialHistoryQuery(t,t.end-1));assert.throws(()=>trialHistoryPath(q,t.end-1))});
await check("daily UTC window supported",()=>{const d=registerTrial({symbol:quote.symbol,interval:"1d",quote},now);const query=trialHistoryQuery(d,d.end);assert.ok(trialHistoryPath(query,d.end).includes("interval=1d"))});
await check("reject injection, arrays, prototype keys and malformed bounds",()=>{for(const bad of [{symbol:"BTCUSDT&limit=1500"},{symbol:["BTCUSDT"]},{interval:"toString"},{interval:["4h"]},{from:["1"]},{from:"1e12"},{from:"-1"},{from:"9007199254740992"},{from:String(Number(q.from)+1)},{to:String(t.end+ms)},{to:String(t.end-ms)}])assert.throws(()=>trialHistoryPath({...q,...bad},t.end))});
await check("evaluated trial cannot request a replacement result",()=>{const bars=Array.from({length:230},(_,i)=>({time:Number(q.from)+i*ms,end:Number(q.from)+(i+1)*ms-1,open:100,high:101,low:99,close:100,volume:1}));const done=evaluateTrial(t,bars,t.end);assert.throws(()=>trialHistoryQuery(done,t.end));assert.throws(()=>evaluateTrial(t,bars.slice(1),t.end))});
function res(){return {code:null,body:null,headers:{},setHeader(k,v){this.headers[k]=v},status(c){this.code=c;return this},json(b){this.body=b;return this}}}
const original=globalThis.fetch;
const old=registerTrial({symbol:"BTCUSDT",interval:"4h",quote:{...quote,markTime:1600000000000}},1600000000000);
const request=trialHistoryQuery(old,old.end);
try{
 await check("relay sends only bounded read-only request",async()=>{let called=0;globalThis.fetch=async(url)=>{called++;assert.equal(url,"https://fapi.binance.com"+trialHistoryPath(request));return {ok:true,json:async()=>[]}};const r=res();await handler({method:"GET",query:request},r);assert.equal(called,1);assert.equal(r.code,200);assert.equal(r.body.source,"Binance USD-M REST");assert.deepEqual(r.body.data,[])});
 await check("invalid request or POST does not call provider",async()=>{globalThis.fetch=async()=>{throw Error("Unexpected fetch")};const a=res(),b=res();await handler({method:"GET",query:{...request,to:"1"}},a);await handler({method:"POST",query:request},b);assert.equal(a.code,400);assert.equal(b.code,405);assert.equal(a.headers["Cache-Control"],"no-store")});
 await check("provider access and rate limits preserved without fallback",async()=>{for(const status of [403,418,429,451,500]){let count=0;globalThis.fetch=async()=>{count++;return {ok:false,status}};const r=res();await createHandler()({method:"GET",query:request},r);assert.equal(r.code,status===500?502:status);assert.equal(count,1);assert.equal(r.headers["Cache-Control"],"no-store")}});
}finally{globalThis.fetch=original}
console.log(count+" frozen-history checks passed");
