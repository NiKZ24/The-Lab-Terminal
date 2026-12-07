import React,{useEffect,useMemo,useRef,useState} from "react";
import {useAuth} from "../auth/AuthProvider";
import {useBinanceMarkets,binanceQuery} from "./client.js";
import {ageStatus,number,positive,parseCandles,research} from "./engine.js";
import {emptyLedger,validateLedger,savePosition,recordClose,setEquitySnapshot,deskRisk,candidateState,evidenceBrief} from "./state.js";
import { robustness } from "./research.js";
import { ResearchEvidence, DerivativesEvidence, SignalScreen } from "./Intelligence.jsx";
import ForwardPanel from "./ForwardPanel.jsx";
import PortfolioHistory from "./PortfolioHistory.jsx";
import "./desk.css";
const fmt=(v,d=2)=>v===null||v===undefined||!Number.isFinite(v)?"—":v.toLocaleString("en-US",{maximumFractionDigits:d});
const usd=v=>v===null||v===undefined||!Number.isFinite(v)?"—":fmt(v)+" USDT";
const pct=v=>v===null||v===undefined||!Number.isFinite(v)?"—":fmt(v)+"%";
const when=t=>Number.isFinite(t)&&t>0?new Date(t).toISOString().replace("T"," ").slice(0,19)+" UTC":"—";
const tone=v=>v>0?"ed-up":v<0?"ed-down":"";
const emptyDraft=symbol=>({symbol,side:"LONG",qty:"",entry:"",leverage:"",stop:"",target:"",liquidation:"",notes:""});
const id=()=>globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2);
function Field({label,value,onChange,placeholder="",type="text",step="any"}){
 return <label className="ed-field"><span>{label}</span><input type={type} step={type==="number"?step:undefined} value={value??""} placeholder={placeholder} onChange={e=>onChange(e.target.value)}/></label>
}
function Metric({label,value,detail,cls=""}){return <div className="ed-metric"><span>{label}</span><strong className={cls}>{value}</strong>{detail&&<small>{detail}</small>}</div>}
function State({children,kind=""}){return <div className={"ed-state "+kind} role="status">{children}</div>}
function Table({headers,children}){return <div className="ed-tablewrap"><table className="ed-table"><thead><tr>{headers.map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{children}</tbody></table></div>}
function EquityCurve({curve}){
 const values=curve.map(x=>x.equity);if(values.length<2)return <State>No completed trades in this segment.</State>;
 const min=Math.min(...values,10000),max=Math.max(...values,10000),range=Math.max(max-min,1),w=600,h=145;
 const y=v=>12+(max-v)/range*(h-28);
 return <svg className="ed-curve" viewBox="0 0 600 145" role="img" aria-label="Simulated closed-trade equity curve; equal trade spacing">
 <line x1="8" x2="592" y1={y(10000)} y2={y(10000)} stroke="currentColor" opacity=".3" strokeDasharray="4 4"/>
 <polyline points={values.map((v,i)=>(8+i/(values.length-1)*(w-16))+","+y(v)).join(" ")} fill="none" stroke="#16c98a" strokeWidth="2"/>
 <text x="8" y="142" fill="currentColor" fontSize="10">First trade</text><text x="592" y="142" textAnchor="end" fill="currentColor" fontSize="10">Last trade</text></svg>;
}
function readLedger(key){
 if(!key||typeof window==="undefined")return {ledger:emptyLedger(),error:null};
 try{const raw=window.localStorage.getItem(key);return {ledger:raw?validateLedger(JSON.parse(raw)):emptyLedger(),error:null}}
 catch(e){return {ledger:emptyLedger(),error:"Ledger could not be read. Writes disabled to avoid overwriting existing data. "+e.message}}
}
export default function DeskPanel(){const auth=useAuth();return <Desk key={auth?.user?.id||"ephemeral"} accountId={auth?.user?.id||null}/>;}
function Desk({accountId}){
 const key=accountId?"thelab.evidence.v1."+accountId:null;
 const [initial]=useState(()=>readLedger(key));
 const [ledger,setLedger]=useState(initial.ledger),[storageError,setStorageError]=useState(initial.error);
 const [tab,setTab]=useState("markets"),[symbol,setSymbol]=useState("BTCUSDT"),[filter,setFilter]=useState(""),[sort,setSort]=useState("volume");
 const [draft,setDraft]=useState(()=>emptyDraft("BTCUSDT")),[editId,setEditId]=useState(null);
 const [equity,setEquity]=useState(initial.ledger.equity??""),[closing,setClosing]=useState(null),[closeForm,setCloseForm]=useState({exit:"",fees:"",funding:""});
 const [message,setMessage]=useState(""),[formError,setFormError]=useState("");
 const [now,setNow]=useState(Date.now),feed=useBinanceMarkets();
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(t)},[]);
 useEffect(()=>{if(!key)return;const sync=e=>{if(e.key!==key)return;const r=readLedger(key);setLedger(r.ledger);setEquity(r.ledger.equity??"");setStorageError(r.error);setMessage("Ledger refreshed from another tab.");setEditId(null);setClosing(null);setDraft(emptyDraft("BTCUSDT"));};window.addEventListener("storage",sync);return()=>window.removeEventListener("storage",sync)},[key]);
 const feedState=feed.error?"unavailable":ageStatus(feed.receivedAt,now);
 const current=feedState==="fresh"?feed.rows:[];
 const quote=feed.rows.find(x=>x.symbol===symbol);
 const isCurrent=q=>feedState==="fresh"&&ageStatus(q?.markTime,now)==="fresh"&&positive(q?.mark)!==null;
 const risk=useMemo(()=>deskRisk(ledger,current,now),[ledger,feed.rows,feedState,now]);
 const brief=evidenceBrief(ledger,risk,feed.rows.length,feedState,now);
 const rows=useMemo(()=>feed.rows.filter(x=>x.symbol.includes(filter.trim().toUpperCase())).sort((a,b)=>sort==="change"?(b.change??-Infinity)-(a.change??-Infinity):sort==="funding"?Math.abs(b.funding??0)-Math.abs(a.funding??0):(b.quoteVolume??0)-(a.quoteVolume??0)).slice(0,80),[feed.rows,filter,sort]);
 function save(next,text){
  if(storageError){setFormError(storageError);return false}
  try{const checked=validateLedger(next);if(key)window.localStorage.setItem(key,JSON.stringify(checked));setLedger(checked);setFormError("");setMessage(text+(key?" · saved on this device":" · session only"));return true}
  catch(e){setFormError(e.message);return false}
 }
 function apply(f,msg){try{return save(f(),msg)}catch(e){setFormError(e.message);return false}}
 const selectSymbol=s=>{setSymbol(s);setDraft(d=>editId?d:{...d,symbol:s})};
 const setD=k=>v=>setDraft(d=>({...d,[k]:v}));
 const [interval,setIntervalValue]=useState("4h"),[fee,setFee]=useState("5"),[slip,setSlip]=useState("3"),[fund,setFund]=useState("2"),[riskPct,setRiskPct]=useState("0.5");
 const [job,setJob]=useState({loading:false,error:null,result:null}),runRef=useRef(null);
 const runKey=JSON.stringify([symbol,interval,fee,slip,fund,riskPct]);const runKeyRef=useRef(runKey);runKeyRef.current=runKey;
 useEffect(()=>{return()=>runRef.current?.abort()},[]);
 async function runResearch(){
  runRef.current?.abort();const ctrl=new AbortController();runRef.current=ctrl;const k=runKey;
  setJob({loading:true,error:null,result:null,key:k});
  try{
   const values=[fee,slip,fund,riskPct].map(number);if(values.some(x=>x===null))throw Error("Enter all cost and risk assumptions");
   const p=await binanceQuery({mode:"candles",symbol,interval},ctrl.signal),ms=interval==="4h"?14400000:86400000;
   const candles=parseCandles(p.data,ms,Date.now());
   const opts={feeBps:values[0],slipBps:values[1],fundingBps:values[2],riskPct:values[3],intervalMs:ms};
   const result={...research(candles,opts),robustness:robustness(candles,opts)};
   if(!ctrl.signal.aborted)setJob({loading:false,error:null,result,candles,ms,key:k,receivedAt:p.receivedAt});
  }catch(e){if(!ctrl.signal.aborted)setJob({loading:false,error:e.message,result:null,key:k})}
 }
 const validJob=job.key===runKey?job:null;
 const candidate=validJob?.result?candidateState(validJob.candles,isCurrent(quote)?quote:null,validJob.ms,now):null;
 async function copyBrief(){
  try{await navigator.clipboard.writeText(JSON.stringify({brief,risk,ledger,source:"Manual local ledger; no account connection",research:validJob?.result?{symbol,interval,result:validJob.result,receivedAt:validJob.receivedAt}:null},null,2));setMessage("Evidence copied to clipboard. Contains private portfolio records; share only if intended.")}
  catch(e){setFormError("Clipboard unavailable: "+e.message)}
 }
 const tabs=[["markets","Market scanner"],["signals","Signal intelligence"],["derivatives","Derivatives"],["portfolio","Portfolio & risk"],["research","Research lab"],["forward","Prospective research"],["journal","Journal"],["brief","Evidence brief"]];
 return <section className="ed">
  <div className="ed-head"><div><div className="ed-kicker">THE LAB / EVIDENCE DESK</div><h2>Decision workspace</h2><p>Binance USD-M perpetuals · Monitoring only · No order routes</p></div><div className="ed-headright"><span className={"ed-chip "+(feedState==="fresh"?"ed-up":"ed-down")}>{feedState==="fresh"?"FEED CURRENT":feed.loading?"CONNECTING":feedState.toUpperCase()}</span><small>Received {when(feed.receivedAt)}</small><button onClick={feed.reload} disabled={feed.loading}>Refresh</button></div></div>
  {feed.error&&<State kind="ed-warning">Binance feed: {feed.error}. Retained quotes are historical only; risk calculations exclude them.</State>}
  <nav className="ed-tabs" aria-label="Evidence desk sections">{tabs.map(([v,l])=><button key={v} aria-pressed={tab===v} className={tab===v?"active":""} onClick={()=>setTab(v)}>{l}</button>)}</nav>
  <div className="ed-focus"><div><label className="ed-field"><span>Focused Binance symbol</span><input list="ed-symbols" value={symbol} onChange={e=>selectSymbol(e.target.value.toUpperCase().trim())}/></label><datalist id="ed-symbols">{feed.rows.map(q=><option key={q.symbol} value={q.symbol}/>)}</datalist></div><Metric label="Mark price" value={isCurrent(quote)?fmt(quote.mark,8):"—"} detail={quote?"Exchange timestamp "+when(quote.markTime):"No quote"}/><Metric label="24h change" value={feedState==="fresh"&&ageStatus(quote?.tickerTime,now)==="fresh"?pct(quote.change):"—"}/><Metric label="Latest funding / interval" value={isCurrent(quote)&&quote.funding!==null?pct(quote.funding*100):"—"} detail={quote?.fundingNext?"Next "+when(quote.fundingNext):null}/></div>
  {storageError&&<State kind="ed-warning">{storageError}</State>}
  {formError&&<State kind="ed-warning">{formError}</State>}{message&&<State>{message}</State>}
  {tab==="markets"&&<><div className="ed-sectionhead"><div><h3>Market scanner</h3><p>Active USDT-margined perpetual contracts; public exchange data. Not ranked trade signals.</p></div><div className="ed-tools"><input aria-label="Filter symbol" placeholder="Search symbol…" value={filter} onChange={e=>setFilter(e.target.value)}/><select aria-label="Sort markets" value={sort} onChange={e=>setSort(e.target.value)}><option value="volume">24h volume</option><option value="change">24h change</option><option value="funding">Absolute funding</option></select></div></div>
  {!rows.length?<State>{feed.loading?"Loading markets…":"No matching markets or feed unavailable."}</State>:<Table headers={["Symbol","Mark price","24h change","24h quote volume","Funding / interval","Mark status"]}>{rows.map(q=>{const fresh=isCurrent(q),tickerFresh=feedState==="fresh"&&ageStatus(q.tickerTime,now)==="fresh";return <tr key={q.symbol}><td><button className="ed-symbol" aria-pressed={symbol===q.symbol} onClick={()=>selectSymbol(q.symbol)}>{q.symbol}</button></td><td>{fresh?fmt(q.mark,8):"—"}</td><td className={tickerFresh?tone(q.change):""}>{tickerFresh?pct(q.change):"—"}</td><td>{tickerFresh?fmt(q.quoteVolume,0):"—"}</td><td className={fresh?tone(q.funding):""}>{fresh&&q.funding!==null?pct(q.funding*100):"—"}</td><td>{fresh?"CURRENT":feedState!=="fresh"?"FEED UNAVAILABLE":ageStatus(q.markTime,now).toUpperCase()}<small>{when(q.markTime)}</small></td></tr>})}</Table>}
  <p className="ed-note">Showing {rows.length} of {feed.rows.length} contracts (max 80 shown). Last funding rate is not annualized. Refresh every 45 seconds while this panel is open; rate-limit errors back off. No background service.</p></>}
  {tab==="signals"&&<SignalScreen quotes={feed.rows} feedState={feedState} selectSymbol={selectSymbol} onResearch={(s,i)=>{selectSymbol(s);setIntervalValue(i);setTab("research")}}/>}
  {tab==="derivatives"&&<DerivativesEvidence symbol={symbol}/>}
  {tab==="portfolio"&&<><div className="ed-sectionhead"><div><h3>Portfolio & risk</h3><p>Manual account snapshot, not connected to Binance. Quantities are base-asset units, not margin or notional.</p></div></div><div className="ed-tools"><Field label="Account equity (USDT)" type="number" value={equity} onChange={setEquity}/><button onClick={()=>apply(()=>setEquitySnapshot(ledger,equity),"Equity snapshot updated")}>Save snapshot</button><small>As of {when(ledger.equityAt)} · {risk.equityStatus}</small></div>
  <div className="ed-metrics"><Metric label="Gross notional" value={usd(risk.partial?null:risk.gross)} detail={risk.partial?"Incomplete marks":null}/><Metric label="Net exposure" value={usd(risk.partial?null:risk.net)}/><Metric label="Unrealized P&L (excl. costs)" value={usd(risk.partial?null:risk.pnl)} cls={tone(risk.pnl)}/><Metric label="Gross / equity" value={risk.grossLeverage===null?"—":fmt(risk.grossLeverage)+"×"}/><Metric label="Mark-to-stop risk" value={risk.unknownStopRisk?"—":usd(risk.knownStopRisk)} detail={risk.unknownStopRisk+" unknown"}/><Metric label="Stop risk / equity" value={pct(risk.stopRiskPct)}/></div>
  {brief.issues.map(x=><State key={x} kind="ed-warning">{x}</State>)}
  {ledger.positions.length?<Table headers={["Position","Qty / entry","Leverage","Mark / time","PnL","SL / TP","Liq. distance","Actions"]}>{risk.rows.map(p=><tr key={p.id}><td><b>{p.symbol}</b><small className={p.side==="LONG"?"ed-up":"ed-down"}>{p.side}</small></td><td>{fmt(p.qty,8)}<small>@ {fmt(p.entry,8)}</small></td><td>{p.leverage}×</td><td>{p.status==="fresh"?fmt(p.mark,8):"—"}<small>{when(p.markTime)}</small></td><td className={tone(p.pnl)}>{usd(p.pnl)}</td><td>{fmt(p.stop,8)} / {fmt(p.target,8)}<small>{p.stopCrossed?"STOP CROSSED":p.stop===null?"NO STOP":""}</small></td><td>{pct(p.liqDistancePct)}<small>{p.liqCrossed?"LEVEL CROSSED":""}</small></td><td><button onClick={()=>{setDraft({...p});setEditId(p.id);setClosing(null)}}>Edit</button> <button onClick={()=>{setClosing(p.id);setCloseForm({exit:"",fees:"",funding:""});setEditId(null);setDraft(emptyDraft(symbol))}}>Record close</button></td></tr>)}</Table>:<State>No recorded positions. This does not mean the exchange account has no open positions.</State>}
  <div className="ed-split"><form className="ed-form" onSubmit={e=>{e.preventDefault();if(apply(()=>savePosition(ledger,draft,editId||id()),editId?"Position updated":"Position added")){setDraft(emptyDraft(symbol));setEditId(null)}}}><h3>{editId?"Edit position":"Record an open position"}</h3><div className="ed-formgrid"><Field label="Symbol" value={draft.symbol} onChange={setD("symbol")}/><label className="ed-field"><span>Direction</span><select value={draft.side} onChange={e=>setD("side")(e.target.value)}><option>LONG</option><option>SHORT</option></select></label>{[["qty","Base quantity"],["entry","Entry price"],["leverage","Leverage (1–125)"],["stop","Stop (optional)"],["target","Target (optional)"],["liquidation","Exchange liquidation price (optional)"]].map(([k,l])=><Field key={k} label={l} type="number" value={draft[k]} onChange={setD(k)}/>)}</div><Field label="Thesis / note" value={draft.notes} onChange={setD("notes")}/><div className="ed-tools"><button type="submit" className="ed-primary">Save record</button>{editId&&<button type="button" onClick={()=>{setEditId(null);setDraft(emptyDraft(symbol))}}>Cancel edit</button>}</div></form>
  <div className="ed-form"><h3>Scenario stress</h3><p>Linear simultaneous mark shock; assumes fixed positions. Not a liquidation model. Excludes fees, funding, gaps, collateral and correlation estimates.</p>{risk.partial?<State>Unavailable until all recorded marks are current.</State>:<Table headers={["Uniform shock","Portfolio P&L","All positions adverse"]}>{risk.stress.map(s=><tr key={s.shock}><td>{pct(s.shock)}</td><td className={tone(s.pnl)}>{usd(s.pnl)}</td><td className="ed-down">{usd(s.allAdverse)}</td></tr>)}</Table>}<p className="ed-note">Largest known symbol concentration: {risk.partial?"—":pct(risk.largestConcentration)}. Stop orders and liquidation levels are user-entered and not verified by exchange.</p></div></div>
  <PortfolioHistory ledger={ledger} risk={risk} feedState={feedState} now={now}/>
  {closing&&<form className="ed-form" onSubmit={e=>{e.preventDefault();if(apply(()=>recordClose(ledger,closing,closeForm.exit,closeForm.fees,closeForm.funding),"Close recorded"))setClosing(null)}}><h3>Record actual close (not an order)</h3><div className="ed-formgrid">{[["exit","Actual exit price"],["fees","Total actual fees (USDT)"],["funding","Net funding received (+) / paid (−), optional"]].map(([k,l])=><Field key={k} label={l} type="number" value={closeForm[k]} onChange={v=>setCloseForm(s=>({...s,[k]:v}))}/>)}</div><div className="ed-tools"><button className="ed-primary" type="submit">Record completed close</button><button type="button" onClick={()=>setClosing(null)}>Cancel</button></div></form>}
  <p className="ed-note">Records are stored on this browser for this account; not encrypted or cloud-synced. One browser tab at a time is recommended. Use actual exchange equity and quantities.</p></>}
  {tab==="research"&&<><div className="ed-sectionhead"><div><h3>Research lab</h3><p>One fixed, unvalidated hypothesis: 20-bar breakout + SMA50 filter, ATR14 stop, 2R target, max 10 bars. Enter next bar. 60/40 chronological split.</p></div></div><div className="ed-formgrid"><label className="ed-field"><span>Timeframe</span><select value={interval} onChange={e=>setIntervalValue(e.target.value)}><option value="4h">4 hours</option><option value="1d">1 day</option></select></label><Field label="Fee / side (bps)" type="number" value={fee} onChange={setFee}/><Field label="Slippage / side (bps)" type="number" value={slip} onChange={setSlip}/><Field label="Adverse funding / 8h (bps)" type="number" value={fund} onChange={setFund}/><Field label="Risk budget (%)" type="number" value={riskPct} onChange={setRiskPct}/></div><div className="ed-tools"><button className="ed-primary" disabled={job.loading&&job.key===runKey||!/^[A-Z0-9]{2,30}USDT$/.test(symbol)} onClick={runResearch}>{job.loading&&job.key===runKey?"Running…":"Fetch history & run test"}</button>{job.result&&!validJob&&<small>Inputs changed. Run a new test.</small>}</div>
  {validJob?.error&&<State kind="ed-warning">{validJob.error}</State>}
  {validJob?.result&&<><State kind="ed-warning">SIMULATION · {validJob.result.assessment} · {validJob.result.n} closed candles · {when(validJob.result.from)} → {when(validJob.result.to)}.</State><div className="ed-split">{[["Development",validJob.result.development],["Holdout",validJob.result.holdout]].map(([name,s])=><div className="ed-form" key={name}><h3>{name}</h3><div className="ed-metrics"><Metric label="Net simulated return" value={pct(s.netPct)} cls={tone(s.netPct)}/><Metric label="Closed-trade drawdown" value={pct(s.closedTradeDrawdownPct)}/><Metric label="Trades" value={s.trades.length}/><Metric label="Expectancy" value={s.expectancyR===null?"—":fmt(s.expectancyR)+" R"}/><Metric label="Win rate" value={pct(s.winRate)}/><Metric label="Profit factor" value={fmt(s.profitFactor)}/></div><EquityCurve curve={s.curve}/></div>)}</div><State>{candidate?.state}{candidate?.setup?" · "+candidate.setup.side+" hypothesis at "+when(candidate.setup.time)+" · ATR "+fmt(candidate.setup.atr,8):""}. Not a trade recommendation or validated signal.</State><ResearchEvidence data={validJob.result.robustness}/><h3>Holdout trade evidence</h3><Table headers={["Direction","Entry time","Entry","Exit","Costs","Net P&L","R","Exit reason"]}>{validJob.result.holdout.trades.slice(-30).reverse().map(t=><tr key={t.entryTime}><td>{t.side}</td><td>{when(t.entryTime)}</td><td>{fmt(t.entry,8)}</td><td>{fmt(t.exit,8)}</td><td>{usd(t.cost)}</td><td className={tone(t.pnl)}>{usd(t.pnl)}</td><td>{fmt(t.r)}</td><td>{t.reason}</td></tr>)}</Table></>}
  <p className="ed-note">Source: Binance trade candles (up to 1,500). No incomplete candles, no future-bar entry, stop-first when both barriers hit. Starts each segment at simulated 10,000 USDT, caps notional at 1× equity, uses estimated adverse funding rather than historical cash flows. Drawdown is closed-trade only, not intrabar. Not portfolio-level, not a walk-forward or proof of edge. Benchmark uses a long price proxy and cash; three temporal blocks and a double-cost stress are diagnostics, not independent validation. No parameter search, delisting or survivorship correction yet.</p></>}
  {tab==="forward"&&<ForwardPanel accountId={accountId} symbol={symbol} quote={quote} feedState={feedState} now={now}/>}
  {tab==="journal"&&<><h3>Recorded trade journal</h3><p>Only manually confirmed full closes. No inferred fills. Realized funding must be entered for a complete net P&L.</p>{ledger.journal.length?<Table headers={["Symbol","Side","Closed","Entry","Exit","Gross P&L","Fees","Funding","Net P&L"]}>{ledger.journal.map(p=><tr key={p.id}><td>{p.symbol}</td><td>{p.side}</td><td>{when(p.closedAt)}</td><td>{fmt(p.entry,8)}</td><td>{fmt(p.exit,8)}</td><td>{usd(p.grossPnl)}</td><td>{usd(p.fees)}</td><td>{usd(p.funding)}</td><td className={tone(p.netPnl)}>{usd(p.netPnl)}</td></tr>)}</Table>:<State>No closed trades recorded.</State>}</>}
  {tab==="brief"&&<><div className="ed-sectionhead"><div><h3>Evidence brief</h3><p>Deterministic rule checks, not an AI-generated recommendation. Copy to your analyst for discussion; no automatic sharing.</p></div><button onClick={copyBrief}>Copy private evidence</button></div><div className="ed-metrics"><Metric label="Open manual records" value={brief.openRecords}/><Metric label="Flagged issues" value={brief.issues.length}/><Metric label="Feed status" value={feedState}/></div>{brief.issues.length?brief.issues.map(x=><State key={x} kind="ed-warning">{x}</State>):<State>No issues detected by these limited checks; not a guarantee of safety.</State>}<p className="ed-note">AI Chief Analyst, authenticated exchange sync, historical funding, multi-asset correlation, server notifications and CoinGlass are not connected. No fake output or external AI call.</p></>}
 </section>
}
