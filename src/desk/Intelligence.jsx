import React,{useEffect,useRef,useState} from "react";
import {binanceQuery} from "./client.js";
import {ageStatus,parseCandles,positive} from "./engine.js";
import {scanCandidate,derivativeSnapshot,derivativeDisplay} from "./research.js";
import {scanSnapshotStatus} from "./signal-freshness.js";
const fmt=(x,d=2)=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:d}):"—";
const pct=x=>Number.isFinite(x)?fmt(x)+"%":"—";
const utc=x=>Number.isFinite(x)?new Date(x).toISOString().slice(0,16).replace("T"," ")+" UTC":"—";
const valid=/^[A-Z0-9]{2,30}USDT$/;
export function ResearchEvidence({data}){
 if(!data)return null;
 return <div className="ed-form"><h3>Robustness & benchmark</h3><p>Same holdout, fixed strategy. No optimized parameters. No risk-equivalence claim.</p>
 <div className="ed-metrics"><div className="ed-metric"><span>Double-cost return</span><strong>{pct(data.stressedNetPct)}</strong></div><div className="ed-metric"><span>Unlevered long price proxy</span><strong>{pct(data.benchmark.netPct)}</strong></div><div className="ed-metric"><span>Cash benchmark</span><strong>0%</strong></div><div className="ed-metric"><span>Profitable time blocks</span><strong>{data.positiveBlocks}/3</strong></div></div>
 <div className="ed-tablewrap"><table className="ed-table"><thead><tr><th>Holdout block</th><th>Trades</th><th>Net return</th><th>Expectancy R</th></tr></thead><tbody>{data.blocks.map((b,i)=><tr key={b.from}><td>{i+1} · {utc(b.from)}</td><td>{b.trades}</td><td>{pct(b.netPct)}</td><td>{fmt(b.expectancyR)}</td></tr>)}</tbody></table></div>
 <div className="ed-state ed-warning">{data.gate}{data.reasons.map(x=><div key={x}>{x}</div>)}</div><p className="ed-note">{data.benchmark.description} {data.limitations}</p></div>
}
export function DerivativesEvidence({symbol,now=Date.now()}){
 const [job,setJob]=useState({});const ctrl=useRef(null);
 useEffect(()=>()=>ctrl.current?.abort(),[]);
 const data=job.symbol===symbol&&job.data?derivativeDisplay(job.data,now):null;
 async function load(){
  ctrl.current?.abort();const c=new AbortController();ctrl.current=c;setJob({symbol,loading:true});
  try{const p=await binanceQuery({mode:"derivatives",symbol},c.signal);const d=derivativeSnapshot(p.data.oi,p.data.funding,Date.now(),symbol);if(!c.signal.aborted)setJob({symbol,data:d,receivedAt:p.receivedAt})}
  catch(e){if(!c.signal.aborted)setJob({symbol,error:e.message})}
 }
 return <div className="ed-form"><div className="ed-sectionhead"><div><h3>Derivatives evidence · {symbol}</h3><p>Binance only · Public OI and settled funding · Not cross-exchange aggregates</p></div><button disabled={!valid.test(symbol)||job.loading&&job.symbol===symbol} onClick={load}>{job.loading&&job.symbol===symbol?"Loading…":"Fetch OI / funding"}</button></div>
 {job.symbol===symbol&&job.error&&<div className="ed-state ed-warning">{job.error}</div>}
 {data&&<><div className="ed-state" role="status">OI: {data.oiStatus} · Settled funding: {data.fundingStatus}. Snapshot only; fetch again for updates.</div><div className="ed-metrics"><div className="ed-metric"><span>Open interest (base units)</span><strong>{fmt(data.oiUnits)}</strong><small>{utc(data.oiAt)}</small></div><div className="ed-metric"><span>OI value (USDT)</span><strong>{fmt(data.oiValue)}</strong></div><div className="ed-metric"><span>24h OI change (units)</span><strong>{pct(data.oiChange24hPct)}</strong></div><div className="ed-metric"><span>24h OI value change</span><strong>{pct(data.oiNotionalChange24hPct)}</strong></div><div className="ed-metric"><span>Last settled funding</span><strong>{data.lastSettledFunding===null?"—":fmt(data.lastSettledFunding*100,5)+"%"}</strong><small>{utc(data.fundingAt)}</small></div></div><p className="ed-note">Snapshot received {utc(job.receivedAt)}. OI units and value changes differ because price changes. 24h changes require an exact timestamp match. OI expires after 8h and settled funding after 24h; these are age limits, not live-data guarantees. Latest funding is a settled observation; no assumed funding interval or annualization. No inferred liquidation map.</p></>}
 </div>
}
export function SignalScreen({quotes,feedState,now,selectSymbol,onResearch}){
 const [input,setInput]=useState("BTCUSDT, ETHUSDT, SOLUSDT");
 const [interval,setIntervalValue]=useState("4h"),[job,setJob]=useState({rows:[],running:false}),ctrl=useRef(null);
 useEffect(()=>()=>ctrl.current?.abort(),[]);
 const symbols=[...new Set(input.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
 const bad=symbols.length===0||symbols.length>8||symbols.some(s=>!valid.test(s));
 const config=JSON.stringify([symbols,interval]);
 const current=job.config===config;
 async function run(){
  if(bad||feedState!=="fresh")return;
  ctrl.current?.abort();const c=new AbortController();ctrl.current=c;
  setJob({config,rows:[],running:true,startedAt:Date.now()});
  const rows=[],ms=interval==="4h"?14400000:86400000;
  for(const symbol of symbols){
   if(c.signal.aborted)return;
   const q=quotes.find(x=>x.symbol===symbol);
   if(!q||ageStatus(q.markTime,Date.now())!=="fresh"||positive(q.mark)===null){rows.push({symbol,state:"DATA UNAVAILABLE"});setJob(s=>({...s,rows:[...rows]}));continue}
   try{
    const r=await binanceQuery({mode:"candles",symbol,interval},c.signal);
    if(c.signal.aborted)return;
    rows.push({symbol,...scanCandidate(parseCandles(r.data,ms,Date.now()),q,ms,Date.now())});
   }catch(e){
    if(c.signal.aborted)return;
    rows.push({symbol,state:"DATA ERROR",error:e.message});
    if([403,418,429,451].includes(e.status)){setJob(s=>({...s,rows:[...rows],running:false,finishedAt:Date.now(),error:"Provider access/rate limit; remaining requests cancelled."}));return}
   }
   if(!c.signal.aborted)setJob(s=>({...s,rows:[...rows]}));
  }
  if(!c.signal.aborted)setJob(s=>({...s,running:false,finishedAt:Date.now()}));
 }
 const stop=()=>{ctrl.current?.abort();setJob(s=>({...s,running:false,error:"Scan stopped by user"}))};
 return <><div className="ed-sectionhead"><div><h3>Signal intelligence</h3><p>Manual research scan, not a robot issuing trades. Closed-bar breakout, fixed holdout and double-cost filter. Maximum eight symbols per scan.</p></div></div>
 <div className="ed-form"><label className="ed-field"><span>Binance USDT perpetual symbols</span><input value={input} onChange={e=>setInput(e.target.value)} disabled={job.running}/></label><div className="ed-tools"><label className="ed-field"><span>Timeframe</span><select disabled={job.running} value={interval} onChange={e=>setIntervalValue(e.target.value)}><option value="4h">4 hours</option><option value="1d">1 day</option></select></label><button className="ed-primary" disabled={bad||job.running||feedState!=="fresh"} onClick={run}>Scan research candidates</button>{job.running&&<button onClick={stop}>Stop</button>}</div>{bad&&<div className="ed-state ed-warning">Enter 1–8 valid USDT contract symbols.</div>}{feedState!=="fresh"&&<div className="ed-state ed-warning">Current market feed required.</div>}</div>
 {current&&job.error&&<div className="ed-state ed-warning">{job.error}</div>}
 {current&&job.rows.length>0&&<><p className="ed-note">Scan snapshot · {utc(job.startedAt)} · {job.rows.length}/{symbols.length} checked. Default simulation costs: 5 bps fee, 3 bps slippage per side, adverse funding 2 bps / 8h. Historical results are retained but cannot appear current after the next candle close, quote expiry or feed outage. Status refreshes with the desk clock; rerun to refresh evidence.</p><div className="ed-tablewrap"><table className="ed-table"><thead><tr><th>Symbol</th><th>State</th><th>Hypothesis</th><th>Holdout trades</th><th>Net return</th><th>Double cost</th><th>Time blocks</th><th>Evidence</th></tr></thead><tbody>{job.rows.map(r=><tr key={r.symbol}><td><button className="ed-symbol" onClick={()=>selectSymbol(r.symbol)}>{r.symbol}</button></td><td>{scanSnapshotStatus(r,interval==="4h"?14400000:86400000,feedState,now)}<small>{r.error||r.reasons?.join("; ")}</small></td><td>{r.side?((scanSnapshotStatus(r,interval==="4h"?14400000:86400000,feedState,now)===r.state?"":"Historical · ")+r.side):"—"}<small>{utc(r.signalTime)}</small></td><td>{r.holdoutTrades??"—"}</td><td>{pct(r.holdoutNetPct)}</td><td>{pct(r.doubleCostNetPct)}</td><td>{r.positiveBlocks===undefined?"—":r.positiveBlocks+"/3"}</td><td><button onClick={()=>onResearch(r.symbol,interval)}>Research</button></td></tr>)}</tbody></table></div></>}
 <div className="ed-state">No signal is certified profitable. Passing the preliminary filter only means prospective forward testing is required. No trade, order, or notification is sent.</div></>
}
