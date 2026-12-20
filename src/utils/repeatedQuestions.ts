import { optionsMatch } from '@/data/curriculum';
import { courseMatchesSearch } from '@/utils/search';

type CourseLike = {
  id: string;
  code: string;
  title: string;
  departmentId?: string;
  departmentIds?: string[];
  level?: string;
  option?: string | null;
  semester?: string;
};

type LegacyRepeatedItem = {
  courseId?: string;
  courseCode: string;
  questions: string;
  updatedAt?: any;
};

export type RepeatClassification = 'exact' | 'near';
export type RepeatedGroupStatus = 'pending' | 'approved' | 'rejected' | 'published';
export type RepeatedJobStatus = 'queued' | 'running' | 'paused' | 'completed' | 'failed';
export type ExtractionStatus = 'extracted' | 'unreadable' | 'failed' | 'skipped';
export type RepeatedQuestionSource = 'ai' | 'manual' | 'legacy' | 'sample' | 'seed';

export interface RepeatedQuestionAppearance {
  paperId: string;
  paperTitle?: string;
  pdfUrl?: string;
  pageNumber?: number | null;
  questionNumber?: string;
  academicYear?: string;
  academicYearKey?: string;
  semester?: string;
  examType?: string;
  departmentId?: string;
  departmentIds?: string[];
  level?: string;
  questionText?: string;
  hasDiagram?: boolean;
  storagePath?: string;
}

export interface RepeatedQuestionGroup {
  id: string;
  courseId?: string;
  courseCode: string;
  courseTitle?: string;
  departmentId?: string;
  departmentIds?: string[];
  level?: string;
  option?: string | null;
  classification: RepeatClassification;
  status: RepeatedGroupStatus;
  canonicalText: string;
  appearanceCount: number;
  years: string[];
  semesters: string[];
  examTypes: string[];
  appearances: RepeatedQuestionAppearance[];
  confidence?: number;
  source?: RepeatedQuestionSource;
  jobId?: string;
  seedKey?: string;
  seedCanonicalText?: string;
  sourceFilePaths?: string[];
  publishedAt?: any;
  updatedAt?: any;
  createdAt?: any;
}

export interface RepeatedQuestionCourseSummary {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle?: string;
  departmentId?: string;
  departmentIds?: string[];
  level?: string;
  option?: string | null;
  semester?: string;
  publishedGroupCount: number;
  exactCount: number;
  nearCount: number;
  years: string[];
  lastPublishedAt?: any;
  preview?: {
    canonicalText: string;
    classification: RepeatClassification;
    appearanceCount: number;
    years: string[];
  } | null;
}

export interface RepeatedQuestionJob {
  id: string;
  status: RepeatedJobStatus;
  scope: {
    all?: boolean;
    departmentId?: string;
    courseId?: string;
    level?: string;
  };
  progress: {
    papersTotal: number;
    papersProcessed: number;
    papersFailed: number;
    papersUnreadable: number;
    questionsExtracted: number;
    exactGroups: number;
    nearGroups: number;
    relatedSkipped: number;
  };
  currentPaperId?: string | null;
  currentCourseId?: string | null;
  error?: string | null;
  createdBy?: string;
  createdAt?: any;
  updatedAt?: any;
  startedAt?: any;
  completedAt?: any;
  provider?: string;
  model?: string;
}

export interface PaperExtractionRecord {
  id: string;
  paperId: string;
  courseId?: string;
  courseCode?: string;
  pdfUrl?: string;
  fingerprint?: string;
  status: ExtractionStatus;
  questionCount: number;
  pageCount?: number | null;
  reason?: string | null;
  jobId?: string;
  processedAt?: any;
  model?: string;
}

export interface CourseRepeatCard {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  departmentId?: string;
  departmentIds: string[];
  level?: string;
  option?: string | null;
  semester?: string;
  publishedGroupCount: number;
  exactCount: number;
  nearCount: number;
  years: string[];
  preview?: RepeatedQuestionCourseSummary['preview'];
  isSample?: boolean;
  isLegacy?: boolean;
}

export function normalizeLevelLabel(value?: string | number | null): string {
  if (/^H?ND[12]$/.test(String(value))) return String(value);
  const match = String(value || '').match(/(100|200|300|400|500)/);
  return match ? `${match[1]}L` : '';
}

export function levelsMatch(studentLevel?: string | null, courseLevel?: string | null): boolean {
  if (!courseLevel) return true;
  if (!studentLevel) return true;
  const a = normalizeLevelLabel(studentLevel);
  const b = normalizeLevelLabel(courseLevel);
  if (!a || !b) return true;
  return a === b;
}

