import {latestClosedBar} from "./signal-freshness.js";
import { number, positive, positionInput, closeRecord, ageStatus, setupAt, riskSummary } from "./engine.js";
export const emptyLedger=()=>({version:1,positions:[],journal:[],equity:null,equityAt:null});
export function validateLedger(raw){
  if(!raw||raw.version!==1||!Array.isArray(raw.positions)||!Array.isArray(raw.journal))throw Error("Unrecognized ledger format");
  if(raw.positions.length>500||raw.journal.length>5000)throw Error("Ledger exceeds capacity");
  const ids=new Set();
  const validatePosition=p=>{
    if(typeof p.id!=="string"||!p.id||ids.has(p.id)||!positive(p.recordedAt))throw Error("Invalid or duplicate position record");
    ids.add(p.id);return {...positionInput(p),id:p.id,recordedAt:p.recordedAt};
  };
  const positions=raw.positions.map(validatePosition);
  const journal=raw.journal.map(p=>{
    const pos=validatePosition(p);if(!positive(p.closedAt)||p.closedAt<p.recordedAt)throw Error("Invalid close timestamp");
    const item=closeRecord(pos,p.exit,p.fees,p.closedAt);
    const closed=withFunding(item,p.funding);
    if(p.originPositionId!==undefined){
      if(typeof p.originPositionId!=="string"||!p.originPositionId||p.originPositionId===p.id)throw Error("Invalid partial close origin");
      return {...closed,originPositionId:p.originPositionId};
    }
    return closed;
  });
  const equity=raw.equity===null?null:positive(raw.equity);
  if(raw.equity!==null&&(equity===null||!positive(raw.equityAt)))throw Error("Invalid equity snapshot");
  return {version:1,positions,journal,equity,equityAt:equity===null?null:raw.equityAt};
}
export function savePosition(ledger,draft,id,now=Date.now()){
  const record=positionInput(draft);
  const existing=ledger.positions.find(p=>p.id===id);
  if(!id||typeof id!=="string"||ledger.journal.some(p=>p.id===id))throw Error("Invalid position ID");
  if(!existing&&ledger.positions.length>=500)throw Error("Position limit reached");
  const item={...record,id,recordedAt:existing?.recordedAt??now};
  return {...ledger,positions:existing?ledger.positions.map(p=>p.id===id?item:p):[...ledger.positions,item]};
}
function withFunding(item,funding){
  const f=number(funding);
  if(funding!==null&&funding!==undefined&&String(funding).trim()!==""&&f===null)throw Error("Invalid funding");
  const netPnl=f===null?null:item.netBeforeFunding+f;
  if(!Number.isFinite(item.grossPnl)||!Number.isFinite(item.netBeforeFunding)||(netPnl!==null&&!Number.isFinite(netPnl)))throw Error("P&L exceeds numeric range");
  return {...item,funding:f,netPnl};
}
// Subtract canonical decimal representations to avoid binary residuals such as 0.3 - 0.1.
function decimalParts(n){
  const [mantissa,exponent="0"]=String(n).toLowerCase().split("e");
  const [whole,fraction=""]=mantissa.split(".");
  return {units:BigInt(whole+fraction),scale:fraction.length-Number(exponent)};
}
function scaled(p,s){return p.units*10n**BigInt(s-p.scale)}
export function remainingQuantity(total,closed){
  const a=positive(total),b=positive(closed);
  if(a===null||b===null||b>a)throw Error("Close quantity must be positive and no greater than the open quantity");
  if(a===b)return 0;
  const x=decimalParts(a),y=decimalParts(b),s=Math.max(x.scale,y.scale);
  const diff=scaled(x,s)-scaled(y,s),remaining=Number(diff.toString()+"e"+(-s));
  if(!Number.isFinite(remaining)||remaining<=0)throw Error("Remaining quantity exceeds numeric precision");
  const z=decimalParts(remaining),t=Math.max(s,z.scale);
  if(scaled(z,t)!==diff*10n**BigInt(t-s))throw Error("Remaining quantity exceeds numeric precision");
  return remaining;
}
export function recordReduction(ledger,id,qty,exit,fees,funding,closeId,now=Date.now()){
  const p=ledger.positions.find(x=>x.id===id);
  if(!p)throw Error("Position not found");
  if(ledger.journal.length>=5000)throw Error("Journal limit reached");
  if(!Number.isSafeInteger(now)||now<p.recordedAt)throw Error("Invalid close timestamp");
  const remaining=remainingQuantity(p.qty,qty),partial=remaining>0;
  if(partial&&(typeof closeId!=="string"||!closeId||ledger.positions.some(x=>x.id===closeId)||ledger.journal.some(x=>x.id===closeId)))throw Error("Unique partial close ID required");
  const closed={...p,qty:positive(qty),id:partial?closeId:id};
  const item=withFunding(closeRecord(closed,exit,fees,now),funding);
  // After a size change, do not imply the old exchange levels or equity remain valid.
  const positions=partial?ledger.positions.map(x=>x.id===id?{...x,qty:remaining,stop:null,target:null,liquidation:null}:x):ledger.positions.filter(x=>x.id!==id);
  return {...ledger,positions,journal:[partial?{...item,originPositionId:id}:item,...ledger.journal],equity:null,equityAt:null};
}
export function recordClose(ledger,id,exit,fees,funding,now=Date.now()){
  const p=ledger.positions.find(x=>x.id===id);
  if(!p)throw Error("Position not found");
  return recordReduction(ledger,id,p.qty,exit,fees,funding,null,now);
}
export function journalTotals(journal){
  const sum=key=>{const v=journal.reduce((s,x)=>s+x[key],0);return Number.isFinite(v)?v:null};
  const missingFunding=journal.filter(x=>x.funding===null).length;
  return {records:journal.length,missingFunding,gross:sum("grossPnl"),fees:sum("fees"),beforeFunding:sum("netBeforeFunding"),net:missingFunding?null:sum("netPnl")};
}
export function setEquitySnapshot(ledger,value,now=Date.now()){
  if(String(value??"").trim()==="")return {...ledger,equity:null,equityAt:null};
  const equity=positive(value);if(equity===null)throw Error("Equity must be positive or blank");
  return {...ledger,equity,equityAt:now};
}
export function deskRisk(ledger,quotes,now=Date.now()){
  const equityStatus=ageStatus(ledger.equityAt,now,86400000);
  const r=riskSummary(ledger.positions,quotes,equityStatus==="fresh"?ledger.equity:null,now);
  return {...r,equityStatus};
}
export function candidateState(rows,quote,intervalMs,now=Date.now()){
  if(!Array.isArray(rows)||rows.length<50||!quote||positive(quote.mark)===null||ageStatus(quote.markTime,now)!=="fresh")return {state:"DATA UNAVAILABLE",setup:null};
  const latest=rows[rows.length-1];if(!latestClosedBar(latest.end,intervalMs,now))return {state:"STALE CANDLES",setup:null};
  const setup=setupAt(rows,rows.length-1);
  return {state:setup?"UNVALIDATED SETUP":"NO SETUP",setup};
}
export function evidenceBrief(ledger,r,marketCount,feedState,now=Date.now()){
  const issues=[];
  if(feedState!=="fresh")issues.push("Binance feed unavailable or stale; do not treat prices as current.");
  if(r.equityStatus!=="fresh")issues.push("Account equity snapshot missing or older than 24 hours.");
  if(r.missingMarks)issues.push(r.missingMarks+" position(s) have missing or stale mark prices.");
  if(r.missingStops)issues.push(r.missingStops+" position(s) have no recorded stop.");
  if(r.crossed)issues.push(r.crossed+" recorded stop level(s) crossed; exchange execution not verified.");
  if(r.rows.some(x=>x.liqCrossed))issues.push("A recorded liquidation price has been crossed; actual exchange state unknown.");
  return {type:"RULE-BASED EVIDENCE BRIEF (NOT AI)",generatedAt:now,marketCount,feedState,openRecords:ledger.positions.length,issues,scope:"Manual records, Binance public marks; no account sync, no order execution."};
}
