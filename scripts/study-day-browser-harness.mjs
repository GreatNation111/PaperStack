/**
 * Isolated browser harness for actual React lifecycle + real Firebase emulators.
 * Run via test-study-day-browser.py; emits a bundled client without production config.
 */
import { build } from 'esbuild';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
for (const key of ['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST']) assert.match(process.env[key] || '', /^127\.0\.0\.1:\d+$/);
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const dbHost = process.env.FIRESTORE_EMULATOR_HOST;
const [dbAddress, dbPort] = dbHost.split(':');
const output = process.argv[2];
assert(output);
const projectId = 'paperstack-rules';
const credentials = 'local-study-day-fixture-password';
const uid = n => 'study-day-browser-' + n;
const now = new Date();
const day = new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const yesterday = new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(+now - 86400000));
const app = initializeApp({ projectId });
if (output === '--verify-aggregate') {
  const { adminDb } = await import('../lib/firebaseAdmin.ts');
  const { buildStudyCardPayload } = await import('../lib/studyCardRank.ts');
  const { parseWrappedConfig, WRAPPED_DEFAULTS } = await import('../src/lib/wrappedAnalytics.ts');
  const { shiftDayKey } = await import('../src/lib/studyCard.ts');
  const tomorrow = shiftDayKey(day, 1);
  const config = parseWrappedConfig({ ...WRAPPED_DEFAULTS, enabled:true, invites:false,
    sessionLabel:'Browser lifecycle fixture', studyStartsOn:yesterday, studyEndsOn:day,
    startsOn:tomorrow, endsOn:tomorrow, campus:'unn' });
  assert(config);
  const db = adminDb();
  const ref = db.doc('wrapped_admin/config');
  await ref.set(config);
  try {
    const result = await buildStudyCardPayload(uid('a'),config.campaignId,new Date(tomorrow+'T12:00:00+01:00'));
    assert.equal(result.activeDaysSession,2);
    assert.equal(result.longestStreak,2);
    assert.equal(result.papersSession,1);
    console.log('Actual browser fixture aggregated to 2 active Lagos days, 2-day streak, 1 distinct paper.');
  } finally {
    await ref.delete();
    await db.terminate();
  }
  process.exit(0);
}
const admin = getFirestore(app), auth = getAuth(app);
for (const n of ['a','b','c','d','e','f']) {
  await auth.deleteUser(uid(n)).catch(()=>{});
  await admin.recursiveDelete(admin.doc('users/'+uid(n)));
  await auth.createUser({ uid:uid(n), email:uid(n)+'@example.test',password:credentials,emailVerified:true });
  await admin.doc('users/'+uid(n)).set({departmentId:'legacy-dept'});
  await admin.doc('adult_eligibility/'+uid(n)).set({status:'adult',policyVersion:1});
}
for (const n of ['a','e']) await admin.doc('users/'+uid(n)+'/study_days/'+yesterday).set({day:yesterday,at:Timestamp.fromDate(new Date(yesterday+'T12:00:00+01:00'))});
await admin.doc('papers/study-day-fixture-paper').set({courseId:'study-day-fixture-course',code:'MTH 101'});
await admin.terminate();

const firebaseFixture = `
import {initializeApp} from 'firebase/app';
import {getAuth,connectAuthEmulator} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator} from 'firebase/firestore';
export const app=initializeApp({projectId:${JSON.stringify(projectId)},apiKey:'local-emulator-only',authDomain:'localhost'});
export const auth=getAuth(app);connectAuthEmulator(auth,${JSON.stringify('http://'+authHost)},{disableWarnings:true});
export const db=getFirestore(app);connectFirestoreEmulator(db,${JSON.stringify(dbAddress)},${Number(dbPort)});
`;
const entry = `
import React,{useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {auth,db} from '@/lib/firebase';
import {signInWithEmailAndPassword,signOut} from 'firebase/auth';
import {getDocFromServer,doc,disableNetwork,enableNetwork} from 'firebase/firestore';
import {recordPaperOpen,useStudyDay} from '@/features/study-card/trackStudy';
const userId=n=>'study-day-browser-'+n;
const nativeDate=Date;
let offset=0,connected=true,visible=true;
class FakeDate extends nativeDate {
  constructor(...args){super(...(args.length?args:[nativeDate.now()+offset]));}
  static now(){return nativeDate.now()+offset;}
}
window.Date=FakeDate;
Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>connected});
Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>visible?'visible':'hidden'});
const root=createRoot(document.getElementById('root'));
function Fixture({uid:owner}) {
  useStudyDay(owner);
  useEffect(()=>{window.mounted=owner||'none'},[owner]);
  return React.createElement('main',null,owner||'signed out');
}
window.fixture={
 day:${JSON.stringify(day)},yesterday:${JSON.stringify(yesterday)},
 fakeTime:iso=>{offset=new nativeDate(iso).getTime()-nativeDate.now()},
 realTime:()=>{offset=0},
 getUid:()=>auth.currentUser?.uid,
 markYesterday:(n='a')=>localStorage.setItem('paperstack_study_day_'+userId(n),${JSON.stringify(yesterday)}),
 async login(n){await signInWithEmailAndPassword(auth,userId(n)+'@example.test',${JSON.stringify(credentials)})},
 async logout(){root.render(React.createElement(Fixture,{uid:undefined}));await signOut(auth)},
 mount(){root.render(React.createElement(Fixture,{uid:auth.currentUser?.uid}))},
 connectivity(value,notify=true){connected=value;if(notify)window.dispatchEvent(new Event(value?'online':'offline'))},
 async network(value){connected=value;await (value?enableNetwork(db):disableNetwork(db))},
 visibility(value){visible=value;document.dispatchEvent(new Event('visibilitychange'))},
 signal(name){window.dispatchEvent(new Event(name))},
 nativeActive(value){window.dispatchEvent(new CustomEvent('paperstack:app-state',{detail:value}))},
 async open(){await recordPaperOpen(auth.currentUser.uid,{paperId:'study-day-fixture-paper',courseId:'study-day-fixture-course'})},
 async readDay(which=${JSON.stringify(day)}){const snap=await getDocFromServer(doc(db,'users',auth.currentUser.uid,'study_days',which));return snap.exists()?{day:snap.data().day,at:snap.data().at.toMillis()}:null},
 async readPaper(){const snap=await getDocFromServer(doc(db,'users',auth.currentUser.uid,'wrapped_paper_days',${JSON.stringify(day)}+'_unn_study-day-fixture-paper'));return snap.exists()?snap.data().day:null}
};
`;
await build({
  absWorkingDir:root,stdin:{contents:entry,loader:'tsx',resolveDir:root},bundle:true,platform:'browser',format:'iife',outfile:output,logLevel:'warning',
  plugins:[{name:'firebase-emulator-only',setup(b){b.onResolve({filter:/^@\/lib\/firebase$/},()=>({path:'firebase-fixture',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:firebaseFixture,loader:'js',resolveDir:root}));}}]
});
