export type StackyMood = 'idle' | 'thinking' | 'happy' | 'confused';

export type QuickReplyId = 'simpler' | 'similar' | 'why' | 'quiz' | 'pidgin';

export interface WorkedStep {
  id: string;
  title: string;
  body: string;
}

export interface PastQuestion {
  id: string;
  courseCode: string;
  courseTitle: string;
  number: string;
  marks: number;
  years: string[];
  prompt: string;
  steps: WorkedStep[];
  why: string[];
  replies: Record<Exclude<QuickReplyId, 'why'>, string>;
}

export interface SamplePaper {
  id: string;
  code: string;
  title: string;
  school: string;
  session: string;
  level: string;
  instructions: string;
  questions: PastQuestion[];
}

export interface SimilarHit {
  year: string;
  prompt: string;
}

export interface DrillQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  rightNote: string;
  wrongNote: string;
}

export interface FollowUp {
  text: string;
  mood: StackyMood;
  /** Canned explanations wear the offline badge once the text has finished. */
  offline: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'student' | 'stacky';
  text: string;
  mood: StackyMood;
  offline: boolean;
}
