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
    const funding=number(p.funding);
    return {...item,funding,netPnl:funding===null?null:item.netBeforeFunding+funding};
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
export function recordClose(ledger,id,exit,fees,funding,now=Date.now()){
  const p=ledger.positions.find(x=>x.id===id);
  if(!p)throw Error("Position not found");
  if(ledger.journal.length>=5000)throw Error("Journal limit reached");
  const x=closeRecord(p,exit,fees,now),f=number(funding);
  if(funding!==null&&funding!==undefined&&String(funding).trim()!==""&&f===null)throw Error("Invalid funding");
  return {...ledger,positions:ledger.positions.filter(y=>y.id!==id),journal:[{...x,funding:f,netPnl:f===null?null:x.netBeforeFunding+f},...ledger.journal]};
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
  const latest=rows[rows.length-1];if(latest.end>=now||now-latest.end>intervalMs+120000)return {state:"STALE CANDLES",setup:null};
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
