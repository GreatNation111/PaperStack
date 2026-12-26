import { Calendar, ChevronRight, Clock3, Crown, LockKeyhole, MapPin } from 'lucide-react';
import { ExamPlannerSkeleton } from './LoadingSkeleton';
import { PlannerWaves } from './PlannerWaves';
import { formatExamTimeRange, getSampleProTimetableEvents, type UnifiedTimetableItem } from '@/utils/timetable';

interface HomeExamPlannerCardProps {
  isPremium: boolean;
  profileLoading: boolean;
  timetableLoading: boolean;
  hasDepartment: boolean;
  now: Date;
  exam: UnifiedTimetableItem | null;
  more: UnifiedTimetableItem[];
  examPaperCounts: Record<string, number>;
  onOpen: () => void;
  onOpenMore: () => void;
  onUpgrade: () => void;
}

const formatCategoryLabel = (category?: string) => {
    if (!category || category === 'exam') return null;
    return category.charAt(0).toUpperCase() + category.slice(1);
};

const formatReadableDate = (dateStr: string) => {
    try {
      const parsed = new Date(`${dateStr}T12:00:00`);
      if (Number.isNaN(parsed.getTime())) return dateStr;
      return parsed.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return dateStr;
    }
};

/** Explicitly illustrative examples reused from the existing Pro preview.
 * No personal schedules, countdowns, or actual exam dates enter this card. */
function SampleTimetablePreview({ now }: { now: Date }) {
  const events = getSampleProTimetableEvents(now).slice(0, 2);
  return (
    <div className="folio-sample-preview ps-reveal">
      <span className="folio-sample-disclaimer">
        <LockKeyhole size={14} aria-hidden="true" /> Sample only · not your timetable
      </span>
      {events.map((event) => (
        <div className="folio-sample-event" key={event.id}>
          <div className="folio-sample-heading">
            <strong>{event.courseCode}</strong>
            <span className="folio-sample-badge">Sample</span>
          </div>
          <span className="folio-sample-title">{event.title.replace(/\s+\(Sample\)$/, '')}</span>
          <span className="folio-sample-meta">
            <span><Clock3 size={12} aria-hidden="true" /> {formatExamTimeRange({ time: event.startTime, endTime: event.endTime })}</span>
            {event.venue && <span><MapPin size={12} aria-hidden="true" /> {event.venue}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

export function HomeExamPlannerCard({
  isPremium, profileLoading, timetableLoading, hasDepartment, now,
  exam, more, examPaperCounts, onOpen, onOpenMore, onUpgrade,
}: HomeExamPlannerCardProps) {
  return (
    <section className="folio-exam" aria-label="Exam planner">
      <PlannerWaves />
      <button
        type="button"
        onClick={onOpen}
      >
        <span className="folio-cap">
          <Calendar size={16} />
          {isPremium ? 'Exam planner' : 'Timetable preview'}
          <ChevronRight size={19} />
        </span>
        {profileLoading || (isPremium && timetableLoading) ? (
          <div role="status" aria-busy="true">
            <span className="sr-only">Checking dates</span>
            <ExamPlannerSkeleton />
          </div>
        ) : !isPremium ? (
          <SampleTimetablePreview now={now} />
        ) : exam ? (
          <div className="ps-reveal" style={{ display: 'grid', gap: 4 }}>
            <strong>
              {exam.courseCode}
              {exam.source === 'personal' && formatCategoryLabel(exam.category) && (
                <em className="folio-cat">{formatCategoryLabel(exam.category)}</em>
              )}
              <small>{exam.countdownLabel}</small>
            </strong>
            <span>{exam.title}</span>
            <span className="folio-meta">
              {formatReadableDate(exam.date)} ·{' '}
              {formatExamTimeRange({ time: exam.startTime, endTime: exam.endTime })}
              {exam.venue && ` · ${exam.venue}`}
            </span>
            {exam.notes && <span className="folio-notes">{exam.notes}</span>}
          </div>
        ) : !hasDepartment ? (
          <div className="ps-reveal">
            <strong>Set your department</strong>
          </div>
        ) : (
          <div className="ps-reveal" style={{ display: 'grid', gap: 4 }}>
            <strong>No upcoming exams</strong>
            <span>Add a class or study session to your planner</span>
          </div>
        )}
      </button>
      {!isPremium && !profileLoading && (
        <button className="folio-pro" onClick={onUpgrade}>
          <Crown size={15} /> Unlock Pro timetable
        </button>
      )}
      {isPremium && exam && (
        <div className="folio-next">
          {exam.optionBadge && <span>{exam.optionBadge}</span>}
          {exam.isOverridden && <span>Customized</span>}
          {examPaperCounts[exam.courseCode?.trim().toUpperCase()] > 0 && (
            <span>{examPaperCounts[exam.courseCode.trim().toUpperCase()]} past papers</span>
          )}
          {more.map((item) => (
            <button key={item.id} onClick={onOpenMore}>
              {item.courseCode} · {formatReadableDate(item.date)} ·{' '}
              {formatExamTimeRange({ time: item.startTime, endTime: item.endTime })}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
