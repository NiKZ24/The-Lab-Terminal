import React,{useState} from "react";
import {useAuth} from "../auth/AuthProvider";
export default function AuthRecovery(){
 const {status,error,session,refresh,signOut,updatePassword}=useAuth();
 const [password,setPassword]=useState(""),[confirm,setConfirm]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const recovery=status==="recovery";
 async function submit(e){
  e.preventDefault();if(busy)return;
  if(password.length<6||password!==confirm){setMessage("Use at least six characters and enter the same password twice.");return}
  setBusy(true);setMessage("");
  try{const r=await updatePassword(password);if(!r.ok)setMessage(r.error)}
  finally{setBusy(false)}
 }
 async function leave(){
  if(busy)return;setBusy(true);setMessage("");
  try{const r=await signOut();if(!r.ok)setMessage(r.error)}
  finally{setBusy(false)}
 }
 return <div className="auth-shell"><div className="auth-card">
  <div className="auth-title">THE LAB TERMINAL</div>
  <h2>{recovery?"Set a new password":"Account access unavailable"}</h2>
  <p className="auth-tag">{recovery?"Complete the password reset before entering the terminal.":error}</p>
  {message&&<div className="auth-msg err" role="alert">{message}</div>}
  {recovery?<form onSubmit={submit}>
   <div className="auth-field"><label htmlFor="recovery-password">New password</label><input className="auth-input" id="recovery-password" type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={6} required disabled={busy}/></div>
   <div className="auth-field"><label htmlFor="recovery-confirm">Confirm password</label><input className="auth-input" id="recovery-confirm" type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} minLength={6} required disabled={busy}/></div>
   <button className="auth-btn" disabled={busy}>{busy?"Working…":"Update password"}</button>
  </form>:<button className="auth-btn" onClick={()=>session?refresh():window.location.reload()} disabled={busy}>{session?"Retry profile verification":"Reload session check"}</button>}
  {session&&<button className="auth-btn2" onClick={leave} disabled={busy}>Sign out</button>}
 </div></div>
}
