import React,{useEffect,useRef,useState} from "react";
import {binanceQuery} from "./client.js";
import {parseDepth,depthFresh,depthBand,estimateSweep} from "./depth.js";
const fmt=(v,d=6)=>Number.isFinite(v)?v.toLocaleString("en-US",{maximumSignificantDigits:d}):"—";
const usd=v=>Number.isFinite(v)?fmt(v)+" USDT":"—";
const utc=t=>new Date(t).toISOString().replace("T"," ").slice(0,19)+" UTC";
export default function DepthPanel({symbol}){
 // Key by symbol: no prior symbol's snapshot can be presented as current.
 return <Depth key={symbol} symbol={symbol}/>;
}
function Depth({symbol}){
 const [job,setJob]=useState({}),[now,setNow]=useState(Date.now),[size,setSize]=useState(""),[side,setSide]=useState("BUY");
 const controller=useRef(null);
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>{clearInterval(timer);controller.current?.abort()}},[]);
 const current=depthFresh(job.book,now);
 const blocked=job.retryAt>now;
 const valid=/^[A-Z0-9]{2,30}USDT$/.test(symbol);
 async function load(){
  if(!valid||blocked||job.loading)return;
  const c=new AbortController();controller.current?.abort();controller.current=c;
  setJob({loading:true});
  try{
   const p=await binanceQuery({mode:"depth",symbol,limit:"100"},c.signal);
   const t=Date.now(),book=parseDepth(p.data,t,100);
   if(!c.signal.aborted){setNow(t);setJob({book})}
  }catch(e){
   if(!c.signal.aborted)setJob({error:e.message,retryAt:[403,418,429,451].includes(e.status)?Date.now()+Math.max(300,e.retryAfter||300)*1000:0});
  }
 }
 const bands=current?[10,25,50,100].map(b=>depthBand(job.book,b,now)):[];
 let sweep=null,error=null;
 if(current&&size.trim()!==""){
  try{sweep=estimateSweep(job.book,side,Number(size),now)}catch(e){error=e.message}
 }
 return <div className="ed-form">
 <div className="ed-sectionhead"><div><h3>Binance liquidity snapshot · {symbol}</h3><p>Visible resting orders, up to 100 levels per side. Manual snapshot, not a liquidation map or streaming DOM.</p></div><button onClick={load} disabled={!valid||job.loading||blocked}>{job.loading?"Fetching…":blocked?"Provider cooldown":"Fetch snapshot"}</button></div>
 {job.error&&<div className="ed-state ed-warning" role="status">{job.error}{blocked?" · Request blocked until the provider cooldown ends; do not bypass provider restrictions.":""}</div>}
 {job.book&&!current&&<div className="ed-state ed-warning" role="status">Snapshot expired. Refresh before using any liquidity estimate.</div>}
 {!job.book&&!job.loading&&!job.error&&<p className="ed-note">Fetch a public book. The selected contract symbol is sent; hypothetical size stays in this browser.</p>}
 {current&&<><div className="ed-metrics"><div className="ed-metric"><span>Best bid</span><strong>{fmt(job.book.bid,9)}</strong></div><div className="ed-metric"><span>Best ask</span><strong>{fmt(job.book.ask,9)}</strong></div><div className="ed-metric"><span>Spread</span><strong>{fmt(job.book.spreadBps)} bps</strong></div><div className="ed-metric"><span>Exchange snapshot age</span><strong>{Math.max(0,Math.floor((now-job.book.transactionTime)/1000))}s</strong><small>{utc(job.book.transactionTime)}</small></div></div>
 <div className="ed-tablewrap"><table className="ed-table"><thead><tr><th>Distance from midpoint</th><th>Visible bid notional</th><th>Visible ask notional</th></tr></thead><tbody>{bands.map(b=><tr key={b.bps}><td>{b.bps} bps</td><td>{usd(b.bid)}<small>{b.bidCovered?"Band reached":"Depth truncated before band edge"}</small></td><td>{usd(b.ask)}<small>{b.askCovered?"Band reached":"Depth truncated before band edge"}</small></td></tr>)}</tbody></table></div>
 <h3>Hypothetical immediate sweep</h3><div className="ed-formgrid"><label className="ed-field"><span>Direction</span><select value={side} onChange={e=>setSide(e.target.value)}><option value="BUY">Buy (consume asks)</option><option value="SELL">Sell (consume bids)</option></select></label><label className="ed-field"><span>Base quantity (not USDT)</span><input type="number" min="0" step="any" value={size} onChange={e=>setSize(e.target.value)} placeholder="Enter hypothetical quantity"/></label></div>
 {error&&<div className="ed-state ed-warning">{error}</div>}
 {sweep&&<><div className="ed-state" role="status">{sweep.complete?"Requested size covered by visible snapshot only":"Insufficient visible depth; full-size estimate unavailable"} · {fmt(sweep.filledQty,9)} / {fmt(sweep.requestedQty,9)} base units · {sweep.levels} levels</div><div className="ed-metrics"><div className="ed-metric"><span>Visible matched notional</span><strong>{usd(sweep.visibleNotional)}</strong></div><div className="ed-metric"><span>Full-size average price</span><strong>{fmt(sweep.averagePrice,9)}</strong></div><div className="ed-metric"><span>Cost vs midpoint</span><strong>{sweep.midCostBps===null?"—":fmt(sweep.midCostBps)+" bps"}</strong></div><div className="ed-metric"><span>Additional sweep vs best price</span><strong>{sweep.sweepCostBps===null?"—":fmt(sweep.sweepCostBps)+" bps"}</strong></div></div></>}
 </>}
 <p className="ed-note">Binance USD-M /fapi/v1/depth; RPI and undisplayed orders excluded. Orders may cancel or change before execution. 30-second expiry, no latency, fees, queue, order validation, market impact beyond the static snapshot, or fill guarantee. No order or recommendation is sent.</p>
 </div>
}
