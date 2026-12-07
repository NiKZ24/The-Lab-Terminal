// Read-only public Binance USD-M endpoints. No API key, account or order route.
import {trialHistoryPath} from '../src/desk/window.js';
import {createProviderBackoff,restrictedStatus} from '../src/desk/provider-backoff.js';
const BASE = 'https://fapi.binance.com';
const SYMBOL = /^[A-Z0-9]{2,30}USDT$/;
export function createHandler(clock=Date.now) {
const backoff=createProviderBackoff(clock);
async function upstream(path) {
  backoff.assertOpen();
  const r = await fetch(BASE + path, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) { const e = new Error('Binance upstream HTTP ' + r.status); e.status = r.status;
    if(restrictedStatus(r.status)){
      const state=backoff.record(r.status,r.headers?.get('Retry-After'));
      Object.assign(e,state);
    }
    throw e; }
  return r.json();
}
return async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({error:'Read-only endpoint'});
  const {mode,symbol,interval,from,to,limit} = req.query || {};
  let trialPath;
  if(mode==='trial-history'){
    try{trialPath=trialHistoryPath({symbol,interval,from,to});}
    catch(e){res.setHeader('Cache-Control','no-store');return res.status(400).json({error:e.message});}
  }
  if (mode !== 'markets' && (typeof symbol !== 'string' || !SYMBOL.test(symbol) || !['candles','interest','derivatives','risk-history','trial-history','depth'].includes(mode))) return res.status(400).json({error:'Invalid public query'});
  if(mode==='candles' && !['4h','1d','1w'].includes(interval)) return res.status(400).json({error:'Unsupported interval'});
  if(mode==='depth' && limit!==undefined && !['100','500','1000'].includes(limit)) return res.status(400).json({error:'Unsupported depth limit'});
  try {
    let data;
    if(mode==='markets') {
      const [info,tickers,marks]=await Promise.all([upstream('/fapi/v1/exchangeInfo'),upstream('/fapi/v1/ticker/24hr'),upstream('/fapi/v1/premiumIndex')]);
      data={info,tickers,marks};
    } else if(mode==='candles') data=await upstream('/fapi/v1/klines?symbol='+symbol+'&interval='+interval+'&limit='+(interval==='1w'?500:1500));
    else if(mode==='depth') data=await upstream('/fapi/v1/depth?symbol='+symbol+'&limit='+(limit??'100'));
    else if(mode==='trial-history') data=await upstream(trialPath);
    else if(mode==='risk-history') data=await upstream('/fapi/v1/markPriceKlines?symbol='+symbol+'&interval=1d&limit=99');
    else if(mode==='derivatives'){
      const [oi,funding]=await Promise.all([upstream('/futures/data/openInterestHist?symbol='+symbol+'&period=4h&limit=50'),upstream('/fapi/v1/fundingRate?symbol='+symbol+'&limit=50')]);
      data={oi,funding};
    } else data=await upstream('/fapi/v1/openInterest?symbol='+symbol);
    res.setHeader('Cache-Control',mode==='depth'?'no-store':'public, s-maxage=20, stale-while-revalidate=20');
    return res.status(200).json({source:'Binance USD-M REST',receivedAt:Date.now(),data});
  } catch(e) {
    res.setHeader('Cache-Control','no-store');
    // Preserve access/rate-limit restrictions; do not route around them.
    const status=restrictedStatus(e.status)?e.status:502;
    if(restrictedStatus(status)){
      const state=backoff.current();
      if(state)res.setHeader('Retry-After',String(state.retryAfter));
    }
    return res.status(status).json({error:e.message});
  }
}

}
export default createHandler();
