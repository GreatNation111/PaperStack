import type { DrillQuestion, FollowUp, PastQuestion, QuickReplyId, SamplePaper, SimilarHit, StackyMood } from './types';

const gspDenotation: PastQuestion = {
  id: 'gsp-denotation',
  courseCode: 'GSP 101',
  courseTitle: 'The Use of English',
  number: '1',
  marks: 10,
  years: ['2019', '2021', '2023'],
  prompt:
    'With one example each, distinguish between denotation and connotation. (10 marks)',
  steps: [
    {
      id: 'dictionary',
      title: 'Start with the dictionary',
      body: 'Denotation is the direct meaning, the one a dictionary records. For home, the denotation is the place where a person lives.',
    },
    {
      id: 'feeling',
      title: 'Then name the feeling',
      body: 'Connotation is the extra attitude a word carries in a particular sentence. In a hostel essay, home can suggest safety, or it can suggest somewhere a student misses during the semester.',
    },
    {
      id: 'examples',
      title: 'One campus example each',
      body: 'Denotation: "A hostel is a building where students live." Connotation: "When Tunde called the hostel home, he meant he finally felt safe on campus." Two lines. Then stop.',
    },
    {
      id: 'close',
      title: 'The sentence that collects the marks',
      body: 'Close with this: a writer chooses a word for its connotation, not only its denotation. Markers look for that sentence. It shows you know the choice is the point of the question.',
    },
  ],
  why: [
    'Put the plain meaning first so the marker can see you are not mixing the two terms.',
    'Connotation changes with the sentence. A glossary line with no context looks memorised.',
    'GSP 101 marks the example. One clear pair from campus beats three vague ones.',
    'The last sentence is where the 10 marks usually sit. It proves you understand why a writer picked the word.',
  ],
  replies: {
    simpler:
      'Denotation is the dictionary. Connotation is the feeling around the word. Home means a place you live. Home can also feel like safety. Write one plain example, one feeling example, and stop.',
    similar:
      'GSP 101 in 2021 asked for the same pair "from everyday speech." Use mother. Denotation: a female parent. Connotation: comfort, or pressure, depending on the sentence. Same method. Do not rewrite the definitions.',
    quiz:
      'Quick check. A student writes: "Home means the place you live, but in this poem home means safety." Which half is denotation, and which is connotation? First half: denotation. Second half: connotation.',
    pidgin:
      'My guy, make I talk this one for Pidgin, no dulling.\n\nDenotation na the dictionary meaning. If I say "dog", the ordinary meaning na that animal wey dey bark. Connotation na the extra feeling wey follow the word. If person say "you be dog", e no dey talk about four legs. E dey insult.\n\nSo denotation na wetin the word mean for dictionary. Connotation na the side-talk wey the sentence carry. Examiners love this difference. Give one clean example each, then stop. You don collect the marks.',
  },
};

const gspTopic: PastQuestion = {
  id: 'gsp-topic',
  courseCode: 'GSP 101',
  courseTitle: 'The Use of English',
  number: '2',
  marks: 10,
  years: ['2020', '2023'],
  prompt: 'What is a topic sentence, and what job does it do in a paragraph? (10 marks)',
  steps: [
    {
      id: 'define',
      title: 'Say what it is',
      body: 'A topic sentence states the main idea of the paragraph. In most GSP answers it is the first sentence, though a careful writer can place it later.',
    },
    {
      id: 'job',
      title: 'Say what it does',
      body: 'It tells the marker what the rest of the paragraph is allowed to talk about. Every other sentence should support it, explain it, or give an example.',
    },
    {
      id: 'example',
      title: 'Show one',
      body: '"Regular revision of repeated questions reduces panic in exam week." The sentences after that should mention a timetable, a past paper, or a result. They should not wander into hostel gossip.',
    },
  ],
  why: [
    'Define the term before you praise it. The mark scheme has a point for the definition.',
    'The job is control. A paragraph with no topic sentence reads like a list.',
    'An example from your own revision is stronger than a definition copied from a handout.',
  ],
  replies: {
    simpler:
      'The topic sentence is the sentence that tells us the point of the paragraph. The other sentences work for it. Put it first, then give one example.',
    similar:
      'A 2020 paper asked: "Explain the qualities of a good paragraph." Lead with a topic sentence, then unity, then one example. Do not start with punctuation.',
    quiz:
      'Which sentence is the topic sentence? "Repeated questions are worth a second look. Students who revise them meet familiar wording on the day." The first sentence carries the paragraph.',
    pidgin:
      'Topic sentence na the oga of the paragraph. Na im dey tell you wetin the paragraph wan talk. The other sentences na workers. If the oga talk "repeated questions dey reduce panic", make every other line follow that talk. No branch enter gist.',
  },
};