export function uniqueSorted(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.map((value) => String(value || '').trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  );
}

export function truncateQuestionPreview(text: string, max = 180): string {
  const compact = String(text || '').replace(/\s+/g, ' ').trim();
  if (compact.length <= max) return compact;
  return `${compact.slice(0, max).trim()}…`;
}

export function formatAppearanceCount(count: number): string {
  if (count === 1) return '1 appearance';
  return `${count} appearances`;
}

export function formatGroupCount(count: number): string {
  if (count === 1) return '1 verified group';
  return `${count} verified groups`;
}

export function paperViewerPath(paperId?: string, pageNumber?: number | null): string | null {
  if (!paperId) return null;
  return pageNumber ? `/view-paper/${paperId}?page=${pageNumber}` : `/view-paper/${paperId}`;
}

export function sourcePaperHref(pdfUrl?: string, pageNumber?: number | null): string | null {
  if (!pdfUrl) return null;
  if (pageNumber && pageNumber > 0) {
    const base = pdfUrl.split('#')[0];
    return `${base}#page=${pageNumber}`;
  }
  return pdfUrl;
}

export function departmentIdsOfRecord(record?: { departmentId?: string | null; departmentIds?: Array<string | null | undefined> | null } | null): string[] {
  const listed = Array.isArray(record?.departmentIds)
    ? record.departmentIds.map((value) => String(value || '').trim()).filter(Boolean)
    : [];
  if (listed.length) return uniqueSorted(listed);
  const primary = String(record?.departmentId || '').trim();
  return primary ? [primary] : [];
}

export function courseBelongsToDepartment(course: Pick<CourseLike, 'departmentId' | 'departmentIds'>, departmentId?: string) {
  if (!departmentId) return true;
  return departmentIdsOfRecord(course).includes(departmentId);
}

/**
 * A repeated-question record is visible to a department only when it is tagged
 * with that department. Untagged records are not treated as global.
 */
export function recordTaggedForDepartment(
  record: { departmentId?: string | null; departmentIds?: Array<string | null | undefined> | null } | null | undefined,
  departmentId?: string
) {
  if (!departmentId) return false;
  const ids = departmentIdsOfRecord(record);
  return ids.length > 0 && ids.includes(departmentId);
}

export function filterGroupsForDepartment<T extends { departmentId?: string | null; departmentIds?: string[] | null }>(
  groups: T[],
  departmentId?: string
): T[] {
  if (!departmentId) return [];
  return groups.filter((group) => {
    const ids = departmentIdsOfRecord(group);
    if (!ids.length) return true;
    return ids.includes(departmentId);
  });
}

export function studentMayOpenRepeatedCourse(params: {
  courseId?: string;
  departmentId?: string;
  isSample?: boolean;
  departmentCourseIds?: string[];
  visibleCardIds?: string[];
}) {
  if (!params.courseId || params.isSample) return Boolean(params.isSample && params.courseId);
  if (!params.departmentId) return false;
  if ((params.visibleCardIds || []).includes(params.courseId)) return true;
  return (params.departmentCourseIds || []).includes(params.courseId);
}

export function filterCoursesForStudentContext(
  courses: CourseLike[],
  context: { departmentId?: string; level?: string; option?: string | null; includeAllLevels?: boolean; includeAllOptions?: boolean }
) {
  return courses.filter((course) => {
    if (!courseBelongsToDepartment(course, context.departmentId)) return false;
    if (!context.includeAllLevels && !levelsMatch(context.level, course.level)) return false;
    if (!context.includeAllOptions && course.option && !optionsMatch(context.option, course.option)) return false;
    return true;
  });
}

