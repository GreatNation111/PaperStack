const EXTRACTION_MODEL = process.env.GEMINI_EXTRACTION_MODEL || 'gemini-3.8-flash';
const MATCH_MODEL = process.env.GEMINI_MATCH_MODEL || 'gemini-3.8-flash';
const GEMINI_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS || 180000);
const INLINE_PDF_LIMIT_BYTES = 8 * 1024 * 1024;

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = GEMINI_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      throw new Error(`Gemini timed out after ${Math.round(timeoutMs / 1000)}s.`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function getGeminiKey() {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
}

export function getRepeatedQuestionsAiConfig() {
  const apiKey = getGeminiKey();
  return {
    configured: Boolean(apiKey),
    provider: 'google_gemini',
    extractionModel: EXTRACTION_MODEL,
    matchModel: MATCH_MODEL,
  };
}

const extractionSchema = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['extracted', 'unreadable'] },
    reason: { type: 'string' },
    pageCount: { type: 'integer' },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          questionNumber: { type: 'string' },
          pageNumber: { type: 'integer' },
          questionText: { type: 'string' },
          hasDiagram: { type: 'boolean' },
          subquestions: { type: 'array', items: { type: 'string' } },
        },
        required: ['questionNumber', 'questionText'],
      },
    },
  },
  required: ['status', 'questions'],
};

const matchSchema = {
  type: 'object',
  properties: {
    groups: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          classification: { type: 'string', enum: ['exact', 'near', 'related'] },
          confidence: { type: 'number' },
          questionIds: { type: 'array', items: { type: 'string' } },
          canonicalText: { type: 'string' },
          rationale: { type: 'string' },
        },
        required: ['classification', 'confidence', 'questionIds', 'canonicalText'],
      },
    },
  },
  required: ['groups'],
};

async function geminiGenerateJson(params: {
  model: string;
  parts: Array<Record<string, unknown>>;
  schema: Record<string, unknown>;
  timeoutMs?: number;
}) {
  const apiKey = getGeminiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const response = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${params.model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: params.parts }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 16384,
          responseMimeType: 'application/json',
          responseSchema: params.schema,
          thinkingConfig: { thinkingLevel: 'low' },
        },
      }),
    },
    params.timeoutMs ?? GEMINI_TIMEOUT_MS
  );

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error?.message || `Gemini request failed (${response.status})`;
    throw new Error(message);
  }

  const text = payload?.candidates?.[0]?.content?.parts
    ?.filter((part: any) => !part.thought && part.text)
    .map((part: any) => part.text)
    .join('\n') || '';
  if (!text) throw new Error('Gemini returned an empty response.');
  return JSON.parse(text);
}

async function uploadPdfToGemini(bytes: Buffer, displayName: string, timeoutMs = GEMINI_TIMEOUT_MS) {
  const apiKey = getGeminiKey();
  const started = Date.now();
  const remaining = () => Math.max(5000, timeoutMs - (Date.now() - started));
  const start = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${apiKey}`,
    {
      method: 'POST',
      headers: {
        'X-Goog-Upload-Protocol': 'resumable',
        'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length': String(bytes.length),
        'X-Goog-Upload-Header-Content-Type': 'application/pdf',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ file: { display_name: displayName } }),
    },
    Math.min(10000, remaining())
  );

  const uploadUrl = start.headers.get('x-goog-upload-url');
  if (!uploadUrl) throw new Error('Gemini file upload did not return an upload URL.');

  const uploaded = await fetchWithTimeout(uploadUrl, {
    method: 'POST',
    headers: {
      'Content-Length': String(bytes.length),
      'X-Goog-Upload-Offset': '0',
      'X-Goog-Upload-Command': 'upload, finalize',
    },
    body: new Uint8Array(bytes),
  }, remaining());
  const fileInfo = await uploaded.json();
  if (!fileInfo?.file?.uri) throw new Error('Gemini file upload did not return a file URI.');
  return fileInfo.file as { uri: string; name: string; mimeType?: string };
}

export async function extractQuestionsFromPdf(params: {
  pdfBytes: Buffer;
  paperTitle: string;
  courseCode: string;
  academicYear?: string;
  examType?: string;
  timeoutMs?: number;
}) {
  const timeoutMs = params.timeoutMs ?? GEMINI_TIMEOUT_MS;
  const prompt = {
    text: `You are extracting examination questions from a university past-question PDF for ${params.courseCode}${params.academicYear ? ` (${params.academicYear})` : ''}${params.examType ? `, ${params.examType}` : ''}.

Rules:
- Extract every distinct examination question. Preserve numbering and subquestions.
- Keep mathematical notation in the question text, using LaTeX if needed.
- Record the page number where the question begins.
- Set hasDiagram true if the question depends on a figure, circuit, graph or image.
- If the PDF is blank, corrupted, or too poorly scanned to read, return status "unreadable" and an empty questions array.
- Do not invent questions. Do not summarise. Do not group by topic.
- Do not treat two questions as the same just because they share a topic.`,
  };

  if (params.pdfBytes.length <= INLINE_PDF_LIMIT_BYTES) {
    return geminiGenerateJson({
      model: EXTRACTION_MODEL,
      schema: extractionSchema,
      timeoutMs,
      parts: [
        prompt,
        {
          inlineData: {
            mimeType: 'application/pdf',
            data: params.pdfBytes.toString('base64'),
          },
        },
      ],
    });
  }

  const started = Date.now();
  const file = await uploadPdfToGemini(params.pdfBytes, params.paperTitle || params.courseCode, timeoutMs);
  return geminiGenerateJson({
    model: EXTRACTION_MODEL,
    schema: extractionSchema,
    timeoutMs: Math.max(8000, timeoutMs - (Date.now() - started)),
    parts: [
      prompt,
      {
        fileData: {
          mimeType: 'application/pdf',
          fileUri: file.uri,
        },
      },
    ],
  });
}

export async function extractQuestionsFromRichText(params: {
  richText: string;
  paperTitle: string;
  courseCode: string;
  timeoutMs?: number;
}) {
  return geminiGenerateJson({
    model: EXTRACTION_MODEL,
    schema: extractionSchema,
    timeoutMs: params.timeoutMs,
    parts: [
      {
        text: `Extract examination questions from this paper text for ${params.courseCode} (${params.paperTitle}). Follow the same rules as PDF extraction. Return JSON only.\n\n${params.richText.slice(0, 80000)}`,
      },
    ],
  });
}

export async function classifyRepeatCandidates(
  candidates: Array<{ id: string; questionText: string; questionNumber?: string; academicYear?: string }>,
  timeoutMs?: number
) {
  if (candidates.length < 2) return { groups: [] };
  return geminiGenerateJson({
    model: MATCH_MODEL,
    schema: matchSchema,
    timeoutMs,
    parts: [
      {
        text: `Compare these examination questions from the SAME course. Identify only true repeats.

Exact: identical or substantially identical wording and requirements.
Near: minor wording changes, but the same question / essentially the same answer.
Related: similar topic, but not a repeated question. Related groups must not be treated as repeats.

Be conservative. Accuracy matters more than volume. Only group questions that a student would recognise as the same exam question appearing again. Never group merely because they share a topic.

Return groups with 2 or more questionIds. Ignore singletons.

Questions:
${JSON.stringify(candidates, null, 2)}`,
      },
    ],
  });
}