const eduSpread: PastQuestion = {
  id: 'edu-442-sd',
  courseCode: 'EDU 442',
  courseTitle: 'Measurement and Evaluation',
  number: '4',
  marks: 10,
  years: ['2022'],
  prompt:
    'The scores of eight students in a continuous assessment are 4, 6, 6, 7, 8, 9, 10 and 14.\n\n(a) Calculate the mean.\n(b) Calculate the standard deviation.\n$$\\sigma = \\sqrt{\\dfrac{\\sum (x-\\bar{x})^{2}}{n}}$$',
  steps: [
    {
      id: 'sum',
      title: 'Add the scores first',
      body: 'Add every score before you touch the formula. $4+6+6+7+8+9+10+14 = 64$. There are $n = 8$ students.',
    },
    {
      id: 'mean',
      title: 'Share the total equally',
      body: 'The mean is the class average.\n$$\\bar{x} = \\frac{64}{8} = 8$$',
    },
    {
      id: 'gaps',
      title: 'How far is each score from 8?',
      body: 'Subtract the mean from each score: $-4,\\ -2,\\ -2,\\ -1,\\ 0,\\ 1,\\ 2,\\ 6$.',
    },
    {
      id: 'squares',
      title: 'Square the gaps so they cannot cancel',
      body: 'A student on 4 and a student on 12 are both 4 marks away. If you add $-4$ and $+4$, the spread looks like zero. Squaring keeps every gap. $16+4+4+1+0+1+4+36 = 66$.',
    },
    {
      id: 'root',
      title: 'What you write for (b)',
      body: 'Divide by $n$, then take the square root.\n$$\\sigma = \\sqrt{\\frac{66}{8}} = \\sqrt{8.25} \\approx 2.87$$\nThe mean is 8. The standard deviation is about 2.87. Most of the class sits near 8. The score of 14 is what pulls the spread wider.',
    },
  ],
  why: [
    'The formula cannot start until the total exists. Show 64, or the marker has nothing to follow.',
    'State $n$ beside the mean. Students lose the mark when they divide by 7, or by 100.',
    'Write the eight gaps in order. It is the working, not decoration.',
    'Negative gaps cancel positive ones. Squaring is the whole reason the standard deviation is not zero for a balanced class.',
    'Leave the square root in the answer. A decimal with no working looks like a guess. 2.87 from 8.25 is the defended mark.',
  ],
  replies: {
    simpler:
      'The average is 8. Add the scores to get 64, then divide by 8. The standard deviation says how spread out the class is. Here it is about 2.87. Most people scored near 8. One person scored 14. Show the addition, the division, and the square root.',
    similar:
      'EDU 442 in 2021 used the scores 5, 5, 7, 8 and 10, and asked for the mean only. Add to 35, divide by 5, the mean is 7. If part (a) says "mean", do not start the standard deviation until part (b) asks for it.',
    quiz:
      'Quick check. If all 8 students had scored 8, what would the standard deviation be? Reply with the number. Nobody left the mean, so every gap is zero, and the square root of zero is zero.',
    pidgin:
      'Oga, no shake. Mean na just the class average.\n\nAdd all the scores: 4, 6, 6, 7, 8, 9, 10, 14. E go give you 64. Na 8 students, so divide 64 by 8, you get 8. The class dey sit around 8.\n\nStandard deviation na how far people scatter from that 8. Subtract 8 from each score, square the gaps so minus no go cancel plus, add them to get 66, divide by 8, then square root. You go land around 2.87.\n\nIf everybody score 8, the scatter na zero. The 14 na the score wey pull am. Write the formula, show 64 and 66, and you don defend the marks.',
  },
};

export const SAMPLE_PAPERS: SamplePaper[] = [
  {
    id: 'gsp-101-2023',
    code: 'GSP 101',
    title: 'The Use of English',
    school: 'University of Nigeria, Nsukka',
    session: 'Second semester 2022/2023',
    level: '100 Level',
    instructions: 'Answer both questions. YABATECH candidates write this paper under the UNN affiliation.',
    questions: [gspDenotation, gspTopic],
  },
  {
    id: 'edu-442-2022',
    code: 'EDU 442',
    title: 'Measurement and Evaluation',
    school: 'YABATECH · Education',
    session: 'First semester 2021/2022',
    level: '400 Level',
    instructions: 'Show your working. A bare decimal with no total will not collect the method marks.',
    questions: [eduSpread],
  },
];

export const ALL_QUESTIONS: PastQuestion[] = SAMPLE_PAPERS.flatMap((paper) => paper.questions);

export function getQuestion(id: string): PastQuestion {
  return ALL_QUESTIONS.find((question) => question.id === id) ?? ALL_QUESTIONS[0];
}

export const QUICK_REPLIES: { id: QuickReplyId; label: string }[] = [
  { id: 'simpler', label: 'Explain simpler' },
  { id: 'similar', label: 'Show a similar question' },
  { id: 'why', label: 'Why this step?' },
  { id: 'quiz', label: 'Quiz me on this' },
  { id: 'pidgin', label: 'Say it in Pidgin' },
];

