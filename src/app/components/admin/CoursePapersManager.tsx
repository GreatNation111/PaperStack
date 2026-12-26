import { campusPath } from '@/lib/currentSchool';
import { useState, useEffect, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Upload, FileText, Trash2, X, CheckCircle, Loader2, Link as LinkIcon, File as FileIcon, Edit3, Eye } from 'lucide-react';
import { collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, or } from 'firebase/firestore';
import { notePaperChange } from '@/lib/adminApi';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage } from '@/lib/firebase';
import { clearCourseDataCaches } from '@/hooks/useData';
import { generatePdfThumbnail, getPdfPageCount, validatePdfFile, MAX_PDF_SIZE_LABEL } from '@/utils/pdfThumbnail';
const NativeDocumentEditor = lazy(() => import('./NativeDocumentEditor').then((module) => ({ default: module.NativeDocumentEditor })));
import { DocumentScannerModal } from './DocumentScannerModal';
import { toast } from '@/lib/toast';
import { findDuplicatePaper } from '@/utils/courseAdmin';
import { createPdfFromImageFiles } from '@/utils/imageToPdf';
import {
  formatSemesterLabel,
  getAcademicYearOptions,
  getDefaultAcademicYearOption,
  getPaperAcademicYear,
  normalizePaperSemester
} from '@/utils/academicYear';

interface Paper {
  id: string;
  title: string;
  code: string;
  year: string;
  academicYear?: string;
  academicYearKey?: string;
  semester: string;
  type: string;
  pdfUrl?: string;
  richTextContent?: string;
  thumbnailUrl?: string;
  pageCount?: number;
  downloads: number;
  courseId?: string;
  departmentId?: string;
  departmentIds?: string[];
  courseIds?: string[];
  status?: 'draft' | 'published';
}

interface CoursePapersManagerProps {
  courseId: string;
  courseCode: string;
  departmentId: string;
  onClose: () => void;
}

