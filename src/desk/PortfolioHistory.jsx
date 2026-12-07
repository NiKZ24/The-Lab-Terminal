import React,{useEffect,useRef,useState} from "react";
import {binanceQuery} from "./client.js";
import {ageStatus} from "./engine.js";
import {riskExposure,portfolioHistory,MAX_SYMBOLS} from "./portfolioRisk.js";
const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:d}):"—";
const utc=t=>Number.isFinite(t)?new Date(t).toISOString().replace("T"," ").slice(0,19)+" UTC":"—";
export default function PortfolioHistory({ledger,risk,feedState,now}){
 const [consent,setConsent]=useState(false),[job,setJob]=useState({running:false}),ctrl=useRef(null);
 const key=JSON.stringify([ledger.positions.map(p=>[p.id,p.symbol,p.side,p.qty,p.entry]),ledger.equity,ledger.equityAt]);
 useEffect(()=>()=>ctrl.current?.abort(),[key]);
 let exposure=null,issue="";
 try{if(feedState!=="fresh"||risk.partial)throw Error("All recorded marks must be current");exposure=riskExposure(risk.rows,now)}catch(e){issue=e.message}
 const current=job.key===key;
 async function run(){
  if(!consent||!exposure)return;
  const start=Date.now();let groups;
  try{groups=riskExposure(risk.rows,start)}catch(e){setJob({key,error:e.message,running:false});return}
  ctrl.current?.abort();const c=new AbortController();ctrl.current=c;
  const history=new Map(),eq=ageStatus(ledger.equityAt,start,86400000)==="fresh"?ledger.equity:null;
  setJob({key,running:true,done:0,total:groups.length});
  try{
   for(const g of groups){
    const p=await binanceQuery({mode:"risk-history",symbol:g.symbol},c.signal);
    if(c.signal.aborted)return;
    history.set(g.symbol,p.data);setJob(s=>({...s,done:history.size}));
   }
   const result=portfolioHistory(groups,history,start,eq);
   if(!c.signal.aborted)setJob({key,result,running:false});
  }catch(e){if(!c.signal.aborted)setJob({key,running:false,error:e.message})}
 }
 const result=current?job.result:null;
 return <div className="ed-form"><div className="ed-sectionhead"><div><h3>Historical portfolio risk</h3><p>Replay 90 aligned daily mark-price returns against the current recorded signed notionals. Snapshot only, not live risk or a liquidation model.</p></div></div>
 <label className="ed-riskconsent"><input type="checkbox" checked={consent} disabled={current&&job.running} onChange={e=>setConsent(e.target.checked)}/> Allow public history requests for my recorded contract symbols. Symbols go to the Binance relay; position quantities, equity, notes and calculations stay in this browser.</label>
 <div className="ed-tools"><button className="ed-primary" disabled={!consent||!exposure||current&&job.running} onClick={run}>Calculate 90-day historical risk</button>{current&&job.running&&<><button onClick={()=>{ctrl.current?.abort();setJob({key,running:false,error:"Cancelled"})}}>Cancel</button><small>{job.done}/{job.total} histories</small></>}</div>
 {issue&&<div className="ed-state ed-warning">{issue}</div>}
 {current&&job.error&&<div className="ed-state ed-warning">No portfolio estimate: {job.error}. No missing symbols are silently excluded.</div>}
 {result&&<><p className="ed-note">Notional snapshot {utc(result.asOf)} · {result.sample} complete daily scenarios · {utc(result.from)} → {utc(result.to)}. Market moves since snapshot are not reflected.</p>
 <div className="ed-metrics">{[["Daily P&L standard deviation",fmt(result.sd)+" USDT"],["Mean of worst "+result.tailN+" days",fmt(result.tailMean)+" USDT"],["Worst observed day",fmt(result.worst.pnl)+" USDT"],["Tail mean / recorded equity",result.tailMeanEquityPct===null?"—":fmt(result.tailMeanEquityPct)+"%"]].map(([l,v])=><div className="ed-metric" key={l}><span>{l}</span><strong>{v}</strong></div>)}</div>
 <p className="ed-note">Worst day: {utc(result.worst.time)}. Tail estimate uses five observed days only; not a calibrated probability or loss limit. Equity is included only if the snapshot was less than 24 hours old at calculation.</p>
 <h3>Signed exposure by contract</h3><div className="ed-tablewrap"><table className="ed-table"><thead><tr><th>Contract</th><th>Gross USDT</th><th>Net USDT</th></tr></thead><tbody>{result.exposures.map(g=><tr key={g.symbol}><td>{g.symbol}</td><td>{fmt(g.gross)}</td><td>{fmt(g.net)}</td></tr>)}</tbody></table></div>
 <h3>Daily mark-return correlation</h3><div className="ed-tablewrap"><table className="ed-table"><thead><tr><th>Contract</th>{result.exposures.map(g=><th key={g.symbol}>{g.symbol}</th>)}</tr></thead><tbody>{result.correlation.map((row,i)=><tr key={result.exposures[i].symbol}><th>{result.exposures[i].symbol}</th>{row.map((v,j)=><td key={j} style={v===null?{}:{background:v>=0?"rgba(232,97,97,"+(Math.abs(v)*.17)+")":"rgba(67,170,145,"+(Math.abs(v)*.17)+")"}}>{fmt(v)}</td>)}</tr>)}</tbody></table></div></>}
 <p className="ed-note">Fixed current notionals × historical simple returns, not historical account returns. Same-symbol longs and shorts net for price exposure only; gross still matters for margin. No funding, fees, liquidation, intraday path, slippage, dynamic sizing or forecast. Correlations can change in a crash. Up to {MAX_SYMBOLS} contracts; requires every contract to have 91 contiguous daily closes. No external AI request.</p></div>
}
