import { campusPath } from '@/lib/currentSchool';
import { collection, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { db, storage } from '@/lib/firebase';
import { clearCourseDataCaches } from '@/hooks/useData';
import { generatePdfThumbnail } from '@/utils/pdfThumbnail';
import { getPaperAcademicYear, normalizePaperSemester } from '@/utils/academicYear';
import type { PaperStatus } from '@/utils/paperStatus';

export interface UploadPaperParams {
  courseId: string;
  courseCode: string;
  departmentId: string;
  /** Set when the course is shared by several departments so every department's students see the paper once published. */
  departmentIds?: string[];
  file: File;
  pageCount: number | null;
  academicYear: string;
  semester: string;
  type: string;
  title?: string;
  /** New batch uploads default to 'draft': they stay hidden from students until explicitly published. */
  status: PaperStatus;
  /** URLs already uploaded by an earlier failed attempt, so retries never re-upload or orphan files. */
  reuse?: { pdfUrl?: string; thumbnailUrl?: string };
  onProgress?: (percent: number) => void;
  onStage?: (stage: string) => void;
  onFilesUploaded?: (urls: { pdfUrl: string; thumbnailUrl: string }) => void;
}

export function uploadToStorage(file: Blob, storagePath: string, onProgress?: (percent: number) => void): Promise<string> {
  const fileRef = ref(storage, storagePath);
  const task = uploadBytesResumable(fileRef, file);
  return new Promise<string>((resolve, reject) => {
    task.on(
      'state_changed',
      snapshot => onProgress?.((snapshot.bytesTransferred / snapshot.totalBytes) * 100),
      error => reject(error),
      async () => {
        try {
          resolve(await getDownloadURL(task.snapshot.ref));
        } catch (error) {
          reject(error);
        }
      }
    );
  });
}

/**
 * Same storage layout and Firestore document shape as the single-paper form in CoursePapersManager
 * (`papers/{courseId}/{timestamp}_{filename}`, `papers/{courseId}/thumbnails/...`, top-level `papers` doc),
 * plus an explicit `status` field. Throws on any failure — callers must never report success otherwise.
 */
export async function uploadPastQuestionPdf(params: UploadPaperParams): Promise<{ paperId: string; pdfUrl: string; thumbnailUrl: string }> {
  const { courseId, courseCode, departmentId, file } = params;
  const academicYear = getPaperAcademicYear({ academicYear: params.academicYear, year: params.academicYear });
  const semester = normalizePaperSemester(params.semester);

  let pdfUrl = params.reuse?.pdfUrl || '';
  let thumbnailUrl = params.reuse?.thumbnailUrl || '';

  if (!pdfUrl) {
    params.onStage?.('Uploading PDF…');
    pdfUrl = await uploadToStorage(
      file,
      `papers/${courseId}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
      params.onProgress
    );
  }
  if (!thumbnailUrl) {
    params.onStage?.('Creating thumbnail…');
    try {
      const thumbBlob = await generatePdfThumbnail(file);
      thumbnailUrl = await uploadToStorage(thumbBlob, `papers/${courseId}/thumbnails/${Date.now()}_thumb.png`);
    } catch (error) {
      console.warn('Thumbnail generation failed (non-critical):', error);
    }
  }
  params.onFilesUploaded?.({ pdfUrl, thumbnailUrl });

  params.onStage?.('Saving record…');
  const payload: Record<string, any> = {
    title: params.title || `${courseCode} ${params.type} ${academicYear.label}`,
    code: courseCode,
    courseId,
    departmentId,
    year: academicYear.label,
    academicYear: academicYear.label,
    academicYearKey: academicYear.key,
    semester,
    type: params.type,
    pdfUrl,
    richTextContent: '',
    status: params.status,
    downloads: 0,
    lastUpdated: serverTimestamp(),
    createdAt: serverTimestamp(),
  };
  if (params.departmentIds && params.departmentIds.length > 1) payload.departmentIds = params.departmentIds;
  if (thumbnailUrl) payload.thumbnailUrl = thumbnailUrl;
  if (params.pageCount) payload.pageCount = params.pageCount;

  const created = await addDoc(collection(db, campusPath('papers')), payload);
  if (params.pageCount && params.pageCount > 0) {
    try {
      await updateDoc(doc(db, campusPath('courses'), courseId), { papers: params.pageCount, lastUpdated: serverTimestamp() });
    } catch (error) {
      console.warn('Paper saved, but the course page counter could not be updated:', error);
    }
  }
  clearCourseDataCaches();
  return { paperId: created.id, pdfUrl, thumbnailUrl };
}
