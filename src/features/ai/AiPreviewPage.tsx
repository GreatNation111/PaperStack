import { useCallback, useEffect, useRef, useState } from 'react';
import { SITE_NAME } from '@/lib/siteConfig';
import { ChatScreen } from './ChatScreen';
import {
  FreeLimitBar,
  ReadinessMeter,
  ScreenHeader,
  StreakBadge,
  ThemeToggle,
} from './chrome';
import {
  AI_NAME,
  FREE_EXPLANATION_LIMIT,
  SAMPLE_EXPLANATIONS_ALREADY_USED,
  SAMPLE_PROFILE,
} from './constants';
import { ExplanationSheet } from './ExplanationSheet';
import { ExamMode } from './ExamMode';
import { PersonalisedCard } from './PersonalisedCard';
import { ProUpsellSheet } from './ProUpsellSheet';
import { QuestionCard } from './QuestionCard';
import { getQuestion, SAMPLE_PAPERS } from './sampleData';
import { SnapQuestion } from './SnapQuestion';
import type { PastQuestion } from './types';

type Screen = 'home' | 'paper' | 'snap' | 'exam' | 'chat';

function readScreen(): Screen {
  const hash = window.location.hash.replace('#', '');
  if (hash === 'paper' || hash === 'snap' || hash === 'exam' || hash === 'chat') return hash;
  return 'home';
}

function usePaperTheme() {
  const [dark, setDark] = useState(() => localStorage.getItem('paperstack_theme') === 'dark');
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  const toggle = () => {
    setDark((current) => {
      const next = !current;
      localStorage.setItem('paperstack_theme', next ? 'dark' : 'light');
      return next;
    });
  };
  return { dark, toggle };
}

