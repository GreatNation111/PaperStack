// Existing records stay at the root. Each new campus has a separate document tree.
export const LEGACY = 'unn';
export const UNN = {
  id: LEGACY,
  name: 'UNN (Epe Campus)',
  levels: ['100L', '200L', '300L', '400L'],
  published: true,
};
export const YABA = {
  id: 'yabatech-epe',
  name: 'YABATECH (Epe Campus)',
  levels: ['ND1', 'ND2', 'HND1', 'HND2'],
  published: false,
};
export type School = typeof UNN;
export function validSchool(id: unknown): id is string {
  return typeof id === 'string' && /^[a-z][a-z0-9-]{1,29}$/.test(id);
}
export function schoolOfProfile(profile?: unknown) {
  const dept = (profile as { departmentId?: unknown } | null)?.departmentId;
  if (typeof dept !== 'string' || !dept.startsWith('campus:')) return LEGACY;
  const id = dept.split(':')[1];
  if (!validSchool(id) || id === LEGACY) throw Error('Invalid campus department');
  return id;
}
export function paymentSchool(profile?:{departmentId?:unknown}){
  const dept=profile?.departmentId;
  return typeof dept==='string' && dept.trim() && dept.trim().toLowerCase()!=='general' ? schoolOfProfile(profile) : null;
}
export function scopedId(id: string, school: string) {
  return school === LEGACY ? id : 'campus:' + school + ':' + id;
}
const collections = new Set([
  'departments',
  'courses',
  'papers',
  'course_catalog',
  'curriculum_associations',
  'curriculum_staging',
  'timetables',
  'timetable_course_departments',
  'timetable_import_batches',
  'admin_corrections',
  'admin_submissions',
  'notifications',
  'admin_notifications_queue',
  'contributors',
  'repeated_questions',
  'repeated_question_jobs',
  'repeated_question_course_summaries',
  'repeated_question_groups',
  'paper_extractions',
  'extracted_questions',
  'academic_records',
  'scan_reports',
  'ai_reports',
  'ai_explanations',
  'stacky_paper_text',
  'ai_feedback',
  'student_feedback',
]);
const personal = new Set([
  'opened_papers',
  'bookmarks',
  'recent_courses',
  'downloaded_papers',
  'read_notifications',
  'deleted_notifications',
  'personal_timetable_events',
  'timetable_overrides',
  'stacky_memory',
  'stacky_chats',
]);
export function schoolPath(school: string, path: string) {
  if (!validSchool(school)) throw Error('Invalid school');
  if (school === LEGACY) return path;
  const [root, , child] = path.split('/');
  if (collections.has(root) || (root === 'users' && personal.has(child)))
    return 'schools/' + school + '/' + path;
  return path;
}
export function schoolLevels(input: string) {
  return [
    ...new Set(
      input
        .split(',')
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean),
    ),
  ];
}
export function levelKey(label: string) {
  return ({ ND1: '100L', ND2: '200L', HND1: '300L', HND2: '400L' } as Record<string, string>)[label] || label;
}
