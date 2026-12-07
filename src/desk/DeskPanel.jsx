import React,{useEffect,useMemo,useRef,useState} from "react";
import {useAuth} from "../auth/AuthProvider";
import {useBinanceMarkets,binanceQuery} from "./client.js";
import {ageStatus,number,positive,parseCandles,research} from "./engine.js";
import {emptyLedger,validateLedger,savePosition,recordReduction,remainingQuantity,journalTotals,setEquitySnapshot,deskRisk,candidateState,evidenceBrief} from "./state.js";
import { robustness } from "./research.js";
import { ResearchEvidence, DerivativesEvidence, SignalScreen } from "./Intelligence.jsx";
import ForwardPanel from "./ForwardPanel.jsx";
import PortfolioHistory from "./PortfolioHistory.jsx";
import AnalystPanel from "./AnalystPanel.jsx";
import DepthPanel from "./DepthPanel.jsx";
import {scanMarkets} from "./market-screen.js";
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
export default function DeskPanel(){const auth=useAuth();return <Desk key={auth?.user?.id||"ephemeral"} accountId={auth?.user?.id||null} authorized={auth?.status==="ready"&&!!auth?.user?.id}/>;}
function Desk({accountId,authorized}){
 const key=accountId?"thelab.evidence.v1."+accountId:null;
 const [initial]=useState(()=>readLedger(key));
 const [ledger,setLedger]=useState(initial.ledger),[storageError,setStorageError]=useState(initial.error);
 const [tab,setTab]=useState("markets"),[symbol,setSymbol]=useState("BTCUSDT"),[filter,setFilter]=useState(""),[sort,setSort]=useState("volume"),[minVolume,setMinVolume]=useState(0);
 const [draft,setDraft]=useState(()=>emptyDraft("BTCUSDT")),[editId,setEditId]=useState(null);
 const [equity,setEquity]=useState(initial.ledger.equity??""),[closing,setClosing]=useState(null),[closeForm,setCloseForm]=useState({qty:"",exit:"",fees:"",funding:"",confirmed:false});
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
 const screen=useMemo(()=>scanMarkets(feed.rows,{filter,sort,minVolume,feedState,now}),[feed.rows,filter,sort,minVolume,feedState,now]);
 const rows=screen.rows;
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
 const analystJob=useMemo(()=>validJob?.result?{...validJob,symbol,interval}:null,[validJob,symbol,interval]);
 const candidate=validJob?.result?candidateState(validJob.candles,isCurrent(quote)?quote:null,validJob.ms,now):null;
 const closingPosition=ledger.positions.find(p=>p.id===closing);
 let remaining=null;
 if(closingPosition){try{remaining=remainingQuantity(closingPosition.qty,closeForm.qty)}catch{}}
 const totals=journalTotals(ledger.journal);
 const tabs=[["markets","Market scanner"],["signals","Signal intelligence"],["derivatives","Derivatives"],["portfolio","Portfolio & risk"],["research","Research lab"],["forward","Prospective research"],["journal","Journal"],["brief","Evidence brief"]];
 return <section className="ed">
  <div className="ed-head"><div><div className="ed-kicker">THE LAB / EVIDENCE DESK</div><h2>Decision workspace</h2><p>Binance USD-M perpetuals · Monitoring only · No order routes</p></div><div className="ed-headright"><span className={"ed-chip "+(feedState==="fresh"?"ed-up":"ed-down")}>{feedState==="fresh"?"FEED CURRENT":feed.loading?"CONNECTING":feedState.toUpperCase()}</span><small>Received {when(feed.receivedAt)}</small><button onClick={feed.reload} disabled={feed.loading}>Refresh</button></div></div>
  {feed.error&&<State kind="ed-warning">Binance feed: {feed.error}. Retained quotes are historical only; risk calculations exclude them.</State>}
  <nav className="ed-tabs" aria-label="Evidence desk sections">{tabs.map(([v,l])=><button key={v} aria-pressed={tab===v} className={tab===v?"active":""} onClick={()=>setTab(v)}>{l}</button>)}</nav>
  <div className="ed-focus"><div><label className="ed-field"><span>Focused Binance symbol</span><input list="ed-symbols" value={symbol} onChange={e=>selectSymbol(e.target.value.toUpperCase().trim())}/></label><datalist id="ed-symbols">{feed.rows.map(q=><option key={q.symbol} value={q.symbol}/>)}</datalist></div><Metric label="Mark price" value={isCurrent(quote)?fmt(quote.mark,8):"—"} detail={quote?"Exchange timestamp "+when(quote.markTime):"No quote"}/><Metric label="24h change" value={feedState==="fresh"&&ageStatus(quote?.tickerTime,now)==="fresh"?pct(quote.change):"—"}/><Metric label="Latest funding / interval" value={isCurrent(quote)&&quote.funding!==null?pct(quote.funding*100):"—"} detail={quote?.fundingNext?"Next "+when(quote.fundingNext):null}/></div>
  {storageError&&<State kind="ed-warning">{storageError}</State>}
  {formError&&<State kind="ed-warning">{formError}</State>}{message&&<State>{message}</State>}
  {tab==="markets"&&<><div className="ed-sectionhead"><div><h3>Market scanner</h3><p>Binance USDT perpetuals · Market observations, not trade signals.</p></div></div>
  <div className="ed-screen-controls">
   <label className="ed-field"><span>Search contracts</span><input placeholder="BTC, ETH…" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
   <label className="ed-field"><span>Rank by</span><select value={sort} onChange={e=>setSort(e.target.value)}><option value="volume">Most traded · 24h</option><option value="gainers">Top gainers · 24h</option><option value="losers">Top losers · 24h</option><option value="funding">Largest absolute funding</option><option value="fundingHigh">Highest funding</option><option value="fundingLow">Lowest funding</option></select></label>
   <label className="ed-field"><span>Minimum 24h volume</span><select value={minVolume} onChange={e=>setMinVolume(Number(e.target.value))}><option value={0}>Any volume</option><option value={1000000}>1M USDT</option><option value={10000000}>10M USDT</option><option value={100000000}>100M USDT</option></select></label>
   <button onClick={()=>{setFilter("");setSort("volume");setMinVolume(0)}}>Reset filters</button>
  </div>
  <div className="ed-metrics ed-screen-summary"><Metric label="Contracts matched" value={screen.matched} detail={feed.rows.length+" received"}/><Metric label="Eligible after volume filter" value={screen.eligible}/><Metric label="Current ranked values" value={screen.ranked}/><Metric label="Missing / stale rank values" value={screen.unranked}/></div>
  {feedState!=="fresh"&&<State kind="ed-warning">Feed not current. Ranking and quote values are withheld until fresh exchange data returns.</State>}
  {!rows.length?<State>{feed.loading?"Loading markets…":minVolume>0?"No contracts meet the current volume filter with fresh volume data.":"No matching markets or feed unavailable."}</State>:<Table headers={["Rank","Symbol","Mark price","24h change","24h quote volume (USDT)","Funding / interval","Mark status"]}>{rows.map(v=>{const q=v.q;return <tr key={q.symbol}><td>{v.rank??"—"}</td><td><button className="ed-symbol" aria-pressed={symbol===q.symbol} onClick={()=>selectSymbol(q.symbol)}>{q.symbol}</button></td><td>{fmt(v.mark,8)}</td><td className={tone(v.change)}>{pct(v.change)}</td><td>{fmt(v.volume,0)}</td><td className={tone(v.funding)}>{v.funding===null?"—":pct(v.funding*100)}</td><td>{v.markStatus}<small>{when(q.markTime)}</small></td></tr>})}</Table>}
  <p className="ed-note">Showing {rows.length} of {screen.eligible} eligible contracts (max 80). Ranks use current selected metric only; unavailable values are unranked and listed last. Active minimum volume excludes unknown or stale volume. Last funding is not annualized; intervals can differ. Refresh every 45 seconds while this panel is open; rate-limit errors back off. No background service.</p></>}
  {tab==="signals"&&<SignalScreen quotes={feed.rows} feedState={feedState} now={now} selectSymbol={selectSymbol} onResearch={(s,i)=>{selectSymbol(s);setIntervalValue(i);setTab("research")}}/>}
  {tab==="derivatives"&&<><DerivativesEvidence key={symbol} symbol={symbol} now={now}/><DepthPanel symbol={symbol}/></>}
  {tab==="portfolio"&&<><div className="ed-sectionhead"><div><h3>Portfolio & risk</h3><p>Manual account snapshot, not connected to Binance. Quantities are base-asset units, not margin or notional.</p></div></div><div className="ed-tools"><Field label="Account equity (USDT)" type="number" value={equity} onChange={setEquity}/><button onClick={()=>apply(()=>setEquitySnapshot(ledger,equity),"Equity snapshot updated")}>Save snapshot</button><small>As of {when(ledger.equityAt)} · {risk.equityStatus}</small></div>
  <div className="ed-metrics"><Metric label="Gross notional" value={usd(risk.partial?null:risk.gross)} detail={risk.partial?"Incomplete marks":null}/><Metric label="Net exposure" value={usd(risk.partial?null:risk.net)}/><Metric label="Unrealized P&L (excl. costs)" value={usd(risk.partial?null:risk.pnl)} cls={tone(risk.pnl)}/><Metric label="Gross / equity" value={risk.grossLeverage===null?"—":fmt(risk.grossLeverage)+"×"}/><Metric label="Mark-to-stop risk" value={risk.unknownStopRisk?"—":usd(risk.knownStopRisk)} detail={risk.unknownStopRisk+" unknown"}/><Metric label="Stop risk / equity" value={pct(risk.stopRiskPct)}/></div>
  {brief.issues.map(x=><State key={x} kind="ed-warning">{x}</State>)}
  {ledger.positions.length?<Table headers={["Position","Qty / entry","Leverage","Mark / time","PnL","SL / TP","Liq. distance","Actions"]}>{risk.rows.map(p=><tr key={p.id}><td><b>{p.symbol}</b><small className={p.side==="LONG"?"ed-up":"ed-down"}>{p.side}</small></td><td>{fmt(p.qty,8)}<small>@ {fmt(p.entry,8)}</small></td><td>{p.leverage}×</td><td>{p.status==="fresh"?fmt(p.mark,8):"—"}<small>{when(p.markTime)}</small></td><td className={tone(p.pnl)}>{usd(p.pnl)}</td><td>{fmt(p.stop,8)} / {fmt(p.target,8)}<small>{p.stopCrossed?"STOP CROSSED":p.stop===null?"NO STOP":""}</small></td><td>{pct(p.liqDistancePct)}<small>{p.liqCrossed?"LEVEL CROSSED":""}</small></td><td><button onClick={()=>{setDraft({...p});setEditId(p.id);setClosing(null)}}>Edit</button> <button onClick={()=>{setClosing(p.id);setCloseForm({qty:String(p.qty),exit:"",fees:"",funding:"",confirmed:false});setEditId(null);setDraft(emptyDraft(symbol))}}>Record reduction / close</button></td></tr>)}</Table>:<State>No recorded positions. This does not mean the exchange account has no open positions.</State>}
  <div className="ed-split"><form className="ed-form" onSubmit={e=>{e.preventDefault();if(apply(()=>savePosition(ledger,draft,editId||id()),editId?"Position updated":"Position added")){setDraft(emptyDraft(symbol));setEditId(null)}}}><h3>{editId?"Edit position":"Record an open position"}</h3><div className="ed-formgrid"><Field label="Symbol" value={draft.symbol} onChange={setD("symbol")}/><label className="ed-field"><span>Direction</span><select value={draft.side} onChange={e=>setD("side")(e.target.value)}><option>LONG</option><option>SHORT</option></select></label>{[["qty","Base quantity"],["entry","Entry price"],["leverage","Leverage (1–125)"],["stop","Stop (optional)"],["target","Target (optional)"],["liquidation","Exchange liquidation price (optional)"]].map(([k,l])=><Field key={k} label={l} type="number" value={draft[k]} onChange={setD(k)}/>)}</div><Field label="Thesis / note" value={draft.notes} onChange={setD("notes")}/><div className="ed-tools"><button type="submit" className="ed-primary">Save record</button>{editId&&<button type="button" onClick={()=>{setEditId(null);setDraft(emptyDraft(symbol))}}>Cancel edit</button>}</div></form>
  <div className="ed-form"><h3>Scenario stress</h3><p>Linear simultaneous mark shock; assumes fixed positions. Not a liquidation model. Excludes fees, funding, gaps, collateral and correlation estimates.</p>{risk.partial?<State>Unavailable until all recorded marks are current.</State>:<Table headers={["Uniform shock","Portfolio P&L","All positions adverse"]}>{risk.stress.map(s=><tr key={s.shock}><td>{pct(s.shock)}</td><td className={tone(s.pnl)}>{usd(s.pnl)}</td><td className="ed-down">{usd(s.allAdverse)}</td></tr>)}</Table>}<p className="ed-note">Largest known symbol concentration: {risk.partial?"—":pct(risk.largestConcentration)}. Stop orders and liquidation levels are user-entered and not verified by exchange.</p></div></div>
  <PortfolioHistory ledger={ledger} risk={risk} feedState={feedState} now={now}/>
  {closingPosition&&<form className="ed-form" onSubmit={e=>{e.preventDefault();if(!closeForm.confirmed||remaining===null)return;if(apply(()=>recordReduction(ledger,closing,closeForm.qty,closeForm.exit,closeForm.fees,closeForm.funding,id()),"Actual reduction recorded; refresh exchange equity and levels")){setClosing(null);setEquity("")}}}><h3>Record actual reduction / close (not an order)</h3><p>{closingPosition.symbol} · {closingPosition.side} · Open quantity {String(closingPosition.qty)}</p><div className="ed-formgrid">{[["qty","Actual closed base quantity"],["exit","Actual average exit price"],["fees","Actual allocated fees (USDT)"],["funding","Allocated funding received (+) / paid (−), optional"]].map(([k,l])=><Field key={k} label={l} type="number" value={closeForm[k]} onChange={v=>setCloseForm(s=>({...s,[k]:v,confirmed:false}))}/>)}</div><div className="ed-state">{remaining===null?"Enter a valid closed quantity.":remaining===0?"Full close — no remaining quantity.":"Partial close — remaining base quantity: "+String(remaining)}. Account equity will need a fresh snapshot. For a partial close, re-enter current SL, TP and liquidation levels from the exchange.</div><p className="ed-note">Allocate actual entry/exit commissions and funding to this closed quantity only. Do not enter the whole-position costs on each reduction. Blank funding means unknown, not zero. Journal timestamp is record time, not verified fill time.</p><label><input type="checkbox" checked={closeForm.confirmed} onChange={e=>setCloseForm(s=>({...s,confirmed:e.target.checked}))}/> I confirm this reduction already executed on the exchange and the entered amounts are accurate.</label><div className="ed-tools"><button className="ed-primary" type="submit" disabled={!closeForm.confirmed||remaining===null}>Record completed reduction</button><button type="button" onClick={()=>setClosing(null)}>Cancel</button></div></form>}
  <p className="ed-note">Records are stored on this browser for this account; not encrypted or cloud-synced. One browser tab at a time is recommended. Use actual exchange equity and quantities.</p></>}
  {tab==="research"&&<><div className="ed-sectionhead"><div><h3>Research lab</h3><p>One fixed, unvalidated hypothesis: 20-bar breakout + SMA50 filter, ATR14 stop, 2R target, max 10 bars. Enter next bar. 60/40 chronological split.</p></div></div><div className="ed-formgrid"><label className="ed-field"><span>Timeframe</span><select value={interval} onChange={e=>setIntervalValue(e.target.value)}><option value="4h">4 hours</option><option value="1d">1 day</option></select></label><Field label="Fee / side (bps)" type="number" value={fee} onChange={setFee}/><Field label="Slippage / side (bps)" type="number" value={slip} onChange={setSlip}/><Field label="Adverse funding / 8h (bps)" type="number" value={fund} onChange={setFund}/><Field label="Risk budget (%)" type="number" value={riskPct} onChange={setRiskPct}/></div><div className="ed-tools"><button className="ed-primary" disabled={job.loading&&job.key===runKey||!/^[A-Z0-9]{2,30}USDT$/.test(symbol)} onClick={runResearch}>{job.loading&&job.key===runKey?"Running…":"Fetch history & run test"}</button>{job.result&&!validJob&&<small>Inputs changed. Run a new test.</small>}</div>
  {validJob?.error&&<State kind="ed-warning">{validJob.error}</State>}
  {validJob?.result&&<><State kind="ed-warning">SIMULATION · {validJob.result.assessment} · {validJob.result.n} closed candles · {when(validJob.result.from)} → {when(validJob.result.to)}.</State><div className="ed-split">{[["Development",validJob.result.development],["Holdout",validJob.result.holdout]].map(([name,s])=><div className="ed-form" key={name}><h3>{name}</h3><div className="ed-metrics"><Metric label="Net simulated return" value={pct(s.netPct)} cls={tone(s.netPct)}/><Metric label="Closed-trade drawdown" value={pct(s.closedTradeDrawdownPct)}/><Metric label="Trades" value={s.trades.length}/><Metric label="Expectancy" value={s.expectancyR===null?"—":fmt(s.expectancyR)+" R"}/><Metric label="Win rate" value={pct(s.winRate)}/><Metric label="Profit factor" value={fmt(s.profitFactor)}/></div><EquityCurve curve={s.curve}/></div>)}</div><State>{candidate?.state}{candidate?.setup?" · "+candidate.setup.side+" hypothesis at "+when(candidate.setup.time)+" · ATR "+fmt(candidate.setup.atr,8):""}. Not a trade recommendation or validated signal.</State><ResearchEvidence data={validJob.result.robustness}/><h3>Holdout trade evidence</h3><Table headers={["Direction","Entry time","Entry","Exit","Costs","Net P&L","R","Exit reason"]}>{validJob.result.holdout.trades.slice(-30).reverse().map(t=><tr key={t.entryTime}><td>{t.side}</td><td>{when(t.entryTime)}</td><td>{fmt(t.entry,8)}</td><td>{fmt(t.exit,8)}</td><td>{usd(t.cost)}</td><td className={tone(t.pnl)}>{usd(t.pnl)}</td><td>{fmt(t.r)}</td><td>{t.reason}</td></tr>)}</Table></>}
  <p className="ed-note">Source: Binance trade candles (up to 1,500). No incomplete candles, no future-bar entry, stop-first when both barriers hit. Starts each segment at simulated 10,000 USDT, caps notional at 1× equity, uses estimated adverse funding rather than historical cash flows. Drawdown is closed-trade only, not intrabar. Not portfolio-level, not a walk-forward or proof of edge. Benchmark uses a long price proxy and cash; three temporal blocks and a double-cost stress are diagnostics, not independent validation. No parameter search, delisting or survivorship correction yet.</p></>}
  {tab==="forward"&&<ForwardPanel accountId={accountId} symbol={symbol} quote={quote} feedState={feedState} now={now}/>}
  {tab==="journal"&&<><h3>Recorded trade journal</h3><p>Manually confirmed partial and full closes. No inferred fills. Recorded time is not verified execution time. Net total is unavailable if any recorded funding is unknown.</p>{ledger.journal.length>0&&<div className="ed-metrics"><Metric label="Closed records" value={totals.records}/><Metric label="Recorded gross P&L" value={usd(totals.gross)} cls={tone(totals.gross)}/><Metric label="Recorded fees" value={usd(totals.fees)}/><Metric label="Net before funding" value={usd(totals.beforeFunding)}/><Metric label="Recorded net P&L" value={usd(totals.net)} detail={totals.missingFunding?totals.missingFunding+" records with unknown funding":"All recorded funding entered"} cls={tone(totals.net)}/></div>}{ledger.journal.length?<Table headers={["Symbol","Side","Recorded","Closed qty","Entry","Exit","Gross P&L","Fees","Funding","Net P&L"]}>{ledger.journal.map(p=><tr key={p.id}><td>{p.symbol}<small>{p.originPositionId?"PARTIAL":"FULL"}</small></td><td>{p.side}</td><td>{when(p.closedAt)}</td><td>{String(p.qty)}</td><td>{fmt(p.entry,8)}</td><td>{fmt(p.exit,8)}</td><td>{usd(p.grossPnl)}</td><td>{usd(p.fees)}</td><td>{usd(p.funding)}</td><td className={tone(p.netPnl)}>{usd(p.netPnl)}</td></tr>)}</Table>:<State>No closed trades recorded.</State>}</>}
  {tab==="brief"&&<><div className="ed-sectionhead"><div><h3>Evidence brief</h3><p>Deterministic rule checks, not an AI-generated recommendation. Copy to your analyst for discussion; no automatic sharing.</p></div></div><div className="ed-metrics"><Metric label="Open manual records" value={brief.openRecords}/><Metric label="Flagged issues" value={brief.issues.length}/><Metric label="Feed status" value={feedState}/></div>{brief.issues.length?brief.issues.map(x=><State key={x} kind="ed-warning">{x}</State>):<State>No issues detected by these limited checks; not a guarantee of safety.</State>}<AnalystPanel authorized={authorized} ledger={ledger} quotes={feed.rows} feedState={feedState} receivedAt={feed.receivedAt} symbol={symbol} interval={interval} researchJob={analystJob} now={now}/><p className="ed-note">AI model endpoint, authenticated exchange sync, server notifications and CoinGlass are not connected. No external AI call.</p></>}
 </section>
}
