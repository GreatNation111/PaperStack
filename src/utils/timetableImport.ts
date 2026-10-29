import type { Exam } from '@/hooks/useData';

const COURSE_CODE = /\b([A-Z]{2,5}\s?-?\s?\d{3}[A-Z]?)\b/i;
const TIME = /\b(\d{1,2}(?::\d{2})?\s?(?:AM|PM)|\d{1,2}:\d{2})\s*(?:-|–|to)\s*(\d{1,2}(?::\d{2})?\s?(?:AM|PM)|\d{1,2}:\d{2})?\b/i;
const DATE = /\b(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?\b/;

function normalizeTime(value: string): string {
    const cleaned = value.trim().toUpperCase().replace(/\s+/g, '');
    const match = cleaned.match(/^(\d{1,2})(?::(\d{2}))?(AM|PM)?$/);
    if (!match) return value.trim();
    let hours = Number(match[1]);
    const minutes = match[2] || '00';
    if (match[3] === 'PM' && hours < 12) hours += 12;
    if (match[3] === 'AM' && hours === 12) hours = 0;
    return `${String(hours).padStart(2, '0')}:${minutes}`;
}

function normalizeDate(match: RegExpMatchArray): string {
    const year = match[3] ? Number(match[3].length === 2 ? `20${match[3]}` : match[3]) : new Date().getFullYear();
    return `${year}-${String(Number(match[2])).padStart(2, '0')}-${String(Number(match[1])).padStart(2, '0')}`;
}

export function parseTimetableText(text: string): Exam[] {
    const exams: Exam[] = [];
    for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.replace(/\s+/g, ' ').trim();
        if (!line) continue;
        const codeMatch = line.match(COURSE_CODE);
        const dateMatch = line.match(DATE);
        const timeMatch = line.match(TIME);
        if (!codeMatch || !dateMatch || !timeMatch) continue;

        const code = codeMatch[1].replace(/\s+/g, ' ').toUpperCase();
        const beforeCode = line.slice(0, codeMatch.index).trim().replace(/[|,:-]+$/, '').trim();
        const afterCode = line.slice((codeMatch.index || 0) + codeMatch[0].length).trim();
        const title = (afterCode.split(/\s{2,}|\||\t/)[0] || beforeCode || code).trim();
        const times = timeMatch[0].split(/-|–|to/i).map(normalizeTime);
        const exam: Exam = {
            courseCode: code,
            title,
            date: normalizeDate(dateMatch),
            time: times[0] || '',
            level: 'all',
            ...(times[1] ? { endTime: times[1] } : {}),
        };
        const duplicate = exams.some(item => item.courseCode === exam.courseCode && item.date === exam.date && item.time === exam.time);
        if (!duplicate) exams.push(exam);
    }
    return exams.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}

function expandCells(row: HTMLTableRowElement): HTMLTableCellElement[] {
    const cells: HTMLTableCellElement[] = [];
    for (const cell of Array.from(row.cells)) {
        const span = Number(cell.colSpan) || 1;
        for (let index = 0; index < span; index += 1) cells.push(cell);
    }
    return cells;
}

function parseDocxTimetableHtml(html: string): Exam[] {
    const document = new DOMParser().parseFromString(html, 'text/html');
    const rows = Array.from(document.querySelectorAll('table tr')) as HTMLTableRowElement[];
    if (rows.length < 3) return [];

    const dayCells = expandCells(rows[0]);
    const timeCells = expandCells(rows[1]);
    const columns = Math.max(dayCells.length, timeCells.length);
    const dates = Array.from({ length: columns }, (_, index) => {
        const match = dayCells[index]?.textContent?.match(DATE);
        return match ? normalizeDate(match) : '';
    });
    const times = Array.from({ length: columns }, (_, index) => {
        const value = timeCells[index]?.textContent?.replace(/\s+/g, ' ').trim() || '';
        const match = value.match(/(?:M|A|E)\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM)?)/i);
        return match ? normalizeTime(match[1]) : '';
    });

    const exams: Exam[] = [];
    let currentLevel = 'all';
    for (const row of rows.slice(2)) {
        const cells = expandCells(row);
        const level = cells[0]?.textContent?.replace(/\s+/g, ' ').trim();
        const hasLevelCell = Boolean(level && /\d{3}\s*LEVEL/i.test(level));
        if (hasLevelCell) currentLevel = `${level!.match(/\d{3}/)?.[0] || ''}L`;
        const cellOffset = hasLevelCell ? 1 : 0;
        for (let column = 1; column < columns; column += 1) {
            const date = dates[column];
            const time = times[column];
            if (!date || !time) continue;
            const timetableCell = cells[column - 1 + cellOffset];
            if (!timetableCell) continue;
            const cellLines = Array.from(timetableCell.querySelectorAll('p'))
                .map(line => line.textContent?.replace(/\s+/g, ' ').trim() || '')
                .filter(Boolean);
            for (const line of cellLines) {
                const codeMatch = line.match(COURSE_CODE);
                if (!codeMatch) continue;
                const courseCode = line.replace(/\s+/g, ' ').replace(/\s*\(\s*\d+\s*\)\s*$/, '').trim().toUpperCase();
                const key = `${courseCode}|${date}|${time}|${currentLevel}`;
                if (exams.some(item => `${item.courseCode}|${item.date}|${item.time}|${item.level}` === key)) continue;
                exams.push({ courseCode, title: '', date, time, level: currentLevel });
            }
        }
    }
    return exams.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}

export async function extractTimetableExams(file: File): Promise<Exam[]> {
    const extension = file.name.toLowerCase().split('.').pop();
    if (extension === 'pdf') {
        const { getConfiguredPdfJs, getPageTextContent } = await import('./pdfjsConfig');
        const pdfjs = await getConfiguredPdfJs();
        const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
        const lines: string[] = [];
        for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
            const page = await document.getPage(pageNumber);
            const content = await getPageTextContent(page);
            const rows: { y: number; x: number; text: string }[] = [];
            for (const item of content.items) {
                if (!('str' in item) || !item.str.trim()) continue;
                const transform = 'transform' in item ? item.transform : [];
                const x = typeof transform?.[4] === 'number' ? transform[4] : 0;
                const y = typeof transform?.[5] === 'number' ? transform[5] : 0;
                const row = rows.find(candidate => Math.abs(candidate.y - y) < 3);
                if (row) row.text += ` ${item.str}`;
                else rows.push({ y, x, text: item.str });
            }
            lines.push(...rows.sort((a, b) => b.y - a.y || a.x - b.x).map(row => row.text));
        }
        return parseTimetableText(lines.join('\n'));
    }
    if (extension === 'docx') {
        const mammoth = await import('mammoth');
        const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
        const structuredRows = parseDocxTimetableHtml(result.value);
        if (structuredRows.length) return structuredRows;
        const fallback = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
        return parseTimetableText(fallback.value);
    }
    throw new Error('Choose a PDF timetable. DOCX is also supported for older official schedules.');
}
