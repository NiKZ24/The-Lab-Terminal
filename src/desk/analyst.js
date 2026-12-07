import {ageStatus,positive} from "./engine.js";
import {deskRisk,validateLedger} from "./state.js";
import {replyInstructions} from "./analystReply.js";
export const PACKET_TTL=120000;
export const MAX_PACKET_BYTES=24000;
const valid=/^[A-Z0-9]{2,30}USDT$/;
const num=v=>typeof v==="number"&&Number.isFinite(v)?v:null;
const time=v=>num(v)>0?new Date(v).toISOString():null;
const fields=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,num(obj?.[k])]));
const segment=s=>({...fields(s,["netPct","closedTradeDrawdownPct","winRate","profitFactor","expectancyR"]),tradeCount:Array.isArray(s?.trades)?s.trades.length:null});
const instructions="Act as a critical independent research analyst. Answer in Indonesian. Cite evidence IDs for factual claims; distinguish observations, assumptions, inferences and missing data. Identify opposing hypotheses and invalidation conditions. Do not invent live prices, account balances, probabilities, liquidation estimates or verified edge. Simulations are not actual results. Do not execute orders or request credentials. Prioritize material risks and the next evidence to collect. This packet is a dated snapshot, never a live feed.";
export function makeAnalystPacket({authorized,portfolioConsent=false,researchConsent=false,ledger,quotes=[],feedState,receivedAt,symbol,interval,researchJob,now=Date.now()}){
 if(authorized!==true)throw Error("Approved signed-in session required");
 if(!valid.test(symbol)||!Number.isSafeInteger(now)||now<=0)throw Error("Invalid snapshot inputs");
 const fresh=feedState==="fresh"&&ageStatus(receivedAt,now)==="fresh";
 const q=quotes.find(x=>x.symbol===symbol);
 const markFresh=fresh&&positive(q?.mark)!==null&&ageStatus(q?.markTime,now)==="fresh";
 const tickerFresh=fresh&&ageStatus(q?.tickerTime,now)==="fresh";
 const evidence=[{id:"M1",kind:"public market snapshot",source:"Binance USD-M public REST",symbol,receivedAt:time(receivedAt),status:markFresh?"current at capture":"unavailable or stale",mark:markFresh?num(q.mark):null,markAt:time(q?.markTime),fundingRate:markFresh?num(q.funding):null,change24hPct:tickerFresh?num(q.change):null,quoteVolume24h:tickerFresh?num(q.quoteVolume):null,tickerAt:time(q?.tickerTime)}];
 if(portfolioConsent===true){
  const l=validateLedger(ledger);
  if(l.positions.length>20)throw Error("Private packet supports at most 20 positions; use public-only scope instead");
  const r=deskRisk(l,fresh?quotes:[],now);
  evidence.push({id:"P1",kind:"private manual account snapshot",source:"User-entered local ledger and public marks; no exchange account verification",currency:"USDT",equity:r.equityStatus==="fresh"?l.equity:null,equityAt:time(l.equityAt),equityStatus:r.equityStatus,recordCount:l.positions.length,missingMarks:r.missingMarks,missingStops:r.missingStops,crossedStops:r.crossed,partial:r.partial,gross:r.partial?null:r.gross,net:r.partial?null:r.net,unrealizedPnl:r.partial?null:r.pnl,grossLeverage:r.grossLeverage,stopRiskPct:r.stopRiskPct,limitations:"Manual records may be outdated. No cross-margin liquidation model, fill verification, or fees/funding in unrealized P&L."});
  r.rows.forEach((p,i)=>evidence.push({id:"P"+(i+2),kind:"private manual position",symbol:p.symbol,side:p.side,recordedAt:time(p.recordedAt),...fields(p,["qty","entry","leverage","stop","target","liquidation"]),mark:p.status==="fresh"?num(p.mark):null,markAt:time(p.markTime),status:p.status,pnl:num(p.pnl),notional:num(p.notional),stopCrossed:p.stopCrossed,liquidationLevelCrossed:p.liqCrossed}));
 }
 if(researchConsent===true){
  const j=researchJob,r=j?.result;
  if(!r||!["4h","1d"].includes(interval)||j.symbol!==symbol||j.interval!==interval)throw Error("Run research for the selected symbol and timeframe first");
  if(!Number.isFinite(r.to)||r.to>=now||!Number.isFinite(r.from)||r.from>=r.to||!r.holdout||!r.robustness)throw Error("Invalid historical research");
  evidence.push({id:"R1",kind:"historical simulation only",source:"THE LAB fixed breakout/SMA50/ATR14 v1 on Binance trade candles",symbol,interval,from:time(r.from),to:time(r.to),cutAt:time(r.cutTime),sampleBars:num(r.n),holdout:segment(r.holdout),assumptions:fields(r.holdout.assumptions,["feeBps","slipBps","fundingBps","riskPct","intervalMs"]),doubleCostReturnPct:num(r.robustness.stressedNetPct),benchmarkReturnPct:num(r.robustness.benchmark?.netPct),profitableBlocks:num(r.robustness.positiveBlocks),gate:r.robustness.gate==="FORWARD TEST REQUIRED"?"FORWARD TEST REQUIRED":"RESEARCH GATE NOT MET",limitations:"Historical holdout, estimated funding, closed-trade drawdown, no independent prospective proof. Repeated selection can overfit."});
 }
 const packet={schema:"the-lab-analyst-packet/v1",snapshotId:globalThis.crypto.randomUUID(),responseInstructions:replyInstructions,capturedAt:time(now),copyExpiresAt:time(now+PACKET_TTL),scope:{privatePositions:portfolioConsent===true,historicalResearch:researchConsent===true},instructions,evidence,missing:["No private exchange account sync","No live macro, fundamentals, on-chain or cross-exchange liquidation evidence in this packet","No automated model output or order execution"]};
 const text=JSON.stringify(packet,null,2);
 if(new TextEncoder().encode(text).length>MAX_PACKET_BYTES)throw Error("Packet exceeds size limit; narrow the scope");
 return {text,expiresAt:now+PACKET_TTL};
}
export function canCopyPacket({authorized,confirmed,packet,now=Date.now()}){
 return authorized===true&&confirmed===true&&typeof packet?.text==="string"&&Number.isFinite(packet.expiresAt)&&now<packet.expiresAt&&now>=packet.expiresAt-PACKET_TTL;
}
