import { AI_NAME } from './constants';
import { IconCheck, IconCrown } from './icons';
import { StudySheet } from './StudySheet';
import { NairaSymbol } from '@/app/components/NairaSymbol';

const PERKS = [
  'Unlimited explanations, including the ones that return every year',
  'Marked scripts saved on this phone',
  'The repeated-question drill, open through exam week',
];

interface ProUpsellSheetProps {
  reason: 'browse' | 'limit';
  onClose: () => void;
}

export function ProUpsellSheet({ reason, onClose }: ProUpsellSheetProps) {
  const title = reason === 'limit' ? "That's today's free 3." : `Keep ${AI_NAME} for the whole semester.`;
  return (
    <StudySheet title={title} onClose={onClose} testId="pro-sheet" initialDetent="full" footer={(
      <button type="button" className="ai-btn w-full bg-[#0A2540] text-white dark:bg-[#4F46E5]" onClick={onClose}>
        Stay on the free preview
      </button>
    )}>
      <div className="space-y-4 pb-2">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-[#F59E0B] text-[#0A2540]">
            <IconCrown className="size-6" />
          </span>
          <p className="text-sm font-bold leading-snug text-[#0A2540]/80 dark:text-[#F6F1E7]/80">
            Free gives you the papers. Pro helps you prepare around them.
          </p>
        </div>
        <p className="text-[15px] leading-relaxed">
          Free marks 3 explanations a day. Enough to try the desk. Pro lets {AI_NAME} mark every question you open, keeps those scripts on this phone, and leaves the drill unlocked until the paper is over.
        </p>
        <ul className="space-y-2">
          {PERKS.map((perk) => (
            <li key={perk} className="flex items-start gap-2 text-sm font-semibold">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-[#4F46E5] text-white">
                <IconCheck className="size-3" />
              </span>
              <span>{perk}</span>
            </li>
          ))}
        </ul>
        <p className="rounded-2xl bg-[#0A2540] px-3 py-3 text-sm font-semibold leading-relaxed text-white">
          PaperStack Pro is <NairaSymbol />2,400 for a semester. This preview will not charge you. Paystack stays off until {AI_NAME} leaves the sample desk.
        </p>
      </div>
    </StudySheet>
  );
}
