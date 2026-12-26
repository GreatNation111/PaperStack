import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
const env = await initializeTestEnvironment({projectId:'paperstack-rules',
  firestore:{rules:readFileSync(new URL('../firestore.rules',import.meta.url),'utf8')}});
const ctx = (uid) => env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:true});
const owner=ctx('wrapped-owner'), other=ctx('wrapped-other'), scoped=ctx('wrapped-scoped'), denied=ctx('wrapped-denied');
const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
try {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c=>{
    const db=c.firestore(), put=(path,data)=>setDoc(doc(db,path),data);
    await Promise.all([
      put('users/wrapped-owner',{departmentId:'legacy-dept'}),
      put('users/wrapped-other',{departmentId:'legacy-dept'}),
      put('users/wrapped-denied',{departmentId:'legacy-dept'}),
      put('users/wrapped-scoped',{departmentId:'campus:wrapped-test-school:department'}),
      ...['wrapped-owner','wrapped-other','wrapped-scoped'].map(uid=>put('adult_eligibility/'+uid,{status:'adult',policyVersion:1})),
      put('adult_eligibility/wrapped-denied',{status:'not-eligible',policyVersion:1}),
      put('papers/p1',{code:'MTH 101'}),
      put('schools/wrapped-test-school',{published:true}),
      put('schools/wrapped-test-school/papers/p1',{code:'PHY 101'}),
    ]);
  });
  const event = {day:today,campus:'unn',paperId:'p1',at:serverTimestamp()};
  const id = today+'_unn_p1', path = 'users/wrapped-owner/wrapped_paper_days/'+id;
  await assertSucceeds(setDoc(doc(owner.firestore(),path),event));
  await assertSucceeds(getDoc(doc(owner.firestore(),path)));
  await assertFails(setDoc(doc(owner.firestore(),path),event));
  await assertFails(updateDoc(doc(owner.firestore(),path),{at:serverTimestamp()}));
  await assertFails(deleteDoc(doc(owner.firestore(),path)));
  await assertFails(getDoc(doc(other.firestore(),path)));
  await assertFails(setDoc(doc(other.firestore(),path),event));
  await assertFails(setDoc(doc(denied.firestore(),'users/wrapped-denied/wrapped_paper_days/'+id),event));
  await assertFails(setDoc(doc(owner.firestore(),'users/wrapped-owner/wrapped_paper_days/2099-01-01_unn_p1'),{...event,day:'2099-01-01'}));
  await assertFails(setDoc(doc(owner.firestore(),'users/wrapped-owner/wrapped_paper_days/'+today+'_unn_missing'),{...event,paperId:'missing'}));
  await assertFails(setDoc(doc(owner.firestore(),'users/wrapped-owner/wrapped_paper_days/'+today+'_wrapped-test-school_p1'),{...event,campus:'wrapped-test-school'}));
  await assertFails(setDoc(doc(owner.firestore(),'users/wrapped-owner/wrapped_paper_days/'+id+'-wrong'),event));
  await assertFails(setDoc(doc(scoped.firestore(),'users/wrapped-scoped/wrapped_paper_days/'+id),event));
  await assertSucceeds(setDoc(doc(scoped.firestore(),'users/wrapped-scoped/wrapped_paper_days/'+today+'_wrapped-test-school_p1'),{...event,campus:'wrapped-test-school'}));
  console.log('Annual per-day paper rules: owner, append-only, current day, known paper, current campus, eligibility verified.');
} finally { await env.cleanup(); }
