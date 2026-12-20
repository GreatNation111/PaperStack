import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  getDocs,
  collection,
  query,
  where,
  setLogLevel,
} from 'firebase/firestore';
setLogLevel('silent');
const env = await initializeTestEnvironment({
  projectId: 'demo-schools',
  firestore: {
    host: '127.0.0.1',
    port: Number(process.env.SCHOOL_TEST_PORT || 8188),
    rules: readFileSync('firestore.rules', 'utf8'),
  },
});
const session = (uid) => env.authenticatedContext(uid, { email_verified: true }).firestore();
const admin = session('admin'),
  student = session('student'),
  other = session('unn'),
  free = session('free');
const root = 'schools/yabatech-epe',
  dept = 'campus:yabatech-epe:science';
const school = { name: 'YABATECH (Epe Campus)', published: false, levels: ['ND1', 'ND2'] };
try {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'admins/admin'), { role: 'admin' });
    for (const uid of ['student', 'unn', 'free'])
      await setDoc(doc(db, 'users/' + uid), { departmentId: 'science', isPremium: uid !== 'free' });
  });
  await assertFails(setDoc(doc(student, root), school));
  await assertSucceeds(setDoc(doc(admin, root), school));
  await setDoc(doc(admin, root + '/departments/' + dept), { name: 'Science' });
  for (const [prefix, title, date] of [
    ['', 'Legacy', 'Monday'],
    [root + '/', 'Campus', 'Tuesday'],
  ]) {
    await setDoc(doc(admin, prefix + 'courses/hhh'), { code: 'HHH 222', title });
    await setDoc(doc(admin, prefix + 'timetables/test'), { date });
    await setDoc(doc(admin, prefix + 'papers/test'), { title });
  }
  const directory = () => getDocs(query(collection(student, 'schools'), where('published', '==', true)));
  assert.equal((await directory()).size, 0);
  await assertFails(getDoc(doc(student, root + '/departments/' + dept)));
  await assertFails(updateDoc(doc(student, 'users/student'), { departmentId: dept }));
  await updateDoc(doc(admin, root), { published: true });
  assert.equal((await directory()).size, 1);
  await assertSucceeds(getDoc(doc(student, root + '/departments/' + dept)));
  await assertFails(updateDoc(doc(student, 'users/student'), { departmentId: dept + '-missing' }));
  for (const [db, uid] of [
    [student, 'student'],
    [free, 'free'],
  ])
    await assertSucceeds(updateDoc(doc(db, 'users/' + uid), { departmentId: dept }));
  for (const path of ['courses/hhh', 'papers/test', 'timetables/test']) {
    await assertFails(getDoc(doc(student, path)));
    await assertFails(getDoc(doc(other, root + '/' + path)));
    const key = path.startsWith('timetables') ? 'date' : 'title';
    assert.equal(
      (await getDoc(doc(student, root + '/' + path))).get(key),
      key === 'date' ? 'Tuesday' : 'Campus',
    );
    assert.equal((await getDoc(doc(other, path))).get(key), key === 'date' ? 'Monday' : 'Legacy');
  }
  await assertFails(getDoc(doc(free, root + '/timetables/test')));
  await assertFails(setDoc(doc(student, root + '/courses/test'), { title: 'Edited' }));
  await assertSucceeds(setDoc(doc(student, root + '/users/student/bookmarks/test'), { title: 'Campus' }));
  await assertFails(getDoc(doc(free, root + '/users/student/bookmarks/test')));
  await assertSucceeds(updateDoc(doc(student, 'users/student'), { departmentId: 'science' }));
  await assertFails(getDoc(doc(student, root + '/users/student/bookmarks/test')));
  console.log('School isolation checks passed');
} finally {
  await env.cleanup();
}
