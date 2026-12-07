import { useEffect, useState } from "react";
import { normalizeMarkets } from "./engine.js";
export async function binanceQuery(params,signal){
 const r=await fetch("/api/binance?"+new URLSearchParams(params),{signal,headers:{Accept:"application/json"}});
 let payload;try{payload=await r.json()}catch{throw Error("Binance relay not available (HTTP "+r.status+")")}
 if(!r.ok){const e=Error(payload.error||"Binance HTTP "+r.status);e.status=r.status;throw e}
 if(payload.source!=="Binance USD-M REST"||!Number.isFinite(payload.receivedAt)||payload.data===undefined)throw Error("Invalid relay envelope");
 return payload;
}
export function useBinanceMarkets(){
 const [state,setState]=useState({rows:[],receivedAt:null,error:null,loading:true});
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  let active=true,timer,controller=new AbortController();
  async function poll(){
   controller=new AbortController();let delay=45000;
   try{
    const p=await binanceQuery({mode:"markets"},controller.signal),d=p.data;
    const rows=normalizeMarkets(d.info,d.tickers,d.marks,p.receivedAt);
    if(!rows.length)throw Error("No eligible Binance perpetual markets returned");
    if(active)setState({rows,receivedAt:p.receivedAt,error:null,loading:false});
   }catch(e){
    if(!active||e.name==="AbortError")return;
    delay=[403,418,429,451].includes(e.status)?300000:60000;
    setState(s=>({...s,loading:false,error:e.message}));
   }finally{if(active)timer=setTimeout(poll,delay)}
  }
  setState(s=>({...s,loading:true}));
  poll();return()=>{active=false;clearTimeout(timer);controller.abort()};
 },[revision]);
 return {...state,reload:()=>setRevision(x=>x+1)};
}
