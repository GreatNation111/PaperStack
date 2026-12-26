import { AsyncLocalStorage } from 'node:async_hooks';
import { adminDb } from './firebaseAdmin.js';
import { schoolPath, schoolOfProfile, validSchool, LEGACY } from '../src/lib/campus.js';

// Bind the catalogue to a single request or worker tick. Billing and accounts stay global.
const scope = new AsyncLocalStorage<string>();
export const requestSchool=()=>scope.getStore()||LEGACY;
export function runSchool<T>(school: string, work: () => T) {
  if (!validSchool(school)) throw Error('Invalid school');
  return scope.run(school, work);
}
export async function studentSchool(uid: string) {
  const db = adminDb();
  const profile = await db.doc('users/' + uid).get();
  if (!profile.exists) throw Error('Missing school profile');
  const id = schoolOfProfile(profile.data());
  if (id !== LEGACY && !(await db.doc('schools/' + id).get()).data()?.published)
    throw Error('Unavailable school');
  return id;
}
export function campusDb() {
  const db = adminDb();
  const school = scope.getStore() || LEGACY;
  if (school === LEGACY) return db;
  return new Proxy(db, {
    get(target, key) {
      if (key === 'collection') return (path: string) => target.collection(schoolPath(school, path));
      if (key === 'doc') return (path: string) => target.doc(schoolPath(school, path));
      const value = Reflect.get(target, key);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}