export function buildCourseRepeatCards(params: {
  courses: CourseLike[];
  summaries: RepeatedQuestionCourseSummary[];
  legacyItems?: LegacyRepeatedItem[];
  departmentId?: string;
}): CourseRepeatCard[] {
  const { courses, summaries, legacyItems = [], departmentId } = params;
  const cardsByCourseId = new Map<string, CourseRepeatCard>();
  const cardsByCode = new Map<string, CourseRepeatCard>();

  const remember = (card: CourseRepeatCard) => {
    if (card.courseId) cardsByCourseId.set(card.courseId, card);
    if (card.courseCode) cardsByCode.set(card.courseCode.trim().toUpperCase(), card);
  };

  for (const summary of summaries) {
    if (summary.publishedGroupCount <= 0) continue;
    if (departmentId) {
      const ids = departmentIdsOfRecord(summary);
      if (ids.length > 0 && !ids.includes(departmentId)) continue;
      if (ids.length === 0) {
        const linked = courses.find((item) => item.id && item.id === summary.courseId);
        if (!linked || !courseBelongsToDepartment(linked, departmentId)) continue;
      }
    }
    const course = courses.find((item) => item.id === summary.courseId)
      || courses.find((item) => item.code?.toUpperCase() === summary.courseCode?.toUpperCase());
    remember({
      courseId: summary.courseId || course?.id || summary.courseCode,
      courseCode: summary.courseCode || course?.code || '',
      courseTitle: summary.courseTitle || course?.title || '',
      departmentId: summary.departmentId || course?.departmentId,
      departmentIds: uniqueSorted([
        ...(summary.departmentIds || []),
        summary.departmentId,
        course?.departmentId,
        ...(course?.departmentIds || []),
      ]),
      level: summary.level || course?.level,
      option: summary.option ?? course?.option,
      semester: summary.semester || course?.semester,
      publishedGroupCount: summary.publishedGroupCount,
      exactCount: summary.exactCount || 0,
      nearCount: summary.nearCount || 0,
      years: uniqueSorted(summary.years || []),
      preview: summary.preview || null,
    });
  }

  for (const item of legacyItems) {
    const code = String(item.courseCode || '').trim().toUpperCase();
    if (!code) continue;
    const existing = (item.courseId && cardsByCourseId.get(item.courseId)) || cardsByCode.get(code);
    if (existing) {
      existing.isLegacy = true;
      if (!existing.preview?.canonicalText && item.questions) {
        existing.preview = {
          canonicalText: truncateQuestionPreview(item.questions),
          classification: 'exact',
          appearanceCount: existing.publishedGroupCount || 1,
          years: existing.years,
        };
      }
      continue;
    }
    const course = courses.find((entry) => entry.id === item.courseId)
      || courses.find((entry) => entry.code?.toUpperCase() === code);
    remember({
      courseId: item.courseId || course?.id || code,
      courseCode: code,
      courseTitle: course?.title || '',
      departmentId: course?.departmentId || departmentId,
      departmentIds: uniqueSorted([course?.departmentId, ...(course?.departmentIds || []), departmentId]),
      level: course?.level,
      option: course?.option,
      semester: course?.semester,
      publishedGroupCount: 1,
      exactCount: 1,
      nearCount: 0,
      years: [],
      preview: item.questions
        ? {
            canonicalText: truncateQuestionPreview(item.questions),
            classification: 'exact',
            appearanceCount: 1,
            years: [],
          }
        : null,
      isLegacy: true,
    });
  }

  return [...cardsByCourseId.values()].sort((a, b) => a.courseCode.localeCompare(b.courseCode));
}

export function filterRepeatCardsForStudent(
  cards: CourseRepeatCard[],
  context: {
    departmentId?: string;
    level?: string | null;
    includeAllLevels?: boolean;
    courses: Array<{ id: string; code?: string }>;
  }
) {
  if (!context.departmentId) return [];
  return cards.filter((card) => {
    if (card.isSample) return false;
    const ids = departmentIdsOfRecord(card);
    if (ids.length > 0 && !ids.includes(context.departmentId!)) return false;
    const course = context.courses.find(
      (item) => item.id === card.courseId || (item.code && card.courseCode && item.code.toUpperCase() === card.courseCode.toUpperCase())
    );
    if (!course && !card.isLegacy) {
      if (!ids.includes(context.departmentId!)) return false;
      if (!context.level || context.includeAllLevels || !card.level) return true;
      return levelsMatch(context.level, card.level);
    }
    return true;
  });
}

export function searchCourseRepeatCards(cards: CourseRepeatCard[], query: string) {
  return cards.filter((card) =>
    courseMatchesSearch(
      { code: card.courseCode, title: card.courseTitle, level: card.level, semester: card.semester },
      query
    )
  );
}

export function groupsFromLegacyItem(item: LegacyRepeatedItem, departmentId?: string): RepeatedQuestionGroup[] {
  const text = String(item.questions || '').trim();
  if (!text) return [];
  return [
    {
      id: `legacy_${item.courseId || item.courseCode}`,
      courseId: item.courseId,
      courseCode: item.courseCode,
      departmentId,
      departmentIds: departmentId ? [departmentId] : [],
      classification: 'exact',
      status: 'published',
      canonicalText: text,
      appearanceCount: 1,
      years: [],
      semesters: [],
      examTypes: [],
      appearances: [],
      source: 'legacy',
      updatedAt: item.updatedAt,
    },
  ];
}

