// Local untrusted-output validation. No provider invocation, storage, HTML or execution.
export const MAX_REPLY_BYTES=16000;
export const REPLY_KINDS=["observation","inference","assumption","missing","counterargument","invalidation","next_evidence"];
export const replyInstructions="Return only a JSON object with keys schema, snapshotId, claims. schema must be the-lab-analyst-reply/v1; echo snapshotId exactly. claims is an array of 1–24 objects, each with keys kind, text, refs. kind: "+REPLY_KINDS.join(", ")+". text: Indonesian plain text, max 600 characters. refs: array of 0–6 objects with keys id and field, where id is an evidence ID and field is the exact scalar field name or one nested scalar path (e.g. holdout.netPct if present). Observations and inferences require at least one non-null evidence reference. Include missing data, counterargument, invalidation and next_evidence claims. Do not cite fields absent from the packet, invent evidence, or provide executable instructions.";
const own=(obj,key)=>obj!==null&&typeof obj==="object"&&Object.prototype.hasOwnProperty.call(obj,key);
const exact=(obj,keys)=>obj!==null&&typeof obj==="object"&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>own(obj,k));
const scalar=v=>v===null||typeof v==="string"||typeof v==="boolean"||typeof v==="number"&&Number.isFinite(v);
const pathOK=/^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z][A-Za-z0-9]*)?$/;
const unsafe=new Set(["__proto__","prototype","constructor"]);
function resolveField(row,field){
 if(typeof field!=="string"||field.length>80||!pathOK.test(field))throw Error("Invalid evidence field path");
 let value=row;
 for(const k of field.split(".")){
  if(unsafe.has(k)||!own(value,k))throw Error("Evidence field does not exist: "+field);
  value=value[k];
 }
 if(!scalar(value))throw Error("Evidence field must be scalar: "+field);
 return value;
}
export function validateAnalystReply(raw,packet){
 if(typeof raw!=="string"||raw.length>MAX_REPLY_BYTES||new TextEncoder().encode(raw).length>MAX_REPLY_BYTES)throw Error("Reply exceeds 16 KB or is not text");
 if(typeof packet?.text!=="string")throw Error("No reviewed reference snapshot");
 const evidence=JSON.parse(packet.text);
 if(evidence.schema!=="the-lab-analyst-packet/v1"||typeof evidence.snapshotId!=="string"||!Array.isArray(evidence.evidence))throw Error("Invalid reference snapshot");
 let obj;try{obj=JSON.parse(raw)}catch{throw Error("Paste one complete JSON object, without Markdown fences")}
 if(!exact(obj,["schema","snapshotId","claims"])||obj.schema!=="the-lab-analyst-reply/v1"||obj.snapshotId!==evidence.snapshotId)throw Error("Wrong schema or snapshot ID; reply does not match the reviewed packet");
 if(!Array.isArray(obj.claims)||obj.claims.length<1||obj.claims.length>24)throw Error("Reply must contain 1–24 claims");
 const byId=new Map(evidence.evidence.map(x=>[x.id,x]));
 const claims=obj.claims.map(c=>{
  if(!exact(c,["kind","text","refs"])||!REPLY_KINDS.includes(c.kind)||typeof c.text!=="string"||!c.text.trim()||c.text.length>600||/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(c.text)||!Array.isArray(c.refs)||c.refs.length>6)throw Error("Invalid claim format or unsafe control character");
  const seen=new Set();
  const refs=c.refs.map(r=>{
   if(!exact(r,["id","field"])||typeof r.id!=="string"||!byId.has(r.id))throw Error("Unknown evidence ID");
   const value=resolveField(byId.get(r.id),r.field),key=r.id+"."+r.field;
   if(seen.has(key))throw Error("Duplicate evidence reference");seen.add(key);
   return {id:r.id,field:r.field,value};
  });
  if(["observation","inference"].includes(c.kind)&&(!refs.length||refs.some(r=>r.value===null)))throw Error("Observation/inference requires non-null evidence references");
  return {kind:c.kind,text:c.text,refs};
 });
 for(const kind of ["missing","counterargument","invalidation","next_evidence"])if(!claims.some(c=>c.kind===kind))throw Error("Missing required analysis section: "+kind);
 return {snapshotId:evidence.snapshotId,capturedAt:evidence.capturedAt,claims};
}
