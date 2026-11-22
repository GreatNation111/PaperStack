import { MathText } from './MathText';
import type { PastQuestion } from './types';

interface QuestionCardProps {
  question: PastQuestion;
  onExplain: (question: PastQuestion) => void;
}

export function QuestionCard({ question, onExplain }: QuestionCardProps) {
  return (
    <article className="rounded-[24px] border border-[#E7D7B8] border-l-4 border-l-[#F59E0B] bg-[#FFFDF8] p-4 text-[#0A2540] shadow-sm dark:border-[#3A3228] dark:border-l-[#F59E0B] dark:bg-[#1C1814] dark:text-[#F6F1E7]">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#0A2540] text-xs font-black text-white dark:bg-[#4F46E5]">
          {question.number}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-black uppercase tracking-[0.14em] text-[#4F46E5]">
            {question.marks} marks
          </p>
          <div className="mt-1 overflow-x-auto font-[Merriweather,Georgia,serif]">
            <MathText text={question.prompt} />
          </div>
          {question.years.length > 0 && (
            <p className="mt-2 text-xs font-semibold text-[#0A2540]/60 dark:text-[#F6F1E7]/60">
              Seen in {question.years.join(', ')}
            </p>
          )}
        </div>
      </div>
      <button
        type="button"
        className="ai-btn mt-4 w-full bg-[#F59E0B] text-[#0A2540]"
        onClick={() => onExplain(question)}
        data-testid={`explain-${question.id}`}
      >
        Explain this
      </button>
    </article>
  );
}
