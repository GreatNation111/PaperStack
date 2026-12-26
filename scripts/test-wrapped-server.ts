import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { adminDb, adminAuth } from '../lib/firebaseAdmin';
import { handleWrappedAdmin, getWrappedConfig, recordWrappedTelemetry } from '../lib/wrappedAnalytics';
import { handleGrowth } from '../lib/growthApi';
import { buildStudyCardPayload } from '../lib/studyCardRank';
import { WRAPPED_DEFAULTS, parseWrappedConfig } from '../src/lib/wrappedAnalytics';
import { lagosDayKey, shiftDayKey } from '../src/lib/studyCard';

// Both services must be strictly local before writing real fixtures.
for (const key of ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST']) {
  assert.match(process.env[key] || '', /^(127\.0\.0\.1|localhost):\d+$/);
}
process.env.APP_CHECK_ENFORCE = '0';
initializeApp({ projectId: 'paperstack-rules' });
const db = adminDb(), auth = adminAuth();
const admin = 'wrapped-annual-admin', student = 'wrapped-annual-student', other = 'wrapped-annual-other';
const users = [admin,student,other], school = 'wrapped-test-school';
const today = lagosDayKey();
const day = (delta: number) => shiftDayKey(today, delta);
const date = (delta: number) => new Date(day(delta) + 'T12:00:00+01:00');
const cfg = parseWrappedConfig({ ...WRAPPED_DEFAULTS, enabled: true, sessionLabel:'Test session',
  studyStartsOn:day(-365), studyEndsOn:day(-1), startsOn:today, endsOn:day(7), campus:'unn',
  invites:false, revision:5 })!;
