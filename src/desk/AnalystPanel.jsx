import React,{useEffect,useState} from "react";
import {makeAnalystPacket,canCopyPacket} from "./analyst.js";
export default function AnalystPanel({authorized,ledger,quotes,feedState,receivedAt,symbol,interval,researchJob,now}){
 const [portfolio,setPortfolio]=useState(false),[research,setResearch]=useState(false),[confirmed,setConfirmed]=useState(false),[packet,setPacket]=useState(null),[message,setMessage]=useState("");
 // Any change to the evidence snapshot or scope invalidates the previously approved preview.
 useEffect(()=>{setPacket(null);setConfirmed(false);setMessage("")},[authorized,ledger,quotes,feedState,receivedAt,symbol,interval,researchJob,portfolio,research]);
 if(!authorized)return <div className="ed-state ed-warning">Approved signed-in session required for analyst handoff.</div>;
 function generate(){
  setConfirmed(false);setPacket(null);setMessage("");
  try{setPacket(makeAnalystPacket({authorized,portfolioConsent:portfolio,researchConsent:research,ledger,quotes,feedState,receivedAt,symbol,interval,researchJob,now:Date.now()}))}
  catch(e){setMessage(e.message)}
 }
 async function copy(){
  if(!canCopyPacket({authorized,confirmed,packet,now:Date.now()})){setMessage("Preview expired or consent missing. Generate and review again.");return}
  try{await navigator.clipboard.writeText(packet.text);setMessage("Copied reviewed packet to clipboard. No data was sent to an AI service by THE LAB.")}
  catch(e){setMessage("Clipboard unavailable. "+e.message)}
 }
 return <div className="ed-form"><h3>Analyst handoff · manual, zero API calls</h3><p>Build an evidence packet for your preferred analyst. No model is connected, no inference charge, no external request. The recipient's own privacy and billing rules apply if you paste the packet elsewhere.</p>
 <label className="ed-riskconsent"><input type="checkbox" checked={portfolio} onChange={e=>setPortfolio(e.target.checked)}/> Include private equity and open position quantities, prices and recorded risk levels (up to 20). Off by default. No notes, account IDs, journal or credentials.</label>
 <label className="ed-riskconsent"><input type="checkbox" checked={research} disabled={!researchJob?.result} onChange={e=>setResearch(e.target.checked)}/> Include selected historical simulation summary and assumptions (not the trade log).</label>
 <div className="ed-tools"><button className="ed-primary" onClick={generate}>Generate local preview</button></div>
 {packet&&<><label className="ed-field"><span>Exact packet to be copied · expires in two minutes or on evidence changes</span><textarea className="ed-packet" readOnly value={packet.text} rows={12}/></label>
 <label className="ed-riskconsent"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I reviewed this exact content and consent to copying it to my device clipboard. I choose whether and where to share it.</label>
 <div className="ed-tools"><button disabled={!canCopyPacket({authorized,confirmed,packet,now})} onClick={copy}>Copy reviewed packet</button><button onClick={()=>{setPacket(null);setConfirmed(false);setMessage("")}}>Clear preview</button></div></>}
 {message&&<div className="ed-state" role="status">{message}</div>}
 <p className="ed-note">The packet is not stored by this panel. Clipboard contents may persist outside THE LAB. Authentication here is a UI gate only, not server-side model authorization. Evidence IDs are references, not verified AI citations. Do not paste private data into a service you do not trust.</p></div>
}
