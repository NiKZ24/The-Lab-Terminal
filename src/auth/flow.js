// Pure orchestration; network work must never start inside the auth event callback.
export const initialAuthState=()=>({session:null,profile:null,status:"loading",error:null});
export function approvedProfile(row,uid){
 if(!row||row.id!==uid||typeof row.approved!=="boolean"||typeof row.is_admin!=="boolean")throw Error("Profile not provisioned or invalid.");
 return row;
}
export function createAuthFlow({publish,readProfile,readRecovery=()=>null,writeRecovery=()=>{},timeoutMs=15000,defer=setTimeout,cancel=clearTimeout}){
 let state=initialAuthState(),generation=0,task=null,watchdog=null,controller=null,disposed=false,recoveryUid=readRecovery();
 function emit(next){if(!disposed){state=next;publish(next)}}
 function cancelWork(){
  generation++;
  if(task!==null)cancel(task);task=null;
  if(watchdog!==null)cancel(watchdog);watchdog=null;
  controller?.abort();controller=null;
 }
 function remember(uid){recoveryUid=uid;writeRecovery(uid)}
 function begin(session){
  cancelWork();const g=generation,uid=session.user.id;controller=new AbortController();const signal=controller.signal;
  emit({session,profile:null,status:"loading",error:null});
  watchdog=defer(()=>{
   if(disposed||generation!==g)return;
   cancelWork();emit({...state,profile:null,status:"error",error:"Profile lookup timed out. Retry or sign out."});
  },timeoutMs);
  task=defer(async()=>{
   task=null;
   try{
    const profile=approvedProfile(await readProfile(uid,signal),uid);
    if(disposed||generation!==g)return;
    cancelWork();emit({...state,profile,status:profile.approved?"ready":"needsInvite",error:null});
   }catch{
    if(disposed||generation!==g)return;
    cancelWork();emit({...state,profile:null,status:"error",error:"Could not verify your account profile. Retry or sign out. Access has not been granted."});
   }
  },0);
 }
 function event(name,session){
  if(disposed)return;
  const uid=session?.user?.id;
  if(name==="SIGNED_OUT"||!uid){
   cancelWork();
   if(name==="SIGNED_OUT")remember(null);
   emit({session:null,profile:null,status:"signedOut",error:null});return;
  }
  if(name==="PASSWORD_RECOVERY"){
   cancelWork();remember(uid);emit({session,profile:null,status:"recovery",error:null});return;
  }
  if(recoveryUid===uid){
   cancelWork();emit({session,profile:null,status:"recovery",error:null});return;
  }
  if(recoveryUid&&recoveryUid!==uid)remember(null);
  if(state.session?.user?.id===uid&&["ready","needsInvite","loading"].includes(state.status)){
   emit({...state,session});return;
  }
  begin(session);
 }
 function start(){
  if(disposed)return;
  watchdog=defer(()=>{if(disposed)return;cancelWork();emit({...state,status:"error",error:"Session check timed out. Reload and try again."})},timeoutMs);
 }
 function retry(){
  if(!disposed&&state.session?.user?.id&&state.status!=="recovery")begin(state.session);
 }
 function finishRecovery(uid){
  if(disposed||state.status!=="recovery"||state.session?.user?.id!==uid||recoveryUid!==uid)return false;
  remember(null);begin(state.session);return true;
 }
 return {start,event,retry,finishRecovery,snapshot:()=>state,dispose(){disposed=true;cancelWork()}};
}
