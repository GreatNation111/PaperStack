import { campusPath } from '@/lib/currentSchool';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Department } from '@/hooks/useData';
import { getPaperAcademicYear, normalizeAcademicYear, normalizePaperSemester } from '@/utils/academicYear';

const DEPARTMENT_ALIASES: Record<string, string[]> = {
  industrial_tech: ['ITE', 'IND'],
  computer_ed: ['COS', 'CSC'],
};

export function normalizeCourseCode(code: string) {
  return code.trim().toUpperCase().replace(/\s+/g, ' ');
}

export function courseIdFromCode(code: string) {
  return normalizeCourseCode(code).toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function courseOfferingId(
  code: string,
  departmentIds: string[],
  level: string,
  semester: string,
  academicYear?: string
) {
  const codePart = courseIdFromCode(code);
  const departmentPart = [...new Set(departmentIds)].sort().map(encodeURIComponent).join('~');
  const levelPart = courseIdFromCode(level);
  const semesterPart = courseIdFromCode(semester);
  const yearOption = normalizeAcademicYear(academicYear);
  const yearPart = yearOption ? yearOption.key : academicYear ? courseIdFromCode(academicYear) : '';
  return [codePart, departmentPart, levelPart, semesterPart, yearPart].filter(Boolean).join('--');
}

export function rankCourseSuggestions<T extends {
  code?: string;
  normalizedCode?: string;
  title?: string;
}>(courses: T[], input: string) {
  const value = input.trim().toLocaleLowerCase();
  if (value.length < 2) return [];

  const normalizedInput = normalizeCourseCode(input).replace(/\s+/g, '');
  return courses
    .map(course => {
      const code = normalizeCourseCode(course.normalizedCode || course.code || '');
      const compactCode = code.replace(/\s+/g, '');
      const title = (course.title || '').trim().toLocaleLowerCase();
      const compactTitle = title.replace(/[^a-z0-9]/g, '');
      const compactQuery = value.replace(/[^a-z0-9]/g, '');
      const score = compactCode === normalizedInput ? 100
        : compactCode.startsWith(normalizedInput) ? 80
        : title === value ? 70
        : compactTitle.includes(compactQuery) ? 60
        : compactCode.includes(normalizedInput) ? 50
        : 0;
      return { course, score };
    })
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score || (a.course.code || '').localeCompare(b.course.code || ''))
    .slice(0, 8)
    .map(result => result.course);
}

export function inferLevelFromCourseCode(code: string) {
  const match = normalizeCourseCode(code).match(/[A-Z]+\s*(\d)/);
  return match ? `${match[1]}00L` : '';
}

function codePrefixes(code?: string) {
  if (!code) return [];
  return code
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .map(part => part.trim())
    .filter(Boolean);
}

export function inferDepartmentFromCourseCode(code: string, departments: Department[]) {
  const prefix = normalizeCourseCode(code).match(/^([A-Z]+)/)?.[1];
  if (!prefix) return '';

  const matchingDepartment = departments.find(dept => {
    const aliases = [
      ...codePrefixes(dept.code),
      ...codePrefixes(dept.name),
      ...(DEPARTMENT_ALIASES[dept.id] || []),
    ];
    return aliases.includes(prefix);
  });

  return matchingDepartment?.id || '';
}

export function buildCourseCodeSuggestions(code: string, departments: Department[]) {
  return {
    normalizedCode: normalizeCourseCode(code),
    level: inferLevelFromCourseCode(code),
    departmentId: inferDepartmentFromCourseCode(code, departments),
  };
}

export async function findDuplicatePaper(params: {
  courseId: string;
  code?: string;
  year: string;
  academicYearKey?: string;
  type: string;
  semester: string;
  excludePaperId?: string | null;
  departmentId?: string;
  departmentIds?: string[];
}) {
  const targetAcademicYear = getPaperAcademicYear({
    academicYear: params.year,
    academicYearKey: params.academicYearKey,
    year: params.year,
  });
  const targetSemester = normalizePaperSemester(params.semester);
  const targetType = (params.type || 'Exam').toLowerCase();
  const normalizedTargetCode = params.code ? normalizeCourseCode(params.code) : '';
  const targetDeptIds = new Set([
    params.departmentId,
    ...(params.departmentIds || [])
  ].filter((id): id is string => typeof id === 'string' && id.length > 0));

  const duplicateQueries = [
    getDocs(query(collection(db, campusPath('papers')), where('courseId', '==', params.courseId))),
    ...(normalizedTargetCode
      ? [getDocs(query(collection(db, campusPath('papers')), where('code', '==', normalizedTargetCode)))]
      : []),
  ];
  const snapshots = await Promise.all(duplicateQueries);
  const candidates = new Map(snapshots.flatMap(snapshot => snapshot.docs.map(docSnap => [docSnap.id, docSnap] as const)));

  const duplicate = [...candidates.values()].find(docSnap => {
    if (docSnap.id === params.excludePaperId) return false;

    const data = docSnap.data();
    const paperAcademicYear = getPaperAcademicYear(data);
    const paperSemester = normalizePaperSemester(data.semester);
    const paperType = (data.type || 'Exam').toLowerCase();

    // Must match the target academic year, semester, and type
    if (paperAcademicYear.key !== targetAcademicYear.key) return false;
    if (paperSemester !== targetSemester) return false;
    if (paperType !== targetType) return false;

    // Check course identity
    const isSameCourseId = data.courseId === params.courseId
      || (Array.isArray(data.courseIds) && data.courseIds.includes(params.courseId));
    if (isSameCourseId) return true;

    const normalizedPaperCode = normalizeCourseCode(data.code || data.courseCode || '');
    if (normalizedPaperCode && normalizedPaperCode === normalizedTargetCode) {
      const paperDeptIds = [
        data.departmentId,
        ...(Array.isArray(data.departmentIds) ? data.departmentIds : [])
      ].filter((id): id is string => typeof id === 'string' && id.length > 0);

      // If department information exists on either side, verify department overlap
      if (targetDeptIds.size > 0 && paperDeptIds.length > 0) {
        return paperDeptIds.some(deptId => targetDeptIds.has(deptId));
      }
      return true;
    }

    return false;
  });
  return duplicate ? { id: duplicate.id, data: duplicate.data() } : null;
}
