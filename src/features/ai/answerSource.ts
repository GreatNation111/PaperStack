export interface StackyPaperRef {
  id: string;
  code: string;
  title?: string;
  year?: string;
  semester?: string;
  courseId?: string;
  departmentId?: string;
}

export interface StackyRequest {
  message: string;
  paper?: StackyPaperRef | null;
}

export interface StackyReply {
  /** Same question and paper always share a key, so a saved answer is free to open again. */
  cacheKey: string;
  text: string;
}

/**
 * Offline sample answers. The live tutor is `/api/stacky-chat`.
 * The server uses this source only when STACKY_ENABLED is off.
 */
export interface StackyAnswerSource {
  reply(request: StackyRequest): Promise<StackyReply>;
}

export function stackyCacheKey(request: StackyRequest): string {
  const paper = (request.paper?.id || request.paper?.code || 'general').trim().toLowerCase();
  const message = request.message.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${paper}::${message}`;
}

function paperLabel(paper?: StackyPaperRef | null): string {
  if (!paper?.code) return 'this paper';
  return paper.year ? `${paper.code} (${paper.year})` : paper.code;
}

function replyText(message: string, paper?: StackyPaperRef | null): string {
  const text = message.toLowerCase();
  const label = paperLabel(paper);
  const code = paper?.code?.toUpperCase() || '';
  const maths = code.includes('EDU') || /mean|deviation|score/.test(text);

  if (text.includes('pidgin')) {
    if (maths) {
      return 'Oga, no shake. Mean na the class average. Add the scores, then divide by how many students. For 4, 6, 6, 7, 8, 9, 10 and 14, the total na 64. Na 8 students, so the mean na 8.\n\nStandard deviation na how far people scatter from 8. Square the gaps so minus no go cancel plus, then take the square root. E land around 2.87. If everybody score 8, the scatter na zero.';
    }
    return 'My guy, make I talk am for Pidgin.\n\nDenotation na the dictionary meaning. "Dog" na that animal wey dey bark. Connotation na the extra feeling. If person say "you be dog", e no dey talk about four legs. E dey insult.\n\nGive one clean example each, then stop. You don collect the marks.';
  }

  if (text.includes('repeat') || text.includes('which of these')) {
    return `On ${label}, denotation and connotation keeps coming back. It showed up in 2019, 2021 and 2023, with almost the same wording. Revise that one first.`;
  }

  if (maths || text.includes('question 4') || text.includes('standard')) {
    return `Question on ${label}: the mean is 8. Add 4, 6, 6, 7, 8, 9, 10 and 14 to get 64, then divide by 8.\n\nThe standard deviation is about 2.87. Square each gap from 8 so the negatives do not cancel, add those squares (66), divide by 8, and take the square root.`;
  }

  if (text.includes('question 1') || text.includes('explain') || text.includes('denotation') || text.includes('simpler')) {
    return `On ${label}, denotation is the dictionary meaning. Connotation is the feeling the word carries in that sentence.\n\nHome means the place you live. In a hostel essay, home can also mean safety. Write one example of each, then say the writer chose the word for the feeling, not only the dictionary.`;
  }

  return `I can walk through ${label}. Ask me to explain question 1, name the question that repeats, or say it in Pidgin.`;
}

export const sampleAnswerSource: StackyAnswerSource = {
  async reply(request) {
    return {
      cacheKey: stackyCacheKey(request),
      text: replyText(request.message, request.paper),
    };
  },
};