export function moodForReply(id: QuickReplyId): StackyMood {
  if (id === 'why') return 'thinking';
  if (id === 'similar') return 'idle';
  return 'happy';
}

export function quickReplyText(question: PastQuestion, id: QuickReplyId, stepIndex: number): string {
  if (id === 'why') {
    const index = Math.max(0, Math.min(stepIndex, question.why.length - 1));
    return question.why[index] ?? question.why[0];
  }
  return question.replies[id];
}

export function answerFollowUp(question: PastQuestion, input: string): FollowUp {
  const text = input.trim().toLowerCase();
  if (!text) {
    return { text: 'Ask about this paper, or tap one of the chips.', mood: 'idle', offline: false };
  }
  if (text.includes('pidgin')) return { text: question.replies.pidgin, mood: 'happy', offline: true };
  if (text.includes('simpler') || text.includes('simple') || text.includes('easy')) {
    return { text: question.replies.simpler, mood: 'happy', offline: true };
  }
  if (text.includes('similar') || text.includes('another')) {
    return { text: question.replies.similar, mood: 'idle', offline: true };
  }
  if (text.includes('why')) {
    return { text: question.why[question.why.length - 1] ?? question.why[0], mood: 'thinking', offline: true };
  }
  if (text.includes('quiz') || text.includes('test me')) {
    return { text: question.replies.quiz, mood: 'happy', offline: true };
  }
  if (question.id === 'edu-442-sd' && /\b(0|zero)\b/.test(text)) {
    return {
      text: 'Correct. If every score is the mean, every gap is zero, so the standard deviation is zero. That is the cleanest mark on this paper.',
      mood: 'happy',
      offline: true,
    };
  }
  return {
    text: 'I only carried the sample paper into this preview, so I cannot mark a fresh question yet. Ask me to explain it simpler, show a similar question, or say it in Pidgin.',
    mood: 'confused',
    offline: false,
  };
}

export const SIMILAR_HITS: SimilarHit[] = [
  { year: '2019', prompt: 'Distinguish between denotation and connotation, with one example each.' },
  { year: '2021', prompt: 'Explain denotation and connotation. Illustrate from everyday speech.' },
  { year: '2023', prompt: 'With one example each, show the difference between denotation and connotation.' },
];

export const SNAP_FOUND_HEADLINE = 'Found 3 similar past questions from GSP 101 (2019, 2021, 2023)';

export const DRILL_QUESTIONS: DrillQuestion[] = [
  {
    id: 'drill-denotation',
    prompt: 'Denotation of a word is its…',
    options: ['Dictionary meaning', 'Emotional colour', 'Position in the paragraph', 'Opposite'],
    correctIndex: 0,
    rightNote: 'Yes. Dictionary first. The feeling is connotation.',
    wrongNote: 'That one belongs to connotation, or to something else entirely. Denotation is the dictionary meaning.',
  },
  {
    id: 'drill-metaphor',
    prompt: '“The test was a mountain” uses which figure of speech?',
    options: ['Simile', 'Metaphor', 'Alliteration', 'Irony'],
    correctIndex: 1,
    rightNote: 'It says the test was a mountain, not that it was like one. Metaphor.',
    wrongNote: 'A simile would say “like a mountain.” This one claims the test is the mountain.',
  },
  {
    id: 'drill-topic',
    prompt: 'A topic sentence usually…',
    options: [
      'States the main idea of the paragraph',
      'Repeats the exam title',
      'Cites a journal',
      'Closes the essay',
    ],
    correctIndex: 0,
    rightNote: 'It holds the paragraph. The other sentences work for it.',
    wrongNote: 'It is not a citation and it is not the title. It states the paragraph’s idea.',
  },
  {
    id: 'drill-repeat',
    prompt: 'Which question showed up in GSP 101 in 2019, 2021 and 2023?',
    options: [
      'Denotation and connotation',
      'Draw the nitrogen cycle',
      'Prove the quadratic formula',
      'Name the head of department',
    ],
    correctIndex: 0,
    rightNote: 'Three different years, almost the same wording. That is the one to revise.',
    wrongNote: 'Those do not live on this paper. The one that keeps returning is denotation and connotation.',
  },
  {
    id: 'drill-connotation',
    prompt: 'Connotation is…',
    options: [
      'The extra feeling a word carries in context',
      'The part of speech',
      'A spelling rule',
      'The exam venue',
    ],
    correctIndex: 0,
    rightNote: 'Feeling, in that sentence. You have the pair.',
    wrongNote: 'Part of speech and spelling are different questions. Connotation is the feeling.',
  },
];

export function freeLimitLabel(remaining: number, limit: number): string {
  if (remaining <= 0) return `You've used today's ${limit} free explanations`;
  return `${remaining} of ${limit} free explanations left today`;
}

export function freeLimitQuip(remaining: number): string {
  if (remaining >= 2) return 'Two marks left on the house today.';
  if (remaining === 1) return 'One free mark left today.';
  return 'They reset tomorrow. Pro takes the cap off.';
}
