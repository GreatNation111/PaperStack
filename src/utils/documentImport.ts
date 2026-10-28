import type { Exam } from '@/hooks/useData';

function inferLevelFromCode(courseCode: string): string {
  const match = courseCode.match(/\b[A-Z]{2,5}\s*([1-5])\d{2}\b/i);
  if (match) {
    return `${match[1]}00L`;
  }
  return '100L';
}

function normalizeTime24(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  const match = trimmed.match(/^(\d{1,2})[:.](\d{2})\s*(AM|PM)?$/i);
  if (!match) return '09:00';
  let hour = Number(match[1]);
  const minute = match[2];
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hour < 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;
  return `${String(hour).padStart(2, '0')}:${minute}`;
}

export function parseTimetableText(text: string): Exam[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const results: Exam[] = [];
  const todayIso = new Date().toISOString().slice(0, 10);

  for (const line of lines) {
    const codeMatch = line.match(/\b([A-Z]{2,5}\s*\d{3})\b/i);
    if (!codeMatch) continue;
    const courseCode = codeMatch[1].toUpperCase().replace(/\s+/g, ' ');

    const dateMatch = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const date = dateMatch ? dateMatch[1] : todayIso;

    const timeMatches = [
      ...line.matchAll(/\b(\d{1,2}[:.]\d{2}\s*(?:AM|PM)?)\b/gi),
    ].map((m) => normalizeTime24(m[1]));

    const time = timeMatches[0] || '09:00';
    const endTime = timeMatches[1] || undefined;

    const cleanedTitle = line
      .replace(codeMatch[0], '')
      .replace(dateMatch?.[0] || '', '')
      .replace(/\b\d{1,2}[:.]\d{2}\s*(?:AM|PM)?\b/gi, '')
      .replace(/^[\s\-–—,:|]+|[\s\-–—,:|]+$/g, '')
      .trim();

    results.push({
      courseCode,
      title: cleanedTitle || courseCode,
      date,
      time,
      ...(endTime ? { endTime } : {}),
      level: inferLevelFromCode(courseCode),
    });
  }

  return results;
}

export async function extractExamTimetableFromFile(file: File): Promise<Exam[]> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
    }).promise;
    let fullText = '';
    for (let page = 1; page <= doc.numPages; page += 1) {
      const content = await doc.getPage(page).then((p) => p.getTextContent());
      fullText += `${content.items.map((item: any) => item.str || '').join(' ')}\n`;
    }
    return parseTimetableText(fullText);
  }

  const rawText = await file.text();
  if (file.name.toLowerCase().endsWith('.json')) {
    try {
      const parsed = JSON.parse(rawText);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item) => item && item.courseCode)
          .map((item) => ({
            courseCode: String(item.courseCode).toUpperCase().trim(),
            title: String(item.title || item.courseTitle || item.courseCode).trim(),
            date: String(item.date || new Date().toISOString().slice(0, 10)),
            time: String(item.time || item.startTime || '09:00'),
            ...(item.endTime ? { endTime: String(item.endTime) } : {}),
            level: String(item.level || inferLevelFromCode(String(item.courseCode))),
          }));
      }
    } catch {
      // Fall back to line-based parsing
    }
  }

  return parseTimetableText(rawText);
}
