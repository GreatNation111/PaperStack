import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Trash2, Calendar, Clock, Save, Loader2, AlertCircle, CheckCircle, Pencil, X, Send, Upload } from 'lucide-react';
import { collection, deleteField, doc, getDocs, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { useDepartments, useAllCourses, useCurriculumCatalog, Timetable, Exam } from '@/hooks/useData';
import { extractTimetableExams } from '@/utils/timetableImport';

const EMPTY_EXAM: Exam = {
    courseCode: '',
    title: '',
    date: '',
    time: '',
    level: 'all',
};

function serializeExam(exam: Exam) {
    const payload: Record<string, unknown> = {
        courseCode: (exam.courseCode || '').trim(),
        title: (exam.title || '').trim(),
        date: exam.date || '',
            time: exam.time || '',
        level: exam.level || 'all',
    };
    if (exam.endTime) payload.endTime = exam.endTime;
    if (exam.courseId) payload.courseId = exam.courseId;
    if (exam.catalogCourseId) payload.catalogCourseId = exam.catalogCourseId;
    if (exam.departmentIds?.length) payload.departmentIds = exam.departmentIds;
    if (exam.programme) payload.programme = exam.programme;
    if (exam.option) payload.option = exam.option;
    if (exam.semester) payload.semester = exam.semester;
    if (exam.scope) payload.scope = exam.scope;
    return payload;
}

export function TimetableManagement() {
    const { departments } = useDepartments();
    const { courses: allCourses } = useAllCourses();
    const { courses: catalogCourses, associations: curriculumAssociations } = useCurriculumCatalog();
    const [selectedDeptId, setSelectedDeptId] = useState<string>('');
    const [timetable, setTimetable] = useState<Timetable | null>(null);
    const [loading, setLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

    // Form for adding/editing exams
    const [newExam, setNewExam] = useState<Exam>(EMPTY_EXAM);
    const [editingIndex, setEditingIndex] = useState<number | null>(null);
    const [showEntryForm, setShowEntryForm] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
    const [hasDraft, setHasDraft] = useState(false);
    const [importedByDepartment, setImportedByDepartment] = useState<Record<string, Exam[]>>({});
    const [unassignedImported, setUnassignedImported] = useState<Exam[]>([]);
    const [showUnassignedReview, setShowUnassignedReview] = useState(false);
    const [confirmedMappings, setConfirmedMappings] = useState<Record<string, string[]>>({});
    const [pendingDepartmentImport, setPendingDepartmentImport] = useState<Exam[] | null>(null);

    const selectedDepartmentName = departments.find(department => department.id === selectedDeptId)?.name || '';
    const catalogSuggestions = useMemo(() => {
        const query = newExam.courseCode.replace(/[^A-Z0-9]/gi, '').toUpperCase();
        if (query.length < 2) return [];
        return catalogCourses.filter(course => course.code.replace(/[^A-Z0-9]/gi, '').toUpperCase().includes(query)).slice(0, 6);
    }, [catalogCourses, newExam.courseCode]);

    const applyCatalogCourse = (courseId: string) => {
        const course = catalogCourses.find(item => item.id === courseId);
        if (!course) return;
        const relevant = curriculumAssociations.filter(item => item.courseId === course.id && (!selectedDepartmentName || item.departmentName === selectedDepartmentName));
        const allRelevant = relevant.length ? relevant : curriculumAssociations.filter(item => item.courseId === course.id);
        const matchingDepartmentIds = [...new Set(allRelevant
            .map(item => departments.find(department => department.name === item.departmentName)?.id)
            .filter((value): value is string => Boolean(value)))];
        const levels = [...new Set(allRelevant.map(item => item.level).filter((value): value is number => typeof value === 'number'))];
        const selectedAssociation = allRelevant[0];
        setNewExam(previous => ({
            ...previous,
            courseCode: course.code,
            title: course.title,
            catalogCourseId: course.id,
            departmentIds: matchingDepartmentIds,
            level: levels.length === 1 ? `${levels[0]}L` : previous.level || 'all',
            programme: selectedAssociation?.programme || null,
            option: selectedAssociation?.option || null,
            semester: selectedAssociation?.semester || null,
            scope: selectedAssociation?.scope || 'general',
        }));
    };

    // --- Exam reminder state ---
    const [sendingReminders, setSendingReminders] = useState(false);
    const [reminderStatus, setReminderStatus] = useState('');
    const [lastReminderRun, setLastReminderRun] = useState<{
        lastRunAt?: any;
        date?: string;
        success?: boolean;
        timetableCount?: number;
        departmentsNotified?: number;
        usersNotified?: number;
        pushesSent?: number;
        examDates?: string[];
        error?: string;
    } | null>(null);

    useEffect(() => {
        if (!selectedDeptId) {
            setTimetable(null);
            setEditingIndex(null);
            setNewExam(EMPTY_EXAM);
            return;
        }

        setShowEntryForm(false);
        setEditingIndex(null);
        setLoading(true);
        const unsub = onSnapshot(doc(db, 'timetables', selectedDeptId), (snap) => {
            if (snap.exists()) {
                const data = snap.data() as Timetable;
                setHasDraft(Array.isArray(data.draftExams));
                setTimetable({ ...data, exams: Array.isArray(data.draftExams) ? data.draftExams : (data.exams || []) });
            } else {
                setTimetable({ departmentId: selectedDeptId, exams: [] });
                setHasDraft(false);
            }
            setHasUnsavedChanges(false);
            setLoading(false);
        }, (err) => {
            console.error('Error fetching timetable:', err);
            setLoading(false);
        });

        return () => unsub();
    }, [selectedDeptId]);

    useEffect(() => {
        if (!timetable || !pendingDepartmentImport || timetable.departmentId !== selectedDeptId) return;
        const existingKeys = new Set(timetable.exams.map(exam => `${exam.courseCode}|${exam.date}|${exam.time}`));
        const fresh = pendingDepartmentImport.filter(exam => !existingKeys.has(`${exam.courseCode}|${exam.date}|${exam.time}`));
        setTimetable({ ...timetable, exams: [...timetable.exams, ...fresh].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)) });
        setPendingDepartmentImport(null);
        setHasUnsavedChanges(true);
        setMessage({ type: 'success', text: `${fresh.length} imported row(s) loaded for review. Save Draft before publishing.` });
    }, [pendingDepartmentImport, selectedDeptId, timetable]);

    useEffect(() => {
        let active = true;
        void getDocs(collection(db, 'timetable_course_departments')).then(snapshot => {
            if (!active) return;
            const mappings: Record<string, string[]> = {};
            snapshot.docs.forEach(item => {
                const departmentIds = item.data().departmentIds;
                if (Array.isArray(departmentIds)) mappings[item.id] = departmentIds.filter(value => typeof value === 'string');
            });
            setConfirmedMappings(mappings);
        }).catch(error => console.error('Could not load timetable course mappings:', error));
        return () => { active = false; };
    }, []);

    // Listen for latest reminder run info
    useEffect(() => {
        const unsub = onSnapshot(doc(db, 'config', 'examReminders'), (snap) => {
            setLastReminderRun(snap.exists() ? snap.data() : null);
        });
        return () => unsub();
    }, []);

    const handleSendTodaysReminders = async () => {
        if (sendingReminders) return;
        setSendingReminders(true);
        setReminderStatus('');
        try {
            const token = await auth.currentUser?.getIdToken();
            if (!token) throw new Error('Sign in as admin first.');
            const response = await fetch('/api/exam-reminders?force=1', {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(payload?.error || `Could not send reminders (${response.status})`);
            }
            const examCount = payload.departmentsNotified || 0;
            const pushCount = payload.pushesSent || 0;
            if (!examCount) {
                setReminderStatus(
                    `Ran for ${payload.date}. No exams are dated today. Published dates: ${(payload.examDates || []).join(', ') || 'none'}.`
                );
            } else {
                setReminderStatus(
                    `Sent for ${payload.date}: ${examCount} department(s), ${payload.usersNotified || 0} Pro student(s), ${pushCount} push(es).`
                );
            }
        } catch (error: any) {
            console.error(error);
            setReminderStatus(error?.message || 'Could not send reminders.');
        } finally {
            setSendingReminders(false);
        }
    };

    const canSubmitExam = Boolean(newExam.courseCode.trim() && newExam.date && newExam.time);

    const resetForm = () => {
        setNewExam(EMPTY_EXAM);
        setEditingIndex(null);
        setShowEntryForm(false);
    };

    const handleSubmitExam = () => {
        if (!canSubmitExam || !timetable) return;

        const exam: Exam = {
            courseCode: newExam.courseCode.trim().toUpperCase(),
            title: newExam.title.trim(),
            date: newExam.date,
            time: newExam.time,
            ...(newExam.endTime ? { endTime: newExam.endTime } : {}),
            level: newExam.level || 'all',
            ...(newExam.courseId ? { courseId: newExam.courseId } : {}),
            ...(newExam.catalogCourseId ? { catalogCourseId: newExam.catalogCourseId } : {}),
            ...(newExam.departmentIds?.length ? { departmentIds: newExam.departmentIds } : {}),
            ...(newExam.programme ? { programme: newExam.programme } : {}),
            ...(newExam.option ? { option: newExam.option } : {}),
            ...(newExam.semester ? { semester: newExam.semester } : {}),
            ...(newExam.scope ? { scope: newExam.scope } : {}),
        };

        const exams = [...timetable.exams];
        if (editingIndex !== null) {
            exams[editingIndex] = exam;
        } else {
            exams.push(exam);
        }

        exams.sort((a, b) => {
            const byDate = (a.date || '').localeCompare(b.date || '');
            if (byDate !== 0) return byDate;
            return (a.time || '').localeCompare(b.time || '');
        });
        setTimetable({ ...timetable, exams });
        setHasUnsavedChanges(true);
        setMessage({
            type: 'success',
            text: editingIndex !== null
                ? `${exam.courseCode} updated. Publish to save.`
                : `${exam.courseCode} added. Publish to save.`,
        });
        resetForm();
        setTimeout(() => setMessage(null), 4000);
    };

    const handleEditExam = (index: number) => {
        const exam = timetable?.exams[index];
        if (!exam) return;
        setNewExam({
            courseCode: exam.courseCode || '',
            title: exam.title || '',
            date: exam.date || '',
            time: exam.time || '',
            endTime: exam.endTime || '',
            level: exam.level || 'all',
            ...(exam.courseId ? { courseId: exam.courseId } : {}),
            ...(exam.catalogCourseId ? { catalogCourseId: exam.catalogCourseId } : {}),
            ...(exam.departmentIds?.length ? { departmentIds: exam.departmentIds } : {}),
            ...(exam.programme ? { programme: exam.programme } : {}),
            ...(exam.option ? { option: exam.option } : {}),
            ...(exam.semester ? { semester: exam.semester } : {}),
            ...(exam.scope ? { scope: exam.scope } : {}),
        });
        setEditingIndex(index);
        setShowEntryForm(true);
        window.requestAnimationFrame(() => {
            document.getElementById('timetable-entry-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
    };

    const handleRemoveExam = (index: number) => {
        if (!timetable) return;
        const exams = timetable.exams.filter((_, i) => i !== index);
        if (editingIndex === index) resetForm();
        else if (editingIndex !== null && editingIndex > index) setEditingIndex(editingIndex - 1);
        setTimetable({ ...timetable, exams });
        setHasUnsavedChanges(true);
        setMessage({ type: 'success', text: 'Exam removed from the draft. Save Draft to keep this change.' });
    };

    const closeEntryForm = () => {
        const hasFormValues = Boolean(newExam.courseCode || newExam.title || newExam.date || newExam.time || newExam.endTime);
        if (hasFormValues && !window.confirm('Discard the unsaved exam details?')) return;
        resetForm();
    };

    const handleSaveDraft = async () => {
        if (!selectedDeptId || !timetable) return;
        setIsSaving(true);
        setMessage(null);
        try {
            await setDoc(doc(db, 'timetables', selectedDeptId), {
                departmentId: selectedDeptId,
                draftExams: timetable.exams.map(serializeExam),
                draftUpdatedAt: serverTimestamp(),
            }, { merge: true });
            setHasDraft(true);
            setHasUnsavedChanges(false);
            setMessage({ type: 'success', text: 'Draft saved. It is not live to students.' });
            setTimeout(() => setMessage(null), 3000);
        } catch (error: any) {
            console.error('Error saving timetable:', error);
            setMessage({
                type: 'error',
                text: error?.code === 'permission-denied'
                    ? 'Could not publish. Sign in again as admin and retry.'
                    : 'Could not publish timetable. Check the fields and try again.',
            });
        } finally {
            setIsSaving(false);
        }
    };

    const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setIsImporting(true);
        setMessage(null);
        try {
            const imported = await extractTimetableExams(file);
            if (!imported.length) throw new Error('No complete exam rows were found. Check that each row includes a course code, date, and time.');
            const groups: Record<string, Exam[]> = {};
            const unresolved: Exam[] = [];
            for (const exam of imported) {
                const codes = exam.courseCode.match(/[A-Z]{2,5}\s*\d{3}[A-Z]?/gi) || [exam.courseCode];
                const mappingDepartments = codes.flatMap(code => confirmedMappings[code.replace(/[^A-Z0-9]/gi, '').toUpperCase()] || []);
                const catalogMatches = catalogCourses.filter(course => codes.some(candidate => {
                    const importedCode = candidate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
                    const courseCode = course.code.replace(/[^A-Z0-9]/gi, '').toUpperCase();
                    return importedCode === courseCode;
                }));
                const catalogueAssociations = curriculumAssociations.filter(association => catalogMatches.some(course => course.id === association.courseId));
                const catalogueDepartmentIds = catalogueAssociations
                    .map(association => departments.find(department => department.name === association.departmentName)?.id)
                    .filter((value): value is string => Boolean(value));
                const matches = allCourses.filter(course => codes.some(candidate => {
                    const importedCode = candidate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
                    const courseCode = course.code.replace(/[^A-Z0-9]/gi, '').toUpperCase();
                    return importedCode === courseCode;
                }));
                const departmentIds = [...new Set([...mappingDepartments, ...catalogueDepartmentIds, ...matches.flatMap(course => course.departmentIds?.length ? course.departmentIds : [course.departmentId])])];
                const matchedAssociation = catalogueAssociations[0];
                const enrichedExam = {
                    ...exam,
                    title: catalogMatches[0]?.title || matches[0]?.title || '',
                    ...(catalogMatches[0] ? { catalogCourseId: catalogMatches[0].id } : {}),
                    ...(departmentIds.length ? { departmentIds } : {}),
                    ...(matchedAssociation?.programme ? { programme: matchedAssociation.programme } : {}),
                    ...(matchedAssociation?.option ? { option: matchedAssociation.option } : {}),
                    ...(matchedAssociation?.semester ? { semester: matchedAssociation.semester } : {}),
                    ...(matchedAssociation?.scope ? { scope: matchedAssociation.scope } : {}),
                    ...(matchedAssociation?.level ? { level: `${matchedAssociation.level}L` } : {}),
                };
                if (!departmentIds.length) unresolved.push(enrichedExam);
                else for (const departmentId of departmentIds) (groups[departmentId] ||= []).push(enrichedExam);
            }
            setImportedByDepartment(groups);
            setUnassignedImported(unresolved);
            setShowUnassignedReview(false);
            const selectedRows = selectedDeptId ? groups[selectedDeptId] || [] : [];
            if (selectedDeptId && timetable) {
                const existingKeys = new Set(timetable.exams.map(exam => `${exam.courseCode}|${exam.date}|${exam.time}`));
                const fresh = selectedRows.filter(exam => !existingKeys.has(`${exam.courseCode}|${exam.date}|${exam.time}`));
                setTimetable({ ...timetable, exams: [...timetable.exams, ...fresh].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)) });
                setHasUnsavedChanges(true);
                setMessage({ type: 'success', text: `Imported ${imported.length} source rows; ${fresh.length} entries for ${departments.find(item => item.id === selectedDeptId)?.name || 'this department'} are ready for review.` });
            } else if (selectedDeptId) {
                setPendingDepartmentImport(selectedRows);
                setMessage({ type: 'success', text: `Imported ${imported.length} source rows. The selected department's entries will load when its timetable is ready.` });
            } else {
                setMessage({ type: 'success', text: `Imported ${imported.length} source rows into department review groups.` });
            }
        } catch (error: any) {
            setMessage({ type: 'error', text: error?.message || 'Could not read this timetable file.' });
        } finally {
            setIsImporting(false);
        }
    };

    const handlePublish = async () => {
        if (!selectedDeptId || !timetable) return;
        if (hasUnsavedChanges) {
            setMessage({ type: 'error', text: 'Save the draft successfully before publishing this timetable.' });
            return;
        }
        if (unassignedImported.length > 0) {
            setMessage({ type: 'error', text: 'Resolve unassigned imported entries before publishing.' });
            setShowUnassignedReview(true);
            return;
        }
        if (!window.confirm('Publish this timetable to eligible Pro students?')) return;
        setIsSaving(true);
        setMessage(null);
        try {
            await setDoc(doc(db, 'timetables', selectedDeptId), {
                departmentId: selectedDeptId,
                exams: timetable.exams.map(serializeExam),
                publishedAt: serverTimestamp(),
                draftExams: deleteField(),
                draftUpdatedAt: deleteField(),
            }, { merge: true });
            setHasDraft(false);
            setHasUnsavedChanges(false);
            setMessage({ type: 'success', text: 'Timetable published. Eligible Pro students can now view it.' });
        } catch (error: any) {
            setMessage({ type: 'error', text: error?.message || 'Timetable publication failed. The previous published timetable is unchanged.' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleSaveAllDrafts = async () => {
        const departmentGroups = Object.entries(importedByDepartment).filter(([departmentId]) => departmentId !== 'unmatched');
        if (!departmentGroups.length) return;
        setIsSaving(true);
        try {
            await Promise.all(departmentGroups.map(([departmentId, exams]) => setDoc(doc(db, 'timetables', departmentId), {
                departmentId,
                draftExams: exams.map(serializeExam),
                draftUpdatedAt: serverTimestamp(),
            }, { merge: true })));
            setMessage({ type: 'success', text: `${departmentGroups.length} department draft(s) saved. Nothing has been published.` });
        } catch (error: any) {
            setMessage({ type: 'error', text: error?.message || 'Some department drafts could not be saved.' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleAssignUnresolved = async (index: number, departmentId: string) => {
        const entry = unassignedImported[index];
        if (!entry || !departmentId) return;
        const codes = entry.courseCode.match(/[A-Z]{2,5}\s*\d{3}[A-Z]?/gi) || [entry.courseCode];
        const departmentIds = [...new Set(codes.map(code => code.replace(/[^A-Z0-9]/gi, '').toUpperCase()).flatMap(code => [...(confirmedMappings[code] || []), departmentId]))];
        try {
            await Promise.all(codes.map(code => setDoc(doc(db, 'timetable_course_departments', code.replace(/[^A-Z0-9]/gi, '').toUpperCase()), {
                courseCode: code.replace(/\s+/g, ' ').toUpperCase(),
                departmentIds,
                updatedAt: serverTimestamp(),
            }, { merge: true })));
        } catch (error) {
            console.error('Could not save timetable course mapping:', error);
            setMessage({ type: 'error', text: 'The assignment could not be saved. Please try again.' });
            return;
        }
        setImportedByDepartment(previous => ({ ...previous, [departmentId]: [...(previous[departmentId] || []), entry] }));
        setUnassignedImported(previous => previous.filter((_, entryIndex) => entryIndex !== index));
        setConfirmedMappings(previous => ({ ...previous, ...Object.fromEntries(codes.map(code => [code.replace(/[^A-Z0-9]/gi, '').toUpperCase(), departmentIds])) }));
        setMessage({ type: 'success', text: `${entry.courseCode} assigned to ${departments.find(item => item.id === departmentId)?.name || departmentId}.` });
    };

    return (
        <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-8 pb-32">
            {/* Header Section - Simplified */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-card border border-border p-8 rounded-[2.5rem] shadow-sm relative overflow-hidden">
                <div className="relative z-10">
                    <h1 className="text-3xl font-black text-foreground tracking-tight mb-1">Timetable Manager</h1>
                    <p className="text-secondary text-xs font-bold uppercase tracking-widest opacity-60">Manage Exam Schedules by Department</p>
                </div>
                <div className="relative flex flex-col items-end gap-3 z-10">
                    <label className="h-11 px-5 border border-border text-foreground rounded-2xl font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:border-primary/40 cursor-pointer transition-all">
                            {isImporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                            Import timetable
                        <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={handleImport} disabled={isImporting} className="sr-only" />
                    </label>
                    {!timetable && <span className="text-[10px] text-secondary">Upload a master timetable to group it by department</span>}
                    {timetable && (<>
                        <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-widest">
                            <span className={hasUnsavedChanges ? 'text-amber-600' : 'text-secondary'}>{hasUnsavedChanges ? 'Unsaved changes' : hasDraft ? 'Draft saved' : 'Published version'}</span>
                            <button type="button" onClick={handleSaveDraft} disabled={isSaving || !hasUnsavedChanges} className="h-11 px-5 border border-border text-foreground rounded-2xl flex items-center gap-2 hover:border-primary/40 disabled:opacity-40 disabled:cursor-not-allowed">
                                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                Save Draft
                            </button>
                        </div>
                        <button
                            onClick={handlePublish}
                            disabled={isSaving}
                            className="h-14 px-8 bg-primary text-primary-foreground rounded-2xl font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-primary/90 transition-all disabled:opacity-50 shadow-lg shadow-primary/10"
                        >
                            {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                            Publish Timetable
                        </button>
                        <AnimatePresence>
                            {message && (
                                <motion.div
                                    initial={{ opacity: 0, height: 0, marginTop: 0 }}
                                    animate={{ opacity: 1, height: 'auto', marginTop: 8 }}
                                    exit={{ opacity: 0, height: 0, marginTop: 0 }}
                                    className={`px-4 py-2.5 rounded-xl border flex items-center gap-2 shadow-sm overflow-hidden ${message.type === 'success' ? 'bg-[#10B981]/10 border-[#10B981]/20 text-[#10B981]' : 'bg-[#EF4444]/10 border-[#EF4444]/20 text-[#EF4444]'}`}
                                >
                                    {message.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                                    <span className="font-bold text-[10px] uppercase tracking-widest">{message.text}</span>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </>)}
                </div>
            </div>

            {/* Today's Exam Reminders */}
            <div className="bg-card border border-border rounded-[2.5rem] p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div>
                    <h2 className="text-xl font-black text-foreground mb-2">Today's exam reminders</h2>
                    <p className="text-secondary text-sm font-medium leading-relaxed max-w-xl">
                        The automatic send is 6:00 AM Nigeria time. If nothing went out, tap this to send now. It only notifies departments that have an exam dated today.
                    </p>
                    {lastReminderRun?.date && (
                        <p className="text-xs text-secondary mt-3 font-medium">
                            Last run: {lastReminderRun.date}
                            {typeof lastReminderRun.departmentsNotified === 'number' ? ` · ${lastReminderRun.departmentsNotified} dept(s)` : ''}
                            {typeof lastReminderRun.pushesSent === 'number' ? ` · ${lastReminderRun.pushesSent} push` : ''}
                            {lastReminderRun.error ? ` · ${lastReminderRun.error}` : ''}
                        </p>
                    )}
                    {reminderStatus && (
                        <p className="text-xs text-primary font-bold mt-2">{reminderStatus}</p>
                    )}
                </div>
                <button
                    onClick={() => void handleSendTodaysReminders()}
                    disabled={sendingReminders}
                    className="h-14 px-6 bg-primary text-primary-foreground rounded-2xl font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
                >
                    {sendingReminders ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    Send today's reminders
                </button>
            </div>

            {/* Department Selection */}
            <div className="bg-card border border-border rounded-[2rem] p-8 shadow-sm">
                <div className="flex items-center gap-3 mb-6">
                    <Calendar className="w-5 h-5 text-secondary opacity-60" />
                    <label className="text-[11px] font-bold text-secondary uppercase tracking-widest">Select Department</label>
                </div>
                <select
                    value={selectedDeptId}
                    onChange={(e) => {
                        if (hasUnsavedChanges && !window.confirm('You have unsaved changes. Switch departments without saving?')) return;
                        setSelectedDeptId(e.target.value);
                    }}
                    className="w-full h-14 px-6 bg-muted/40 border-2 border-transparent focus:border-primary/40 rounded-xl text-foreground font-bold outline-none transition-all appearance-none cursor-pointer text-sm"
                >
                    <option value="">-- Choose a Department --</option>
                    {departments.map((dept) => (
                        <option key={dept.id} value={dept.id}>{dept.name}</option>
                    ))}
                </select>
            </div>

            {(Object.keys(importedByDepartment).length > 0 || unassignedImported.length > 0) && (
                <div className="bg-card border border-primary/20 rounded-[2rem] p-8 shadow-sm space-y-4">
                    <div>
                        <h2 className="text-lg font-black text-foreground">Imported timetable review</h2>
                        <p className="text-sm text-secondary mt-1">Source rows are counted once; department proposals may overlap when a course belongs to multiple departments. Review each group before publishing.</p>
                    </div>
                    <button type="button" onClick={() => void handleSaveAllDrafts()} disabled={isSaving || Object.keys(importedByDepartment).length === 0} className="h-11 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-bold uppercase tracking-widest disabled:opacity-50">Save All Department Drafts</button>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        {Object.entries(importedByDepartment).map(([departmentId, exams]) => {
                            const department = departments.find(item => item.id === departmentId);
                            const isUnmatched = departmentId === 'unmatched';
                            return (
                                <div key={departmentId} className="border border-border rounded-xl p-4 flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="font-bold text-foreground truncate">{department?.name || (isUnmatched ? 'Needs manual assignment' : departmentId)}</div>
                                        <div className="text-xs text-secondary">{exams.length} proposed exam row{exams.length === 1 ? '' : 's'}</div>
                                    </div>
                                    {!isUnmatched && <button type="button" onClick={() => { setPendingDepartmentImport(exams); setSelectedDeptId(departmentId); }} className="shrink-0 px-3 py-2 rounded-lg bg-primary/10 text-primary text-xs font-bold">Review</button>}
                                </div>
                            );
                        })}
                        {unassignedImported.length > 0 && (
                            <div className="border border-amber-500/30 bg-amber-500/5 rounded-xl p-4 flex items-center justify-between gap-3">
                                <div>
                                    <div className="font-bold text-foreground">Needs assignment</div>
                                    <div className="text-xs text-secondary">{unassignedImported.length} unresolved entr{unassignedImported.length === 1 ? 'y' : 'ies'}</div>
                                </div>
                                <button type="button" onClick={() => setShowUnassignedReview(value => !value)} className="shrink-0 px-3 py-2 rounded-lg bg-amber-500/10 text-amber-600 text-xs font-bold">{showUnassignedReview ? 'Hide entries' : 'Review unassigned'}</button>
                            </div>
                        )}
                    </div>
                    {showUnassignedReview && unassignedImported.length > 0 && (
                        <div className="border-t border-border pt-4 space-y-3">
                            {unassignedImported.map((exam, index) => (
                                <div key={`${exam.courseCode}-${exam.date}-${index}`} className="flex flex-col md:flex-row md:items-center gap-3 border border-border rounded-xl p-3">
                                    <div className="flex-1 min-w-0">
                                        <div className="font-bold text-foreground">{exam.courseCode}</div>
                                        <div className="text-xs text-secondary">{exam.level || 'Level not set'} · {exam.date} · {exam.time || 'Session not set'}</div>
                                    </div>
                                    <select defaultValue="" onChange={event => handleAssignUnresolved(index, event.target.value)} className="h-10 px-3 bg-muted/30 border border-border rounded-lg text-sm text-foreground">
                                        <option value="" disabled>Assign department</option>
                                        {departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
                                    </select>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            <AnimatePresence mode="wait">
                {!selectedDeptId ? (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="py-32 text-center bg-muted/5 rounded-[3rem] border-2 border-dashed border-border/30"
                    >
                        <Calendar className="w-16 h-16 text-secondary/10 mx-auto mb-6" />
                        <h2 className="text-xl font-bold text-secondary/40 uppercase tracking-widest">Waiting for Selection</h2>
                        <p className="text-secondary/30 text-[11px] font-bold uppercase tracking-widest mt-2">Pick a department to manage its exam timetable</p>
                    </motion.div>
                ) : loading ? (
                    <div className="flex flex-col items-center justify-center py-40 space-y-4">
                        <Loader2 className="w-10 h-10 text-primary animate-spin" />
                        <span className="text-[11px] font-bold text-secondary uppercase tracking-widest opacity-60">Loading Schedule...</span>
                    </div>
                ) : (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="space-y-8"
                    >

                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-10">
                            {/* Entry Form */}
                            <div id="timetable-entry-form" className={`xl:col-span-4 bg-card border border-border rounded-[2.5rem] p-8 shadow-sm ${showEntryForm || editingIndex !== null ? '' : 'hidden'}`}>
                                <h3 className="text-xs font-black text-foreground uppercase tracking-widest mb-8 flex items-center gap-2">
                                    {editingIndex !== null ? <Pencil className="w-4 h-4 text-primary" /> : <Plus className="w-4 h-4 text-primary" />}
                                    {editingIndex !== null ? 'Edit exam' : 'Add exam'}
                                </h3>
                                <div className="space-y-6">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-secondary uppercase tracking-widest ml-1">Course Code</label>
                                        <input
                                            placeholder="PHY 101"
                                            value={newExam.courseCode}
                                            onChange={(e) => setNewExam({ ...newExam, courseCode: e.target.value.toUpperCase(), catalogCourseId: undefined })}
                                            className="w-full h-12 px-5 bg-muted/30 border border-border focus:border-primary/40 rounded-xl text-sm font-bold outline-none transition-all"
                                        />
                                        {catalogSuggestions.length > 0 && !newExam.catalogCourseId && (
                                            <div className="overflow-hidden rounded-xl border border-border bg-muted/20">
                                                {catalogSuggestions.map(course => {
                                                    const contexts = curriculumAssociations.filter(item => item.courseId === course.id && (!selectedDepartmentName || item.departmentName === selectedDepartmentName));
                                                    return (
                                                        <button
                                                            key={course.id}
                                                            type="button"
                                                            onClick={() => applyCatalogCourse(course.id)}
                                                            className="flex w-full items-start justify-between gap-3 border-b border-border/70 px-3 py-2.5 text-left last:border-b-0 hover:bg-primary/10"
                                                        >
                                                            <span><strong className="block text-xs text-foreground">{course.code}</strong><span className="block text-[11px] text-secondary">{course.title}</span></span>
                                                            <span className="shrink-0 text-[10px] font-bold text-primary">{contexts.length ? `${contexts.length} match${contexts.length === 1 ? '' : 'es'}` : 'Catalogue'}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                        {newExam.catalogCourseId && (
                                            <p className="text-[10px] font-semibold text-emerald-500">Verified title and academic scope loaded from the curriculum catalogue.</p>
                                        )}
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-secondary uppercase tracking-widest ml-1">Course Title</label>
                                        <input
                                            placeholder="Introduction to Physics"
                                            value={newExam.title}
                                            onChange={(e) => setNewExam({ ...newExam, title: e.target.value })}
                                            className="w-full h-12 px-5 bg-muted/30 border border-border focus:border-primary/40 rounded-xl text-sm font-bold outline-none transition-all"
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-secondary uppercase tracking-widest ml-1">Date</label>
                                            <input
                                                type="date"
                                                value={newExam.date}
                                                onChange={(e) => setNewExam({ ...newExam, date: e.target.value })}
                                                className="w-full h-12 px-4 bg-muted/30 border border-border focus:border-primary/40 rounded-xl text-sm font-bold outline-none transition-all"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-secondary uppercase tracking-widest ml-1">Starts</label>
                                            <input
                                                type="time"
                                                value={newExam.time}
                                                onChange={(e) => setNewExam({ ...newExam, time: e.target.value })}
                                                className="w-full h-12 px-4 bg-muted/30 border border-border focus:border-primary/40 rounded-xl text-sm font-bold outline-none transition-all"
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-secondary uppercase tracking-widest ml-1">Ends (optional)</label>
                                        <input
                                            type="time"
                                            value={newExam.endTime || ''}
                                            onChange={(e) => setNewExam({ ...newExam, endTime: e.target.value })}
                                            className="w-full h-12 px-4 bg-muted/30 border border-border focus:border-primary/40 rounded-xl text-sm font-bold outline-none transition-all"
                                        />
                                        <p className="text-[10px] text-secondary font-medium ml-1">Use this when a student has more than one paper the same day.</p>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-secondary uppercase tracking-widest ml-1">Level</label>
                                        <select
                                            value={newExam.level || 'all'}
                                            onChange={(e) => setNewExam({ ...newExam, level: e.target.value })}
                                            className="w-full h-12 px-4 bg-muted/30 border border-border focus:border-primary/40 rounded-xl text-sm font-bold outline-none transition-all appearance-none"
                                        >
                                            <option value="all">All levels</option>
                                            <option value="100L">100L</option>
                                            <option value="200L">200L</option>
                                            <option value="300L">300L</option>
                                            <option value="400L">400L</option>
                                        </select>
                                    </div>
                                    <button
                                        onClick={handleSubmitExam}
                                        disabled={!canSubmitExam}
                                        className={`w-full h-14 rounded-xl font-bold text-[11px] uppercase tracking-widest flex items-center justify-center gap-2 transition-all ${
                                            canSubmitExam
                                                ? 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/15'
                                                : 'bg-muted text-secondary/50 cursor-not-allowed'
                                        }`}
                                    >
                                        {editingIndex !== null ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                                        {editingIndex !== null ? 'Save changes' : 'Add to list'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={closeEntryForm}
                                        className="w-full h-11 rounded-xl border border-border text-secondary font-bold text-[11px] uppercase tracking-widest flex items-center justify-center gap-2 hover:text-foreground"
                                    >
                                        <X className="w-4 h-4" />
                                        Cancel
                                    </button>
                                </div>
                            </div>

                            {/* Exam List */}
                            <div className="xl:col-span-8 space-y-6">
                                <div className="flex items-center justify-between px-4">
                                    <div className="flex items-center gap-3">
                                        <h3 className="text-[11px] font-bold text-secondary uppercase tracking-widest opacity-60">Scheduled Exams</h3>
                                        <button type="button" onClick={() => { resetForm(); setShowEntryForm(true); }} className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-widest">Add Entry</button>
                                    </div>
                                    <div className="text-[10px] font-bold text-primary bg-primary/5 border border-primary/10 px-4 py-1 rounded-full uppercase tracking-widest">
                                        {timetable?.exams.length || 0} Total
                                    </div>
                                </div>

                                <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
                                    {timetable?.exams.length === 0 ? (
                                        <div className="py-20 text-center bg-muted/5 rounded-[2.5rem] border border-dashed border-border">
                                            <p className="text-secondary/40 font-bold uppercase tracking-widest text-xs">No exams added yet</p>
                                        </div>
                                    ) : (
                                        timetable?.exams.map((exam, idx) => (
                                            <motion.div
                                                layout
                                                key={`${exam.courseCode}-${idx}`}
                                                className={`bg-card border rounded-2xl p-6 flex flex-col md:flex-row items-center gap-6 group transition-all ${
                                                    editingIndex === idx ? 'border-primary ring-1 ring-primary/20' : 'border-border hover:border-primary/20'
                                                }`}
                                            >
                                                <div className="w-14 h-14 rounded-xl bg-muted/50 flex items-center justify-center flex-shrink-0 group-hover:bg-primary/10 transition-colors">
                                                    <Calendar className="w-7 h-7 text-primary/30 group-hover:text-primary transition-colors" />
                                                </div>
                                                <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
                                                    <div>
                                                        <div className="font-black text-foreground text-xl tracking-tight uppercase leading-tight">{exam.courseCode}</div>
                                                        <div className="text-[10px] font-bold text-secondary uppercase tracking-widest opacity-60 truncate">
                                                            {exam.title}{exam.level && exam.level !== 'all' ? ` · ${exam.level}` : ' · All levels'}
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center md:justify-end gap-3">
                                                        <div className="flex items-center gap-2 px-4 py-2 bg-muted/30 rounded-xl border border-transparent group-hover:border-primary/10 transition-all text-xs font-bold text-foreground italic">
                                                            <Clock className="w-3.5 h-3.5 text-primary" />
                                                            {exam.date} • {exam.time}{exam.endTime ? `–${exam.endTime}` : ''}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleEditExam(idx)}
                                                        className="h-10 px-3 flex items-center gap-2 text-foreground bg-muted hover:bg-primary/10 hover:text-primary rounded-xl transition-all text-[11px] font-bold uppercase tracking-widest"
                                                    >
                                                        <Pencil className="w-4 h-4" />
                                                        Edit
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveExam(idx)}
                                                        className="h-10 px-3 flex items-center gap-2 text-red-600 bg-red-500/10 hover:bg-red-500/20 rounded-xl transition-all text-[11px] font-bold uppercase tracking-widest"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                        Delete
                                                    </button>
                                                </div>
                                            </motion.div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
