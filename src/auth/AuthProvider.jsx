import React,{createContext,useContext,useEffect,useState,useCallback,useRef} from "react";
import {supabase} from "../lib/supabase";
import {createAuthFlow,initialAuthState} from "./flow.js";
const Ctx=createContext(null);
export const useAuth=()=>useContext(Ctx);
const RECOVERY_KEY="thelab:passwordRecoveryUser";
function readRecovery(){try{return sessionStorage.getItem(RECOVERY_KEY)}catch{return null}}
function writeRecovery(uid){try{if(uid)sessionStorage.setItem(RECOVERY_KEY,uid);else sessionStorage.removeItem(RECOVERY_KEY)}catch{/* storage unavailable */}}
async function readProfile(uid,signal){
 const query=()=>supabase.from("profiles").select("*").eq("id",uid).abortSignal(signal).maybeSingle();
 let {data,error}=await query();if(error)throw error;
 if(!data&&!signal.aborted){
  await new Promise(r=>setTimeout(r,900));
  if(signal.aborted)throw Error("Cancelled");
  ({data,error}=await query());if(error)throw error;
 }
 return data;
}
export function AuthProvider({children}){
 const [state,setState]=useState(initialAuthState),flowRef=useRef(null);
 useEffect(()=>{
  const flow=createAuthFlow({publish:setState,readProfile,readRecovery,writeRecovery});
  flowRef.current=flow;flow.start();
  // Only synchronous state orchestration here; deferred profile requests avoid the SDK lock.
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{flow.event(event,session)});
  return()=>{subscription.unsubscribe();flow.dispose();if(flowRef.current===flow)flowRef.current=null};
 },[]);
 const redeemInvite=useCallback(async(code)=>{
  const flow=flowRef.current,session=flow?.snapshot().session;
  if(!session||flow.snapshot().status!=="needsInvite")return {ok:false,error:"Invite verification requires a signed-in account."};
  const clean=String(code||"").trim().toUpperCase();
  if(clean.length<4)return {ok:false,error:"Enter the full invite code."};
  try{
   const {data,error}=await supabase.rpc("redeem_invite_code",{p_code:clean});
   if(error)return {ok:false,error:error.message};
   if(!data||data.ok!==true)return {ok:false,error:data?.error||"Invalid or already-used code."};
   if(flowRef.current!==flow||flow.snapshot().session?.user?.id!==session.user.id)return {ok:false,error:"Session changed. Sign in again."};
   flow.retry();return {ok:true};
  }catch{return {ok:false,error:"Invite service unavailable. Try again."}}
 },[]);
 const signOut=useCallback(async()=>{
  try{const {error}=await supabase.auth.signOut({scope:"local"});if(error)throw error;return {ok:true}}
  catch{return {ok:false,error:"Sign-out failed. Retry; do not use this device as signed out until confirmed."}}
 },[]);
 const updatePassword=useCallback(async(password)=>{
  const flow=flowRef.current,s=flow?.snapshot();
  if(s?.status!=="recovery")return {ok:false,error:"No active password recovery session."};
  try{
   const {error}=await supabase.auth.updateUser({password});
   if(error)return {ok:false,error:error.message};
   if(flowRef.current!==flow||!flow.finishRecovery(s.session.user.id))return {ok:false,error:"Session changed; log in again."};
   return {ok:true};
  }catch{return {ok:false,error:"Password update could not be confirmed. Try signing in or request a new link."}}
 },[]);
 const refresh=useCallback(()=>flowRef.current?.retry(),[]);
 return <Ctx.Provider value={{...state,user:state.session?.user??null,redeemInvite,signOut,updatePassword,refresh}}>{children}</Ctx.Provider>;
}
