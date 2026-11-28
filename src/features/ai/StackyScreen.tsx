import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { NairaAmount } from '@/app/components/NairaSymbol';
import { planById } from '@/lib/pricingPlans';
import { useLivePricing } from '@/lib/useLivePricing';
import { sampleAnswerSource, stackyCacheKey, type StackyPaperRef } from './answerSource';
import { StackyBlob } from './StackyBlob';
import { useStackyLimit } from './useStackyLimit';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';
import { useStreamingText } from './useStreamingText';

const PROMPTS = [
  'Explain question 1',
  'Which of these questions repeat?',
  'Explain it in Pidgin',
];

interface ChatLine {
  id: string;
  role: 'student' | 'stacky';
  text: string;
  stream: boolean;
  saved: boolean;
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || '';
}

function Bubble({ line, pro }: { line: ChatLine; pro: boolean }) {
  const { text, done } = useStreamingText(line.text, line.stream);
  const shown = line.stream ? text : line.text;
  if (line.role === 'student') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary px-3 py-2 text-sm font-medium leading-relaxed text-primary-foreground">
          {line.text}
        </p>
      </div>
    );
  }
  return (
    <div className="flex items-end gap-2">
      <StackyBlob size={32} mood={line.stream && !done ? 'thinking' : 'idle'} pro={pro} />
      <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-border bg-card px-3 py-2 text-sm leading-relaxed text-card-foreground">
        <p className="whitespace-pre-wrap break-words">{shown}</p>
        {line.saved && (!line.stream || done) && (
          <p className="mt-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Saved</p>
        )}
      </div>
    </div>
  );
}

export function StackyScreen({ studentName, isPro }: { studentName: string; isPro: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const paper = (location.state as { paper?: StackyPaperRef } | null)?.paper ?? null;
  const reduced = usePrefersReducedMotion();
  const limit = useStackyLimit(isPro);
  const pricing = useLivePricing();
  const semester = planById(pricing, 'semester');
  const dailyCap = isPro ? pricing.stacky.proDailyLimit : pricing.stacky.freeDailyLimit;
  const [draft, setDraft] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [inset, setInset] = useState(0);
  const idRef = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const name = firstName(studentName);
  const [lines, setLines] = useState<ChatLine[]>(() => [{
    id: 'hello',
    role: 'stacky',
    stream: !reduced,
    saved: false,
    text: paper
      ? `Ask about ${paper.code}. I can explain a question, the ones that repeat, or say it in Pidgin.`
      : `${name ? `Hi ${name}. ` : ''}Open a paper and tap Ask Stacky, or ask me here.`,
  }]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setInset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: reduced ? 'auto' : 'smooth' });
  }, [lines, reduced, blocked]);

  const send = async (raw: string) => {
    const message = raw.trim();
    if (!message || busy.current) return;
    const request = { message, paper };
    const cacheKey = stackyCacheKey(request);
    const already = limit.saved(cacheKey);
    if (!already && limit.remaining <= 0) {
      setBlocked(true);
      return;
    }
    busy.current = true;
    setDraft('');
    setBlocked(false);
    const studentId = `m${idRef.current++}`;
    const stackyId = `m${idRef.current++}`;
    setLines((current) => [
      ...current.map((line) => ({ ...line, stream: false })),
      { id: studentId, role: 'student', text: message, stream: false, saved: false },
    ]);
    try {
      const reply = already
        ? { text: already, cacheKey }
        : await sampleAnswerSource.reply(request);
      const spent = already ? { blocked: false, counted: false } : limit.spend(reply.cacheKey, reply.text);
      if (spent.blocked) {
        setBlocked(true);
        return;
      }
      setLines((current) => [
        ...current,
        { id: stackyId, role: 'stacky', text: reply.text, stream: !already && !reduced, saved: Boolean(already) || !spent.counted },
      ]);
    } finally {
      busy.current = false;
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void send(draft);
  };

  const paperChip = paper
    ? [paper.code, paper.year].filter(Boolean).join(' · ')
    : '';

  return (
    <div
      className="flex flex-col bg-background text-foreground"
      style={{ height: '100dvh', paddingBottom: 'calc(8rem + env(safe-area-inset-bottom, 0px) + ' + inset + 'px)' }}
      data-testid="stacky-screen"
    >
      <header
        className="flex items-center gap-2 border-b border-border px-3 py-2"
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
      >
        {paper ? (
          <button type="button" onClick={() => navigate(-1)} className="grid size-11 shrink-0 place-items-center rounded-full text-foreground" aria-label="Back">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
        ) : (
          <StackyBlob size={40} pro={isPro} />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-bold">{name && !paper ? `Hi ${name}` : 'Stacky'}</h1>
          <p className="truncate text-xs font-medium text-secondary" data-testid="stacky-limit">{limit.label}</p>
        </div>
      </header>

      {paperChip && (
        <div className="px-4 pt-3">
          <p className="inline-flex max-w-full truncate rounded-full bg-muted px-3 py-1 text-xs font-semibold text-foreground" data-testid="paper-chip">
            {paperChip}
          </p>
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {lines.map((line) => <Bubble key={line.id} line={line} pro={isPro} />)}
        <div ref={endRef} />
      </div>

      {blocked && (
        <div className="mx-4 mb-2 rounded-2xl border border-border bg-card p-3" data-testid="stacky-limit-sheet">
          <p className="text-sm font-semibold">{`That's your ${dailyCap} for today`}</p>
          <p className="mt-1 text-sm text-secondary">They come back tomorrow.</p>
          <div className="mt-3 flex gap-2">
            {!isPro && semester && (
              <button type="button" onClick={() => navigate('/premium?reason=stacky')} className="h-11 flex-1 rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                {semester.name} · <NairaAmount amount={semester.amount} />
              </button>
            )}
            <button type="button" onClick={() => setBlocked(false)} className="h-11 flex-1 rounded-full bg-muted text-sm font-semibold text-foreground">
              Not now
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 px-4 pb-2">
        {PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => void send(prompt)}
            className="max-w-full rounded-full border border-border bg-card px-3 py-2 text-left text-xs font-semibold leading-snug text-foreground"
          >
            {prompt}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="flex items-center gap-2 px-4 pb-2">
        <label className="sr-only" htmlFor="stacky-ask">Ask Stacky</label>
        <input
          id="stacky-ask"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={paper ? `Ask about ${paper.code}` : 'Ask Stacky'}
          enterKeyHint="send"
          autoComplete="off"
          className="h-12 min-w-0 flex-1 rounded-full border border-border bg-card px-4 text-base text-foreground outline-none focus:border-primary"
        />
        <button type="submit" disabled={!draft.trim()} aria-label="Send" className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 12h12M13 6l6 6-6 6" /></svg>
        </button>
      </form>
    </div>
  );
}