export function CoursePapersManager({ courseId, courseCode, departmentId, onClose }: CoursePapersManagerProps) {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const defaultAcademicYear = getDefaultAcademicYearOption();
  const academicYearOptions = getAcademicYearOptions();

  // Form State
  const [editingPaper, setEditingPaper] = useState<Paper | null>(null);
  const [uploadMode, setUploadMode] = useState<'pdf' | 'richtext'>('pdf');
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [formData, setFormData] = useState<{
    year: string;
    semester: string;
    type: string;
    title: string;
    status: 'draft' | 'published';
  }>({
    year: defaultAcademicYear.label,
    semester: 'First',
    type: 'Exam',
    title: '',
    status: 'published',
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePageCount, setSelectedFilePageCount] = useState<number | null>(null);
  const [richText, setRichText] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [formError, setFormError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [duplicateCandidate, setDuplicateCandidate] = useState<{ id: string; data: Record<string, any> } | null>(null);
  const [saveAsSeparate, setSaveAsSeparate] = useState(false);

  const fetchPapers = async () => {
    setLoading(true);
    try {
      const q = query(
        collection(db, campusPath('papers')),
        or(
          where('courseId', '==', courseId),
          where('courseIds', 'array-contains', courseId)
        )
      );
      const snapshot = await getDocs(q);
      const docs = snapshot.docs.map(d => ({ id: d.id, ...(d.data() as any) } as Paper));
      setPapers(docs);
    } catch (err) {
      console.error('Error fetching papers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPapers();
  }, [courseId]);

  const resetForm = () => {
    setEditingPaper(null);
    setDuplicateCandidate(null);
    setSaveAsSeparate(false);
    setFormData({ year: defaultAcademicYear.label, semester: 'First', type: 'Exam', title: '', status: 'published' });
    setSelectedFile(null);
    setSelectedFilePageCount(null);
    setRichText('');
    setUploadProgress(0);
    setFormError('');
    setStatusMsg('');
    setDuplicateCandidate(null);
    setSaveAsSeparate(false);
    setUploadMode('pdf');
  };

  const handleOpenAdd = () => {
    resetForm();
    setShowForm(true);
  };

  const handleOpenEdit = (paper: Paper) => {
    const paperAcademicYear = getPaperAcademicYear(paper);
    setEditingPaper(paper);
    setFormData({
      year: paperAcademicYear.label,
      semester: normalizePaperSemester(paper.semester),
      type: paper.type || 'Exam',
      title: paper.title || '',
      status: paper.status || 'published',
    });
    setUploadMode(paper.richTextContent ? 'richtext' : 'pdf');
    setRichText(paper.richTextContent || '');
    setSelectedFile(null);
    setSelectedFilePageCount(paper.pageCount || null);
    setUploadProgress(0);
    setFormError('');
    setStatusMsg('');
    setShowForm(true);
  };

  /**
   * Uploads a file to Firebase Storage with progress tracking.
   * Returns the download URL.
   */
  const uploadFileToStorage = async (file: File, storagePath: string): Promise<string> => {
    const fileRef = ref(storage, storagePath);
    const uploadTask = uploadBytesResumable(fileRef, file);

    return new Promise<string>((resolve, reject) => {
      uploadTask.on(
        'state_changed',
        (snapshot) => {
          const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
          setUploadProgress(progress);
        },
        (error) => reject(error),
        async () => {
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(url);
        }
      );
    });
  };

  const uploadNativeDocumentImage = async (file: File): Promise<string> => {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    return uploadFileToStorage(
      file,
      `papers/${courseId}/native-images/${Date.now()}_${safeName}`
    );
  };

  const handleSave = async () => {
    setFormError('');
    setStatusMsg('');

    if (!formData.year || !formData.type) {
      setFormError('Please fill in required fields (Academic Year, Type).');
      return;
    }

    // For NEW papers, content is required
    if (!editingPaper) {
      if (uploadMode === 'pdf' && !selectedFile) {
        setFormError('Please select a PDF file.');
        return;
      }
      if (uploadMode === 'richtext' && (!richText || richText === '<p><br></p>')) {
        setFormError('Please enter the paper content.');
        return;
      }
    }

    // Validate PDF if selected
    if (selectedFile) {
      const validationError = validatePdfFile(selectedFile);
      if (validationError) {
        setFormError(validationError);
        return;
      }
    }

    setIsSaving(true);
    try {
      const academicYear = getPaperAcademicYear({ academicYear: formData.year, year: formData.year });
      const normalizedSemester = normalizePaperSemester(formData.semester);
      const duplicate = await findDuplicatePaper({
        courseId,
        code: courseCode,
        year: academicYear.label,
        academicYearKey: academicYear.key,
        type: formData.type,
        semester: normalizedSemester,
        excludePaperId: editingPaper?.id
      });

      if (duplicate && !saveAsSeparate && duplicate.id !== editingPaper?.id) {
        setDuplicateCandidate(duplicate);
        return;
      }

      let pdfUrl = editingPaper?.pdfUrl || '';
      let thumbnailUrl = editingPaper?.thumbnailUrl || '';
      let pageCount = editingPaper?.pageCount || selectedFilePageCount || null;

      // Handle PDF upload (new or replacement)
      if (uploadMode === 'pdf' && selectedFile) {
        setStatusMsg('Uploading PDF...');

        pdfUrl = await uploadFileToStorage(
          selectedFile,
          `papers/${courseId}/${Date.now()}_${selectedFile.name}`
        );
        pageCount = selectedFilePageCount || null;

        // Generate and upload thumbnail
        setStatusMsg('Generating thumbnail...');
        try {
          const thumbBlob = await generatePdfThumbnail(selectedFile);
          const thumbFile = new File([thumbBlob], `thumb_${Date.now()}.png`, { type: 'image/png' });
          thumbnailUrl = await uploadFileToStorage(
            thumbFile,
            `papers/${courseId}/thumbnails/${Date.now()}_thumb.png`
          );
        } catch (thumbErr) {
          console.warn('Thumbnail generation failed (non-critical):', thumbErr);
          // Continue without thumbnail — not a blocking error
        }
      }

      const paperTitle = formData.title || `${courseCode} ${formData.type} ${academicYear.label}`;

      const payload: Record<string, any> = {
        title: paperTitle,
        code: courseCode,
        courseId,
        departmentId,
        year: academicYear.label,
        academicYear: academicYear.label,
        academicYearKey: academicYear.key,
        semester: normalizedSemester,
        type: formData.type,
        status: formData.status || 'published',
        lastUpdated: serverTimestamp(),
      };

      if (uploadMode === 'pdf') {
        if (pdfUrl) payload.pdfUrl = pdfUrl;
        if (thumbnailUrl) payload.thumbnailUrl = thumbnailUrl;
        if (pageCount) payload.pageCount = pageCount;
        // Clear rich text if switching to PDF
        payload.richTextContent = '';
      } else {
        payload.richTextContent = richText;
        // Clear PDF fields if switching to rich text
        payload.pdfUrl = '';
        payload.thumbnailUrl = '';
        payload.pageCount = null;
      }

      setStatusMsg('Saving to database...');

      const targetPaperId = editingPaper?.id || null;
      let savedId = targetPaperId || '';
      if (targetPaperId) {
        await updateDoc(doc(db, campusPath('papers'), targetPaperId), payload);
      } else {
        payload.downloads = 0;
        payload.createdAt = serverTimestamp();
        savedId = (await addDoc(collection(db, campusPath('papers')), payload)).id;
      }
      notePaperChange(savedId, { title: editingPaper?.title || '', status: editingPaper?.status || '' }, { title: paperTitle, status: payload.status });
      if (selectedFile && editingPaper?.pdfUrl && editingPaper.pdfUrl !== pdfUrl) {
        try {
          await deleteObject(ref(storage, editingPaper.pdfUrl));
        } catch (error) {
          console.warn('Could not remove replaced PDF from storage:', error);
        }
      }
      if (selectedFile && editingPaper?.thumbnailUrl && editingPaper.thumbnailUrl !== thumbnailUrl) {
        try {
          await deleteObject(ref(storage, editingPaper.thumbnailUrl));
        } catch (error) {
          console.warn('Could not remove replaced thumbnail from storage:', error);
        }
      }
      if (typeof pageCount === 'number' && pageCount > 0) {
        await updateDoc(doc(db, campusPath('courses'), courseId), { papers: pageCount, lastUpdated: serverTimestamp() });
      }

      clearCourseDataCaches();
      setShowForm(false);
      resetForm();
      fetchPapers();
    } catch (err) {
      console.error('Error saving paper:', err);
      setFormError('Failed to save paper. Please try again.');
    } finally {
      setIsSaving(false);
      setStatusMsg('');
    }
  };

  const associateDuplicate = async () => {
    if (!duplicateCandidate) return;
    if (selectedFile && !window.confirm('This will keep the existing paper file and associate that record with this course. The selected upload will not be used. Continue?')) return;
    setIsSaving(true);
    try {
      const existing = duplicateCandidate.data;
      const departmentIds = Array.isArray(existing.departmentIds) ? existing.departmentIds : [];
      const courseIds = Array.isArray(existing.courseIds) ? existing.courseIds : [];
      await updateDoc(doc(db, campusPath('papers'), duplicateCandidate.id), {
        departmentIds: [...new Set([...departmentIds, existing.departmentId, departmentId].filter((id): id is string => typeof id === 'string' && id.length > 0))],
        courseIds: [...new Set([...courseIds, existing.courseId, courseId].filter((id): id is string => typeof id === 'string' && id.length > 0))],
        lastUpdated: serverTimestamp(),
      });
      notePaperChange(duplicateCandidate.id, { courseId: existing.courseId || '' }, { courseId });
      setDuplicateCandidate(null);
      setShowForm(false);
      resetForm();
      await fetchPapers();
    } catch (error) {
      console.error('Error associating existing paper:', error);
      setFormError('Could not associate the existing paper. No records were replaced.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectedFileChange = async (file: File | null) => {
    setSelectedFile(null);
    setSelectedFilePageCount(null);
    if (!file) return;

    setSelectedFile(file);

    const validationError = validatePdfFile(file);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    try {
      const pageCount = await getPdfPageCount(file);
      setSelectedFilePageCount(pageCount);
      setFormError('');
    } catch (err) {
      console.error('Could not read PDF page count:', err);
      setFormError('PDF selected, but the page count could not be read automatically.');
    }
  };

  const handleScannedImagesChange = async (files: FileList | File[] | null) => {
    const selectedFiles = Array.from(files || []);
    setSelectedFile(null);
    setSelectedFilePageCount(null);
    if (selectedFiles.length === 0) return;

    if (!selectedFiles.every(selectedFile => selectedFile.type.startsWith('image/'))) {
      setFormError('Scan mode only accepts image pages.');
      return;
    }

    try {
      const scannedPdf = await createPdfFromImageFiles(selectedFiles, `${courseCode.toLowerCase().replace(/[^a-z0-9]/g, '') || 'scanned-paper'}.pdf`);
      setSelectedFile(scannedPdf);
      setSelectedFilePageCount(selectedFiles.length);
      setFormError('');
    } catch (err) {
      console.error('Could not create PDF from scanned images:', err);
      setFormError('Could not convert the scanned images to PDF.');
    }
  };

  const handleTogglePublishStatus = async (paper: Paper) => {
    const nextStatus = paper.status === 'draft' ? 'published' : 'draft';
    try {
      await updateDoc(doc(db, campusPath('papers'), paper.id), {
        status: nextStatus,
        lastUpdated: serverTimestamp(),
      });
      notePaperChange(paper.id, { status: paper.status || '' }, { status: nextStatus });
      clearCourseDataCaches();
      setPapers(prev => prev.map(p => (p.id === paper.id ? { ...p, status: nextStatus } : p)));
    } catch (err) {
      console.error('Error updating paper status:', err);
      toast.error('Could not update publication status.');
    }
  };

  const handleDelete = async (paper: Paper) => {
    if (!confirm('Are you sure you want to delete this paper?')) return;
    try {
      // Delete PDF from storage
      if (paper.pdfUrl && paper.pdfUrl.includes('firebasestorage')) {
        try {
          await deleteObject(ref(storage, paper.pdfUrl));
        } catch (e) {
          console.warn('Could not delete PDF from storage:', e);
        }
      }
      // Delete thumbnail from storage
      if (paper.thumbnailUrl && paper.thumbnailUrl.includes('firebasestorage')) {
        try {
          await deleteObject(ref(storage, paper.thumbnailUrl));
        } catch (e) {
          console.warn('Could not delete thumbnail from storage:', e);
        }
      }
      await deleteDoc(doc(db, campusPath('papers'), paper.id));
      notePaperChange(paper.id, { title: paper.title || '', status: paper.status || '' }, { deleted: true });
      setPapers(prev => prev.filter(p => p.id !== paper.id));
    } catch (err) {
      console.error('Error deleting paper:', err);
      toast.error('Could not delete that paper.');
    }
  };

  const isEditing = !!editingPaper;

  return (
    <div className="flex flex-col flex-1 max-h-[90vh] min-h-0 bg-[#1A1A1F] text-[#E5E5E5]">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-[#2A2A2F] shrink-0">
        <div>
          <h2 className="text-xl font-semibold">Manage Papers</h2>
          <p className="text-sm text-[#AAA]">{courseCode} — {papers.length} paper{papers.length !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={onClose}
          className="w-10 h-10 flex items-center justify-center text-[#AAA] hover:text-[#E5E5E5] hover:bg-[#222227] rounded-lg transition-colors"
        >
          <X className="w-5 h-5" strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-6 overscroll-contain">
        <AnimatePresence mode="wait">
          {!showForm ? (
            <motion.div
              key="list"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-medium">Existing Papers</h3>
                <button
                  onClick={handleOpenAdd}
                  className="px-4 py-2 bg-[#4F46E5] text-white rounded-lg text-sm font-medium hover:bg-[#4338CA] transition-colors flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" /> Add Paper
                </button>
              </div>

              {loading ? (
                <div className="text-center py-8 text-[#AAA]"><Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" /> Loading papers...</div>
              ) : papers.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-[#2A2A2F] rounded-xl text-[#AAA]">
                  <FileText className="w-12 h-12 mx-auto mb-3 opacity-20" />
                  <p>No papers found for this course.</p>
                  <p className="text-xs mt-1 text-[#666]">Click "Add Paper" to upload a PDF or create a native document.</p>
                </div>
              ) : (
                <div className="grid gap-3">
                  {papers.map(paper => (
                    <div key={paper.id} className="flex items-center justify-between p-4 border border-[#2A2A2F] rounded-xl bg-[#222227]/50 hover:bg-[#222227] transition-colors">
                      <div className="flex items-center gap-4">
                        {/* Thumbnail or icon */}
                        <div className="w-12 h-14 rounded-lg bg-[#1A1A1F] border border-[#333] flex items-center justify-center overflow-hidden flex-shrink-0">
                          {paper.thumbnailUrl ? (
                            <img src={paper.thumbnailUrl} alt="" className="w-full h-full object-cover" />
                          ) : paper.richTextContent ? (
                            <FileText className="w-5 h-5 text-blue-400" />
                          ) : paper.pdfUrl ? (
                            <FileIcon className="w-5 h-5 text-red-400" />
                          ) : (
                            <LinkIcon className="w-5 h-5 text-green-400" />
                          )}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-medium text-[#E5E5E5]">{paper.title}</h4>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                                paper.status === 'draft'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              {paper.status === 'draft' ? 'Draft (Admin Only)' : 'Published'}
                            </span>
                          </div>
                          <p className="text-xs text-[#AAA] mt-0.5">
                            {getPaperAcademicYear(paper).label} • {formatSemesterLabel(paper.semester)} • {paper.type}
                            {paper.richTextContent ? ' • Native Doc' : paper.pdfUrl ? ' • PDF' : ' • Legacy Link'}
                            {paper.pageCount ? ` • ${paper.pageCount} page${paper.pageCount === 1 ? '' : 's'}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* Toggle Publish / Draft */}
                        <button
                          type="button"
                          onClick={() => void handleTogglePublishStatus(paper)}
                          className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-colors ${
                            paper.status === 'draft'
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                              : 'border-[#444] bg-[#222227] text-[#AAA] hover:text-[#E5E5E5]'
                          }`}
                          title={paper.status === 'draft' ? 'Publish paper to students' : 'Revert paper to draft'}
                        >
                          {paper.status === 'draft' ? 'Publish Live' : 'Revert to Draft'}
                        </button>

                        {/* Preview */}
                        {paper.pdfUrl && (
                          <button
                            onClick={() => window.open(paper.pdfUrl, '_blank')}
                            className="w-8 h-8 flex items-center justify-center text-[#AAA] hover:text-[#E5E5E5] hover:bg-[#333]/50 rounded-lg transition-colors"
                            title="Preview PDF"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        {/* Edit */}
                        <button
                          onClick={() => handleOpenEdit(paper)}
                          className="w-8 h-8 flex items-center justify-center text-[#4F46E5] hover:bg-[#4F46E5]/10 rounded-lg transition-colors"
                          title="Edit Paper"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {/* Delete */}
                        <button
                          onClick={() => handleDelete(paper)}
                          className="w-8 h-8 flex items-center justify-center text-[#EF4444] hover:bg-[#EF4444]/10 rounded-lg transition-colors"
                          title="Delete Paper"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="form"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-medium">{isEditing ? 'Edit Paper' : 'Add New Paper'}</h3>
                <button
                  onClick={() => { setShowForm(false); resetForm(); }}
                  className="px-4 py-2 border border-[#333] text-[#AAA] rounded-lg text-sm font-medium hover:border-[#E5E5E5] hover:text-[#E5E5E5] transition-colors"
                >
                  Cancel
                </button>
              </div>

              {formError && (
                <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
                  {formError}
                </div>
              )}

              {duplicateCandidate && (
                <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                  <p className="text-sm font-semibold text-amber-200">Possible matching paper — existing record left unchanged</p>
                  <p className="mt-1 text-xs text-amber-100/80">
                    {duplicateCandidate.data.title || duplicateCandidate.data.code || courseCode}
                    {' · '}{getPaperAcademicYear(duplicateCandidate.data).label}
                    {' · '}{formatSemesterLabel(duplicateCandidate.data.semester)}
                    {' · '}{duplicateCandidate.data.type || 'Exam'}
                    {duplicateCandidate.data.departmentId ? ` · Department ${duplicateCandidate.data.departmentId}` : ''}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        const conflict = { ...duplicateCandidate.data, id: duplicateCandidate.id } as Paper;
                        const pendingFile = selectedFile;
                        setEditingPaper(conflict);
                        setFormData({
                          year: getPaperAcademicYear(conflict).label,
                          semester: normalizePaperSemester(conflict.semester),
                          type: conflict.type || 'Exam',
                          title: conflict.title || '',
                        });
                        if (pendingFile) setUploadMode('pdf');
                        else {
                          setUploadMode(conflict.richTextContent ? 'richtext' : 'pdf');
                          setRichText(conflict.richTextContent || '');
                        }
                        setDuplicateCandidate(null);
                        setSaveAsSeparate(false);
                      }}
                      className="rounded-lg border border-[#555] px-3 py-2 text-xs font-medium text-white hover:bg-[#333] disabled:opacity-50"
                    >
                      Edit existing record
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void associateDuplicate()}
                      className="rounded-lg border border-sky-500/40 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/10 disabled:opacity-50"
                    >
                      Associate existing paper
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        setDuplicateCandidate(null);
                        setSaveAsSeparate(true);
                      }}
                      className="rounded-lg bg-[#4F46E5] px-3 py-2 text-xs font-medium text-white hover:bg-[#4338CA] disabled:opacity-50"
                    >
                      Create separate paper
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-5">
                {/* Mode Selector */}
                <div className="flex p-1 bg-[#0F1115] border border-[#2A2A2F] rounded-xl">
                  <button
                    className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${uploadMode === 'pdf' ? 'bg-[#2A2A2F] text-white' : 'text-[#888] hover:text-[#DDD]'}`}
                    onClick={() => setUploadMode('pdf')}
                  >
                    Upload PDF
                  </button>
                  <button
                    className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${uploadMode === 'richtext' ? 'bg-[#2A2A2F] text-white' : 'text-[#888] hover:text-[#DDD]'}`}
                    onClick={() => setUploadMode('richtext')}
                  >
                    Native Document
                  </button>
                </div>

                {/* Metadata Fields */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-[#DDD] mb-2">Academic Year *</label>
                    <select
                      value={formData.year}
                      onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                      className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] focus:outline-none focus:border-[#4F46E5]"
                    >
                      {academicYearOptions.map(option => (
                        <option key={option.key} value={option.label}>{option.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#DDD] mb-2">Type *</label>
                    <select
                      value={formData.type}
                      onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                      className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] focus:outline-none focus:border-[#4F46E5]"
                    >
                      <option value="Exam">Exam</option>
                      <option value="Test">Test</option>
                      <option value="Assignment">Assignment</option>
                    </select>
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
                      <option value="Unknown">Not specified</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#DDD] mb-2">Custom Title</label>
                    <input
                      type="text"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="Auto-generated if blank"
                      className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] focus:outline-none focus:border-[#4F46E5]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#DDD] mb-2">Publication Status</label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value as 'draft' | 'published' })}
                      className="w-full h-11 px-4 bg-[#0F1115] border border-[#333] rounded-xl text-[#E5E5E5] focus:outline-none focus:border-[#4F46E5]"
                    >
                      <option value="published">Published (Visible to students)</option>
                      <option value="draft">Draft (Admin review only)</option>
                    </select>
                  </div>
                </div>

                {/* Content Area */}
                <div className="pt-2 border-t border-[#2A2A2F]">
                  {uploadMode === 'pdf' ? (
                    <div>
                      <label className="block text-sm font-medium text-[#DDD] mb-2">
                        Scan or Choose PDF {!isEditing && '*'}{' '}
                        <span className="text-xs text-[#888] font-normal">Max {MAX_PDF_SIZE_LABEL}</span>
                      </label>
                      {isEditing && editingPaper?.pdfUrl && !selectedFile && (
                        <div className="mb-3 p-3 bg-[#0F1115] border border-[#333] rounded-xl flex items-center gap-3">
                          {editingPaper.thumbnailUrl ? (
                            <img src={editingPaper.thumbnailUrl} alt="" className="w-10 h-12 object-cover rounded border border-[#333]" />
                          ) : (
                            <FileIcon className="w-5 h-5 text-red-400 flex-shrink-0" />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-[#DDD] truncate">Current PDF uploaded</p>
                            <p className="text-xs text-[#888]">Select a new file below to replace it</p>
                          </div>
                        </div>
                      )}
                      <input
                        type="file"
                        accept="application/pdf"
                        onChange={(e) => void handleSelectedFileChange(e.target.files?.[0] || null)}
                        className="block w-full text-sm text-[#AAA] file:mr-4 file:py-2.5 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-[#4F46E5]/10 file:text-[#4F46E5] hover:file:bg-[#4F46E5]/20 focus:outline-none"
                      />
                      <div className="mt-3">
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
                        <button
                          type="button"
                          onClick={() => setIsScannerOpen(true)}
                          className="inline-flex items-center justify-center h-10 px-4 rounded-lg bg-[#4F46E5]/15 border border-[#4F46E5]/40 text-sm font-semibold text-[#818CF8] hover:bg-[#4F46E5]/25 hover:text-white transition-colors"
                        >
                          Launch Document Scanner
                        </button>
                      </div>
                      <p className="mt-2 text-xs text-[#888]">Choose an existing PDF, or use Scan pages to photograph paper pages and convert them into one PDF.</p>
                      {selectedFilePageCount !== null && (
                        <p className="mt-2 text-xs text-[#888]">Selected PDF has {selectedFilePageCount} page{selectedFilePageCount === 1 ? '' : 's'}.</p>
                      )}
                    </div>
                  ) : (
                    <div>
                      <label className="block text-sm font-medium text-[#DDD] mb-2">Document Content {!isEditing && '*'}</label>
                      <Suspense fallback={<p className="text-sm text-[#888]">Loading editor…</p>}>
                        <NativeDocumentEditor
                          value={richText}
                          onChange={setRichText}
                          onUploadImage={uploadNativeDocumentImage}
                          onStatus={setStatusMsg}
                          onError={setFormError}
                        />
                      </Suspense>
                    </div>
                  )}
                </div>

                <div className="pt-6">
                  <button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="w-full h-11 bg-[#4F46E5] text-white rounded-xl font-medium hover:bg-[#4338CA] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        {statusMsg || (uploadProgress > 0 && uploadProgress < 100 ? `Uploading (${Math.round(uploadProgress)}%)` : 'Saving...')}
                      </>
                    ) : (
                      <>
                        <CheckCircle className="w-5 h-5" strokeWidth={2} />
                        {isEditing ? 'Save Changes' : 'Add Paper'}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <DocumentScannerModal
        courseCode={courseCode}
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onComplete={(scannedPdf, pageCount) => {
          setSelectedFile(scannedPdf);
          setSelectedFilePageCount(pageCount);
          setFormError('');
        }}
      />
    </div>
  );
}
