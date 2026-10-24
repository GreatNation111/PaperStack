import type { AcademicCourse, LetterGrade } from '@/utils/academic';

export interface ImageDiagnostics {
  width: number;
  height: number;
  aspectRatio: number;
  isLikelyFullSheet: boolean;
  isLowResolution: boolean;
  isLowContrastOrBlurry: boolean;
  previewUrl: string;
}

export interface ImportedResultDocument {
  id: string;
  file: File;
  kind: 'pdf' | 'image';
  status: 'ready' | 'needs-review' | 'rejected';
  message: string;
  extractedGpa: number | null;
  courses: AcademicCourse[];
  extractedText?: string;
  imageDiagnostics?: ImageDiagnostics;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const COURSE_CODE = /\b([A-Z]{2,6}\s*[-.]?\s*\d{3,4})\b/g;
const GPA = /\b(?:CGPA|GPA|GRADE\s*POINT\s*AVERAGE)\s*[:=\-]?\s*([0-5](?:\.\d{1,3})?)\b/i;
const GRADE = /\b([A-F])\b/;

const cleanCode = (value: string) => value.replace(/\s+/g, ' ').trim().toUpperCase();

export function readCourses(text: string, matricFilter?: string): AcademicCourse[] {
  const rawLines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const normalizedMatric = matricFilter?.trim().toUpperCase();

  // Extract any header course codes that appear across the sheet (useful for noticeboard broadsheets)
  const headerCodes = [...new Set([...text.matchAll(COURSE_CODE)].map(match => cleanCode(match[1])))];

  // If the student provided their matric/serial number and a matching row exists in a multi-row sheet:
  if (normalizedMatric && normalizedMatric.length >= 3) {
    const matchedLine = rawLines.find(line => line.toUpperCase().includes(normalizedMatric));
    if (matchedLine) {
      const rowGrades = [...matchedLine.matchAll(/\b(?:(\d{1,3})\s*)?([A-F])\b/g)];
      if (rowGrades.length > 0 && headerCodes.length > 0) {
        return headerCodes.slice(0, rowGrades.length).map((code, index) => {
          const scoreMatch = rowGrades[index]?.[1];
          const gradeMatch = (rowGrades[index]?.[2] || '') as LetterGrade | '';
          const scoreNum = scoreMatch !== undefined ? Number(scoreMatch) : '';
          return {
            id: `import-row-${index}-${code}`,
            code,
            title: '',
            units: 3,
            grade: gradeMatch,
            score: typeof scoreNum === 'number' && scoreNum >= 0 && scoreNum <= 100 ? scoreNum : '',
          };
        });
      }
    }
  }

  const courses: AcademicCourse[] = [];
  for (const line of rawLines) {
    const code = line.match(COURSE_CODE)?.[1];
    if (!code) continue;
    const grade = line.match(GRADE)?.[1] as LetterGrade | undefined;
    const numbers = [...line.matchAll(/\b(\d+(?:\.5)?)\b/g)].map(match => Number(match[1]));
    const units = numbers.find(value => value > 0 && value <= 6) || '';
    if (!grade && units === '') continue;
    courses.push({
      id: `import-${courses.length}-${cleanCode(code)}`,
      code: cleanCode(code),
      title: '',
      units,
      grade: grade || '',
      score: '',
    });
  }
  return courses.filter((course, index, items) => items.findIndex(item => item.code === course.code) === index);
}

async function analyzeResultImage(file: File): Promise<ImageDiagnostics | undefined> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;
  const previewUrl = URL.createObjectURL(file);

