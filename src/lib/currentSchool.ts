import type {SchoolPolicy} from './schoolPolicy';
import { LEGACY, UNN, schoolPath, validSchool, type School } from './campus';
const adminKey = 'paperstack.admin.school';
const adminView = typeof window !== 'undefined' && /^\/admin(?:\/|$)/.test(location.pathname);
function adminSelection() {
  try {
    const id = sessionStorage.getItem(adminKey);
    return validSchool(id) ? id : LEGACY;
  } catch {
    return LEGACY;
  }
}
// An admin change reloads the page. An upload already in progress can never
// start writing to the next campus midway through the operation.
export const adminSchool = adminView ? adminSelection() : LEGACY;
let active = adminSchool;
let info: School = UNN;
let policy:SchoolPolicy|undefined;
export const currentPolicy=()=>policy;
export function bindPolicy(value:SchoolPolicy){ policy=value; }
export const currentSchool = () => active;
export const currentLevels = () => (active === LEGACY ? UNN.levels : info.levels);
export const currentName = () => (active === LEGACY ? UNN.name : info.name);
export const campusPath = (path: string) => schoolPath(active, path);
export const campusCache = (key: string) => (active === LEGACY ? key : active + ':' + key);
export const personalPath = (uid: string, kind: string) => campusPath('users/' + uid + '/' + kind);
export function selectAdminSchool(id: string) {
  if (!validSchool(id)) throw Error('Invalid campus');
  sessionStorage.setItem(adminKey, id);
  location.reload();
}
export function bindSchool(school: School) {
  info = school;
  active = school.id;
}
