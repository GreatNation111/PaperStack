import { adminSchool,currentLevels } from '@/lib/currentSchool';
import { scopedId } from '@/lib/campus';
import { campusPath } from '@/lib/currentSchool';
import { lazy, Suspense, useState, useEffect, useMemo, useDeferredValue } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Search, Edit3, Trash2, X, CheckCircle, Loader2, BookOpen, ChevronDown, Check, Clock, Calendar, LayoutGrid, Upload, ChevronRight } from 'lucide-react';
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  serverTimestamp,
  setDoc,
  getDocs,
  getDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { notePaperChange } from '@/lib/adminApi';
import { db, storage } from '@/lib/firebase';
import { clearCourseDataCaches, useDepartments } from '@/hooks/useData';
import { buildCourseCodeSuggestions, courseOfferingId, courseIdFromCode, findDuplicatePaper, normalizeCourseCode, rankCourseSuggestions } from '@/utils/courseAdmin';
import { getAcademicYearOptions, getDefaultAcademicYearOption, getPaperAcademicYear, normalizeAcademicYear } from '@/utils/academicYear';
import { LiftableStatCard } from './LiftableStatCard';
import { toast } from '@/lib/toast';
import { CurriculumSeedPanel } from './CurriculumSeedPanel';
import { BatchPaperUploader } from './BatchPaperUploader';

const NativeDocumentEditor = lazy(() => import('./NativeDocumentEditor').then(m => ({ default: m.NativeDocumentEditor })));
const CoursePapersManager = lazy(() => import('./CoursePapersManager').then(m => ({ default: m.CoursePapersManager })));

interface Course {
  id: string;
  code: string;
  title: string;
  departmentId: string;
  departmentIds?: string[];
  level: string; // e.g., '100L'
  semester: string; // 'First' | 'Second'
  units?: number | null;
  unitsVerified?: boolean;
  option?: string | null;
  programme?: string | null;
  lecturer?: string;
  driveFolderUrl: string;
  papers: number;
  academicYear?: string;
  academicYearKey?: string;
  source?: string;
  lastUpdated?: any;
  createdAt?: any;
}

interface CoursePaper {
  id: string;
  year?: string;
  academicYear?: string;
  academicYearKey?: string;
  pdfUrl?: string;
  richTextContent?: string;
  pageCount?: number;
  courseId?: string;
  downloads?: number;
}

interface CourseFormData {
  code: string;
  title: string;
  departmentIds: string[];
  level: string;
  semester: string;
  units: number | '';
  option: string;
  programme: string;
  lecturer: string;
  driveFolderUrl: string;
  papers: number | '';
}