  return new Promise(resolve => {
    const img = new window.Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      const aspectRatio = height > 0 ? width / height : 1;
      // A cropped single student row on a broadsheet is wide & short (aspectRatio >= 2.1).
      // A full noticeboard photo is usually portrait or standard 4:3 / 16:9 sheet (aspectRatio < 2.1).
      const isLikelyFullSheet = aspectRatio < 2.1 && height > 320;
      const isLowResolution = width < 500 || height < 120;

      let isLowContrastOrBlurry = false;
      try {
        const sampleW = Math.min(240, width);
        const sampleH = Math.min(240, height);
        const canvas = document.createElement('canvas');
        canvas.width = sampleW;
        canvas.height = sampleH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, sampleW, sampleH);
          const { data } = ctx.getImageData(0, 0, sampleW, sampleH);
          let sum = 0;
          let sumSq = 0;
          const count = data.length / 4;
          for (let i = 0; i < data.length; i += 4) {
            const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            sum += lum;
            sumSq += lum * lum;
          }
          const mean = sum / count;
          const variance = sumSq / count - mean * mean;
          const stdDev = Math.sqrt(Math.max(0, variance));
          // Very low stdDev or extremely dark/washed-out mean indicates poor legibility
          isLowContrastOrBlurry = stdDev < 24 || mean < 35 || mean > 245;
        }
      } catch {
        // Ignore canvas inspection errors
      }

      resolve({
        width,
        height,
        aspectRatio,
        isLikelyFullSheet,
        isLowResolution,
        isLowContrastOrBlurry,
        previewUrl,
      });
    };
    img.onerror = () => resolve(undefined);
    img.src = previewUrl;
  });
}

export async function inspectResultDocument(file: File): Promise<ImportedResultDocument> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage = file.type.startsWith('image/');
  if (!file.size) {
    return { id, file, kind: isPdf ? 'pdf' : 'image', status: 'rejected', message: 'This file is empty.', extractedGpa: null, courses: [] };
  }
  if (file.size > MAX_FILE_SIZE) {
    return { id, file, kind: isPdf ? 'pdf' : 'image', status: 'rejected', message: 'Use a result document smaller than 10 MB.', extractedGpa: null, courses: [] };
  }
  if (!isPdf && !isImage) {
    return { id, file, kind: 'image', status: 'rejected', message: 'Choose a PDF, JPG, PNG, or WEBP result document.', extractedGpa: null, courses: [] };
  }

  if (isImage) {
    const diagnostics = await analyzeResultImage(file);
    let message = 'Photo ready. Isolate your exact result row below and enter your grades while viewing it side-by-side.';
    if (diagnostics?.isLowResolution || diagnostics?.isLowContrastOrBlurry) {
      message = 'This photo looks slightly dim or low-resolution. Use the row zoom tool below and double-check each grade.';
    } else if (diagnostics?.isLikelyFullSheet) {
      message = 'This looks like a full noticeboard sheet with multiple rows. Use the "Isolate My Row" sliders below so you only read your own row.';
    } else {
      message = 'Nice cropped strip! Your result row is pinned below so you can quickly confirm your courses and grades.';
    }
    return {
      id,
      file,
      kind: 'image',
      status: 'needs-review',
      message,
      extractedGpa: null,
      courses: [],
      imageDiagnostics: diagnostics,
    };
  }

  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    let text = '';
    for (let page = 1; page <= document.numPages; page += 1) {
      const content = await document.getPage(page).then(item => item.getTextContent());
      text += `${content.items.map((item: any) => item.str || '').join(' ')}\n`;
    }
    const extractedGpa = Number(text.match(GPA)?.[1]);
    const courses = readCourses(text);
    const hasGpa = Number.isFinite(extractedGpa) && extractedGpa >= 0 && extractedGpa <= 5;
    return {
      id,
      file,
      kind: 'pdf',
      status: hasGpa || courses.length ? 'needs-review' : 'rejected',
      message: hasGpa || courses.length
        ? 'Review every detail before using this result. Extracted values are not verified.'
        : 'No usable GPA or complete course result was found. Add the missing details manually or choose another document.',
      extractedGpa: hasGpa ? extractedGpa : null,
      courses,
      extractedText: text,
    };
  } catch {
    return {
      id,
      file,
      kind: 'pdf',
      status: 'rejected',
      message: 'This PDF could not be read. It may be corrupted, password protected, or image-only. You can still enter the result manually.',
      extractedGpa: null,
      courses: [],
    };
  }
}