export function getSampleRepeatedCourses(): CourseRepeatCard[] {
  return [
    {
      courseId: 'sample_csc_311',
      courseCode: 'CSC 311',
      courseTitle: 'Data Structures and Algorithms',
      departmentIds: [],
      level: '300L',
      semester: 'First',
      publishedGroupCount: 4,
      exactCount: 3,
      nearCount: 1,
      years: ['2021/2022', '2022/2023', '2023/2024', '2024/2025'],
      preview: {
        canonicalText:
          'Using a suitable example, distinguish between a stack and a queue. Write algorithms to perform insertion and deletion on each.',
        classification: 'exact',
        appearanceCount: 4,
        years: ['2021/2022', '2022/2023', '2023/2024', '2024/2025'],
      },
      isSample: true,
    },
    {
      courseId: 'sample_gst_201',
      courseCode: 'GST 201',
      courseTitle: 'Use of English II',
      departmentIds: [],
      level: '200L',
      semester: 'First',
      publishedGroupCount: 3,
      exactCount: 2,
      nearCount: 1,
      years: ['2020/2021', '2022/2023', '2024/2025'],
      preview: {
        canonicalText:
          'Identify the figure of speech in the sentence and explain its effect on meaning.',
        classification: 'near',
        appearanceCount: 3,
        years: ['2020/2021', '2022/2023', '2024/2025'],
      },
      isSample: true,
    },
    {
      courseId: 'sample_edu_313',
      courseCode: 'EDU 313',
      courseTitle: 'Educational Technology',
      departmentIds: [],
      level: '300L',
      semester: 'Second',
      publishedGroupCount: 2,
      exactCount: 1,
      nearCount: 1,
      years: ['2023/2024', '2024/2025'],
      preview: {
        canonicalText:
          'Explain four advantages of using instructional media in a large classroom. Give one limitation of each.',
        classification: 'exact',
        appearanceCount: 2,
        years: ['2023/2024', '2024/2025'],
      },
      isSample: true,
    },
  ];
}

