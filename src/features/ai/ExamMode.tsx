import { useEffect, useRef, useState } from 'react';
import { DRILL_QUESTIONS } from './sampleData';
import { StackyBlob } from './StackyBlob';
import { ReadinessMeter, StreakBadge } from './chrome';
import type { StackyMood } from './types';

interface ExamModeProps {
  streak: number;
  readiness: number;
  canGrowStreak: boolean;
  onFinish: (result: { correct: number; total: number; finishedInTime: boolean; readiness: number; streak: number }) => void;
}

const TOTAL_SECONDS = 45;

export function ExamMode({ streak, readiness, canGrowStreak, onFinish }: ExamModeProps) {
  const questions = DRILL_QUESTIONS;
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<'ask' | 'feedback' | 'done'>('ask');
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [seconds, setSeconds] = useState(TOTAL_SECONDS);
  const reported = useRef(false);
  const baselineReadiness = useRef(readiness);
  const baselineStreak = useRef(streak);
  const allowStreak = useRef(canGrowStreak);
  const question = questions[index];

  useEffect(() => {
    if (phase === 'done') return;
    if (seconds <= 0) {
      setPhase('done');
      return;
    }
    const id = window.setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => window.clearTimeout(id);
  }, [phase, seconds]);

  const timedFinish = phase === 'done' && seconds > 0 && allowStreak.current;
  const projectedStreak = baselineStreak.current + (timedFinish ? 1 : 0);
  const projectedReadiness = Math.min(96, baselineReadiness.current + correct * 4);

  useEffect(() => {
    if (phase !== 'done' || reported.current) return;
    reported.current = true;
    const inTime = seconds > 0;
    onFinish({
      correct,
      total: questions.length,
      finishedInTime: inTime,
      readiness: Math.min(96, baselineReadiness.current + correct * 4),
      streak: inTime && allowStreak.current ? baselineStreak.current + 1 : baselineStreak.current,
    });
  }, [correct, onFinish, phase, questions.length, seconds]);

  const mood: StackyMood = phase === 'feedback'
    ? (picked === question.correctIndex ? 'happy' : 'confused')
    : phase === 'done'
      ? (seconds > 0 ? 'happy' : 'confused')
      : 'idle';

  const choose = (option: number) => {
    if (phase !== 'ask') return;
    setPicked(option);
    if (option === question.correctIndex) setCorrect((count) => count + 1);
    setPhase('feedback');
  };

  const next = () => {
    if (index >= questions.length - 1) {
      setPhase('done');
      return;
    }
    setIndex((value) => value + 1);
    setPicked(null);
    setPhase('ask');
  };

  const clock = `0:${seconds.toString().padStart(2, '0')}`;

  if (phase === 'done') {
    return (
      <div className="ai-screen-in space-y-4" data-testid="screen-exam-done">
        <div className="flex items-center gap-3">
          <StackyBlob mood={mood} size={72} />
          <div>
            <p className="text-xs font-black uppercase tracking-[0.16em] text-[#4F46E5]">GSP 101 drill</p>
            <h2 className="text-2xl font-black text-foreground">{correct}/{questions.length} marked</h2>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-3xl bg-[#FFF7ED] p-4 dark:bg-[#2A2118]">
            <StreakBadge days={projectedStreak} />
            <p className="mt-2 text-xs font-semibold text-muted-foreground">
              {timedFinish ? 'You kept the flame today.' : 'The flame stays where it was.'}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-3xl bg-[#EEF2FF] p-3 text-[#0A2540] dark:bg-[#1B1A33] dark:text-white">
            <ReadinessMeter value={projectedReadiness} size={64} />
            <p className="text-xs font-black leading-tight">GSP 101 readiness</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ai-screen-in" data-testid="screen-exam">
      <div className="flex items-center justify-between gap-3">
        <StreakBadge days={streak} />
        <div className="text-[#0A2540] dark:text-white">
          <ReadinessMeter value={readiness} size={58} />
        </div>
      </div>
      <div className="mt-4">
        <div className="flex items-end justify-between gap-3">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-[#4F46E5]">
            Question {index + 1} of {questions.length}
          </p>
          <p className="text-2xl font-black tabular-nums text-foreground" aria-label={`Time left ${clock}`}>{clock}</p>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full w-full origin-left bg-[#F59E0B]"
            style={{ transform: `scaleX(${seconds / TOTAL_SECONDS})` }}
          />
        </div>
      </div>
      <div className="mt-4 flex items-start gap-3">
        <StackyBlob mood={mood} size={52} />
        <h2 className="min-w-0 font-[Merriweather,Georgia,serif] text-lg font-bold leading-snug text-foreground">
          {question.prompt}
        </h2>
      </div>
      <div className="mt-4 space-y-2" role="listbox" aria-label="Answers">
        {question.options.map((option, optionIndex) => {
          const letter = String.fromCharCode(65 + optionIndex);
          const isCorrect = optionIndex === question.correctIndex;
          const isPicked = optionIndex === picked;
          const show = phase === 'feedback';
          const tone = show && isCorrect
            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10'
            : show && isPicked
              ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/10'
              : 'border-border bg-card';
          return (
            <button
              key={option}
              type="button"
              role="option"
              aria-selected={isPicked}
              disabled={phase !== 'ask'}
              onClick={() => choose(optionIndex)}
              className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left text-sm font-bold text-foreground disabled:opacity-100 ${tone}`}
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#0A2540] text-xs text-white dark:bg-[#4F46E5]">
                {letter}
              </span>
              <span className="min-w-0">{option}</span>
            </button>
          );
        })}
      </div>
      {phase === 'feedback' && (
        <div className="mt-4">
          <p className="text-sm font-semibold leading-relaxed text-foreground">
            {picked === question.correctIndex ? question.rightNote : question.wrongNote}
          </p>
          <button type="button" className="ai-btn mt-3 w-full bg-[#0A2540] text-white dark:bg-[#4F46E5]" onClick={next}>
            {index === questions.length - 1 ? 'See the mark' : 'Next question'}
          </button>
        </div>
      )}
    </div>
  );
}
