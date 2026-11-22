import { useCallback, useState } from 'react';
import { AI_NAME } from './constants';
import { MathText, StreamedMath } from './MathText';
import { OfflineBadge } from './chrome';
import { moodForReply, QUICK_REPLIES, quickReplyText } from './sampleData';
import { StackyBlob } from './StackyBlob';
import { StudySheet } from './StudySheet';
import type { PastQuestion, QuickReplyId, StackyMood } from './types';

interface ReplyNote {
  id: QuickReplyId;
  text: string;
  mood: StackyMood;
}

interface ExplanationSheetProps {
  question: PastQuestion;
  remaining: number;
  limit: number;
  onClose: () => void;
  onFollowUp: () => void;
}

export function ExplanationSheet({ question, remaining, limit, onClose, onFollowUp }: ExplanationSheetProps) {
  const [visible, setVisible] = useState(1);
  const [forceAll, setForceAll] = useState(false);
  const [stepDone, setStepDone] = useState(false);
  const [replies, setReplies] = useState<ReplyNote[]>([]);
  const [replyMood, setReplyMood] = useState<StackyMood | null>(null);

  const allVisible = visible >= question.steps.length;
  const settled = forceAll || stepDone;
  const baseMood: StackyMood = allVisible && settled ? 'happy' : settled ? 'idle' : 'thinking';
  const mood = replyMood ?? baseMood;
  const stepIndex = Math.max(0, visible - 1);

  const markStepDone = useCallback(() => setStepDone(true), []);

  const nextStep = () => {
    setReplyMood(null);
    setStepDone(false);
    setVisible((current) => Math.min(question.steps.length, current + 1));
  };

  const showAll = () => {
    setForceAll(true);
    setVisible(question.steps.length);
    setStepDone(true);
    setReplyMood(null);
  };

  const onChip = (id: QuickReplyId) => {
    if (replies.some((reply) => reply.id === id)) return;
    const moodForThis = moodForReply(id);
    setReplyMood(moodForThis);
    setReplies((current) => [
      ...current,
      { id, text: quickReplyText(question, id, stepIndex), mood: moodForThis },
    ]);
  };

  const status = mood === 'thinking'
    ? `${AI_NAME} is marking this…`
    : mood === 'happy'
      ? 'Marked. Ask for another angle.'
      : 'Step ready.';

  const limitLine = remaining <= 0
    ? 'This is the last free explanation today.'
    : `${remaining} of ${limit} free explanations left today`;

  return (
    <StudySheet
      title={`${question.courseCode} · Question ${question.number}`}
      onClose={onClose}
      testId="explanation-sheet"
      pinned={(
        <div className="rounded-2xl border border-[#E7D7B8] bg-white/80 p-3 dark:border-[#3A3228] dark:bg-[#221C16]">
          <div className="mb-2 flex items-center gap-2">
            <StackyBlob mood={mood} size={40} />
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-[#4F46E5]">Pinned question</p>
              <p className="text-xs font-black">{status}</p>
              <p className="text-[11px] font-semibold text-[#0A2540]/70 dark:text-[#F6F1E7]/70">{limitLine}</p>
            </div>
          </div>
          <div className="font-[Merriweather,Georgia,serif]">
            <MathText text={question.prompt} />
          </div>
        </div>
      )}
      footer={(
        <div>
          {!allVisible && (
            <button type="button" className="ai-btn w-full bg-[#0A2540] text-white dark:bg-[#4F46E5]" onClick={nextStep}>
              Next step
            </button>
          )}
          {allVisible && (
            <button type="button" className="ai-btn w-full bg-[#4F46E5] text-white" onClick={onFollowUp} data-testid="ask-follow-up">
              Ask a follow-up
            </button>
          )}
          {!allVisible && (
            <button type="button" className="mt-1 h-11 w-full text-sm font-black text-[#4F46E5]" onClick={showAll} data-testid="show-all">
              Show all
            </button>
          )}
        </div>
      )}
    >
      <div className="space-y-3">
        {allVisible && settled && <OfflineBadge />}
        {question.steps.slice(0, visible).map((step, index) => {
          const streaming = !forceAll && index === visible - 1;
          return (
            <article key={step.id} className="rounded-2xl border border-[#E7D7B8] bg-white/75 p-3 dark:border-[#3A3228] dark:bg-[#221C16]">
              <div className="mb-1 flex items-center gap-2">
                <span className="grid size-6 place-items-center rounded-full bg-[#0A2540] text-[11px] font-black text-white dark:bg-[#4F46E5]">
                  {index + 1}
                </span>
                <h3 className="text-sm font-black">{step.title}</h3>
              </div>
              <StreamedMath text={step.body} active={streaming} onDone={streaming ? markStepDone : undefined} />
            </article>
          );
        })}
        {replies.map((reply) => (
          <article key={reply.id} className="rounded-2xl bg-[#0A2540] p-3 text-white" data-testid={`reply-${reply.id}`}>
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-200">
              {QUICK_REPLIES.find((item) => item.id === reply.id)?.label}
            </p>
            <div className="mt-1">
              <StreamedMath
                text={reply.text}
                active
                onDone={reply.id === 'why' ? () => setReplyMood('idle') : undefined}
              />
            </div>
          </article>
        ))}
        {settled && (
          <div className="flex flex-wrap gap-2 pt-1">
            {QUICK_REPLIES.map((chip) => {
              const pressed = replies.some((reply) => reply.id === chip.id);
              return (
                <button
                  key={chip.id}
                  type="button"
                  className="max-w-full rounded-full border border-[#4F46E5]/30 bg-white px-3 py-2 text-left text-sm font-bold leading-snug text-[#1E3A8A] disabled:opacity-50 dark:bg-[#221C16] dark:text-[#D9D6FF]"
                  onClick={() => onChip(chip.id)}
                  disabled={pressed}
                  aria-pressed={pressed}
                  data-testid={`quick-${chip.id}`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </StudySheet>
  );
}
