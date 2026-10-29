import { useState, useEffect, useRef } from 'react';
import {
  Calendar,
  Plus,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Upload,
  Sparkles,
  FileText,
  Edit2,
  MapPin,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react';
import {
  useDepartments,
  useAllCourses,
  useCurriculumCatalog,
  Exam,
} from '@/hooks/useData';
import {
  doc,
  getDocs,
  collection,
  writeBatch,
  query,
  where,
  updateDoc,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { motion, AnimatePresence } from 'motion/react';
import {
  formatExamTimeRange,
  isValidTimeRange,
  getExamKey,
  getExamLevelLabels,
  getExamOptions,
} from '@/utils/timetable';
import {
  extractExamTimetableFromFile,
  reconcileTimetableImport,
  applyTimetableReconciliationToDepartmentExams,
  ReconciledTimetableItem,
  ReconciliationAction,
} from '@/utils/documentImport';
import {
  formatOptionDisplay,
  getDepartmentOptions,
  resolveDepartmentSpec,
} from '@/data/curriculum';

function normalizeCodeKey(code: string) {
  return code.trim().toUpperCase().replace(/\s+/g, ' ');
}

function getExamSharedDepartments(exam: Exam, fallbackDepartmentId: string) {
  const list = Array.isArray(exam.departmentIds)
    ? exam.departmentIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : [];
  const merged = list.includes(fallbackDepartmentId) ? list : [fallbackDepartmentId, ...list];
  return Array.from(new Set(merged));
}

function sortExams(list: Exam[]) {
  return [...list].sort((a, b) => {
    const dateCompare = (a.date || '').localeCompare(b.date || '');
    if (dateCompare !== 0) return dateCompare;
    const timeCompare = (a.time || '').localeCompare(b.time || '');
    if (timeCompare !== 0) return timeCompare;
    return (a.courseCode || '').localeCompare(b.courseCode || '');
  });
}

export function TimetableManagement() {
  const { departments } = useDepartments();
  const { courses: allCourses } = useAllCourses();
  const { courses: catalogCourses, associations: catalogAssociations } = useCurriculumCatalog();
  const [selectedDept, setSelectedDept] = useState<string>('');
  const [exams, setExams] = useState<Exam[]>([]);
  const [publishedCount, setPublishedCount] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [hasUnpublishedDraft, setHasUnpublishedDraft] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [reconciledItems, setReconciledItems] = useState<ReconciledTimetableItem[] | null>(null);
  const [reconcileFilter, setReconcileFilter] = useState<
    'all' | 'schedule_change' | 'new' | 'multi_slot' | 'unassigned' | 'exact_duplicate' | 'ambiguous'
  >('all');
  const [importSourceFileName, setImportSourceFileName] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Student-submitted timetable corrections queue
  const [correctionReports, setCorrectionReports] = useState<any[]>([]);

  // Form state for new / edited exam
  const [isExamFormExpanded, setIsExamFormExpanded] = useState<boolean>(true);
  const [scheduleLevelFilter, setScheduleLevelFilter] = useState<string>('ALL');
  const [scheduleSearch, setScheduleSearch] = useState<string>('');
  const examFormRef = useRef<HTMLFormElement>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedCatalogCourseId, setSelectedCatalogCourseId] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:00');
  const [endTime, setEndTime] = useState('');
  const [venue, setVenue] = useState('');
  const [level, setLevel] = useState('100L');
  const [selectedLevels, setSelectedLevels] = useState<string[]>(['100L']);
  const [programme, setProgramme] = useState<string | null>(null);
  const [option, setOption] = useState<string | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [semester, setSemester] = useState<string | null>(null);
  const [scope, setScope] = useState<'general' | 'option-specific' | 'unclassified'>('general');
  const [sharedDepartmentIds, setSharedDepartmentIds] = useState<string[]>([]);
  const [rememberedDepartmentsByCourse, setRememberedDepartmentsByCourse] = useState<Record<string, string[]>>({});
  const [timetablesByDepartment, setTimetablesByDepartment] = useState<Record<string, Exam[]>>({});
  const [publishedTimetablesByDepartment, setPublishedTimetablesByDepartment] = useState<Record<string, Exam[]>>({});

  useEffect(() => {
    if (departments.length > 0 && !selectedDept) {
      setSelectedDept(departments[0].id);
    }
  }, [departments, selectedDept]);

  useEffect(() => {
    if (!selectedDept) return;
    setSharedDepartmentIds(prev => (prev.length > 0 ? prev : [selectedDept]));
  }, [selectedDept]);

  const selectedDepartmentName = departments.find(dept => dept.id === selectedDept)?.name || '';
  const availableDepartmentOptions = getDepartmentOptions(selectedDept || selectedDepartmentName);

  // Merge catalog courses + permanent Firestore courses (including admin corrections)
  const departmentCatalogCourses = (() => {
    const fromCatalog = catalogCourses
      .map(course => {
        const matchingAssociations = catalogAssociations.filter(
          item =>
            item.courseId === course.id &&
            item.departmentName.toLowerCase() === selectedDepartmentName.toLowerCase()
        );
        return matchingAssociations.length ? { course, associations: matchingAssociations } : null;
      })
      .filter(Boolean) as Array<{
      course: (typeof catalogCourses)[number];
      associations: typeof catalogAssociations;
    }>;

    const seenCodes = new Set(fromCatalog.map(item => normalizeCodeKey(item.course.code)));
    const fromSavedCourses = allCourses
      .filter(
        c =>
          (c.departmentId === selectedDept || c.departmentIds?.includes(selectedDept)) &&
          c.code &&
          !seenCodes.has(normalizeCodeKey(c.code))
      )
      .map(c => ({
        course: {
          id: c.id,
          code: c.code,
          title: c.title,
          verifiedUnits: c.units ?? null,
        },
        associations: [
          {
            id: `assoc_${c.id}`,
            courseId: c.id,
            departmentName: selectedDepartmentName,
            programme: c.programme || null,
            level: Number(String(c.level || '100').replace(/\D/g, '')) || 100,
            semester: c.semester || 'First',
            option: c.option || null,
            units: c.units ?? null,
            scope: c.option ? ('option-specific' as const) : ('general' as const),
          },
        ],
      }));

    return [...fromCatalog, ...fromSavedCourses];
  })();

  const matchingCatalogItems = courseCode.trim()
    ? departmentCatalogCourses
        .filter(
          item =>
            item.course.code.toLowerCase().includes(courseCode.trim().toLowerCase()) ||
            item.course.title.toLowerCase().includes(courseCode.trim().toLowerCase())
        )
        .slice(0, 6)
    : [];

  useEffect(() => {
    const fetchAllTimetablesAndMemory = async () => {
      setLoading(true);
      try {
        const [timetablesSnap, memorySnap, submissionsSnap] = await Promise.all([
          getDocs(collection(db, 'timetables')),
          getDocs(collection(db, 'timetable_course_departments')),
          getDocs(query(collection(db, 'admin_submissions'), where('type', '==', 'timetable_correction'))),
        ]);

        const nextTimetables: Record<string, Exam[]> = {};
        const nextPublished: Record<string, Exam[]> = {};
        timetablesSnap.docs.forEach(docSnap => {
          const data = docSnap.data() as any;
          const deptId = data.departmentId || docSnap.id;
          const pubList = Array.isArray(data.exams) ? data.exams : [];
          const draftList = Array.isArray(data.draftExams) ? data.draftExams : pubList;
          nextPublished[deptId] = pubList;
          nextTimetables[deptId] = draftList;
        });
        setPublishedTimetablesByDepartment(nextPublished);
        setTimetablesByDepartment(nextTimetables);

        const nextMemory: Record<string, string[]> = {};
        memorySnap.docs.forEach(docSnap => {
          const data = docSnap.data() as any;
          if (data.courseKey && Array.isArray(data.departmentIds)) {
            nextMemory[data.courseKey] = data.departmentIds.filter((id: unknown): id is string => typeof id === 'string');
          }
        });
        setRememberedDepartmentsByCourse(nextMemory);

        const pendingReports = submissionsSnap.docs
          .map(d => ({ id: d.id, ...(d.data() as any) }))
          .filter(r => r.status === 'pending');
        setCorrectionReports(pendingReports);
      } catch (err) {
        console.error('Error loading timetables:', err);
      } finally {
        setLoading(false);
      }
    };

    void fetchAllTimetablesAndMemory();
  }, []);

  useEffect(() => {
    if (!selectedDept) return;
    const deptDraft = timetablesByDepartment[selectedDept] || [];
    const deptPublished = publishedTimetablesByDepartment[selectedDept] || [];
    setExams(deptDraft);
    setPublishedCount(deptPublished.length);
    setHasUnsavedChanges(false);
    setHasUnpublishedDraft(JSON.stringify(deptDraft) !== JSON.stringify(deptPublished));
    setEditingIndex(null);
    setEditingExamId(null);
  }, [selectedDept, timetablesByDepartment, publishedTimetablesByDepartment]);

  const resolveSuggestedDepartmentsForCode = (rawCode: string, explicitCourseId?: string) => {
    const codeKey = normalizeCodeKey(rawCode);
    if (!codeKey) return selectedDept ? [selectedDept] : [];

    const matchedCourses = allCourses.filter(course =>
      explicitCourseId ? course.id === explicitCourseId : normalizeCodeKey(course.code || '') === codeKey
    );

    const fromCourses = matchedCourses.flatMap(course =>
      course.departmentIds?.length ? course.departmentIds : course.departmentId ? [course.departmentId] : []
    );
    const fromMemory = rememberedDepartmentsByCourse[codeKey] || [];
    const combined = Array.from(new Set([...(selectedDept ? [selectedDept] : []), ...fromCourses, ...fromMemory]));
    return combined.length > 0 ? combined : selectedDept ? [selectedDept] : [];
  };

  const applyCatalogCourse = (catalogCourseId: string) => {
    const match = departmentCatalogCourses.find(item => item.course.id === catalogCourseId);
    if (!match) return;
    const association = match.associations[0];
    const firestoreCourse = allCourses.find(
      course => normalizeCodeKey(course.code || '') === normalizeCodeKey(match.course.code)
    );
    setSelectedCatalogCourseId(match.course.id);
    setSelectedCourseId(firestoreCourse?.id || '');
    setCourseCode(match.course.code);
    setTitle(firestoreCourse?.title || match.course.title);
    const assocLevels = Array.from(
      new Set(
        match.associations
          .map(a => (a.level ? `${a.level}L` : null))
          .filter((l): l is string => Boolean(l))
      )
    );
    if (assocLevels.length > 0) {
      setLevel(assocLevels[0]);
      setSelectedLevels(assocLevels);
    }
    const assocOptions = Array.from(
      new Set(
        match.associations
          .flatMap(a => (Array.isArray((a as any).options) && (a as any).options.length ? (a as any).options : a.option ? [a.option] : []))
          .filter((o): o is string => Boolean(o))
      )
    );
    setProgramme(association?.programme || null);
    setOption(assocOptions.length === 1 ? assocOptions[0] : null);
    setSelectedOptions(assocOptions);
    setSemester(association?.semester || null);
    setScope(assocOptions.length > 0 ? 'option-specific' : 'general');
    setSharedDepartmentIds(resolveSuggestedDepartmentsForCode(match.course.code, firestoreCourse?.id));
  };

  const resetForm = () => {
    setEditingIndex(null);
    setEditingExamId(null);
    setSelectedCourseId('');
    setSelectedCatalogCourseId('');
    setCourseCode('');
    setTitle('');
    setDate('');
    setTime('09:00');
    setEndTime('');
    setVenue('');
    setLevel('100L');
    setSelectedLevels(['100L']);
    setProgramme(null);
    setOption(null);
    setSelectedOptions([]);
    setSemester(null);
    setScope('general');
    setSharedDepartmentIds(selectedDept ? [selectedDept] : []);
  };

  const handleSaveExamEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseCode.trim() || !title.trim() || !date || !time) return;
    if (!isValidTimeRange(time, endTime)) {
      setMessage({ type: 'error', text: 'End time must be later than the start time.' });
      return;
    }

    const normalizedCode = normalizeCodeKey(courseCode);
    const targetDepartments = Array.from(
      new Set(sharedDepartmentIds.length > 0 ? sharedDepartmentIds : selectedDept ? [selectedDept] : [])
    );
    const matchedCourse =
      allCourses.find(course => course.id === selectedCourseId) ||
      allCourses.find(course => normalizeCodeKey(course.code || '') === normalizedCode);

    const normalizedLevels = selectedLevels.length > 0 ? selectedLevels : [level || '100L'];
    const normalizedOptions = selectedOptions.filter(o => o && o.trim());
    const trimmedOption =
      normalizedOptions.length === 1
        ? normalizedOptions[0]
        : option && option.trim()
        ? option.trim()
        : null;
    const examId =
      editingExamId ||
      `exam_${normalizedCode.replace(/\s+/g, '_')}_${date}_${time.replace(':', '')}_${Math.random()
        .toString(36)
        .slice(2, 6)}`;

    const newExam: Exam = {
      id: examId,
      ...(matchedCourse?.id || selectedCourseId ? { courseId: matchedCourse?.id || selectedCourseId } : {}),
      ...(selectedCatalogCourseId ? { catalogCourseId: selectedCatalogCourseId } : {}),
      courseCode: normalizedCode,
      title: title.trim(),
      date,
      time,
      ...(endTime ? { endTime } : {}),
      ...(venue.trim() ? { venue: venue.trim() } : {}),
      level: normalizedLevels[0],
      levels: normalizedLevels,
      departmentIds: targetDepartments,
      programme: programme || null,
      option: trimmedOption,
      options: normalizedOptions,
      semester: semester || null,
      scope: normalizedOptions.length > 0 || trimmedOption ? 'option-specific' : scope,
      updatedAt: new Date().toISOString(),
    };

    const previousExam = editingIndex !== null ? exams[editingIndex] : null;

    setTimetablesByDepartment(prev => {
      const next = { ...prev };
      const previousDepts = previousExam ? getExamSharedDepartments(previousExam, selectedDept) : [];
      const affectedDepts = Array.from(new Set([...previousDepts, ...targetDepartments, selectedDept]));

      for (const deptId of affectedDepts) {
        const currentList = [...(next[deptId] || [])];
        if (previousExam) {
          const prevKey = getExamKey(previousExam);
          const filtered = currentList.filter((item, idx) => {
            if (deptId === selectedDept && idx === editingIndex) return false;
            if (previousExam.id && item.id === previousExam.id) return false;
            return getExamKey(item) !== prevKey;
          });
          if (targetDepartments.includes(deptId)) {
            filtered.push(newExam);
          }
          next[deptId] = sortExams(filtered);
        } else if (targetDepartments.includes(deptId)) {
          // Ensure adding a second exam on the same day never overwrites a different course on that day!
          const newKey = getExamKey(newExam);
          const withoutExactDuplicate = currentList.filter(item => getExamKey(item) !== newKey);
          withoutExactDuplicate.push(newExam);
          next[deptId] = sortExams(withoutExactDuplicate);
        }
      }

      if (next[selectedDept]) {
        setExams(next[selectedDept]);
      }
      return next;
    });

    setRememberedDepartmentsByCourse(prev => ({
      ...prev,
      [normalizedCode]: targetDepartments,
    }));

    setHasUnsavedChanges(true);
    setHasUnpublishedDraft(true);
    setMessage({
      type: 'success',
      text:
        editingIndex !== null
          ? `Updated ${normalizedCode} (${date} at ${time}). Click "Publish Timetable" to make it live for students.`
          : `Added ${normalizedCode} (${date} at ${time}). Click "Publish Timetable" to make it live for students.`,
    });
    resetForm();
  };

  const handleEditExam = (index: number) => {
    const target = exams[index];
    if (!target) return;
    const targetLevels = getExamLevelLabels(target);
    const targetOptions = getExamOptions(target).options;
    setEditingIndex(index);
    setEditingExamId(target.id || getExamKey(target, index));
    setSelectedCourseId(target.courseId || '');
    setSelectedCatalogCourseId(target.catalogCourseId || '');
    setCourseCode(target.courseCode || '');
    setTitle(target.title || '');
    setDate(target.date || '');
    setTime(target.time || '09:00');
    setEndTime(target.endTime || '');
    setVenue(target.venue || '');
    setLevel(targetLevels[0] || target.level || '100L');
    setSelectedLevels(targetLevels.length > 0 ? targetLevels : [target.level || '100L']);
    setProgramme(target.programme || null);
    setOption(targetOptions.length === 1 ? targetOptions[0] : target.option || null);
    setSelectedOptions(targetOptions);
    setSemester(target.semester || null);
    setScope(
      targetOptions.length > 0 || target.option
        ? 'option-specific'
        : target.scope || 'general'
    );
    setSharedDepartmentIds(getExamSharedDepartments(target, selectedDept));
    setIsExamFormExpanded(true);
    setTimeout(() => {
      examFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  };

  const handleRemoveExam = (index: number) => {
    const target = exams[index];
    if (!target) return;
    const targetKey = getExamKey(target, index);

    setTimetablesByDepartment(prev => {
      const next = { ...prev };
      const depts = getExamSharedDepartments(target, selectedDept);
      for (const deptId of depts) {
        const list = next[deptId] || [];
        next[deptId] = list.filter((item, idx) => {
          if (deptId === selectedDept && idx === index) return false;
          if (target.id && item.id === target.id) return false;
          return getExamKey(item, idx) !== targetKey;
        });
      }
      if (next[selectedDept]) {
        setExams(next[selectedDept]);
      }
      return next;
    });

    if (editingIndex === index) {
      resetForm();
    }
    setHasUnsavedChanges(true);
    setHasUnpublishedDraft(true);
  };

  const persistTimetablesToFirestore = async (publishLive: boolean) => {
    if (!selectedDept) return;
    const batch = writeBatch(db);
    const deptsToSave = new Set<string>([selectedDept, ...Object.keys(timetablesByDepartment)]);

    for (const deptId of deptsToSave) {
      const deptExams = sortExams(deptId === selectedDept ? exams : timetablesByDepartment[deptId] || []);
      if (deptId !== selectedDept && !(deptId in timetablesByDepartment)) continue;

      if (publishLive) {
        batch.set(
          doc(db, 'timetables', deptId),
          {
            departmentId: deptId,
            exams: deptExams,
            draftExams: deptExams,
            draftUpdatedAt: new Date(),
            publishedAt: new Date(),
          },
          { merge: true }
        );
      } else {
        batch.set(
          doc(db, 'timetables', deptId),
          {
            departmentId: deptId,
            draftExams: deptExams,
            draftUpdatedAt: new Date(),
          },
          { merge: true }
        );
      }
    }

    for (const [courseKey, deptIds] of Object.entries(rememberedDepartmentsByCourse)) {
      if (!courseKey || deptIds.length === 0) continue;
      const safeDocId = courseKey.replace(/[^A-Z0-9_-]/gi, '_');
      batch.set(
        doc(db, 'timetable_course_departments', safeDocId),
        {
          courseKey,
          departmentIds: deptIds,
          updatedAt: new Date(),
        },
        { merge: true }
      );
    }

    await batch.commit();
  };

  const handleSaveDraft = async () => {
    if (!selectedDept) return;
    setSavingDraft(true);
    setMessage(null);
    try {
      await persistTimetablesToFirestore(false);
      setHasUnsavedChanges(false);
      setHasUnpublishedDraft(true);
      setMessage({
        type: 'success',
        text: 'Draft saved. Click "Publish Timetable" when you are ready for students to see these changes.',
      });
      setTimeout(() => setMessage(null), 4000);
    } catch (err) {
      console.error(err);
      setMessage({ type: 'error', text: 'Failed to save draft timetable.' });
    } finally {
      setSavingDraft(false);
    }
  };

  // Publish immediately writes both draftExams AND live exams — never blocks on hasUnsavedChanges!
  const handlePublish = async () => {
    if (!selectedDept) return;
    setPublishing(true);
    setMessage(null);
    try {
      await persistTimetablesToFirestore(true);
      setPublishedTimetablesByDepartment(prev => ({
        ...prev,
        [selectedDept]: sortExams(exams),
      }));
      setPublishedCount(exams.length);
      setHasUnsavedChanges(false);
      setHasUnpublishedDraft(false);
      setMessage({
        type: 'success',
        text: `Published ${exams.length} ${exams.length === 1 ? 'exam' : 'exams'} live to students!`,
      });
      setTimeout(() => setMessage(null), 4000);
    } catch (err) {
      console.error(err);
      setMessage({ type: 'error', text: 'Failed to publish timetable.' });
    } finally {
      setPublishing(false);
    }
  };

  const handleApplyStudentCorrection = async (report: any) => {
    const deptId = report.departmentId || selectedDept;
    const deptList = [...(timetablesByDepartment[deptId] || [])];
    const idx = deptList.findIndex(
      e => getExamKey(e) === report.examKey || normalizeCodeKey(e.courseCode) === normalizeCodeKey(report.courseCode)
    );
    if (idx >= 0) {
      deptList[idx] = {
        ...deptList[idx],
        title: report.proposedTitle || deptList[idx].title,
        date: report.proposedDate || deptList[idx].date,
        time: report.proposedTime || deptList[idx].time,
        ...(report.proposedEndTime !== undefined ? { endTime: report.proposedEndTime } : {}),
        ...(report.proposedVenue !== undefined ? { venue: report.proposedVenue } : {}),
        updatedAt: new Date().toISOString(),
      };
      const sorted = sortExams(deptList);
      setTimetablesByDepartment(prev => ({ ...prev, [deptId]: sorted }));
      if (deptId === selectedDept) {
        setExams(sorted);
      }
      setHasUnsavedChanges(true);
      setHasUnpublishedDraft(true);
    }
    try {
      await updateDoc(doc(db, 'admin_submissions', report.id), {
        status: 'resolved',
        resolvedAt: new Date(),
      });
      setCorrectionReports(prev => prev.filter(r => r.id !== report.id));
      setMessage({
        type: 'success',
        text: `Applied correction for ${report.courseCode}. Click "Publish Timetable" to publish the update.`,
      });
    } catch (err) {
      console.error('Could not update correction status:', err);
    }
  };

  const handleDismissStudentCorrection = async (reportId: string) => {
    try {
      await updateDoc(doc(db, 'admin_submissions', reportId), {
        status: 'dismissed',
        resolvedAt: new Date(),
      });
      setCorrectionReports(prev => prev.filter(r => r.id !== reportId));
    } catch (err) {
      console.error('Could not dismiss correction report:', err);
    }
  };

  const resolveActualDepartmentDoc = (rawIdOrName: string): { id: string; name: string } | undefined => {
    if (!rawIdOrName) return undefined;
    const direct = departments.find(
      d => d.id === rawIdOrName || d.name.toLowerCase() === rawIdOrName.toLowerCase()
    );
    if (direct) return { id: direct.id, name: direct.name };

    const spec = resolveDepartmentSpec(rawIdOrName);
    if (spec) {
      const bySpec = departments.find(
        d =>
          d.id === spec.id ||
          d.name.toLowerCase() === spec.name.toLowerCase() ||
          resolveDepartmentSpec(d.name)?.id === spec.id
      );
      if (bySpec) return { id: bySpec.id, name: bySpec.name };
      return { id: spec.id, name: spec.name };
    }
    return undefined;
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setMessage(null);
    setImportSourceFileName(file.name);
    try {
      const extracted = await extractExamTimetableFromFile(file, selectedDept);
      const valid = extracted.filter(item => isValidTimeRange(item.time, item.endTime));

      if (!valid.length) {
        setMessage({
          type: 'error',
          text: 'No valid exam rows were found in the document. You can still add exams manually below.',
        });
      } else {
        const report = reconcileTimetableImport({
          incomingEntries: valid,
          existingExamsByDept: timetablesByDepartment,
          defaultDepartmentId: selectedDept,
          resolveDepartmentDocId: resolveActualDepartmentDoc,
        });
        setReconciledItems(report.items);
        setReconcileFilter('all');
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Could not extract timetable rows.' });
    } finally {
      setExtracting(false);
      event.target.value = '';
    }
  };

  const handleChangeReconciledAction = (itemId: string, action: ReconciliationAction) => {
    setReconciledItems(prev =>
      prev
        ? prev.map(item => (item.id === itemId ? { ...item, selectedAction: action } : item))
        : null
    );
  };

  const handleAssignUnassignedDepartment = (itemId: string, deptId: string) => {
    const deptObj = departments.find(d => d.id === deptId);
    setReconciledItems(prev =>
      prev
        ? prev.map(item =>
            item.id === itemId
              ? {
                  ...item,
                  targetDepartmentId: deptId,
                  targetDepartmentName: deptObj?.name || deptId || 'Unassigned',
                  selectedAction: deptId ? 'create' : 'stage_unassigned',
                }
              : item
          )
        : null
    );
  };

  const applyImportedExams = async () => {
    if (!reconciledItems?.length) return;
    const importBatchId = `batch_${Date.now()}`;

    // Group items by targetDepartmentId
    const byDept = new Map<string, ReconciledTimetableItem[]>();
    const stagedUnassigned: ReconciledTimetableItem[] = [];
    const manualDeptAssignments: ReconciledTimetableItem[] = [];

    for (const item of reconciledItems) {
      if (item.selectedAction === 'stage_unassigned' || !item.targetDepartmentId) {
        stagedUnassigned.push(item);
        continue;
      }
      if (item.status === 'unassigned' && item.targetDepartmentId) {
        manualDeptAssignments.push(item);
      }
      const list = byDept.get(item.targetDepartmentId) || [];
      list.push(item);
      byDept.set(item.targetDepartmentId, list);
    }

    let totalCreated = 0;
    let totalUpdated = 0;
    let totalSkipped = 0;

    setTimetablesByDepartment(prev => {
      const next = { ...prev };
      for (const [deptId, deptItems] of byDept.entries()) {
        const currentList = next[deptId] || [];
        const applied = applyTimetableReconciliationToDepartmentExams(
          currentList,
          deptItems,
          importBatchId
        );
        next[deptId] = sortExams(applied.exams);
        totalCreated += applied.createdCount;
        totalUpdated += applied.updatedCount;
        totalSkipped += applied.skippedCount;
      }
      if (selectedDept && next[selectedDept]) {
        setExams(next[selectedDept]);
      }
      return next;
    });

    // Persist audit log of the import batch and any manual department assignments
    try {
      const auditBatch = writeBatch(db);
      auditBatch.set(doc(db, 'timetable_import_batches', importBatchId), {
        id: importBatchId,
        fileName: importSourceFileName || 'Timetable Import',
        totalRows: reconciledItems.length,
        createdCount: totalCreated,
        updatedCount: totalUpdated,
        skippedCount: totalSkipped,
        stagedUnassignedCount: stagedUnassigned.length,
        createdAt: new Date(),
      });

      for (const assigned of manualDeptAssignments) {
        const corrId = `corr_${importBatchId}_${assigned.incoming.courseCode.replace(/\s+/g, '_')}`;
        auditBatch.set(doc(db, 'admin_corrections', corrId), {
          id: corrId,
          type: 'unassigned_timetable_department_assignment',
          courseCode: assigned.incoming.courseCode,
          assignedDepartmentId: assigned.targetDepartmentId,
          assignedDepartmentName: assigned.targetDepartmentName,
          level: assigned.incoming.level,
          createdAt: new Date(),
        });
      }
      await auditBatch.commit();
    } catch (err) {
      console.warn('Could not write timetable import audit metadata:', err);
    }

    setReconciledItems(null);
    setHasUnsavedChanges(true);
    setHasUnpublishedDraft(true);
    setMessage({
      type: 'success',
      text: `Reconciliation complete (${byDept.size} ${
        byDept.size === 1 ? 'department' : 'departments'
      } updated, ${stagedUnassigned.length} unassigned staged). Click "Save & Publish Live" to publish to students.`,
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-foreground tracking-tight">Exam Timetables</h1>
          <p className="text-secondary text-sm font-medium">
            Schedule department exams, multiple same-day papers, venues, and options for Pro students
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.json,.csv,.txt,image/*"
            onChange={handleImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={extracting || !selectedDept}
            className="h-12 px-5 bg-card border border-border text-foreground rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:border-primary transition-colors disabled:opacity-50"
          >
            {extracting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-primary" />}
            {extracting ? 'Reading PDF...' : 'Import Official PDF / Schedule'}
          </button>
          <select
            value={selectedDept}
            onChange={e => setSelectedDept(e.target.value)}
            className="h-12 px-4 bg-card border border-border rounded-xl text-sm font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            {departments.map(dept => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </select>

          <button
            onClick={handleSaveDraft}
            disabled={savingDraft || publishing || !selectedDept}
            className="h-12 px-5 bg-card border border-border text-foreground rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:border-primary disabled:opacity-50"
          >
            {savingDraft ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4 text-primary" />}
            Save Draft
          </button>
          <button
            onClick={handlePublish}
            disabled={publishing || savingDraft || !selectedDept}
            className="h-12 px-6 bg-primary text-primary-foreground rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 shadow-lg shadow-primary/20 hover:scale-[1.02] transition-transform disabled:opacity-50"
          >
            {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            {hasUnsavedChanges || hasUnpublishedDraft ? 'Save & Publish Live' : 'Publish Timetable'}
          </button>
        </div>
      </div>

      {/* Live vs Draft Status Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-5 py-3.5 text-xs">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-block h-2.5 w-2.5 rounded-full ${
              hasUnsavedChanges || hasUnpublishedDraft ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
            }`}
          />
          <span className="font-bold text-foreground">
            {hasUnsavedChanges
              ? 'You have unsaved timetable edits — click "Save & Publish Live" to push immediately to students.'
              : hasUnpublishedDraft
              ? 'Draft saved but not yet published — click "Save & Publish Live" so students see your updates.'
              : `Live & synced (${publishedCount} ${publishedCount === 1 ? 'exam' : 'exams'} published for this department).`}
          </span>
        </div>
      </div>

      {/* Student Timetable Correction Reports */}
      {correctionReports.length > 0 && (
        <div className="rounded-3xl border border-amber-500/30 bg-amber-500/5 p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
              Student Schedule Correction Reports ({correctionReports.length})
            </h3>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {correctionReports.map(report => (
              <div key={report.id} className="rounded-2xl border border-border bg-card p-4 text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-black text-foreground">{report.courseCode}</span>
                    <span className="ml-2 text-secondary">
                      ({report.level || 'All'} · {report.userName || 'Student'})
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleApplyStudentCorrection(report)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-black uppercase text-white hover:bg-emerald-700"
                    >
                      <Check className="h-3 w-3" /> Apply
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDismissStudentCorrection(report.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-muted px-2 py-1 text-[10px] font-bold text-secondary hover:text-foreground"
                    >
                      <X className="h-3 w-3" /> Dismiss
                    </button>
                  </div>
                </div>
                <p className="text-secondary">
                  Proposed: <b>{report.proposedDate || report.originalDate}</b> at{' '}
                  <b>{report.proposedTime || report.originalTime}</b>
                  {report.proposedVenue ? ` · Venue: ${report.proposedVenue}` : ''}
                </p>
                {report.reason && <p className="italic text-foreground">"{report.reason}"</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {message && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`p-4 rounded-2xl flex items-center gap-3 border ${
            message.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
              : 'bg-destructive/10 border-destructive/20 text-destructive'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5" />
          ) : (
            <AlertCircle className="w-5 h-5" />
          )}
          <span className="text-xs font-bold uppercase tracking-wider">{message.text}</span>
        </motion.div>
      )}

      {/* Import Review & Reconciliation Workbench */}
      {reconciledItems && (
        <div className="bg-card border border-primary/25 rounded-[2rem] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black uppercase tracking-widest text-foreground">
                  Timetable Import &amp; Reconciliation Review ({reconciledItems.length} rows)
                </h3>
                <p className="text-xs text-secondary">
                  {importSourceFileName ? `${importSourceFileName} — ` : ''}
                  Existing department exams not in this import are safely preserved. Review schedule changes, duplicates, and unassigned entries before applying.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void applyImportedExams()}
                className="h-10 px-4 bg-primary text-primary-foreground rounded-xl text-xs font-black uppercase tracking-widest"
              >
                Apply Reconciled Changes
              </button>
              <button
                type="button"
                onClick={() => setReconciledItems(null)}
                className="h-10 px-4 bg-muted text-secondary rounded-xl text-xs font-black uppercase tracking-widest"
              >
                Cancel
              </button>
            </div>
          </div>

          {/* Summary Filter Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: `All (${reconciledItems.length})` },
                {
                  id: 'schedule_change',
                  label: `Schedule Changes (${reconciledItems.filter(i => i.status === 'schedule_change').length})`,
                },
                {
                  id: 'new',
                  label: `New (${reconciledItems.filter(i => i.status === 'new').length})`,
                },
                {
                  id: 'multi_slot',
                  label: `Multi-Slot (${reconciledItems.filter(i => i.status === 'multi_slot').length})`,
                },
                {
                  id: 'ambiguous',
                  label: `Warnings / Notes (${reconciledItems.filter(i => i.status === 'ambiguous').length})`,
                },
                {
                  id: 'unassigned',
                  label: `Unassigned Dept (${reconciledItems.filter(i => i.status === 'unassigned').length})`,
                },
                {
                  id: 'exact_duplicate',
                  label: `Exact Duplicates (${reconciledItems.filter(i => i.status === 'exact_duplicate').length})`,
                },
              ] as const
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReconcileFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  reconcileFilter === tab.id
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-muted/40 text-secondary border-border hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Reconciled Rows List */}
          <div className="max-h-[460px] overflow-y-auto space-y-2.5 pr-1">
            {reconciledItems
              .filter(item => reconcileFilter === 'all' || item.status === reconcileFilter)
              .map(item => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-border bg-muted/30 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-foreground">{item.incoming.courseCode}</span>
                      <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-bold text-[10px]">
                        {getExamLevelLabels(item.incoming).join(', ')}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-muted text-secondary font-bold text-[10px]">
                        {item.targetDepartmentName}
                      </span>
                      {getExamOptions(item.incoming).options.map(opt => (
                        <span
                          key={opt}
                          className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold text-[10px]"
                        >
                          {formatOptionDisplay(opt)}
                        </span>
                      ))}
                      <span
                        className={`px-2 py-0.5 rounded font-black uppercase text-[10px] ${
                          item.status === 'schedule_change'
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                            : item.status === 'exact_duplicate'
                            ? 'bg-slate-500/20 text-slate-600 dark:text-slate-300'
                            : item.status === 'multi_slot'
                            ? 'bg-purple-500/20 text-purple-700 dark:text-purple-300'
                            : item.status === 'unassigned'
                            ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {item.status.replace('_', ' ')}
                      </span>
                    </div>

                    <p className="font-semibold text-foreground truncate">{item.incoming.title}</p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-secondary">
                      <span>
                        Incoming: <b>{item.incoming.date}</b> ·{' '}
                        <b>{item.incoming.sessionLabel || formatExamTimeRange(item.incoming)}</b>
                      </span>
                      {item.existingMatch && (
                        <span className="text-amber-600 dark:text-amber-400 font-semibold">
                          Existing: {item.existingMatch.date} · {item.existingMatch.time} (
                          {item.diffSummary})
                        </span>
                      )}
                    </div>

                    {item.warnings.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {item.warnings.map((w, wIdx) => (
                          <span
                            key={wIdx}
                            className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300"
                          >
                            ⚠ {w}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Per-Row Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.status === 'unassigned' && (
                      <select
                        value={item.targetDepartmentId}
                        onChange={e => handleAssignUnassignedDepartment(item.id, e.target.value)}
                        className="h-9 px-2.5 rounded-xl border border-border bg-card text-xs font-bold text-foreground"
                      >
                        <option value="">-- Assign Department (Optional) --</option>
                        {departments.map(d => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    )}

                    <select
                      value={item.selectedAction}
                      onChange={e =>
                        handleChangeReconciledAction(item.id, e.target.value as ReconciliationAction)
                      }
                      className="h-9 px-2.5 rounded-xl border border-border bg-card text-xs font-bold text-foreground"
                    >
                      <option value="create">Create New Entry</option>
                      <option value="update">Update Existing Schedule</option>
                      <option value="replace">Replace Existing Entry</option>
                      <option value="keep_both">Keep Both Slots</option>
                      <option value="skip">Skip Duplicate</option>
                      <option value="stage_unassigned">Stage Unassigned</option>
                    </select>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 items-start">
        {/* Add / Edit Exam Form */}
        <div className="lg:col-span-1">
          <form
            ref={examFormRef}
            onSubmit={handleSaveExamEntry}
            className="bg-card border border-border rounded-[2rem] p-5 sm:p-7 transition-all lg:sticky lg:top-8"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-black text-foreground flex items-center gap-2">
                  {editingIndex !== null ? (
                    <>
                      <Edit2 className="w-5 h-5 text-primary shrink-0" />
                      <span className="truncate">Edit Exam</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-5 h-5 text-primary shrink-0" />
                      <span className="truncate">Add New Exam</span>
                    </>
                  )}
                </h3>
                {!isExamFormExpanded && (
                  <p className="text-[11px] font-bold text-secondary mt-0.5 truncate">
                    {editingIndex !== null ||
                    courseCode.trim() ||
                    title.trim() ||
                    date ||
                    venue.trim() ||
                    endTime ? (
                      <span className="text-amber-600 dark:text-amber-400">
                        Unsaved input preserved ({courseCode.trim() || title.trim() || date || 'Draft'})
                      </span>
                    ) : (
                      'Form collapsed to save space — tap Expand to add an exam'
                    )}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {editingIndex !== null && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="px-2.5 py-1.5 rounded-xl bg-muted/60 text-xs font-bold text-secondary hover:text-foreground transition-colors"
                  >
                    Cancel edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsExamFormExpanded(prev => !prev)}
                  aria-expanded={isExamFormExpanded}
                  aria-controls="admin-timetable-exam-form-fields"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-muted/80 hover:bg-muted text-xs font-black uppercase tracking-wider text-foreground transition-colors"
                >
                  <span>{isExamFormExpanded ? 'Collapse' : 'Expand'}</span>
                  {isExamFormExpanded ? (
                    <ChevronUp className="w-4 h-4 text-primary" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-primary" />
                  )}
                </button>
              </div>
            </div>

            <div
              id="admin-timetable-exam-form-fields"
              aria-hidden={!isExamFormExpanded}
              className={isExamFormExpanded ? 'space-y-5 pt-5 mt-4 border-t border-border/60' : 'hidden'}
            >
              <div className="space-y-2">
                <label className="text-[10px] font-black text-secondary uppercase tracking-widest px-1">
                  Pick from Curriculum or Saved Courses (Optional)
                </label>
                <select
                  value={selectedCatalogCourseId}
                  onChange={e => {
                    const id = e.target.value;
                    setSelectedCatalogCourseId(id);
                    if (!id) {
                      setSelectedCourseId('');
                      return;
                    }
                    applyCatalogCourse(id);
                  }}
                  className="w-full h-12 px-4 bg-muted/50 border border-border rounded-xl text-sm font-bold text-foreground focus:outline-none focus:border-primary"
                >
                  <option value="">-- Manual Entry or Select Course --</option>
                  {departmentCatalogCourses.map(({ course, associations }) => (
                    <option key={course.id} value={course.id}>
                      {course.code} — {course.title} (
                      {associations
                        .map(item =>
                          [
                            item.level ? `${item.level}L` : null,
                            item.option ? formatOptionDisplay(item.option) : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        )
                        .filter(Boolean)
                        .join(', ')}
                      )
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-secondary uppercase tracking-widest px-1">
                  Course Code
                </label>
                <input
                  type="text"
                  placeholder="e.g. IT 112 or IT 434"
                  value={courseCode}
                  onChange={e => {
                    const nextCode = e.target.value;
                    setCourseCode(nextCode);
                    const exact = departmentCatalogCourses.find(
                      item => normalizeCodeKey(item.course.code) === normalizeCodeKey(nextCode)
                    );
                    if (exact) {
                      applyCatalogCourse(exact.course.id);
                      return;
                    }
                    const suggested = resolveSuggestedDepartmentsForCode(nextCode);
                    if (suggested.length > 0) {
                      setSharedDepartmentIds(suggested);
                    }
                  }}
                  className="w-full h-12 px-4 bg-muted/50 border border-border rounded-xl text-sm font-bold focus:outline-none focus:border-primary"
                  required
                />
                {matchingCatalogItems.length > 0 && (
                  <div className="rounded-xl border border-border bg-background p-1.5 space-y-1">
                    {matchingCatalogItems.map(({ course, associations }) => (
                      <button
                        key={course.id}
                        type="button"
                        onClick={() => applyCatalogCourse(course.id)}
                        className="w-full rounded-lg px-2.5 py-1.5 text-left hover:bg-muted transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-foreground">{course.code}</span>
                          <span className="text-[10px] font-bold text-primary">
                            {associations[0]?.level ? `${associations[0].level}L` : ''}
                          </span>
                        </div>
                        <p className="text-[11px] text-secondary truncate">{course.title}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-secondary uppercase tracking-widest px-1">
                  Course Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. Industrial Safety or Electrical Workshop"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  className="w-full h-12 px-4 bg-muted/50 border border-border rounded-xl text-sm font-bold focus:outline-none focus:border-primary"
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-secondary uppercase tracking-widest px-1">
                  Applicable Level(s) ({selectedLevels.join(', ')})
                </label>
                <div className="flex flex-wrap gap-2">
                  {['100L', '200L', '300L', '400L'].map(lvl => {
                    const active = selectedLevels.includes(lvl);
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => {
                          setSelectedLevels(prev => {
                            const next = prev.includes(lvl)
                              ? prev.filter(item => item !== lvl)
                              : [...prev, lvl];
                            const resolved = next.length > 0 ? next : [lvl];
                            setLevel(resolved[0]);
                            return resolved;
                          });
                        }}
                        className={`px-3 py-2 rounded-xl text-xs font-black border transition-colors ${
                          active
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-muted/40 text-secondary border-border hover:text-foreground'
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-secondary uppercase tracking-widest px-1">
                  Exam Date
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={e => setDate(e.target.value)}
                  className="w-full h-12 px-4 bg-muted/50 border border-border rounded-xl text-sm font-bold focus:outline-none focus:border-primary"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-secondary uppercase tracking-widest px-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={e => setTime(e.target.value)}
                    className="w-full h-12 px-4 bg-muted/50 border border-border rounded-xl text-sm font-bold focus:outline-none focus:border-primary"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-secondary uppercase tracking-widest px-1">
                    End Time (Optional)
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={e => setEndTime(e.target.value)}
                    className="w-full h-12 px-4 bg-muted/50 border border-border rounded-xl text-sm font-bold focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-secondary uppercase tracking-widest px-1">
                  Exam Venue / Hall (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. ETF Hall, CBT Centre, or Dept Lab"
                  value={venue}
                  onChange={e => setVenue(e.target.value)}
                  className="w-full h-12 px-4 bg-muted/50 border border-border rounded-xl text-sm font-bold focus:outline-none focus:border-primary"
                />
              </div>

              {availableDepartmentOptions.length > 0 && (
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-secondary uppercase tracking-widest px-1">
                    Specialisation Option(s) ({selectedOptions.length === 0 ? 'General — All Options' : `${selectedOptions.length} selected`})
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOptions([]);
                        setOption(null);
                        setScope('general');
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                        selectedOptions.length === 0
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-muted/40 text-secondary border-border hover:text-foreground'
                      }`}
                    >
                      General (All Options)
                    </button>
                    {availableDepartmentOptions.map(opt => {
                      const active = selectedOptions.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setSelectedOptions(prev => {
                              const next = prev.includes(opt)
                                ? prev.filter(item => item !== opt)
                                : [...prev, opt];
                              setOption(next.length === 1 ? next[0] : null);
                              setScope(next.length > 0 ? 'option-specific' : 'general');
                              return next;
                            });
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                            active
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-muted/40 text-secondary border-border hover:text-foreground'
                          }`}
                        >
                          {formatOptionDisplay(opt)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-[10px] font-black text-secondary uppercase tracking-widest px-1">
                  Shared Departments ({sharedDepartmentIds.length})
                </label>
                <p className="text-[11px] text-secondary px-1">
                  Select all departments taking this exam so it appears on each department's timetable automatically.
                </p>
                <div className="max-h-36 overflow-y-auto rounded-xl border border-border bg-muted/30 p-2.5 space-y-1.5">
                  {departments.map(dept => {
                    const checked = sharedDepartmentIds.includes(dept.id);
                    return (
                      <label
                        key={dept.id}
                        className="flex items-center gap-2.5 rounded-lg px-2 py-1 text-xs font-bold text-foreground cursor-pointer hover:bg-muted/60"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setSharedDepartmentIds(prev => {
                              if (prev.includes(dept.id)) {
                                const next = prev.filter(id => id !== dept.id);
                                return next.length > 0 ? next : [selectedDept];
                              }
                              return [...prev, dept.id];
                            });
                          }}
                          className="rounded border-border text-primary focus:ring-primary"
                        />
                        <span className="truncate">{dept.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-14 bg-foreground text-background rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:opacity-90 transition-opacity mt-2"
              >
                {editingIndex !== null ? 'Update Exam in Schedule' : 'Add to Schedule'}
              </button>
            </div>
          </form>
        </div>

        {/* Timetable List (Bounded Container with Internal Scroll) */}
        <div className="lg:col-span-2 min-w-0">
          <div className="bg-card border border-border rounded-[2rem] p-4 sm:p-6 lg:p-8 flex flex-col overflow-hidden">
            {/* Fixed/Accessible Section Header & Filters */}
            <div className="space-y-3 pb-4 border-b border-border/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-foreground">
                    Current Schedule ({exams.length})
                  </h3>
                  <p className="text-[11px] font-bold text-secondary uppercase tracking-widest">
                    Sorted by Date &amp; Start Time
                  </p>
                </div>

                {!isExamFormExpanded && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsExamFormExpanded(true);
                      setTimeout(() => {
                        examFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                      }, 50);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 text-xs font-black uppercase tracking-wider transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> New Exam
                  </button>
                )}
              </div>

              {exams.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                  {/* Level Filter Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['ALL', '100L', '200L', '300L', '400L'] as const).map(lvl => {
                      const active = scheduleLevelFilter === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setScheduleLevelFilter(lvl)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black border transition-colors ${
                            active
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-muted/40 text-secondary border-border hover:text-foreground'
                          }`}
                        >
                          {lvl === 'ALL' ? 'All Levels' : lvl}
                        </button>
                      );
                    })}
                  </div>

                  {/* Quick Schedule Search */}
                  <div className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={scheduleSearch}
                      onChange={e => setScheduleSearch(e.target.value)}
                      placeholder="Filter code, title, option..."
                      className="w-full h-9 pl-8 pr-7 rounded-xl bg-muted/40 border border-border text-xs font-bold text-foreground placeholder:text-secondary/70 focus:outline-none focus:border-primary"
                    />
                    {scheduleSearch && (
                      <button
                        type="button"
                        onClick={() => setScheduleSearch('')}
                        aria-label="Clear schedule filter"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-secondary hover:text-foreground"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-4 text-secondary">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
                <span className="text-xs font-bold uppercase tracking-widest">Loading Timetable...</span>
              </div>
            ) : exams.length === 0 ? (
              <div className="py-16 mt-4 text-center border-2 border-dashed border-border rounded-3xl">
                <Calendar className="w-12 h-12 text-secondary/20 mx-auto mb-4" />
                <p className="text-secondary text-sm font-medium">
                  No exams scheduled for this department yet.
                </p>
              </div>
            ) : (
              (() => {
                const normalizedQuery = scheduleSearch.trim().toLowerCase();
                const indexedExams = exams
                  .map((exam, originalIndex) => ({ exam, originalIndex }))
                  .filter(({ exam }) => {
                    if (scheduleLevelFilter !== 'ALL') {
                      const examLevels = getExamLevelLabels(exam);
                      if (!examLevels.includes(scheduleLevelFilter) && exam.level !== scheduleLevelFilter) {
                        return false;
                      }
                    }
                    if (!normalizedQuery) return true;
                    const optionLabels = getExamOptions(exam)
                      .options.map(o => formatOptionDisplay(o))
                      .join(' ');
                    const haystack = `${exam.courseCode || ''} ${exam.title || ''} ${exam.venue || ''} ${
                      exam.date || ''
                    } ${optionLabels}`.toLowerCase();
                    return haystack.includes(normalizedQuery);
                  });

                if (indexedExams.length === 0) {
                  return (
                    <div className="py-12 mt-4 text-center border border-dashed border-border rounded-2xl">
                      <p className="text-secondary text-xs font-bold">
                        No scheduled exams match the current filter.
                      </p>
                    </div>
                  );
                }

                return (
                  <div
                    role="region"
                    aria-label="Current department exam schedule"
                    className="mt-4 max-h-[62vh] sm:max-h-[68vh] lg:max-h-[720px] overflow-y-auto overscroll-contain pr-1 sm:pr-2 space-y-3"
                  >
                    <AnimatePresence mode="popLayout">
                      {indexedExams.map(({ exam, originalIndex }) => (
                        <motion.div
                          key={exam.id || `${exam.courseCode}-${exam.date}-${exam.time}-${originalIndex}`}
                          layout
                          initial={{ opacity: 0, x: 12 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -12 }}
                          className={`flex items-start sm:items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-2xl border transition-all group ${
                            editingIndex === originalIndex
                              ? 'bg-primary/5 border-primary'
                              : 'bg-muted/30 border-border/50 hover:border-primary/30'
                          }`}
                        >
                          <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-primary/10 flex flex-col items-center justify-center text-primary shrink-0">
                              <span className="text-[10px] font-black leading-none uppercase">
                                {exam.date
                                  ? new Date(`${exam.date}T12:00:00`).toLocaleString('default', { month: 'short' })
                                  : 'TBA'}
                              </span>
                              <span className="text-base sm:text-lg font-black leading-tight">
                                {exam.date ? exam.date.split('-')[2] : '--'}
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                                <span className="text-xs font-black text-primary uppercase tracking-wider">
                                  {exam.courseCode}
                                </span>
                                <span className="text-[10px] font-bold px-2 py-0.5 bg-muted rounded text-secondary">
                                  {getExamLevelLabels(exam).join(', ') || exam.level}
                                </span>
                                {getExamOptions(exam).options.map(opt => (
                                  <span
                                    key={opt}
                                    className="text-[10px] font-bold px-2 py-0.5 bg-amber-500/10 rounded text-amber-600 dark:text-amber-400"
                                  >
                                    {formatOptionDisplay(opt)}
                                  </span>
                                ))}
                                {exam.departmentIds && exam.departmentIds.length > 1 && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 bg-primary/10 rounded text-primary">
                                    Shared ({exam.departmentIds.length} depts)
                                  </span>
                                )}
                              </div>
                              <h4 className="text-sm font-bold text-foreground mb-1 break-words line-clamp-2">
                                {exam.title}
                              </h4>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] sm:text-[11px] text-secondary font-medium">
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3 h-3 shrink-0" /> {formatExamTimeRange(exam)}
                                </span>
                                {exam.venue && (
                                  <span className="flex items-center gap-1">
                                    <MapPin className="w-3 h-3 shrink-0" /> {exam.venue}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0 self-start sm:self-center">
                            <button
                              type="button"
                              onClick={() => handleEditExam(originalIndex)}
                              className="p-2 sm:p-2.5 text-secondary hover:text-primary hover:bg-primary/10 rounded-xl transition-all"
                              title="Edit exam"
                              aria-label={`Edit ${exam.courseCode}`}
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveExam(originalIndex)}
                              className="p-2 sm:p-2.5 text-secondary hover:text-destructive hover:bg-destructive/10 rounded-xl transition-all"
                              title="Delete exam"
                              aria-label={`Delete ${exam.courseCode}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
