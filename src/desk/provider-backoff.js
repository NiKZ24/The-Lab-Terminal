// Best-effort circuit breaker; no provider bypass or persistent/global rate limit.
const fallback=Object.freeze({403:300,418:259200,429:300,451:86400});
export const restrictedStatus=status=>Number.isInteger(status)&&Object.hasOwn(fallback,status);
export function retrySeconds(status,header,now=Date.now()){
 if(!restrictedStatus(status))return 0;
 let seconds=0;
 if(typeof header==="string"){
  const value=header.trim();
  if(/^\d+$/.test(value)){
   const n=Number(value);
   if(Number.isSafeInteger(n)&&n<=Math.floor((Number.MAX_SAFE_INTEGER-now)/1000))seconds=n;
  }else if(/^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(value)){
   const date=Date.parse(value);
   if(Number.isFinite(date))seconds=Math.max(0,Math.ceil((date-now)/1000));
  }
 }
 // Honor positive provider delay; use conservative fallback if absent or invalid.
 return seconds>0?Math.max(status===429||status===403?300:1,seconds):fallback[status];
}
export function createProviderBackoff(clock=Date.now){
 let until=0,status=null;
 function current(){
  const remaining=Math.ceil((until-clock())/1000);
  return remaining>0?{status,retryAfter:remaining}:null;
 }
 function record(code,header){
  if(!restrictedStatus(code))return current();
  const now=clock(),next=now+retrySeconds(code,header,now)*1000;
  if(next>until){until=next;status=code}
  return current();
 }
 function assertOpen(){
  const state=current();
  if(state){const error=Error("Binance access/rate-limit cooldown; retry after "+state.retryAfter+" seconds. Do not bypass provider restrictions.");Object.assign(error,state);throw error}
 }
 return {current,record,assertOpen};
}
