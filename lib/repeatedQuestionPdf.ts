import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { extractQuestionsFromPages, type ExtractedQuestion, type PageText } from './repeatedQuestionExtract.js';

export interface PdfExtraction {
  status: 'extracted' | 'unreadable' | 'failed';
  reason: string | null;
  method: 'pdftext' | 'ocr' | 'none';
  pageCount: number;
  questions: ExtractedQuestion[];
  textLength: number;
  quality: number;
}

function textQuality(text: string): number {
  const letters = (text.match(/[A-Za-z]/g) || []).length;
  if (letters < 40) return 0;
  const weird = (text.match(/[~^_|\\`¬]/g) || []).length;
  return Math.max(0, Math.min(1, 1 - weird / letters));
}

function runCommand(command: string, args: string[], timeoutMs = 90000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`${command} timed out.`));
    }, timeoutMs);
    child.stdout.on('data', (chunk) => stdout.push(Buffer.from(chunk)));
    child.stderr.on('data', (chunk) => stderr.push(Buffer.from(chunk)));
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        code: code ?? 1,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
      });
    });
  });
}

async function commandExists(command: string): Promise<boolean> {
  try {
    const result = await runCommand('which', [command], 5000);
    return result.code === 0 && Boolean(result.stdout.trim());
  } catch {
    return false;
  }
}

function itemsToLines(items: Array<{ str?: string; transform?: number[]; width?: number; height?: number }>): string {
  const rows: Array<{ y: number; h: number; parts: Array<{ x: number; end: number; str: string; h: number }> }> = [];
  for (const item of items) {
    const str = String(item.str || '');
    if (!str || !item.transform) continue;
    const x = item.transform[4];
    const y = item.transform[5];
    const h = Math.hypot(item.transform[2] || 0, item.transform[3] || 0) || item.height || 10;
    let row = rows.find((candidate) => Math.abs(candidate.y - y) < Math.max(h, candidate.h) * 0.6);
    if (!row) {
      row = { y, h, parts: [] };
      rows.push(row);
    }
    const width = item.width || str.length * h * 0.45;
    row.parts.push({ x, end: x + width, str, h });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((row) => {
    row.parts.sort((a, b) => a.x - b.x);
    let line = '';
    let cursor: number | null = null;
    for (const part of row.parts) {
      if (cursor == null) line += part.str;
      else if (part.x - cursor > Math.max(part.h * 0.28, 1.5)) line += ` ${part.str}`;
      else line += part.str;
      cursor = part.end;
    }
    return line;
  }).join('\n');
}

async function extractPdfJsPages(bytes: Buffer): Promise<PageText[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const document = await pdfjs.getDocument({
    data: new Uint8Array(bytes),
    disableWorker: true,
    isEvalSupported: false,
    useSystemFonts: false,
  }).promise;
  const pages: PageText[] = [];
  const limit = Math.min(document.numPages, 12);
  for (let pageNumber = 1; pageNumber <= limit; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push({
      pageNumber,
      text: itemsToLines(content.items as Array<{ str?: string; transform?: number[]; width?: number; height?: number }>),
    });
  }
  return pages;
}

async function extractPopplerPages(bytes: Buffer): Promise<PageText[]> {
  if (!(await commandExists('pdftotext'))) return [];
  const directory = await mkdtemp(join(tmpdir(), 'rq-pdf-'));
  const filePath = join(directory, 'paper.pdf');
  try {
    await import('node:fs/promises').then((fs) => fs.writeFile(filePath, bytes));
    const result = await runCommand('pdftotext', ['-layout', filePath, '-']);
    if (result.code !== 0) return [];
    const chunks = result.stdout.split('\f');
    return chunks
      .map((text, index) => ({ pageNumber: index + 1, text }))
      .filter((page) => page.text.trim())
      .slice(0, 12);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function scorePages(pages: PageText[]) {
  const text = pages.map((page) => page.text).join('\n');
  const questions = extractQuestionsFromPages(pages);
  return {
    pages,
    questions,
    textLength: (text.match(/[A-Za-z]/g) || []).length,
    quality: textQuality(text),
  };
}

async function ocrPages(bytes: Buffer): Promise<PageText[]> {
  if (!(await commandExists('pdftoppm')) || !(await commandExists('tesseract'))) {
    throw new Error('OCR tools are not installed (need pdftoppm and tesseract).');
  }
  const directory = await mkdtemp(join(tmpdir(), 'rq-ocr-'));
  const filePath = join(directory, 'paper.pdf');
  try {
    await import('node:fs/promises').then((fs) => fs.writeFile(filePath, bytes));
    const rendered = await runCommand('pdftoppm', ['-png', '-r', '200', '-f', '1', '-l', '8', filePath, join(directory, 'page')]);
    if (rendered.code !== 0) throw new Error(rendered.stderr.trim() || 'pdftoppm failed.');
    const images = (await readdir(directory)).filter((name) => name.endsWith('.png')).sort();
    const pages: PageText[] = [];
    for (let index = 0; index < images.length; index += 1) {
      const result = await runCommand('tesseract', [join(directory, images[index]), 'stdout', '-l', 'eng', '--psm', '6']);
      if (result.code !== 0 && !result.stdout.trim()) {
        throw new Error(result.stderr.trim() || 'tesseract failed.');
      }
      pages.push({ pageNumber: index + 1, text: result.stdout });
    }
    return pages;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function betterExtraction(
  current: ReturnType<typeof scorePages> & { method: PdfExtraction['method'] },
  next: ReturnType<typeof scorePages> & { method: PdfExtraction['method'] }
) {
  if (next.questions.length !== current.questions.length) return next.questions.length > current.questions.length ? next : current;
  if (next.quality !== current.quality) return next.quality > current.quality ? next : current;
  return next.textLength > current.textLength ? next : current;
}

export async function extractQuestionsFromPdfBuffer(bytes: Buffer, options?: { ocr?: boolean }): Promise<PdfExtraction> {
  const useOcr = options?.ocr !== false;
  try {
    let best = { ...scorePages(await extractPdfJsPages(bytes)), method: 'pdftext' as const };
    try {
      const poppler = scorePages(await extractPopplerPages(bytes));
      best = betterExtraction(best, { ...poppler, method: 'pdftext' });
    } catch {
      // Poppler is optional. pdf.js text is enough when the file has a text layer.
    }

    const needsOcr = best.questions.length === 0 || best.quality < 0.9 || best.textLength < 80;
    if (useOcr && needsOcr) {
      try {
        const ocr = { ...scorePages(await ocrPages(bytes)), method: 'ocr' as const };
        best = betterExtraction(best, ocr);
      } catch (error: any) {
        if (best.questions.length === 0) {
          return {
            status: 'unreadable',
            reason: error?.message || 'Scanned PDF could not be read.',
            method: 'none',
            pageCount: best.pages.length,
            questions: [],
            textLength: best.textLength,
            quality: best.quality,
          };
        }
      }
    }

    if (!best.questions.length) {
      return {
        status: best.textLength > 80 ? 'extracted' : 'unreadable',
        reason: best.textLength > 80 ? 'Text was found but no numbered questions were detected.' : 'PDF has no readable text.',
        method: best.method,
        pageCount: best.pages.length,
        questions: [],
        textLength: best.textLength,
        quality: best.quality,
      };
    }

    return {
      status: 'extracted',
      reason: null,
      method: best.method,
      pageCount: best.pages.length,
      questions: best.questions,
      textLength: best.textLength,
      quality: best.quality,
    };
  } catch (error: any) {
    return {
      status: 'failed',
      reason: error?.message || 'PDF extraction failed.',
      method: 'none',
      pageCount: 0,
      questions: [],
      textLength: 0,
      quality: 0,
    };
  }
}

export async function readPdfFile(filePath: string): Promise<Buffer> {
  return readFile(filePath);
}

export function buildGrayImagePdf(width: number, height: number, pixels: Buffer): Buffer {
  if (pixels.length !== width * height) {
    throw new Error(`Expected ${width * height} gray pixels, received ${pixels.length}.`);
  }
  const content = `q\n${width} 0 0 ${height} 0 0 cm\n/Im1 Do\nQ`;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj\n',
    `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >> endobj\n`,
    `4 0 obj << /Length ${Buffer.byteLength(content)} >> stream\n${content}\nendstream\nendobj\n`,
    `5 0 obj << /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Length ${pixels.length} >> stream\n`,
  ];
  let header = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(header));
    header += object;
  }
  const tail = '\nendstream\nendobj\n';
  const body = Buffer.concat([Buffer.from(header, 'binary'), pixels, Buffer.from(tail, 'binary')]);
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
  const trailer = Buffer.from(`${xref}trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${body.length}\n%%EOF\n`, 'binary');
  return Buffer.concat([body, trailer]);
}

export function buildSimpleTextPdf(lines: string[]): Buffer {
  const escapePdf = (value: string) => value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream = lines
    .map((line, index) => `BT /F1 12 Tf 50 ${750 - index * 16} Td (${escapePdf(line)}) Tj ET`)
    .join('\n');
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += object;
  }
  const xrefAt = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let index = 1; index < offsets.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return Buffer.from(pdf, 'binary');
}