assert(cfg);
const makeToken = async (uid: string) => {
  const email = uid + '@example.test', password = 'Local-emulator-only-123!';
  await auth.createUser({ uid, email, emailVerified: true, password });
  const response = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator`, {
    method:'POST', headers: {'Content-Type':'application/json'}, body:JSON.stringify({ email,password,returnSecureToken:true }),
  });
  assert(response.ok);
  return (await response.json()).idToken as string;
};
async function call(handler: (req:any,res:any)=>Promise<any>, token: string, method: string, body:unknown = {}, query:unknown = {}) {
  let status=0, data:any;
  const res={ status(n:number){status=n;return this;},json(value:unknown){data=value;return this;},setHeader(){} };
  await handler({method, headers:{authorization:'Bearer '+token},body,query},res);
  return {status,data};
}
const seed = async (path:string, data:Record<string,unknown>) => db.doc(path).set(data);
const ids = ['wrapped-test-p1','wrapped-test-p2','wrapped-test-p3','wrapped-test-p4'];
try {
  const [a,s,o] = await Promise.all(users.map(makeToken));
  await Promise.all([
    seed('admins/'+admin,{role:'admin',email:admin+'@example.test'}),
    seed('users/'+student,{departmentId:'engineering'}),
    seed('users/'+other,{departmentId:'campus:'+school+':department'}),
    seed('adult_eligibility/'+student,{status:'adult',policyVersion:1}),
    seed('adult_eligibility/'+other,{status:'adult',policyVersion:1}),
    seed('schools/'+school,{published:true,name:'Fixture School'}),
    seed('wrapped_admin/config',{enabled:true,sharing:true,rankings:true,invites:true,analytics:true,startsOn:'',endsOn:'',revision:5}),
    seed('wrapped_metrics/2025-2026-1/totals/0',{view:9,uniqueView:3}),
  ]);
  assert.equal((await getWrappedConfig()).enabled,false);
  assert.equal((await getWrappedConfig()).revision,5);
  assert.equal((await call(handleGrowth,s,'POST',{action:'wrapped-config',wrappedVersion:2})).data.available,false);
  const launched = await call(handleWrappedAdmin,a,'POST',{config:cfg});
  assert.equal(launched.status,200);
  assert.equal(launched.data.config.revision,6);
  assert.equal((await call(handleWrappedAdmin,a,'POST',{config:cfg})).status,409);
  assert.equal((await call(handleWrappedAdmin,a,'POST',{config:{...launched.data.config,campus:''}})).status,400);
  assert.equal((await call(handleGrowth,s,'POST',{action:'wrapped-config'})).data.available,false);
  assert.equal((await call(handleGrowth,s,'POST',{action:'wrapped-config',wrappedVersion:2})).data.available,true);
  assert.equal((await call(handleGrowth,o,'POST',{action:'wrapped-config',wrappedVersion:2})).data.available,false);
  assert.equal((await call(handleGrowth,s,'POST',{action:'card'})).status,403);
  assert.equal((await call(handleGrowth,o,'POST',{action:'card',campaignId:cfg.campaignId})).status,403);
  await Promise.all([
    seed('courses/wrapped-test-c1',{code:'MTH 101',title:'Mathematics'}),
    seed('courses/wrapped-test-c2',{code:'PHY 101',title:'Physics'}),
    seed('courses/wrapped-test-c3',{code:'GSP 101',title:'General studies'}),
    ...ids.map((id,i)=>seed('papers/'+id,{courseId:i < 2?'wrapped-test-c1':'wrapped-test-c2',code:i<2?'MTH 101':'PHY 101'})),
    seed('users/'+student+'/opened_papers/'+ids[0],{paperId:ids[0],openedAt:date(-100),lastOpenedAt:date(0)}),
    seed('users/'+student+'/opened_papers/'+ids[1],{paperId:ids[1],openedAt:date(-500),lastOpenedAt:date(-25)}),
    seed('users/'+student+'/opened_papers/'+ids[2],{paperId:ids[2],openedAt:date(-500),lastOpenedAt:date(0)}),
    seed('users/'+student+'/opened_papers/'+ids[3],{paperId:ids[3],openedAt:date(-500),lastOpenedAt:date(0)}),
    seed('users/'+student+'/wrapped_paper_days/'+day(-50)+'_unn_'+ids[2],{day:day(-50),campus:'unn',paperId:ids[2],at:date(-50)}),
    seed('users/'+student+'/wrapped_paper_days/'+day(-100)+'_unn_'+ids[0],{day:day(-100),campus:'unn',paperId:ids[0],at:date(-100)}),
    seed('users/'+student+'/wrapped_paper_days/'+day(0)+'_unn_'+ids[3],{day:day(0),campus:'unn',paperId:ids[3],at:date(0)}),
    seed('users/'+student+'/recent_courses/wrapped-test-c3',{courseId:'wrapped-test-c3',viewedAt:date(-20)}),
    seed('users/'+student+'/downloaded_papers/'+ids[0],{downloadedAt:date(-30)}),
    seed('users/'+student+'/downloaded_papers/'+ids[3],{downloadedAt:date(0)}),
    seed('users/'+student+'/bookmarks/wrapped-test-c1',{savedAt:date(-30)}),
    ...[-365,-20,0].map(n=>seed('users/'+student+'/study_days/'+day(n),{day:day(n),at:date(n)})),
    // Day 2 has only paper evidence. Day 1 includes both app-open and two
    // paper events: deduplicate days, not distinct paper IDs. Malformed
    // timestamps/IDs (possible historic Admin SDK errors) must not fill gaps.
    seed('users/'+student+'/wrapped_paper_days/'+day(-365)+'_unn_'+ids[0],{day:day(-365),campus:'unn',paperId:ids[0],at:date(-365)}),
    seed('users/'+student+'/wrapped_paper_days/'+day(-365)+'_unn_'+ids[1],{day:day(-365),campus:'unn',paperId:ids[1],at:date(-365)}),
    seed('users/'+student+'/wrapped_paper_days/'+day(-364)+'_unn_'+ids[1],{day:day(-364),campus:'unn',paperId:ids[1],at:date(-364)}),
    seed('users/'+student+'/wrapped_paper_days/'+day(-363)+'_unn_'+ids[3],{day:day(-363),campus:'unn',paperId:ids[3],at:date(-362)}),
    seed('users/'+student+'/wrapped_paper_days/invalid-id',{day:day(-363),campus:'unn',paperId:ids[3],at:date(-363)}),
    seed('users/'+student+'/study_days/'+day(-363),{day:day(-363),at:date(-364)}),
    seed('ai_usage/'+student+'_'+day(-365),{uid:student,day:day(-365),used:4}),
    seed('ai_usage/'+student+'_'+day(-20),{uid:student,day:day(-20),used:2}),
    seed('ai_usage/'+student+'_'+day(0),{uid:student,day:day(0),used:50}),
    seed('ai_usage/'+other+'_'+day(-20),{uid:other,day:day(-20),used:99}),
  ]);
  const recap = await buildStudyCardPayload(student,cfg.campaignId);
  assert.equal(recap.papersSession,3);
  assert.equal(recap.coursesSession,3);
  assert.deepEqual(recap.topCourse,{label:'MTH 101',papers:2});
  assert.equal(recap.activeDaysSession,5);
  assert.equal(recap.longestStreak,2);
  assert.equal(recap.stackySession,6);
  assert.equal(recap.downloadsSession,1);
  assert.equal(recap.bookmarksSession,1);
  assert.equal(recap.percentile,null);
  assert.equal(recap.contributorCount,null);
  assert.equal(recap.inviteCode,'');
  const good = await call(handleGrowth,s,'POST',{action:'card',campaignId:cfg.campaignId});
  assert.equal(good.status,200);
  assert.equal(good.data.papersSession,3);
  const event={event:'view',session:'a'.repeat(32),campaignId:cfg.campaignId};
  assert.deepEqual(await recordWrappedTelemetry(student,event),{recorded:true});
  assert.deepEqual(await recordWrappedTelemetry(student,event),{recorded:false});
  assert.deepEqual(await recordWrappedTelemetry(other,event),{recorded:false});
  assert.deepEqual(await recordWrappedTelemetry(student,{...event,campaignId:'annual-2020-01-01-2020-12-31-unn'}),{recorded:false});
  const annual = await call(handleWrappedAdmin,a,'GET',{}, {semester:cfg.campaignId});
  assert.equal(annual.status,200);
  assert.equal(annual.data.totals.uniqueView,1);
  assert.equal(annual.data.campaignLabels[cfg.campaignId],'Test session');
  assert(annual.data.availableSemesters.includes('2025-2026-1'));
  const legacy = await call(handleWrappedAdmin,a,'GET',{}, {semester:'2025-2026-1'});
  assert.equal(legacy.data.totals.uniqueView,3);
  const stopped = await call(handleWrappedAdmin,a,'POST',{config:{...launched.data.config,enabled:false}});
  assert.equal(stopped.status,200);
  const expired = { ...stopped.data.config, enabled:true, studyStartsOn:day(-400),studyEndsOn:day(-20),
    startsOn:day(-19), endsOn:day(-1) };
  assert.equal((await call(handleWrappedAdmin,a,'POST',{config:expired})).status,400);
  assert.equal((await call(handleGrowth,s,'POST',{action:'wrapped-config',wrappedVersion:2})).data.available,false);
  assert.equal((await call(handleGrowth,s,'POST',{action:'card',campaignId:cfg.campaignId})).status,403);
  assert.deepEqual(await recordWrappedTelemetry(student,{...event,session:'b'.repeat(32)}),{recorded:false});
  console.log('Real local Auth + Firestore annual launch, old/off-scope client denial, date evidence dedup, streak, analytics, history, stop checks passed.');
} finally {
  // Emulator process owns the isolated database and is disposed after this test.
  await Promise.all(users.map(uid=>auth.deleteUser(uid).catch(()=>undefined)));
  await db.terminate();
}
