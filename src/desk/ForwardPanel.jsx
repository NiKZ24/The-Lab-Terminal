import React,{useEffect,useRef,useState} from "react";
import {ageStatus,parseCandles,positive} from "./engine.js";
import {binanceQuery} from "./client.js";
import {registerTrial,appendTrial,recordTrialResult,validateBook,trialHistoryQuery,trialCoverage,FORWARD_BARS,INTERVALS,MAX_TRIALS} from "./forward.js";
const utc=t=>new Date(t).toISOString().replace("T"," ").slice(0,16)+" UTC";
const fmt=(x,suffix="")=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:2})+suffix:"—";
const empty=()=>({version:1,trials:[]});
function read(key){
 if(!key)throw Error("Sign in to register a local trial");
 const raw=window.localStorage.getItem(key);
 return raw?validateBook(JSON.parse(raw)):empty();
}
function initial(key){if(!key||typeof window==="undefined")return {book:empty(),error:null};try{return {book:read(key),error:null}}catch(e){return {book:empty(),error:"Trial storage unreadable; writes blocked: "+e.message}}}

export default function ForwardPanel({accountId,symbol,quote,feedState,now}){
 const key=accountId?"thelab.forward.v1."+accountId:null;
 const [state,setState]=useState(()=>initial(key)),[interval,setIntervalValue]=useState("4h"),[busy,setBusy]=useState(null),[message,setMessage]=useState(""),[error,setError]=useState("");
 const ctrl=useRef(null);
 useEffect(()=>{const sync=e=>{if(e.key===key)setState(initial(key))};window.addEventListener("storage",sync);return()=>{window.removeEventListener("storage",sync);ctrl.current?.abort()}},[key]);
 const trials=state.book.trials;
 const coverage=state.error?null:trialCoverage(trials,now);
 const current=feedState==="fresh"&&quote?.symbol===symbol&&ageStatus(quote.markTime,now)==="fresh"&&positive(quote.mark)!==null;
 const active=trials.some(t=>t.symbol===symbol&&t.interval===interval&&!t.result);
 function write(change){
  if(!key||state.error)throw Error(state.error||"Sign in first");
  // Read latest local book before writing. LocalStorage is not a cross-tab transaction.
  const next=validateBook(change(read(key)));window.localStorage.setItem(key,JSON.stringify(next));setState({book:next,error:null});
 }
 function enroll(){
  setError("");setMessage("");
  try{if(feedState!=="fresh")throw Error("Current market feed required");const t=registerTrial({symbol,interval,quote});write(b=>appendTrial(b,t));setMessage("Frozen trial registered. First scored bar: "+utc(t.start))}
  catch(e){setError(e.message)}
 }
 async function evaluate(t){
  if(busy||!key||state.error)return;
  const c=new AbortController();ctrl.current=c;setBusy(t.id);setError("");setMessage("");
  try{
   if(Date.now()<t.end)throw Error("Full window not closed");
   const p=await binanceQuery(trialHistoryQuery(t),c.signal);
   const ts=Date.now(),rows=parseCandles(p.data,INTERVALS[t.interval],ts);
   if(c.signal.aborted)return;
   write(b=>recordTrialResult(b,t,rows,ts));setMessage("Full-window simulated result saved. No proof of edge.")
  }catch(e){if(!c.signal.aborted)setError(e.message)}
  finally{if(!c.signal.aborted)setBusy(null)}
 }
 return <>
 <div className="ed-sectionhead"><div><h3>Prospective research</h3><p>Register a fixed future test before observing any scored candle. Not paper-order execution or a live broker emulator.</p></div></div>
 <div className="ed-form">
 <h3>Freeze a research window · {symbol}</h3>
 <p>Fixed 20-bar breakout / SMA50 / ATR14, 1.5 ATR stop, 2R target, up to 10 bars. Each trial begins on the next strictly future UTC bar, runs {FORWARD_BARS} bars and is scored only after the entire window closes.</p>
 <div className="ed-tools"><label className="ed-field"><span>Trial timeframe</span><select value={interval} onChange={e=>setIntervalValue(e.target.value)}><option value="4h">4h · 30 days</option><option value="1d">1d · 180 days</option></select></label><button className="ed-primary" disabled={!key||!!state.error||!current||active||!!busy||trials.length>=MAX_TRIALS} onClick={enroll}>Register future trial</button></div>
 <p className="ed-note">Frozen assumptions: 5 bps fee and 3 bps slippage per side, adverse funding 2 bps / 8h, 0.5% risk budget and max 1× notional. Independent hypothetical 10,000 USDT per trial; no actual funds. Evaluation requests the exact registered window plus warmup, even when evaluated later, subject to Binance data availability. No parameter optimization or live portfolio sizing.</p>
 {!current&&<div className="ed-state ed-warning">A current matching quote is required to register.</div>}{active&&<div className="ed-state">An unevaluated trial already exists for this symbol and timeframe.</div>}{!key&&<div className="ed-state ed-warning">Sign in to save trial records.</div>}
 </div>
 {state.error&&<div className="ed-state ed-warning" role="alert">{state.error}</div>}{error&&<div className="ed-state ed-warning" role="alert">{error}</div>}{message&&<div className="ed-state" role="status">{message}</div>}
 <div className="ed-sectionhead"><div><h3>Evaluation coverage</h3><p>All locally registered trials, separated by timeframe. Unscored completed windows remain visible in the denominator.</p></div></div>
 {coverage?<div className="ed-tablewrap"><table className="ed-table"><thead><tr><th>Timeframe</th><th>Registered</th><th>Not started / open</th><th>Due / scored</th><th>Coverage of ended windows</th><th>Positive / negative / flat / no trades</th><th>Simulated closed trades</th><th>Clock conflicts</th></tr></thead><tbody>{coverage.map(x=><tr key={x.interval}><td>{x.interval}</td><td>{x.registered}</td><td>{x.awaiting} / {x.running}</td><td>{x.due} / {x.scored}</td><td>{fmt(x.coveragePct,"%")}</td><td>{x.positive} / {x.negative} / {x.flat} / {x.noTrades}</td><td>{x.trades}</td><td>{x.clockConflict}</td></tr>)}</tbody></table></div>:<div className="ed-state ed-warning">Coverage unavailable: check storage and device clock.</div>}
 {coverage?.some(x=>x.due>0)&&<div className="ed-state ed-warning" role="status">Ended windows still need evaluation. Scored results alone may overstate performance.</div>}
 {coverage?.some(x=>x.clockConflict>0)&&<div className="ed-state ed-warning">Future-dated registrations or results excluded from coverage; check device clock and local records.</div>}
 <p className="ed-note">Coverage = scored / (scored + ended unscored), excluding clock conflicts. Positive, negative and flat refer to trial net return, not individual trade win rate; zero-trade windows are separate. Closed trade counts are descriptive, not independent samples. No pooled returns or proof of edge.</p>
 <h3>Registered trials · {trials.length}/{MAX_TRIALS}</h3>
 {trials.length===0?<div className="ed-state">No trials registered. No results or sample trades are invented.</div>:<div className="ed-tablewrap"><table className="ed-table"><thead><tr><th>Trial</th><th>Frozen window</th><th>State</th><th>Trades</th><th>Net return</th><th>Expectancy R</th><th>Closed-trade DD</th><th>Action</th></tr></thead><tbody>{[...trials].reverse().map(t=>{const r=t.result,elapsed=Math.max(0,Math.min(FORWARD_BARS,Math.floor((now-t.start)/INTERVALS[t.interval])));return <tr key={t.id}><td>{t.symbol} · {t.interval}<small>Registered {utc(t.registeredAt)}</small></td><td>{utc(t.start)}<small>to {utc(t.end)} (exclusive)</small></td><td>{r?"SIMULATED RESULT":now<t.start?"AWAITING START":now<t.end?"WINDOW OPEN":"READY TO EVALUATE"}<small>{r?"Scored "+utc(r.evaluatedAt):elapsed+"/"+FORWARD_BARS+" bars elapsed (clock only)"}</small></td><td>{r?.trades??"—"}</td><td>{fmt(r?.netPct,"%")}</td><td>{fmt(r?.expectancyR)}</td><td>{fmt(r?.drawdownPct,"%")}</td><td>{r?"Recorded":<button disabled={now<t.end||!!busy||!!state.error||!key} onClick={()=>evaluate(t)}>{busy===t.id?"Fetching…":"Evaluate"}</button>}</td></tr>})}</tbody></table></div>}
 <p className="ed-note">Manual evaluation only, no background polling or alerts. Uses the exact frozen Binance trade-candle window plus warmup; missing required bars block evaluation. Results use a frozen horizon with the final nine bars reserved for completing entries, conservative stop-first fills, estimated funding and closed-trade drawdown. Overlapping trial windows for one symbol/timeframe are blocked. Different symbols can be correlated; results are not pooled as independent evidence. Local account-scoped records use the device clock and are editable outside the app; not tamper-proof, server-audited or cloud-synced. Use one browser tab. No validated edge or profitability claim.</p>
 </>
}
