import { useState } from 'react';
import { AI_NAME, SAMPLE_PROFILE } from './constants';
import { StackyBlob } from './StackyBlob';
import type { StackyMood } from './types';

const MOODS: StackyMood[] = ['idle', 'thinking', 'happy', 'confused'];

const MOOD_LINE: Record<StackyMood, string> = {
  idle: `${AI_NAME} is on the desk.`,
  thinking: `${AI_NAME} is chewing the question.`,
  happy: `${AI_NAME} likes that answer.`,
  confused: `${AI_NAME} wants that one again.`,
};

interface PersonalisedCardProps {
  onStartDrill: () => void;
}

export function PersonalisedCard({ onStartDrill }: PersonalisedCardProps) {
  const [mood, setMood] = useState<StackyMood>('idle');
  const profile = SAMPLE_PROFILE;

  const cycle = () => {
    setMood((current) => MOODS[(MOODS.indexOf(current) + 1) % MOODS.length]);
  };

  return (
    <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0A2540] via-[#123056] to-[#1E3A8A] p-4 text-white shadow-lg shadow-[#0A2540]/20">
      <div className="pointer-events-none absolute -right-8 -top-10 size-36 rounded-full bg-[#F59E0B]/25 blur-2xl" />
      <div className="relative flex items-start justify-between gap-3">
        <p className="pt-1 text-[11px] font-black uppercase tracking-[0.18em] text-amber-200">On your desk</p>
        <button
          type="button"
          className="shrink-0 rounded-full"
          onClick={cycle}
          aria-label={`${MOOD_LINE[mood]} Tap to see another mood.`}
        >
          <StackyBlob mood={mood} size={72} />
        </button>
      </div>
      <h2 className="relative mt-1 text-[1.35rem] font-black leading-snug">
        Hey {profile.name}, {profile.courseCode} exam in {profile.daysToExam} days. Try the 5 questions that repeat the most?
      </h2>
      <p className="relative mt-2 text-sm font-medium text-white/75">
        {profile.courseTitle}. The UNN General Studies paper YABATECH writes.
      </p>
      <div className="relative mt-3 flex flex-wrap gap-1.5">
        {[profile.school, profile.department, profile.level].map((chip) => (
          <span key={chip} className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold">
            {chip}
          </span>
        ))}
      </div>
      <p className="relative mt-3 text-xs font-semibold text-amber-100/90">{MOOD_LINE[mood]} Tap {AI_NAME}.</p>
      <button
        type="button"
        className="ai-btn relative mt-4 w-full bg-white text-[#0A2540]"
        onClick={onStartDrill}
      >
        Start the 5
      </button>
    </section>
  );
}