export function CoursesManagement() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [showModal, setShowModal] = useState(false);
  const [departmentPickerOpen, setDepartmentPickerOpen] = useState(false);
  
  // Productive Filters
  const [filterYear, setFilterYear] = useState<string>('all');
  const [filterSemester, setFilterSemester] = useState<string>('all');
  const [filterLevel, setFilterLevel] = useState<string>('all');
  const [filterDepartment, setFilterDepartment] = useState<string>('all');
  const [paperCounts, setPaperCounts] = useState<Record<string, number>>({});
  const [paperYearsByCourse, setPaperYearsByCourse] = useState<Record<string, string[]>>({});
  const [managingCourse, setManagingCourse] = useState<Course | null>(null);

  // View mode: 'departments' (grouped) or 'recent' (chronological)
  const [viewMode, setViewMode] = useState<'departments' | 'recent'>('departments');
  const [recentDateFilter, setRecentDateFilter] = useState<'all' | 'today' | 'yesterday' | 'week' | 'month' | 'lastMonth'>('all');
  const [recentPageSize, setRecentPageSize] = useState(40);
  const [isBatchOpen, setIsBatchOpen] = useState(false);
  const [collapsedDepartmentIds, setCollapsedDepartmentIds] = useState<Record<string, boolean>>({});

  const { departments } = useDepartments();
  const defaultAcademicYear = getDefaultAcademicYearOption();
  const academicYearOptions = getAcademicYearOptions();

  // Form State
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedSuggestionId, setSelectedSuggestionId] = useState<string | null>(null);
  const [paperFile, setPaperFile] = useState<File | null>(null);
  const [attachedPaperId, setAttachedPaperId] = useState<string | null>(null);
  const [paperYear, setPaperYear] = useState(defaultAcademicYear.label);
  const [formData, setFormData] = useState<CourseFormData>({
    code: '',
    title: '',
    departmentIds: [],
    level: '',
    semester: 'First',
    units: '',
    option: '',
    programme: '',
    lecturer: '',
    driveFolderUrl: '',
    papers: 0
  });
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [uploadMode, setUploadMode] = useState<'pdf' | 'richtext'>('pdf');
  const [richText, setRichText] = useState('');
  const [isReadingPdfCount, setIsReadingPdfCount] = useState(false);
  const [attachedPdfPageCount, setAttachedPdfPageCount] = useState<number | null>(null);

  // Fetch Courses Real-time
  useEffect(() => {
    const q = query(collection(db, campusPath('courses')), orderBy('code', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      } as Course));
      setCourses(fetched);
      setLoading(false);
    }, (err) => {
      console.error("Error fetching courses:", err);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Fetch actual paper counts and paper academic years per course in real-time
  useEffect(() => {
    const unsubscribe = onSnapshot(query(collection(db, campusPath('papers'))), (papersSnap) => {
      const counts: Record<string, number> = {};
      const yearsMap: Record<string, Set<string>> = {};
      papersSnap.docs.forEach(d => {
        const data = d.data();
        const cIds = new Set<string>();
        if (typeof data.courseId === 'string' && data.courseId) cIds.add(data.courseId);
        if (Array.isArray(data.courseIds)) {
          data.courseIds.forEach((id: unknown) => {
            if (typeof id === 'string' && id) cIds.add(id);
          });
        }
        const yearKey = data.academicYearKey || getPaperAcademicYear(data).key;
        for (const courseId of cIds) {
          counts[courseId] = (counts[courseId] || 0) + 1;
          if (yearKey) {
            if (!yearsMap[courseId]) yearsMap[courseId] = new Set();
            yearsMap[courseId].add(yearKey);
          }
        }
      });
      setPaperCounts(counts);
      const serializedYears: Record<string, string[]> = {};
      Object.entries(yearsMap).forEach(([k, v]) => {
        serializedYears[k] = [...v];
      });
      setPaperYearsByCourse(serializedYears);
    }, (err) => {
      console.error('Error fetching paper counts:', err);
    });
    return () => unsubscribe();
  }, []);

  const handleOpenAdd = () => {
    setIsEditing(false);
    setEditingId(null);
    setSelectedSuggestionId(null);
    setFormData({
      code: '',
      title: '',
      departmentIds: [],
      level: '',
      semester: 'First',
      units: '',
      option: '',
      programme: '',
      lecturer: '',
      driveFolderUrl: '',
      papers: 0
    });
    setPaperFile(null);
    setAttachedPaperId(null);
    setPaperYear(defaultAcademicYear.label);
    setFormError('');
    setDepartmentPickerOpen(false);
    setUploadMode('pdf');
    setRichText('');
    setAttachedPdfPageCount(null);
    setShowModal(true);
  };

  const handleOpenEdit = async (course: Course) => {
    setIsEditing(true);
    setEditingId(course.id);
    setSelectedSuggestionId(null);
    setFormData({
      code: course.code,
      title: course.title,
      departmentIds: course.departmentIds || (course.departmentId ? [course.departmentId] : []),
      level: course.level,
      semester: course.semester || 'First',
      units: typeof course.units === 'number' && course.units > 0 ? course.units : '',
      option: course.option || '',
      programme: course.programme || '',
      lecturer: course.lecturer || '',
      driveFolderUrl: course.driveFolderUrl || '',
      papers: course.papers || 0
    });
    setPaperFile(null);
    setAttachedPaperId(null);
    const initialYear = course.academicYear || defaultAcademicYear.label;
    setPaperYear(initialYear);
    setFormError('');
    setDepartmentPickerOpen(false);
    setUploadMode('pdf');
    setRichText('');
    setAttachedPdfPageCount(null);
    setShowModal(true);

    try {
      const papersSnap = await getDocs(query(collection(db, campusPath('papers')), where('courseId', '==', course.id)));
      const papersList = papersSnap.docs.map(docSnap => ({ id: docSnap.id, ...(docSnap.data() as any) } as CoursePaper));
      
      const courseYearKey = course.academicYearKey || normalizeAcademicYear(course.academicYear)?.key;
      const matchingYearPaper = courseYearKey
        ? papersList.find(paper => (paper.academicYearKey || normalizeAcademicYear(paper.academicYear || paper.year)?.key) === courseYearKey && (paper.richTextContent || paper.pdfUrl))
        : null;
      const existingPaper = matchingYearPaper || papersList.find(paper => paper.richTextContent || paper.pdfUrl) || papersList[0];

      if (existingPaper) {
        const existingAcademicYear = getPaperAcademicYear(existingPaper);
        setAttachedPaperId(existingPaper.id);
        setPaperYear(existingAcademicYear.label || initialYear);
        setFormData(prev => ({ ...prev, papers: existingPaper.pageCount || course.papers || 1 }));
        if (existingPaper.richTextContent) {
          setUploadMode('richtext');
          setRichText(existingPaper.richTextContent);
        } else {
          setUploadMode('pdf');
        }
      }
    } catch (err) {
      console.error('Error loading existing course paper:', err);
    }
  };

  const handleSave = async () => {
    setFormError('');

    // Validation
    if (!formData.code || !formData.title || formData.departmentIds.length === 0 || !formData.level) {
      setFormError('Please fill in all required fields.');
      return;
    }
    setIsSaving(true);
    try {
      const normalizedCode = normalizeCourseCode(formData.code);
      const primaryDepartmentId = formData.departmentIds[0] || '';
      const academicYear = getPaperAcademicYear({ academicYear: paperYear, year: paperYear });
      const hasPaperContent = !!paperFile || (uploadMode === 'richtext' && !!richText && richText !== '<p><br></p>');
      const parsedUnits = formData.units === '' ? null : Number(formData.units);
      const hasValidUnits = parsedUnits !== null && Number.isFinite(parsedUnits) && parsedUnits > 0;

      // Permanent course ID is independent of academic session
      const codeSlug = normalizedCode.toLowerCase().replace(/[^a-z0-9]/g, '');
      const levelSlug = formData.level.toLowerCase().replace(/[^a-z0-9]/g, '');
      const semSlug = (formData.semester || 'First').toLowerCase().replace(/[^a-z0-9]/g, '');
      const permanentOfferingId = scopedId(`curr_${codeSlug}_${levelSlug}_${semSlug}`,adminSchool);
      const targetOfferingId = editingId || permanentOfferingId;

      let targetPaperIdToUpdate = attachedPaperId;
      const createAsSeparatePaper = false;

      if (hasPaperContent) {
        const possibleDuplicate = await findDuplicatePaper({
          courseId: targetOfferingId,
          code: normalizedCode,
          year: academicYear.label,
          academicYearKey: academicYear.key,
          type: 'Exam',
          semester: formData.semester,
          excludePaperId: attachedPaperId,
          departmentIds: formData.departmentIds,
        });
        if (possibleDuplicate) {
          const conflictLabel = `${possibleDuplicate.data.title || possibleDuplicate.data.code || normalizedCode} · ${getPaperAcademicYear(possibleDuplicate.data).label} · ${possibleDuplicate.data.semester || 'semester not specified'} · ${possibleDuplicate.data.departmentId || 'department not recorded'}`;
          const shouldOverride = window.confirm(
            `A matching paper already exists for this course and academic year (${conflictLabel}).\n\n` +
            `Click OK to override/replace the existing paper with your new content.\n` +
            `Click Cancel to abort and leave the existing record unchanged.`
          );
          if (!shouldOverride) {
            setIsSaving(false);
            return;
          }
          targetPaperIdToUpdate = possibleDuplicate.id;
        }
      }

      // Permanent course payload does NOT attach academicYear/academicYearKey unless a paper is uploaded with it
      // (Academic session belongs to the paper record)
      const payload: Record<string, any> = {
        code: normalizedCode,
        normalizedCode: normalizedCode.replace(/\s+/g, ''),
        title: formData.title.trim(),
        normalizedTitle: formData.title.trim().toLocaleLowerCase(),
        departmentId: primaryDepartmentId,
        departmentIds: formData.departmentIds,
        level: formData.level,
        semester: formData.semester,
        units: hasValidUnits ? parsedUnits : null,
        unitsVerified: hasValidUnits,
        option: formData.option.trim() || null,
        programme: formData.programme.trim() || null,
        lecturer: formData.lecturer.trim(),
        driveFolderUrl: formData.driveFolderUrl.trim(),
        source: 'admin_correction',
        lastUpdated: serverTimestamp()
      };

      let customId = editingId;
      let isOverride = false;

      if (isEditing && editingId) {
        await updateDoc(doc(db, campusPath('courses'), editingId), {
          ...payload,
          id: editingId,
          papers: Number(formData.papers) || 0
        });
        const papersSnap = await getDocs(query(collection(db, campusPath('papers')), where('courseId', '==', editingId)));
        if (!papersSnap.empty) {
          const batch = writeBatch(db);
          papersSnap.docs.forEach(paperDoc => {
            const data = paperDoc.data() as any;
            const titleWasGenerated = !data.title || data.title === `${data.code || data.courseCode || ''} Past Question`;
            batch.update(paperDoc.ref, {
              code: normalizedCode,
              departmentId: primaryDepartmentId,
              departmentIds: formData.departmentIds,
              semester: formData.semester,
              ...(hasPaperContent ? {
                year: academicYear.label,
                academicYear: academicYear.label,
                academicYearKey: academicYear.key,
                pageCount: Number(formData.papers) || data.pageCount || null,
              } : {}),
              ...(titleWasGenerated ? { title: `${normalizedCode} Past Question` } : {}),
              lastUpdated: serverTimestamp()
            });
          });
          await batch.commit();
        }
      } else {
        customId = permanentOfferingId;

        const existingOffering = courses.find(course =>
          normalizeCourseCode(course.code) === normalizedCode
          && course.level === formData.level
          && (course.semester || 'First') === formData.semester
        );

        if (existingOffering) {
          const confirmOverride = window.confirm(
            `A permanent course record for ${normalizedCode} (${formData.level}, ${formData.semester} Semester) already exists.\n\n` +
            `Click OK to update/enrich this existing course record.\n` +
            `Click Cancel to abort and leave the existing record unchanged.`
          );
          if (!confirmOverride) {
            setIsSaving(false);
            return;
          }
          customId = existingOffering.id;
          isOverride = true;
        }

        const offeringRef = doc(db, campusPath('courses'), customId);
        if (!isOverride) {
          const existingOfferingDoc = await getDoc(offeringRef);
          if (existingOfferingDoc.exists()) {
            const confirmOverrideDoc = window.confirm(
              `A course with identity ${customId} already exists.\n\n` +
              `Click OK to update this existing course.\n` +
              `Click Cancel to abort and leave the existing record unchanged.`
            );
            if (!confirmOverrideDoc) {
              setIsSaving(false);
              return;
            }
            isOverride = true;
          }
        }

        if (isOverride) {
          await updateDoc(offeringRef, {
            ...payload,
            id: customId,
            papers: hasPaperContent ? (Number(formData.papers) || 1) : (Number(formData.papers) || 0),
            lastUpdated: serverTimestamp()
          });
        } else {
          await setDoc(offeringRef, {
            ...payload,
            id: customId,
            papers: hasPaperContent ? (Number(formData.papers) || 1) : 0,
            createdAt: serverTimestamp()
          });
        }
      }

      const paperPayload = {
        courseId: customId,
        departmentId: primaryDepartmentId,
        departmentIds: formData.departmentIds,
        code: normalizedCode,
        title: `${normalizedCode} Past Question`,
        year: academicYear.label,
        academicYear: academicYear.label,
        academicYearKey: academicYear.key,
        semester: formData.semester,
        type: 'Exam',
      };

      // If a paper was attached (PDF), upload and link it
      if (paperFile && customId) {
        const storageRef = ref(storage, `papers/${customId}/${Date.now()}_${paperFile.name}`);
        const snapshot = await uploadBytes(storageRef, paperFile);
        const downloadUrl = await getDownloadURL(snapshot.ref);

        // Generate and upload thumbnail for the PDF
        let thumbnailUrl = '';
        try {
          const { generatePdfThumbnail } = await import('@/utils/pdfThumbnail');
          const thumbBlob = await generatePdfThumbnail(paperFile);
          const thumbRef = ref(storage, `papers/${customId}/thumbnails/${Date.now()}_thumb.png`);
          const thumbSnap = await uploadBytes(thumbRef, thumbBlob);
          thumbnailUrl = await getDownloadURL(thumbSnap.ref);
        } catch (thumbErr) {
          console.warn('Thumbnail generation failed for course PDF (non-critical):', thumbErr);
        }

        let targetPaperId = targetPaperIdToUpdate && !createAsSeparatePaper ? targetPaperIdToUpdate : null;
        if (!targetPaperId && (isEditing || isOverride)) {
          const papersSnap = await getDocs(query(collection(db, campusPath('papers')), where('courseId', '==', customId)));
          if (!papersSnap.empty) {
            targetPaperId = papersSnap.docs[0].id;
          }
        }

        const nextPaperPayload = {
          ...paperPayload,
          pdfUrl: downloadUrl,
          ...(thumbnailUrl ? { thumbnailUrl } : {}),
          pageCount: attachedPdfPageCount || Number(formData.papers) || 1,
          richTextContent: '',
          ...(!targetPaperId ? { createdAt: serverTimestamp(), downloads: 0 } : {}),
          lastUpdated: serverTimestamp(),
        };
        let savedPaperId = targetPaperId || '';
        if (targetPaperId) {
          await updateDoc(doc(db, campusPath('papers'), targetPaperId), nextPaperPayload);
        } else {
          savedPaperId = (await addDoc(collection(db, campusPath('papers')), nextPaperPayload)).id;
        }
        notePaperChange(savedPaperId, { courseId: customId }, { title: paperPayload.title, courseId: customId });
      }

      // If native doc was written, save it as a paper
      if (uploadMode === 'richtext' && richText && richText !== '<p><br></p>' && customId) {
        let targetPaperId = targetPaperIdToUpdate && !createAsSeparatePaper ? targetPaperIdToUpdate : null;
        if (!targetPaperId && (isEditing || isOverride)) {
          const papersSnap = await getDocs(query(collection(db, campusPath('papers')), where('courseId', '==', customId)));
          if (!papersSnap.empty) {
            targetPaperId = papersSnap.docs[0].id;
          }
        }
        const nextPaperPayload = {
          ...paperPayload,
          richTextContent: richText,
          pdfUrl: '',
          ...(!targetPaperId ? { createdAt: serverTimestamp(), downloads: 0 } : {}),
          lastUpdated: serverTimestamp(),
        };
        let savedPaperId = targetPaperId || '';
        if (targetPaperId) {
          await updateDoc(doc(db, campusPath('papers'), targetPaperId), nextPaperPayload);
        } else {
          savedPaperId = (await addDoc(collection(db, campusPath('papers')), nextPaperPayload)).id;
        }
        notePaperChange(savedPaperId, { courseId: customId }, { title: paperPayload.title, courseId: customId });
      }

      clearCourseDataCaches();
      setShowModal(false);
    } catch (err) {
      console.error("Error saving course:", err);
      setFormError('Failed to save course. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePaperFileChange = async (file: File | null) => {
    setPaperFile(null);
    setAttachedPdfPageCount(null);
    if (!file) return;

    setPaperFile(file);

    const { getPdfPageCount, validatePdfFile } = await import('@/utils/pdfThumbnail');
    const validationError = validatePdfFile(file);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setIsReadingPdfCount(true);
    try {
      const pageCount = await getPdfPageCount(file);
      setAttachedPdfPageCount(pageCount);
      setFormData(prev => ({ ...prev, papers: pageCount }));
      setFormError('');
    } catch (err) {
      console.error('Could not read PDF page count:', err);
      setAttachedPdfPageCount(null);
      setFormError('PDF selected, but the page count could not be read automatically. You can still edit the page count manually.');
    } finally {
      setIsReadingPdfCount(false);
    }
  };

  const handleScannedImagesChange = async (files: FileList | File[] | null) => {
    const selectedFiles = Array.from(files || []);
    setPaperFile(null);
    setAttachedPdfPageCount(null);
    if (selectedFiles.length === 0) return;

    if (!selectedFiles.every(selectedFile => selectedFile.type.startsWith('image/'))) {
      setFormError('Scan mode only accepts image pages.');
      return;
    }

    setIsReadingPdfCount(true);
    try {
      const { createPdfFromImageFiles } = await import('@/utils/imageToPdf');
      const scannedPdf = await createPdfFromImageFiles(selectedFiles, `${courseIdFromCode(formData.code || 'scanned-paper')}.pdf`);
      setPaperFile(scannedPdf);
      setAttachedPdfPageCount(selectedFiles.length);
      setFormData(prev => ({ ...prev, papers: selectedFiles.length }));
      setFormError('');
    } catch (err) {
      console.error('Could not create PDF from scanned images:', err);
      setAttachedPdfPageCount(null);
      setFormError('Could not convert the scanned images to PDF.');
    } finally {
      setIsReadingPdfCount(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this course and all its papers? This action will permanently remove it from the database and storage.')) {
      try {
        // Cascade delete all papers associated with this course from database & storage
        const papersSnap = await getDocs(query(collection(db, campusPath('papers')), where('courseId', '==', id)));
        for (const paperDoc of papersSnap.docs) {
          const data = paperDoc.data() as any;
          if (data.pdfUrl && data.pdfUrl.includes('firebasestorage')) {
            try {
              await deleteObject(ref(storage, data.pdfUrl));
            } catch (storageErr) {
              console.warn('Could not delete PDF from storage:', storageErr);
            }
          }
          if (data.thumbnailUrl && data.thumbnailUrl.includes('firebasestorage')) {
            try {
              await deleteObject(ref(storage, data.thumbnailUrl));
            } catch (storageErr) {
              console.warn('Could not delete thumbnail from storage:', storageErr);
            }
          }
          await deleteDoc(paperDoc.ref);
        }

        // Delete the course document from database
        await deleteDoc(doc(db, campusPath('courses'), id));
        notePaperChange(id, { courseId: id }, { deleted: true });
        clearCourseDataCaches();
      } catch (err) {
        console.error("Error deleting course:", err);
        toast.error('Could not delete that course.');
      }
    }
  };

  const getDepartmentName = (id: string) => departments.find(d => d.id === id)?.name || id;
  const getCourseDepartmentIds = (course: Pick<Course, 'departmentId' | 'departmentIds'>) =>
    course.departmentIds?.length ? course.departmentIds : (course.departmentId ? [course.departmentId] : []);
  const selectedDepartmentNames = formData.departmentIds.map(id => getDepartmentName(id));

  const filteredCourses = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    return courses.filter(c => {
      const deptNames = getCourseDepartmentIds(c).map(id => getDepartmentName(id)).join(' ');
      const matchesSearch = !q ||
        c.code.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        deptNames.toLowerCase().includes(q);
      
      if (!matchesSearch) return false;

      // Department filter
      if (filterDepartment !== 'all') {
        const courseDepts = getCourseDepartmentIds(c);
        if (!courseDepts.includes(filterDepartment)) return false;
      }

      // Paper Academic Year filter (filters by actual uploaded papers for that session)
      if (filterYear !== 'all') {
        const coursePaperYears = paperYearsByCourse[c.id] || [];
        const legacyCourseYear = c.papers > 0 ? (c.academicYearKey || normalizeAcademicYear(c.academicYear)?.key) : undefined;
        if (!coursePaperYears.includes(filterYear) && legacyCourseYear !== filterYear) {
          return false;
        }
      }

      // Semester
      if (filterSemester !== 'all' && c.semester?.toLowerCase() !== filterSemester.toLowerCase()) return false;

      // Level
      if (filterLevel !== 'all' && c.level !== filterLevel) return false;

      return true;
    }).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true, sensitivity: 'base' }));
  }, [
    courses,
    deferredSearchQuery,
    departments,
    filterDepartment,
    filterYear,
    paperYearsByCourse,
    filterSemester,
    filterLevel,
  ]);

  const toggleDepartment = (deptId: string) => {
    setFormData(prev => {
      if (prev.departmentIds.includes(deptId)) {
        return { ...prev, departmentIds: prev.departmentIds.filter(id => id !== deptId) };
      }
      return { ...prev, departmentIds: [...prev.departmentIds, deptId] };
    });
  };

  const handleCodeChange = (value: string) => {
    const upperValue = value.toUpperCase();
    const suggestions = buildCourseCodeSuggestions(upperValue, departments);
    setFormData(prev => ({
      ...prev,
      code: upperValue,
      level: currentLevels().includes(suggestions.level || "") ? suggestions.level! : prev.level,
      departmentIds: suggestions.departmentId && !prev.departmentIds.includes(suggestions.departmentId) 
        ? [...prev.departmentIds, suggestions.departmentId] 
        : prev.departmentIds,
    }));
  };

  const courseSuggestions = [...new Map([
    ...rankCourseSuggestions(courses, formData.code),
    ...rankCourseSuggestions(courses, formData.title),
  ].map(course => [course.id, course])).values()].slice(0, 8);

  const applyCourseSuggestion = (course: Course) => {
    setFormData(prev => ({
      ...prev,
      code: course.code,
      title: course.title,
      departmentIds: course.departmentIds || (course.departmentId ? [course.departmentId] : []),
      level: course.level,
      semester: course.semester || 'First',
      units: typeof course.units === 'number' && course.units > 0 ? course.units : prev.units,
      option: course.option || prev.option,
      programme: course.programme || prev.programme,
      lecturer: course.lecturer || '',
      driveFolderUrl: course.driveFolderUrl || '',
    }));
    setSelectedSuggestionId(course.id);
  };

  const groupedCourses = departments.map(dept => {
    const deptCourses = filteredCourses
      .filter(course => getCourseDepartmentIds(course).includes(dept.id))
      .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true, sensitivity: 'base' }));
    return {
      department: dept,
      courses: deptCourses,
      paperCount: deptCourses.reduce((total, course) => total + (paperCounts[course.id] || 0), 0),
    };
  });
  const unknownDepartmentCourses = filteredCourses.filter(course => {
    const ids = getCourseDepartmentIds(course);
    return !ids.some(id => departments.some(dept => dept.id === id));
  });

  // Recently Added helpers
  const toJsDate = (val: any): Date | null => {
    if (!val) return null;
    if (typeof val.toDate === 'function') return val.toDate();
    if (val instanceof Date) return val;
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  };

  const now = new Date();
  const LAGOS_TIME_ZONE = 'Africa/Lagos';
  const lagosDateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: LAGOS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const lagosDatePart = (type: string) => Number(lagosDateParts.find(part => part.type === type)?.value);
  const lagosYear = lagosDatePart('year');
  const lagosMonth = lagosDatePart('month');
  const lagosDay = lagosDatePart('day');
  const lagosCalendarDay = Date.UTC(lagosYear, lagosMonth - 1, lagosDay);
  const lagosWeekday = new Date(lagosCalendarDay).getUTCDay();
  const lagosDayStart = (dayOffset: number) => new Date(
    Date.UTC(lagosYear, lagosMonth - 1, lagosDay + dayOffset)
  ).toISOString().slice(0, 10);
  const lagosMonthStart = (monthOffset: number) => new Date(
    Date.UTC(lagosYear, lagosMonth - 1 + monthOffset, 1)
  ).toISOString().slice(0, 10);
  const lagosDateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: LAGOS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const dateKey = (date: Date | null) => {
    if (!date) return '';
    const parts = lagosDateFormatter.formatToParts(date);
    const part = (type: string) => parts.find(value => value.type === type)?.value || '';
    return `${part('year')}-${part('month')}-${part('day')}`;
  };
  const todayKey = lagosDayStart(0);
  const yesterdayKey = lagosDayStart(-1);
  const tomorrowKey = lagosDayStart(1);
  const weekStartKey = lagosDayStart(-lagosWeekday);
  const monthStartKey = lagosMonthStart(0);
  const lastMonthStartKey = lagosMonthStart(-1);

  const coursesWithDates = filteredCourses.map(c => ({
    ...c,
    _date: toJsDate(c.createdAt),
  }));

  const recentSorted = [...coursesWithDates]
    .sort((a, b) => {
      const da = a._date?.getTime() || 0;
      const db = b._date?.getTime() || 0;
      return db - da;
    });

  const isDateInRange = (date: Date | null, start: string, endExclusive: string) => {
    const key = dateKey(date);
    return !!key && key >= start && key < endExclusive;
  };
  const todayCount = recentSorted.filter(c => isDateInRange(c._date, todayKey, tomorrowKey)).length;
  const yesterdayCount = recentSorted.filter(c => isDateInRange(c._date, yesterdayKey, todayKey)).length;
  const weekCount = recentSorted.filter(c => isDateInRange(c._date, weekStartKey, tomorrowKey)).length;
  const monthCount = recentSorted.filter(c => isDateInRange(c._date, monthStartKey, tomorrowKey)).length;
  const lastMonthCount = recentSorted.filter(c => isDateInRange(c._date, lastMonthStartKey, monthStartKey)).length;

  const recentFiltered = recentDateFilter === 'all' ? recentSorted
    : recentDateFilter === 'today' ? recentSorted.filter(c => isDateInRange(c._date, todayKey, tomorrowKey))
    : recentDateFilter === 'yesterday' ? recentSorted.filter(c => isDateInRange(c._date, yesterdayKey, todayKey))
    : recentDateFilter === 'week' ? recentSorted.filter(c => isDateInRange(c._date, weekStartKey, tomorrowKey))
    : recentDateFilter === 'month' ? recentSorted.filter(c => isDateInRange(c._date, monthStartKey, tomorrowKey))
    : recentSorted.filter(c => isDateInRange(c._date, lastMonthStartKey, monthStartKey));

  const formatRelativeDate = (date: Date | null): string => {
    if (!date) return '—';
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  if (loading) return <div className="p-8 text-[#AAA]">Loading courses...</div>;

  return (
    <div className="min-h-screen p-4 lg:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-semibold text-[#E5E5E5] mb-2">Courses Management</h1>
          <p className="text-sm text-[#AAA]">{courses.length} courses in database</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsBatchOpen(true)}
            className="h-11 px-4 bg-[#1A1A1F] border border-[#2A2A2F] text-[#E5E5E5] rounded-xl font-medium hover:border-[#4F46E5] hover:text-white transition-colors flex items-center gap-2"
          >
            <Upload className="w-5 h-5 text-[#4F46E5]" strokeWidth={2} />
            <span className="hidden sm:inline">Batch Upload Past Questions</span>
            <span className="sm:hidden">Batch Upload</span>
          </button>
          <button
            onClick={handleOpenAdd}
            className="h-11 px-4 bg-[#4F46E5] text-white rounded-xl font-medium hover:bg-[#4338CA] transition-colors flex items-center gap-2"
          >
            <Plus className="w-5 h-5" strokeWidth={2} />
            <span className="hidden sm:inline">Add Course</span>
          </button>
        </div>
      </div>

      {adminSchool==='unn' && <CurriculumSeedPanel />}

      {/* Search Bar & Filters */}
      <div className="mb-6 space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#666]" strokeWidth={1.5} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by course code, title..."
            className="w-full h-12 pl-10 pr-4 bg-[#1A1A1F] border border-[#2A2A2F] rounded-xl text-[#E5E5E5] placeholder:text-[#666] focus:outline-none focus:border-[#4F46E5] transition-colors"
          />
        </div>

        <div className="flex flex-wrap gap-3">
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="h-10 px-3 bg-[#1A1A1F] border border-[#2A2A2F] rounded-lg text-sm text-[#E5E5E5] appearance-none outline-none focus:border-[#4F46E5]"
          >
            <option value="all">All Paper Sessions</option>
            {academicYearOptions.map(option => (
              <option key={option.key} value={option.key}>Papers: {option.label}</option>
            ))}
          </select>

          <select
            value={filterSemester}
            onChange={(e) => setFilterSemester(e.target.value)}
            className="h-10 px-3 bg-[#1A1A1F] border border-[#2A2A2F] rounded-lg text-sm text-[#E5E5E5] appearance-none outline-none focus:border-[#4F46E5]"
          >
            <option value="all">All Semesters</option>
            <option value="first">1st Semester</option>
            <option value="second">2nd Semester</option>
          </select>

          <select
            value={filterLevel}
            onChange={(e) => setFilterLevel(e.target.value)}
            className="h-10 px-3 bg-[#1A1A1F] border border-[#2A2A2F] rounded-lg text-sm text-[#E5E5E5] appearance-none outline-none focus:border-[#4F46E5]"
          >
            <option value="all">All Levels</option>
            {currentLevels().map(l=><option key={l} value={l}>{l}</option>)}
            <option value="500L">500 Level</option>
          </select>

          <select
            value={filterDepartment}
            onChange={(e) => setFilterDepartment(e.target.value)}
            className="h-10 px-3 bg-[#1A1A1F] border border-[#2A2A2F] rounded-lg text-sm text-[#E5E5E5] appearance-none outline-none focus:border-[#4F46E5]"
          >
            <option value="all">All Departments</option>
            {departments.map(dept => (
              <option key={dept.id} value={dept.id}>{dept.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* View Mode Tabs */}
      <div className="flex items-center gap-1 mb-6 p-1 bg-[#0F1115] border border-[#2A2A2F] rounded-xl w-fit">
        <button
          onClick={() => setViewMode('departments')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            viewMode === 'departments' ? 'bg-[#2A2A2F] text-white' : 'text-[#888] hover:text-[#DDD]'
          }`}
        >
          <LayoutGrid className="w-4 h-4" /> By Department
        </button>
        <button
          onClick={() => setViewMode('recent')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            viewMode === 'recent' ? 'bg-[#2A2A2F] text-white' : 'text-[#888] hover:text-[#DDD]'
          }`}
        >
          <Clock className="w-4 h-4" /> Recently Added
        </button>
      </div>

      {viewMode === 'recent' ? (
        <>
          {/* Date Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
            {[
              { label: 'Today', count: todayCount, key: 'today' as const, color: '#22C55E' },
              { label: 'Yesterday', count: yesterdayCount, key: 'yesterday' as const, color: '#06B6D4' },
              { label: 'This Week', count: weekCount, key: 'week' as const, color: '#3B82F6' },
              { label: 'This Month', count: monthCount, key: 'month' as const, color: '#A855F7' },
              { label: 'Last Month', count: lastMonthCount, key: 'lastMonth' as const, color: '#EC4899' },
              { label: 'Total in Database', count: courses.length, key: 'all' as const, color: '#F59E0B' },
            ].map(card => {
              const isActive = recentDateFilter === card.key;
              return (
                <LiftableStatCard
                  key={card.label}
                  onClick={() => setRecentDateFilter(recentDateFilter === card.key && card.key !== 'all' ? 'all' : card.key)}
                  className={`p-4 rounded-xl border transition-all text-left ${
                    isActive
                      ? 'border-[#4F46E5] bg-[#4F46E5]/5'
                      : 'border-[#2A2A2F] bg-[#1A1A1F] hover:border-[#4F46E5]/30'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Calendar className="w-4 h-4" style={{ color: card.color }} />
                    <span className="text-[10px] font-bold text-[#AAA] uppercase tracking-wider">{card.label}</span>
                  </div>
                  <span className="text-2xl font-bold text-[#E5E5E5]">{card.count}</span>
                  <span className="text-xs text-[#AAA] ml-1">course{card.count === 1 ? '' : 's'}</span>
                </LiftableStatCard>
              );
            })}
          </div>

          {/* Chronological Course List */}
          <div className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#2A2A2F] flex justify-between items-center">
              <p className="text-xs font-bold text-[#AAA] uppercase tracking-wider">
                {recentFiltered.length} course{recentFiltered.length === 1 ? '' : 's'} · sorted by date added
              </p>
            </div>
            
            {recentFiltered.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-[#777]">
                No courses match this date filter.
              </div>
            ) : (
              <>
                {/* Desktop Table View */}
                <div className="hidden lg:block overflow-x-auto">
                  <div className="grid grid-cols-[1.5fr_1fr_90px_90px_90px_80px_80px_80px] gap-4 px-4 py-3 border-b border-[#2A2A2F] text-[10px] font-bold uppercase tracking-wider text-[#AAA]">
                    <span>Course</span>
                    <span>Department(s)</span>
                    <span>Level</span>
                    <span>Semester</span>
                    <span>Units</span>
                    <span>Papers</span>
                    <span>Added</span>
                    <span className="text-right">Actions</span>
                  </div>
                  <div className="divide-y divide-[#2A2A2F]">
                    {recentFiltered.slice(0, recentPageSize).map((course, index) => {
                      const deptIds = getCourseDepartmentIds(course);
                      const count = paperCounts[course.id] || 0;
                      return (
                        <motion.div
                          key={course.id}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ delay: Math.min(index * 0.02, 0.4) }}
                          className="grid grid-cols-[1.5fr_1fr_90px_90px_90px_80px_80px_80px] gap-4 px-4 py-3 items-center hover:bg-[#222227] transition-colors"
                        >
                          <div className="min-w-0">
                            <span className="text-sm font-semibold text-[#4F46E5] block truncate">{course.code}</span>
                            <span className="text-sm text-[#E5E5E5] block truncate">{course.title}</span>
                          </div>
                          
                          <div className="min-w-0">
                            {deptIds.length === 0 ? (
                              <span className="text-xs text-[#777]">—</span>
                            ) : (
                              <div className="space-y-0.5">
                                {deptIds.map(id => (
                                  <p key={id} className="text-xs text-[#AAA] truncate">{getDepartmentName(id)}</p>
                                ))}
                              </div>
                            )}
                          </div>
                          
                          <span className="text-xs text-[#E5E5E5]">{course.level}</span>
                          <span className="text-xs text-[#AAA]">{course.semester}</span>
                          <span className="text-xs text-[#E5E5E5]">
                            {typeof course.units === 'number' && course.units > 0 ? `${course.units}u` : 'Unverified'}
                          </span>
                          
                          <span className="text-xs text-[#AAA]">{count}</span>
                          
                          <span className="text-xs text-[#4F46E5]" title={course._date?.toLocaleString()}>
                            {formatRelativeDate(course._date)}
                          </span>
                          
                          <div className="flex items-center justify-end gap-2">
                            <button onClick={() => setManagingCourse(course)} className="w-8 h-8 flex items-center justify-center text-[#AAA] hover:text-[#4F46E5] hover:bg-[#333] rounded-lg transition-colors" title="Manage papers">
                              <BookOpen className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleOpenEdit(course)} className="w-8 h-8 flex items-center justify-center text-[#E5E5E5] hover:bg-[#333] rounded-lg transition-colors" title="Edit course">
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleDelete(course.id)} className="w-8 h-8 flex items-center justify-center text-[#EF4444] hover:bg-[#EF4444]/10 rounded-lg transition-colors" title="Delete course">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>

                {/* Mobile Card View */}
                <div className="lg:hidden divide-y divide-[#2A2A2F]">
                  {recentFiltered.slice(0, recentPageSize).map((course, index) => {
                    const deptIds = getCourseDepartmentIds(course);
                    const count = paperCounts[course.id] || 0;
                    return (
                      <motion.div
                        key={course.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: Math.min(index * 0.02, 0.4) }}
                        className="p-4 hover:bg-[#222227] transition-colors"
                      >
                        <div className="flex justify-between items-start mb-2">
                          <div className="min-w-0 pr-2">
                            <span className="text-sm font-semibold text-[#4F46E5] block">{course.code}</span>
                            <span className="text-sm text-[#E5E5E5] block truncate">{course.title}</span>
                          </div>
                          <span className="text-xs px-2 py-0.5 bg-[#2A2A2F] rounded text-[#AAA] whitespace-nowrap">{course.level}</span>
                        </div>
                        
                        <div className="flex flex-wrap gap-2 mb-3">
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2A2A2F] text-[#AAA]">{course.semester} Sem</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2A2A2F] text-[#AAA]">
                            {typeof course.units === 'number' && course.units > 0 ? `${course.units} Units` : 'Units unverified'}
                          </span>
                          {deptIds.map(id => (
                            <span key={id} className="text-[10px] px-1.5 py-0.5 rounded bg-[#2A2A2F] text-[#777]">{getDepartmentName(id)}</span>
                          ))}
                        </div>
                        
                        <div className="flex justify-between items-center text-xs text-[#AAA] mb-3">
                          <div>
                            {count} paper{count === 1 ? '' : 's'}
                          </div>
                          <span className="text-[#4F46E5]">{formatRelativeDate(course._date)}</span>
                        </div>

                        <div className="flex items-center gap-2 pt-3 border-t border-[#2A2A2F]">
                          <button onClick={() => setManagingCourse(course)} className="flex-1 h-9 border border-[#333] text-[#AAA] rounded-lg hover:border-[#4F46E5] hover:text-[#4F46E5] transition-colors flex items-center justify-center gap-2 text-sm">
                            <BookOpen className="w-4 h-4" /> Papers
                          </button>
                          <button onClick={() => handleOpenEdit(course)} className="flex-1 h-9 border border-[#333] text-[#AAA] rounded-lg hover:border-[#4F46E5] hover:text-[#4F46E5] transition-colors flex items-center justify-center gap-2 text-sm">
                            <Edit3 className="w-4 h-4" /> Edit
                          </button>
                          <button onClick={() => handleDelete(course.id)} className="w-9 h-9 border border-[#333] text-[#AAA] rounded-lg hover:border-[#EF4444] hover:text-[#EF4444] transition-colors flex items-center justify-center" title="Delete course">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          
          {recentFiltered.length > recentPageSize && (
            <div className="flex justify-center mt-6">
              <button
                onClick={() => setRecentPageSize(prev => prev + 40)}
                className="h-11 px-6 bg-[#1A1A1F] border border-[#2A2A2F] text-[#AAA] rounded-xl text-sm font-medium hover:border-[#4F46E5] hover:text-[#E5E5E5] transition-all flex items-center gap-2"
              >
                <ChevronDown className="w-4 h-4" />
                Load More Courses
              </button>
            </div>
          )}
        </>
      ) : (
        <>
      {/* Department Groups */}
      <div className="flex items-center justify-between gap-2 mb-3 px-1">
        <p className="text-xs text-[#888]">
          {groupedCourses.length} department{groupedCourses.length === 1 ? '' : 's'}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCollapsedDepartmentIds({})}
            className="text-xs text-[#AAA] hover:text-white transition-colors px-2.5 py-1 rounded-lg border border-[#2A2A2F] hover:border-[#3A3A3F]"
          >
            Expand all
          </button>
          <button
            type="button"
            onClick={() => {
              const allCollapsed = groupedCourses.reduce<Record<string, boolean>>((acc, g) => {
                acc[g.department.id] = true;
                return acc;
              }, {});
              setCollapsedDepartmentIds(allCollapsed);
            }}
            className="text-xs text-[#AAA] hover:text-white transition-colors px-2.5 py-1 rounded-lg border border-[#2A2A2F] hover:border-[#3A3A3F]"
          >
            Collapse all
          </button>
        </div>
      </div>
      <div className="space-y-4">
        {groupedCourses.map(({ department, courses: deptCourses, paperCount }) => {
          const isCollapsed = !!collapsedDepartmentIds[department.id];
          return (
            <section key={department.id} className="bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl overflow-hidden transition-all">
              <button
                type="button"
                onClick={() => {
                  setCollapsedDepartmentIds(prev => ({
                    ...prev,
                    [department.id]: !prev[department.id]
                  }));
                }}
                className="w-full text-left px-4 py-4 border-b border-[#2A2A2F] flex items-center justify-between gap-3 hover:bg-[#202026] transition-colors"
                aria-expanded={!isCollapsed}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-[#2A2A2F] flex items-center justify-center shrink-0 text-[#AAA]">
                    {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-semibold text-[#E5E5E5] truncate">{department.name}</h2>
                    <p className="text-xs text-[#AAA]">{deptCourses.length} course{deptCourses.length === 1 ? '' : 's'} shown · {paperCount} paper{paperCount === 1 ? '' : 's'} total</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs px-2 py-1 bg-[#2A2A2F] rounded text-[#AAA]">{department.code || department.id}</span>
                </div>
              </button>
              {!isCollapsed && (
                <>
                  {deptCourses.length === 0 ? (
                    <div className="px-4 py-8 text-sm text-[#777] flex items-center gap-3">
                      <BookOpen className="w-5 h-5" />
                      No matching courses in this department.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#2A2A2F] max-h-[520px] overflow-y-auto overscroll-contain">
                      {deptCourses.map((course, index) => {
                        const count = paperCounts[course.id] || 0;
                        return (
                          <motion.div
                            key={course.id}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: Math.min(index * 0.02, 0.3) }}
                            className="p-4 hover:bg-[#222227] transition-colors flex flex-col lg:flex-row lg:items-center gap-4"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1 flex-wrap">
                                <span className="text-sm font-semibold text-[#4F46E5]">{course.code}</span>
                                <span className="text-xs px-2 py-0.5 bg-[#2A2A2F] rounded text-[#AAA]">{course.level}</span>
                                <span className="text-xs text-[#777]">{course.semester} Semester</span>
                                {typeof course.units === 'number' && course.units > 0 ? (
                                  <span className="text-[11px] px-2 py-0.5 bg-emerald-500/10 text-emerald-300 rounded">
                                    {course.units} {course.units === 1 ? 'Unit' : 'Units'}
                                  </span>
                                ) : (
                                  <span className="text-[11px] px-2 py-0.5 bg-amber-500/10 text-amber-300 rounded">
                                    Units unverified
                                  </span>
                                )}
                              </div>
                              <p className="text-sm text-[#E5E5E5] truncate">{course.title}</p>
                              <p className="text-xs text-[#AAA] mt-1">
                                {count} uploaded paper{count === 1 ? '' : 's'}
                                {(paperYearsByCourse[course.id] || []).length > 0 && (
                                  <span> · Sessions: {(paperYearsByCourse[course.id] || []).map(k => k.replace('-', '/')).join(', ')}</span>
                                )}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap lg:justify-end">
                              <button onClick={() => setManagingCourse(course)} className="h-9 px-3 border border-[#333] text-[#AAA] rounded-lg hover:border-[#4F46E5] hover:text-[#4F46E5] transition-colors flex items-center gap-2 text-sm">
                                <BookOpen className="w-4 h-4" /> Papers ({count})
                              </button>
                              <button onClick={() => handleOpenEdit(course)} className="h-9 px-3 border border-[#333] text-[#AAA] rounded-lg hover:border-[#4F46E5] hover:text-[#4F46E5] transition-colors flex items-center gap-2 text-sm">
                                <Edit3 className="w-4 h-4" /> Edit
                              </button>
                              <button onClick={() => handleDelete(course.id)} className="w-9 h-9 border border-[#333] text-[#AAA] rounded-lg hover:border-[#EF4444] hover:text-[#EF4444] transition-colors flex items-center justify-center" title="Delete course">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </section>
          );
        })}
      </div>

      {unknownDepartmentCourses.length > 0 && (
        <section className="mt-4 bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl overflow-hidden">
          <div className="px-4 py-4 border-b border-[#2A2A2F]">
            <h2 className="text-lg font-semibold text-[#E5E5E5]">Other Departments</h2>
            <p className="text-xs text-[#AAA]">Courses with department IDs not found in the departments list.</p>
          </div>
          <div className="divide-y divide-[#2A2A2F] max-h-[520px] overflow-y-auto overscroll-contain">
            {unknownDepartmentCourses.map(course => (
              <div key={course.id} className="p-4 flex flex-col lg:flex-row lg:items-center gap-4">
                <div className="flex-1">
                  <p className="text-sm font-semibold text-[#4F46E5]">{course.code}</p>
                  <p className="text-sm text-[#E5E5E5]">{course.title}</p>
                  <p className="text-xs text-[#AAA] mt-1">{getCourseDepartmentIds(course).map(id => getDepartmentName(id)).join(', ')}</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setManagingCourse(course)} className="h-9 px-3 border border-[#333] text-[#AAA] rounded-lg hover:border-[#4F46E5] hover:text-[#4F46E5] transition-colors text-sm">Papers</button>
                  <button onClick={() => handleOpenEdit(course)} className="h-9 px-3 border border-[#333] text-[#AAA] rounded-lg hover:border-[#4F46E5] hover:text-[#4F46E5] transition-colors text-sm">Edit</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      </>
      )}

      {/* Add/Edit Modal */}
      <AnimatePresence>
        {showModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowModal(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50"
            />
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="w-full max-w-lg bg-[#1A1A1F] rounded-2xl border border-[#2A2A2F] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
              >
                <div className="flex items-center justify-between px-6 py-4 border-b border-[#2A2A2F]">
                  <div>
                    <h2 className="text-xl font-semibold text-[#E5E5E5]">
                      {isEditing ? 'Edit Permanent Course' : 'Add Permanent Course'}
                    </h2>
                    <p className="text-xs text-[#888]">
                      Courses are permanent curriculum identities; academic sessions apply only to uploaded past papers.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowModal(false)}
                    className="w-10 h-10 flex items-center justify-center text-[#AAA] hover:text-[#E5E5E5] hover:bg-[#222227] rounded-lg transition-colors"
                  >
                    <X className="w-5 h-5" strokeWidth={1.5} />
                  </button>
                </div>

                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                  {formError && (
                    <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
                      {formError}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-[#DDD] mb-2">Code *</label>
                      <input
                        value={formData.code}
                        onChange={(e) => handleCodeChange(e.target.value)}
                        placeholder="e.g. PHY 101"
                        className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] placeholder:text-[#666] focus:outline-none focus:border-[#4F46E5]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[#DDD] mb-2">Level *</label>
                      <select
                        value={formData.level}
                        onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                        className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] focus:outline-none focus:border-[#4F46E5]"
                      >
                        <option value="">Select Level</option>
                        {currentLevels().map(l=><option key={l} value={l}>{l}</option>)}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#DDD] mb-2">Title *</label>
                    <input
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="e.g. General Physics I"
                      className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] placeholder:text-[#666] focus:outline-none focus:border-[#4F46E5]"
                    />
                  </div>

                  {courseSuggestions.length > 0 && !isEditing && (
                    <div className="rounded-xl border border-[#333] bg-[#0F1115] p-2 space-y-1" role="listbox" aria-label="Course suggestions">
                      <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#777]">Matching saved courses</p>
                      {courseSuggestions.map(course => {
                        const deptIds = course.departmentIds || (course.departmentId ? [course.departmentId] : []);
                        return (
                          <button
                            key={course.id}
                            type="button"
                            onClick={() => applyCourseSuggestion(course)}
                            className="w-full rounded-lg px-3 py-2 text-left hover:bg-[#222227] focus:bg-[#222227] focus:outline-none"
                            role="option"
                          >
                            <span className="block text-sm font-semibold text-[#E5E5E5]">{course.code} — {course.title}</span>
                            <span className="block text-xs text-[#999]">
                              {deptIds.map(getDepartmentName).join(', ') || 'Department not recorded'} · {course.level || 'Level not recorded'} · {course.semester || 'Semester not recorded'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {selectedSuggestionId && (
                    <div className="flex flex-col gap-2 rounded-xl border border-sky-500/20 bg-sky-500/5 px-3 py-2 text-xs text-sky-100 sm:flex-row sm:items-center sm:justify-between">
                      <span>Prefilled from saved permanent course.</span>
                      <button
                        type="button"
                        onClick={() => {
                          const original = courses.find(c => c.id === selectedSuggestionId);
                          if (original) {
                            handleOpenEdit(original);
                          }
                        }}
                        className="shrink-0 font-semibold text-sky-300 underline underline-offset-2"
                      >
                        Edit existing course directly
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_140px] gap-4">
                    <div className="relative">
                      <label className="block text-sm font-medium text-[#DDD] mb-2">Departments *</label>
                      <button
                        type="button"
                        onClick={() => setDepartmentPickerOpen(open => !open)}
                        className="w-full min-h-11 px-4 py-2 bg-[#0F1115] border border-[#333] rounded-xl text-left text-[#E5E5E5] focus:outline-none focus:border-[#4F46E5] flex items-center gap-3"
                      >
                        <span className={`min-w-0 flex-1 truncate ${selectedDepartmentNames.length ? 'text-[#E5E5E5]' : 'text-[#666]'}`}>
                          {selectedDepartmentNames.length ? selectedDepartmentNames.join(', ') : 'Select departments'}
                        </span>
                        {selectedDepartmentNames.length > 0 && (
                          <span className="shrink-0 text-[11px] px-2 py-0.5 rounded bg-[#2A2A2F] text-[#AAA]">
                            {selectedDepartmentNames.length}
                          </span>
                        )}
                        <ChevronDown className={`w-4 h-4 shrink-0 text-[#777] transition-transform ${departmentPickerOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {departmentPickerOpen && (
                        <div className="absolute z-20 mt-2 w-full max-h-56 overflow-y-auto rounded-xl border border-[#333] bg-[#0F1115] shadow-2xl p-2 space-y-1">
                          {departments.length === 0 ? (
                            <p className="px-2 py-3 text-sm text-[#777]">No departments found.</p>
                          ) : departments.map(dept => {
                            const selected = formData.departmentIds.includes(dept.id);
                            return (
                              <button
                                key={dept.id}
                                type="button"
                                onClick={() => toggleDepartment(dept.id)}
                                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors text-left ${
                                  selected ? 'bg-[#4F46E5]/15 text-[#E5E5E5]' : 'text-[#AAA] hover:bg-[#222227]'
                                }`}
                              >
                                <span className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                                  selected ? 'border-[#4F46E5] bg-[#4F46E5] text-white' : 'border-[#444] text-transparent'
                                }`}>
                                  <Check className="w-3.5 h-3.5" />
                                </span>
                                <span className="min-w-0 flex-1 truncate">{dept.name}</span>
                                <span className="text-[11px] text-[#777]">{dept.code || dept.id}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[#DDD] mb-2">Credit Units</label>
                      <input
                        type="number"
                        min="1"
                        max="15"
                        placeholder="Optional"
                        value={formData.units}
                        onChange={(e) => {
                          const value = e.target.value;
                          setFormData({ ...formData, units: value === '' ? '' : Math.max(1, parseInt(value, 10) || 1) });
                        }}
                        className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] placeholder:text-[#666] focus:outline-none focus:border-[#4F46E5]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-[#DDD] mb-2">Semester</label>
                      <select
                        value={formData.semester}
                        onChange={(e) => setFormData({ ...formData, semester: e.target.value })}
                        className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] focus:outline-none focus:border-[#4F46E5]"
                      >
                        <option value="First">First</option>
                        <option value="Second">Second</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[#DDD] mb-2">Option / Track</label>
                      <input
                        value={formData.option}
                        onChange={(e) => setFormData({ ...formData, option: e.target.value })}
                        placeholder="General or e.g. Electrical/Electronics"
                        className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] placeholder:text-[#666] focus:outline-none focus:border-[#4F46E5]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#DDD] mb-2">Lecturer</label>
                    <input
                      value={formData.lecturer}
                      onChange={(e) => setFormData({ ...formData, lecturer: e.target.value })}
                      placeholder="Optional"
                      className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] placeholder:text-[#666] focus:outline-none focus:border-[#4F46E5]"
                    />
                  </div>

                  <div className="pt-2 border-t border-[#2A2A2F]">
                    <label className="block text-sm font-medium text-[#DDD] mb-1">
                      Attach Past Question Paper (Optional)
                    </label>
                    <p className="text-xs text-[#888] mb-3">
                      You can save this course now without a paper, or attach a paper for a specific academic session below.
                    </p>
                    {/* Mode Tabs */}
                    <div className="flex p-1 bg-[#0F1115] border border-[#2A2A2F] rounded-xl mb-3">
                      <button
                        type="button"
                        className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${uploadMode === 'pdf' ? 'bg-[#2A2A2F] text-white' : 'text-[#888] hover:text-[#DDD]'}`}
                        onClick={() => setUploadMode('pdf')}
                      >
                        Upload PDF
                      </button>
                      <button
                        type="button"
                        className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${uploadMode === 'richtext' ? 'bg-[#2A2A2F] text-white' : 'text-[#888] hover:text-[#DDD]'}`}
                        onClick={() => setUploadMode('richtext')}
                      >
                        Native Document
                      </button>
                    </div>

                    {uploadMode === 'pdf' ? (
                      <div className="space-y-3">
                        <input
                          type="file"
                          accept="application/pdf"
                          onChange={(e) => void handlePaperFileChange(e.target.files?.[0] || null)}
                          className="w-full text-sm text-[#AAA] file:mr-4 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-[#4F46E5]/10 file:text-[#4F46E5] hover:file:bg-[#4F46E5]/20 focus:outline-none"
                        />
                        <div className="flex items-center gap-3">
                          <label className="inline-flex items-center justify-center h-10 px-4 rounded-lg bg-[#0F1115] border border-[#333] text-sm font-semibold text-[#DDD] hover:border-[#4F46E5] hover:text-[#4F46E5] transition-colors cursor-pointer">
                            Scan pages to PDF
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              capture="environment"
                              onChange={(e) => void handleScannedImagesChange(e.target.files || null)}
                              className="sr-only"
                            />
                          </label>
                          {isReadingPdfCount && (
                            <span className="text-xs text-[#888]">Reading PDF page count...</span>
                          )}
                          {!isReadingPdfCount && attachedPdfPageCount !== null && (
                            <span className="text-xs text-emerald-400">PDF has {attachedPdfPageCount} page{attachedPdfPageCount === 1 ? '' : 's'}.</span>
                          )}
                        </div>
                        {paperFile && (
                          <div>
                            <label className="block text-xs font-medium text-[#AAA] mb-1">Paper Academic Session</label>
                            <select
                              aria-label="Academic year"
                              value={paperYear}
                              onChange={(e) => setPaperYear(e.target.value)}
                              className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] focus:outline-none focus:border-[#4F46E5]"
                            >
                              {academicYearOptions.map(option => (
                                <option key={option.key} value={option.label}>{option.label}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <Suspense fallback={<div className="rounded-xl border border-[#333] bg-[#0F1115] p-4 text-sm text-[#AAA]">Loading document editor...</div>}>
                          <NativeDocumentEditor
                            value={richText}
                            onChange={setRichText}
                            onUploadImage={async () => { console.warn('Image upload not available from course modal. Use the Papers manager instead.'); return ''; }}
                            onError={setFormError}
                          />
                        </Suspense>
                        {richText && richText !== '<p><br></p>' && (
                          <div className="pt-4">
                            <label className="block text-xs font-medium text-[#AAA] mb-1">Paper Academic Session</label>
                            <select
                              aria-label="Academic year"
                              value={paperYear}
                              onChange={(e) => setPaperYear(e.target.value)}
                              className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] focus:outline-none focus:border-[#4F46E5]"
                            >
                              {academicYearOptions.map(option => (
                                <option key={option.key} value={option.label}>{option.label}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-[#2A2A2F] flex gap-3">
                  <button
                    onClick={() => setShowModal(false)}
                    disabled={isSaving}
                    className="flex-1 h-11 border border-[#333] text-[#AAA] rounded-xl font-medium hover:border-[#E5E5E5] hover:text-[#E5E5E5] transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="flex-1 h-11 bg-[#4F46E5] text-white rounded-xl font-medium hover:bg-[#4338CA] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle className="w-5 h-5" strokeWidth={2} />}
                    {isEditing ? 'Save Changes' : 'Add Course'}
                  </button>
                </div>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>

      {/* Manage Papers Modal */}
      <AnimatePresence>
        {managingCourse && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setManagingCourse(null)}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50"
            />
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="w-full max-w-2xl bg-[#1A1A1F] rounded-2xl border border-[#2A2A2F] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden min-h-0 my-auto"
              >
                <Suspense fallback={<div className="p-8 text-[#AAA]">Loading paper manager...</div>}>
                  <CoursePapersManager
                    courseId={managingCourse.id}
                    courseCode={managingCourse.code}
                    departmentId={managingCourse.departmentId || getCourseDepartmentIds(managingCourse)[0] || ''}
                    onClose={() => setManagingCourse(null)}
                  />
                </Suspense>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>

      <BatchPaperUploader
        isOpen={isBatchOpen}
        onClose={() => setIsBatchOpen(false)}
        courses={courses}
        departments={departments}
      />
    </div>
  );
}