export function AiPreviewPage() {
  const { dark, toggle } = usePaperTheme();
  const [screen, setScreen] = useState<Screen>(readScreen);
  const [paperId, setPaperId] = useState(SAMPLE_PAPERS[0].id);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [proOpen, setProOpen] = useState(false);
  const [proReason, setProReason] = useState<'browse' | 'limit'>('browse');
  const [used, setUsed] = useState(SAMPLE_EXPLANATIONS_ALREADY_USED);
  const [topicId, setTopicId] = useState(SAMPLE_PAPERS[0].questions[0].id);
  const [chatFromQuestion, setChatFromQuestion] = useState(false);
  const [streak, setStreak] = useState<number>(SAMPLE_PROFILE.streakDays);
  const [readiness, setReadiness] = useState<number>(SAMPLE_PROFILE.readiness);
  const [canGrowStreak, setCanGrowStreak] = useState(true);
  const seen = useRef(new Set<string>());
  const remaining = Math.max(0, FREE_EXPLANATION_LIMIT - used);
  const paper = SAMPLE_PAPERS.find((item) => item.id === paperId) ?? SAMPLE_PAPERS[0];
  const activeQuestion = activeId ? getQuestion(activeId) : null;
  const topic = getQuestion(topicId);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${AI_NAME} preview | ${SITE_NAME}`;
    let robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const created = !robots;
    if (!robots) {
      robots = document.createElement('meta');
      robots.name = 'robots';
      document.head.appendChild(robots);
    }
    const previousRobots = robots.content;
    robots.content = 'noindex, nofollow';
    document.querySelector('link[rel="canonical"]')?.remove();
    return () => {
      document.title = previousTitle;
      if (created) robots?.remove();
      else robots.content = previousRobots;
    };
  }, []);

  useEffect(() => {
    const onPop = () => {
      setScreen(readScreen());
      setActiveId(null);
      setProOpen(false);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openChat = (fromQuestion: boolean) => {
    setChatFromQuestion(fromQuestion);
    if (!fromQuestion) setTopicId(SAMPLE_PAPERS[0].questions[0].id);
    setActiveId(null);
    setProOpen(false);
    setScreen('chat');
    if (window.location.hash !== '#chat') {
      window.history.pushState({ screen: 'chat' }, '', `${window.location.pathname}${window.location.search}#chat`);
    }
  };

  const go = (next: Screen) => {
    if (next === 'chat') {
      openChat(false);
      return;
    }
    setActiveId(null);
    setProOpen(false);
    setChatFromQuestion(false);
    setScreen(next);
    const hash = next === 'home' ? '' : `#${next}`;
    if (window.location.hash === hash) return;
    window.history.pushState({ screen: next }, '', `${window.location.pathname}${window.location.search}${hash}`);
  };

  const openQuestion = (question: PastQuestion) => {
    if (!seen.current.has(question.id) && used >= FREE_EXPLANATION_LIMIT) {
      setProReason('limit');
      setProOpen(true);
      return;
    }
    setTopicId(question.id);
    if (!seen.current.has(question.id)) {
      seen.current.add(question.id);
      setUsed((count) => count + 1);
    }
    setActiveId(question.id);
  };

  const onDrillFinish = useCallback((result: { finishedInTime: boolean; readiness: number; streak: number }) => {
    setReadiness((current) => Math.max(current, result.readiness));
    if (result.finishedInTime) {
      setCanGrowStreak(false);
      setStreak((current) => Math.max(current, result.streak));
    }
  }, []);

  const openChatFromQuestion = () => openChat(true);

  const chatLayout = screen === 'chat';

  return (
    <div
      className={`ai-preview ai-desk bg-background font-[Inter,system-ui,sans-serif] text-foreground ${chatLayout ? 'flex h-dvh flex-col overflow-hidden' : 'min-h-dvh'}`}
      data-testid={`screen-${screen}`}
    >
      <ScreenHeader
        eyebrow={screen === 'home' ? 'Preview' : AI_NAME}
        title={screen === 'home' ? 'PaperStack' : screen === 'paper' ? "Today's paper" : screen === 'snap' ? 'Snap a question' : screen === 'exam' ? 'Exam drill' : `Ask ${AI_NAME}`}
        onBack={screen === 'home' ? undefined : () => go('home')}
        trailing={<ThemeToggle dark={dark} onToggle={toggle} />}
      />
      <div className={`ai-gutter ${chatLayout ? 'flex min-h-0 flex-1 flex-col pt-2' : 'space-y-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2'}`}>
        {screen === 'home' && (
          <div className="ai-screen-in space-y-4">
            <PersonalisedCard onStartDrill={() => go('exam')} />
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-3xl bg-[#FFF7ED] p-4 dark:bg-[#2A2118]">
                <StreakBadge days={streak} />
                <p className="mt-2 text-xs font-semibold text-muted-foreground">You revised yesterday.</p>
              </div>
              <div className="flex items-center gap-2 rounded-3xl bg-[#EEF2FF] p-3 text-[#0A2540] dark:bg-[#1B1A33] dark:text-white">
                <ReadinessMeter value={readiness} size={64} />
                <p className="min-w-0 text-xs font-black leading-tight">{SAMPLE_PROFILE.courseCode} readiness</p>
              </div>
            </div>
            <FreeLimitBar remaining={remaining} limit={FREE_EXPLANATION_LIMIT} onSeePro={() => { setProReason('browse'); setProOpen(true); }} />
            <div className="grid grid-cols-2 gap-2">
              <ActionTile testId="go-paper" title="Today's paper" note="GSP 101, plus a worked EDU 442" onClick={() => go('paper')} />
              <ActionTile testId="go-snap" title="Snap a question" note="Camera or a photo" onClick={() => go('snap')} />
              <ActionTile testId="go-exam" title="Exam drill" note="45 seconds, five repeats" onClick={() => go('exam')} />
              <ActionTile testId="go-chat" title={`Ask ${AI_NAME}`} note="Full-screen follow-up" onClick={() => go('chat')} />
            </div>
            <p className="text-center text-xs font-medium text-muted-foreground">
              Sample desk only. {AI_NAME} is not calling a model, and nothing is saved to your account.
            </p>
          </div>
        )}

        {screen === 'paper' && (
          <div className="ai-screen-in space-y-4" data-testid="screen-paper">
            <div className="grid grid-cols-2 gap-2">
              {SAMPLE_PAPERS.map((item) => {
                const selected = item.id === paper.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    data-testid={`paper-${item.code.toLowerCase().replace(/\s+/g, '-')}`}
                    className={`min-h-12 rounded-2xl px-2 text-sm font-black ${selected ? 'bg-[#0A2540] text-white dark:bg-[#4F46E5]' : 'border border-border bg-card text-foreground'}`}
                    onClick={() => setPaperId(item.id)}
                  >
                    {item.code}
                  </button>
                );
              })}
            </div>
            <div className="rounded-[24px] border border-border bg-card p-4">
              <p className="text-[11px] font-black uppercase tracking-[0.16em] text-[#4F46E5]">{paper.school}</p>
              <h2 className="mt-1 text-xl font-black leading-tight text-foreground">{paper.code} · {paper.title}</h2>
              <p className="mt-1 text-xs font-semibold text-muted-foreground">{paper.session} · {paper.level}</p>
              <p className="mt-3 text-sm leading-relaxed text-foreground/80">{paper.instructions}</p>
            </div>
            <FreeLimitBar remaining={remaining} limit={FREE_EXPLANATION_LIMIT} onSeePro={() => { setProReason('browse'); setProOpen(true); }} />
            {paper.questions.map((question) => (
              <QuestionCard key={question.id} question={question} onExplain={openQuestion} />
            ))}
          </div>
        )}

        {screen === 'snap' && (
          <SnapQuestion onExplain={() => openQuestion(getQuestion('gsp-denotation'))} />
        )}

        {screen === 'exam' && (
          <ExamMode
            streak={streak}
            readiness={readiness}
            canGrowStreak={canGrowStreak}
            onFinish={onDrillFinish}
          />
        )}

        {screen === 'chat' && (
          <ChatScreen key={`${topic.id}-${chatFromQuestion ? 'q' : 'home'}`} topic={topic} fromQuestion={chatFromQuestion} />
        )}
      </div>

      {activeQuestion && (
        <ExplanationSheet
          question={activeQuestion}
          remaining={remaining}
          limit={FREE_EXPLANATION_LIMIT}
          onClose={() => setActiveId(null)}
          onFollowUp={openChatFromQuestion}
        />
      )}
      {proOpen && <ProUpsellSheet reason={proReason} onClose={() => setProOpen(false)} />}
    </div>
  );
}

function ActionTile({ title, note, onClick, testId }: { title: string; note: string; onClick: () => void; testId: string }) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className="ai-tile min-h-[104px] rounded-[24px] border border-border bg-card p-4 text-left shadow-sm"
    >
      <span className="block text-sm font-black leading-tight text-foreground">{title}</span>
      <span className="mt-1 block text-xs font-medium leading-snug text-muted-foreground">{note}</span>
      <span className="ai-tile-arrow mt-3 block text-sm font-black text-[#4F46E5]">Open</span>
    </button>
  );
}

export default AiPreviewPage;
