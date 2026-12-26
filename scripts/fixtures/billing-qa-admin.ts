// Synthetic in-memory Admin SDK for the billing QA fixture only. Never import this from application code.
// Models sequential atomic commits and Timestamp round-tripping, not Firestore retries or security rules.
export const docs = new Map<string, any>();
function clone(input:any):any {
  if(input instanceof Date) {const epoch=input.getTime(); return {toDate:()=>new Date(epoch)};}
  if(Array.isArray(input)) return input.map(clone);
  if(input && typeof input==='object') return Object.fromEntries(Object.entries(input).map(([k,v])=>[k,clone(v)]));
  return input;
}
function snap(path:string){return {exists:docs.has(path),id:path.split('/').pop(),data:()=>docs.get(path)}}
function write(path:string, value:any, merge=false) {docs.set(path, {...(merge?docs.get(path):{}),...clone(value)});}
function ref(path:string){return {path,get:async()=>snap(path),set:async(value:any,o:any)=>write(path,value,o?.merge),update:async(value:any)=>write(path,value,true)};}
export const db={doc:ref,collection:(path:string)=>({doc:(id:string)=>ref(path+'/'+id)}),runTransaction:async(cb:any)=>{
  const writes:Array<()=>void>=[];
  const result=await cb({get:async(r:any)=>snap(r.path),set:(r:any,v:any,o:any)=>writes.push(()=>write(r.path,v,o?.merge)),update:(r:any,v:any)=>writes.push(()=>write(r.path,v,true))});
  writes.forEach(f=>f());return result;
}};
export const adminDb=()=>db;
export const adminAuth=()=>({getUser:async()=>({email:'fake@example.invalid'})});
