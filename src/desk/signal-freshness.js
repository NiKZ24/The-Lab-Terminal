// Shared UTC closed-bar gate for 4h/1d research; no network or execution.
export function latestClosedBar(end,intervalMs,now){
 return [14400000,86400000].includes(intervalMs)&&Number.isSafeInteger(now)&&now>=intervalMs&&Number.isSafeInteger(end)&&end===Math.floor(now/intervalMs)*intervalMs-1;
}
export function scanSnapshotStatus(row,intervalMs,feedState,now){
 if(!Number.isSafeInteger(row.signalTime))return row.state;
 if(feedState!=="fresh")return "HISTORICAL · FEED UNAVAILABLE";
 if(!latestClosedBar(row.signalTime,intervalMs,now))return "HISTORICAL · NEW BAR";
 if(!Number.isSafeInteger(row.markTime)||row.markTime<=0||row.markTime>now+30000||now-row.markTime>120000)return "HISTORICAL · QUOTE EXPIRED";
 return row.state;
}