export function getSampleRepeatedGroups(courseId: string): RepeatedQuestionGroup[] {
  const samples: Record<string, RepeatedQuestionGroup[]> = {
    sample_csc_311: [
      {
        id: 'sample_csc_311_g1',
        courseId: 'sample_csc_311',
        courseCode: 'CSC 311',
        courseTitle: 'Data Structures and Algorithms',
        classification: 'exact',
        status: 'published',
        canonicalText:
          'Using a suitable example, distinguish between a stack and a queue. Write algorithms to perform insertion and deletion on each.',
        appearanceCount: 4,
        years: ['2021/2022', '2022/2023', '2023/2024', '2024/2025'],
        semesters: ['First'],
        examTypes: ['Exam'],
        appearances: [
          {
            paperId: 'sample_a',
            paperTitle: 'CSC 311 Exam 2024/2025',
            questionNumber: 'Q2',
            pageNumber: 1,
            academicYear: '2024/2025',
            semester: 'First',
            examType: 'Exam',
          },
          {
            paperId: 'sample_b',
            paperTitle: 'CSC 311 Exam 2023/2024',
            questionNumber: 'Q3',
            pageNumber: 2,
            academicYear: '2023/2024',
            semester: 'First',
            examType: 'Exam',
          },
          {
            paperId: 'sample_c',
            paperTitle: 'CSC 311 Exam 2022/2023',
            questionNumber: 'Q2',
            pageNumber: 1,
            academicYear: '2022/2023',
            semester: 'First',
            examType: 'Exam',
          },
          {
            paperId: 'sample_d',
            paperTitle: 'CSC 311 Exam 2021/2022',
            questionNumber: 'Q1(b)',
            pageNumber: 1,
            academicYear: '2021/2022',
            semester: 'First',
            examType: 'Exam',
          },
        ],
        source: 'sample',
      },
      {
        id: 'sample_csc_311_g2',
        courseId: 'sample_csc_311',
        courseCode: 'CSC 311',
        classification: 'near',
        status: 'published',
        canonicalText:
          'Write a C function to reverse a singly linked list. State the time complexity of your solution.',
        appearanceCount: 2,
        years: ['2022/2023', '2024/2025'],
        semesters: ['First'],
        examTypes: ['Exam'],
        appearances: [
          {
            paperId: 'sample_e',
            paperTitle: 'CSC 311 Exam 2024/2025',
            questionNumber: 'Q5',
            pageNumber: 3,
            academicYear: '2024/2025',
            semester: 'First',
            examType: 'Exam',
            questionText: 'Write a C function that reverses a singly linked list. Analyse its time complexity.',
          },
          {
            paperId: 'sample_f',
            paperTitle: 'CSC 311 Exam 2022/2023',
            questionNumber: 'Q4(a)',
            pageNumber: 2,
            academicYear: '2022/2023',
            semester: 'First',
            examType: 'Exam',
            questionText: 'Implement a function to reverse a singly linked list and state the time complexity.',
          },
        ],
        source: 'sample',
      },
    ],
    sample_gst_201: [
      {
        id: 'sample_gst_201_g1',
        courseId: 'sample_gst_201',
        courseCode: 'GST 201',
        classification: 'exact',
        status: 'published',
        canonicalText:
          'Identify the figure of speech in the sentence and explain its effect on meaning.',
        appearanceCount: 3,
        years: ['2020/2021', '2022/2023', '2024/2025'],
        semesters: ['First'],
        examTypes: ['Exam'],
        appearances: [
          { paperId: 'sample_g', questionNumber: 'Q1', academicYear: '2024/2025', semester: 'First', examType: 'Exam' },
          { paperId: 'sample_h', questionNumber: 'Q2', academicYear: '2022/2023', semester: 'First', examType: 'Exam' },
          { paperId: 'sample_i', questionNumber: 'Q1', academicYear: '2020/2021', semester: 'First', examType: 'Exam' },
        ],
        source: 'sample',
      },
    ],
    sample_edu_313: [
      {
        id: 'sample_edu_313_g1',
        courseId: 'sample_edu_313',
        courseCode: 'EDU 313',
        classification: 'exact',
        status: 'published',
        canonicalText:
          'Explain four advantages of using instructional media in a large classroom. Give one limitation of each.',
        appearanceCount: 2,
        years: ['2023/2024', '2024/2025'],
        semesters: ['Second'],
        examTypes: ['Exam'],
        appearances: [
          { paperId: 'sample_j', questionNumber: 'Q3', academicYear: '2024/2025', semester: 'Second', examType: 'Exam' },
          { paperId: 'sample_k', questionNumber: 'Q4', academicYear: '2023/2024', semester: 'Second', examType: 'Exam' },
        ],
        source: 'sample',
      },
    ],
  };
  return samples[courseId] || samples.sample_csc_311;
}

export function buildSummaryFromGroups(
  course: { id?: string; code?: string; title?: string; departmentId?: string; departmentIds?: string[]; level?: string; option?: string | null; semester?: string },
  groups: RepeatedQuestionGroup[]
): RepeatedQuestionCourseSummary {
  const published = groups.filter((group) => group.status === 'published');
  const exact = published.filter((group) => group.classification === 'exact');
  const near = published.filter((group) => group.classification === 'near');
  const previewSource = [...published].sort((a, b) => b.appearanceCount - a.appearanceCount)[0];
  const deptIds = uniqueSorted([
    ...(course.departmentIds || []),
    course.departmentId,
    ...published.flatMap((group) => [...(group.departmentIds || []), group.departmentId]),
  ]);
  const primaryDeptId = course.departmentId || previewSource?.departmentId || deptIds[0] || '';
  const resolvedLevel = course.level || previewSource?.level || published.find((g) => g.level)?.level || '';
  const resolvedOption = course.option ?? previewSource?.option ?? published.find((g) => g.option)?.option ?? null;
  const resolvedSemester = course.semester || published.flatMap((g) => g.semesters || []).find(Boolean) || '';

  return {
    id: course.id || course.code || '',
    courseId: course.id || '',
    courseCode: course.code || previewSource?.courseCode || '',
    courseTitle: course.title || previewSource?.courseTitle || '',
    departmentId: primaryDeptId,
    departmentIds: deptIds,
    level: resolvedLevel,
    option: resolvedOption,
    semester: resolvedSemester,
    publishedGroupCount: published.length,
    exactCount: exact.length,
    nearCount: near.length,
    years: uniqueSorted(published.flatMap((group) => group.years || [])),
    preview: previewSource
      ? {
          canonicalText: truncateQuestionPreview(previewSource.canonicalText),
          classification: previewSource.classification,
          appearanceCount: previewSource.appearanceCount,
          years: previewSource.years || [],
        }
      : null,
  };
}
