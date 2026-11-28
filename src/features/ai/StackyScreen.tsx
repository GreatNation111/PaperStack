import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { NairaAmount } from '@/app/components/NairaSymbol';
import { planById } from '@/lib/pricingPlans';
import { useLivePricing } from '@/lib/useLivePricing';
import type { StackyPaperRef } from './answerSource';
import { StackyBlob } from './StackyBlob';
import {
  acceptStackyConsent,
  forgetStackyNote,
  sendStackyFeedback,
  streamStackyChat,
  StackyApiError,
  type StackyServerEvent,
} from './stackyApi';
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
  live?: boolean;
  saved: boolean;
  quiet?: boolean;
  cacheKey?: string;
  questionId?: string;
}

interface PhotoAttachment {
  mimeType: string;
  data: string;
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || '';
}

function AnswerActions({
  onFeedback,
}: {
  onFeedback: (vote: 'up' | 'down', note: string) => Promise<void>;
}) {
  const [vote, setVote] = useState<'up' | 'down' | null>(null);
  const [note, setNote] = useState('');
  const [noted, setNoted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const choose = async (next: 'up' | 'down') => {
    if (busy || vote === next) return;
    setError('');
    setVote(next);
    if (next === 'down') return;
    setBusy(true);
    try {
      await onFeedback('up', '');
    } catch (err) {
      setVote(null);
      setError(err instanceof Error ? err.message : 'Could not save that.');
    } finally {
      setBusy(false);
    }
  };

  const saveNote = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onFeedback('down', note.trim());
      setNoted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2" data-testid="stacky-feedback">
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Good answer"
          aria-pressed={vote === 'up'}
          onClick={() => void choose('up')}
          className={`grid h-8 w-8 place-items-center rounded-full ${vote === 'up' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3zm0 0 4.2-6.2A2 2 0 0 1 14.8 6H15v5h4.2a2 2 0 0 1 2 2.3l-1 6A2 2 0 0 1 18.2 21H7" /></svg>
        </button>
        <button
          type="button"
          aria-label="Bad answer"
          aria-pressed={vote === 'down'}
          onClick={() => void choose('down')}
          className={`grid h-8 w-8 place-items-center rounded-full ${vote === 'down' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M17 13V4h3a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-3zm0 0-4.2 6.2A2 2 0 0 1 9.2 18H9v-5H4.8a2 2 0 0 1-2-2.3l1-6A2 2 0 0 1 5.8 3H17" /></svg>
        </button>
      </div>
      {vote === 'down' && !noted && (
        <div className="mt-2 flex gap-2">
          <label className="sr-only" htmlFor="stacky-correction">What should Stacky remember?</label>
          <input
            id="stacky-correction"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="What should Stacky remember?"
            maxLength={180}
            className="h-10 min-w-0 flex-1 rounded-full border border-border bg-background px-3 text-sm outline-none focus:border-primary"
          />
          <button type="button" onClick={() => void saveNote()} disabled={busy} className="h-10 shrink-0 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-40">
            Save
          </button>
        </div>
      )}
      {error && <p className="mt-1 text-[11px] font-medium text-destructive">{error}</p>}
    </div>
  );
}

function Bubble({
  line,
  pro,
  onFeedback,
}: {
  line: ChatLine;
  pro: boolean;
  onFeedback: (vote: 'up' | 'down', note: string) => Promise<void>;
}) {
  const { text, done } = useStreamingText(line.text, line.stream && !line.live);
  const shown = line.live || !line.stream ? line.text : text;
  const thinking = Boolean(line.live) || (line.stream && !done);
  const ready = line.role === 'stacky' && !line.quiet && !line.live && (!line.stream || done);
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
      <StackyBlob size={32} mood={thinking ? 'thinking' : 'idle'} pro={pro} />
      <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-border bg-card px-3 py-2 text-sm leading-relaxed text-card-foreground">
        <p className="whitespace-pre-wrap break-words">{shown}</p>
        {line.saved && ready && (
          <p className="mt-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Saved</p>
        )}
        {ready && <AnswerActions onFeedback={onFeedback} />}
      </div>
    </div>
  );
}

export function StackyScreen({ studentName, isPro }: { studentName: string; isPro: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const paper = (location.state as { paper?: StackyPaperRef } | null)?.paper ?? null;
  const reduced = usePrefersReducedMotion();
  const session = useStackyLimit(isPro);
  const pricing = useLivePricing();
  const semester = planById(pricing, 'semester');
  const pricedCap = session.isPro ? pricing.stacky.proDailyLimit : pricing.stacky.freeDailyLimit;
  const dailyCap = session.loaded ? session.limit : pricedCap;
  const [draft, setDraft] = useState('');
  const [photo, setPhoto] = useState<PhotoAttachment | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentError, setConsentError] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [inset, setInset] = useState(0);
  const idRef = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const consentRef = useRef(false);
  const name = firstName(studentName);
  const [lines, setLines] = useState<ChatLine[]>(() => [{
    id: 'hello',
    role: 'stacky',
    stream: !reduced,
    saved: false,
    quiet: true,
    text: paper
      ? `Ask about ${paper.code}. I can explain a question, the ones that repeat, or say it in Pidgin.`
      : `${name ? `Hi ${name}. ` : ''}Open a paper and tap Ask Stacky, or ask me here.`,
  }]);

  useEffect(() => {
    consentRef.current = session.consent;
  }, [session.consent]);

  useEffect(() => {
    if (session.loaded && session.enabled && !session.consent) setConsentOpen(true);
  }, [session.loaded, session.enabled, session.consent]);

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
  }, [lines, reduced, blocked, consentOpen]);

  const send = async (raw: string, options?: { consented?: boolean }) => {
    const typed = raw.trim();
    const attachment = photo;
    if ((!typed && !attachment) || busy.current) return;
    const message = typed || 'Explain this photo.';
    if (session.loaded && session.enabled && !consentRef.current && !options?.consented) {
      setPending(message);
      setConsentOpen(true);
      return;
    }
    if (!session.user) return;
    busy.current = true;
    setDraft('');
    setPhoto(null);
    setBlocked(false);
    const studentId = `m${idRef.current++}`;
    const stackyId = `m${idRef.current++}`;
    const history = lines
      .filter((line) => line.id !== 'hello' && !line.quiet && line.text.trim())
      .slice(-8)
      .map((line) => ({ role: line.role, text: line.text }));
    setLines((current) => [
      ...current.map((line) => ({ ...line, stream: false })),
      { id: studentId, role: 'student', text: message, stream: false, saved: false },
    ]);
    let live = false;
    try {
      const token = await session.user.getIdToken();
      await streamStackyChat(token, {
        message,
        paper,
        history,
        image: attachment,
      }, (event: StackyServerEvent) => {
        if (event.type === 'meta') {
          live = event.tier !== 'sample' && !event.cached;
          session.apply({
            remaining: event.remaining,
            limit: event.limit,
            isPro: event.isPro,
          });
          setLines((current) => [
            ...current,
            {
              id: stackyId,
              role: 'stacky',
              text: '',
              stream: !live && !reduced,
              live,
              saved: event.cached,
              cacheKey: event.cacheKey,
              questionId: event.questionId,
            },
          ]);
        } else if (event.type === 'delta') {
          setLines((current) => current.map((line) => (
            line.id === stackyId ? { ...line, text: line.text + event.text } : line
          )));
        } else if (event.type === 'done') {
          session.apply({ remaining: event.remaining });
          setLines((current) => current.map((line) => (
            line.id === stackyId
              ? {
                ...line,
                text: event.text,
                live: false,
                saved: event.cached,
                stream: !live && !reduced,
                cacheKey: event.cacheKey,
                questionId: event.questionId,
              }
              : line
          )));
        }
      });
    } catch (error) {
      const coded = error instanceof StackyApiError ? error : null;
      if (coded?.code === 'consent_required') {
        setLines((current) => current.filter((line) => line.id !== studentId && line.id !== stackyId));
        setPending(message);
        setConsentOpen(true);
        if (attachment) setPhoto(attachment);
      } else if (coded?.code === 'limit' || coded?.status === 429) {
        setLines((current) => current.filter((line) => line.id !== studentId && line.id !== stackyId));
        const details = coded.details;
        session.apply({
          remaining: Number(details.remaining) || 0,
          limit: Number(details.limit) || session.limit,
          isPro: Boolean(details.isPro),
          proLimit: Number(details.proLimit) || session.proLimit,
        });
        setBlocked(true);
        void session.refresh();
      } else {
        const messageText = error instanceof Error ? error.message : 'Stacky could not finish that.';
        setLines((current) => {
          const existing = current.find((line) => line.id === stackyId);
          if (existing?.text.trim()) {
            return current.map((line) => (
              line.id === stackyId
                ? { ...line, live: false, stream: false, quiet: true, text: `${line.text}\n\n${messageText}` }
                : line
            ));
          }
          return [
            ...current.filter((line) => line.id !== stackyId),
            { id: stackyId, role: 'stacky', text: messageText, stream: false, live: false, saved: false, quiet: true },
          ];
        });
        void session.refresh();
      }
    } finally {
      busy.current = false;
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void send(draft);
  };

  const acceptConsent = async () => {
    if (!session.user) return;
    setConsentError('');
    try {
      const token = await session.user.getIdToken();
      await acceptStackyConsent(token);
      consentRef.current = true;
      session.apply({ consent: true });
      setConsentOpen(false);
      const next = pending;
      setPending(null);
      if (next) void send(next, { consented: true });
    } catch (error) {
      setConsentError(error instanceof Error ? error.message : 'Could not save that. Try again.');
    }
  };

  const forget = async (noteId: string) => {
    if (!session.user) return;
    const previous = session.memory;
    session.setMemory(previous.filter((note) => note.id !== noteId));
    try {
      const token = await session.user.getIdToken();
      await forgetStackyNote(token, noteId);
    } catch {
      session.setMemory(previous);
    }
  };

  const onPhoto = (file: File | undefined) => {
    if (!file) return;
    const mimeType = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(mimeType)) return;
    if (file.size > 900_000) {
      setLines((current) => [
        ...current,
        {
          id: `m${idRef.current++}`,
          role: 'stacky',
          text: 'That photo is too big. Try one under 1 MB.',
          stream: false,
          saved: false,
          quiet: true,
        },
      ]);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const match = result.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) return;
      setPhoto({ mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1], data: match[2] });
    };
    reader.readAsDataURL(file);
  };

  const replyTo = async (line: ChatLine, vote: 'up' | 'down', note: string) => {
    if (!session.user) return;
    const token = await session.user.getIdToken();
    const result = await sendStackyFeedback(token, {
      vote,
      note,
      cacheKey: line.cacheKey,
      questionId: line.questionId,
      paperId: paper?.id || '',
    });
    if (vote === 'down' && note) session.setMemory(result.memory);
  };

  const paperChip = paper ? [paper.code, paper.year].filter(Boolean).join(' · ') : '';
  const limitCopy = session.statusError && !session.loaded ? 'Could not check today\'s explanations' : session.label;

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
          <StackyBlob size={40} pro={session.isPro} />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-bold">{name && !paper ? `Hi ${name}` : 'Stacky'}</h1>
          <p className="truncate text-xs font-medium text-secondary" data-testid="stacky-limit">{limitCopy}</p>
        </div>
      </header>

      {paperChip && (
        <div className="px-4 pt-3">
          <p className="inline-flex max-w-full truncate rounded-full bg-muted px-3 py-1 text-xs font-semibold text-foreground" data-testid="paper-chip">
            {paperChip}
          </p>
        </div>
      )}

      {session.memory.length > 0 && (
        <details className="px-4 pt-3" data-testid="stacky-memory" open={session.memory.length <= 2}>
          <summary className="cursor-pointer text-xs font-semibold text-secondary">
            Stacky remembers · {session.memory.length}
          </summary>
          <ul className="mt-2 space-y-1.5">
            {session.memory.map((note) => (
              <li key={note.id} className="flex items-start gap-2 rounded-2xl border border-border bg-card px-3 py-2">
                <p className="min-w-0 flex-1 text-xs leading-snug text-foreground">{note.text}</p>
                <button
                  type="button"
                  aria-label={`Forget: ${note.text}`}
                  onClick={() => void forget(note.id)}
                  className="grid size-7 shrink-0 place-items-center rounded-full text-secondary"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {lines.map((line) => (
          <Bubble key={line.id} line={line} pro={session.isPro} onFeedback={(vote, note) => replyTo(line, vote, note)} />
        ))}
        <div ref={endRef} />
      </div>

      {blocked && (
        <div className="mx-4 mb-2 rounded-2xl border border-border bg-card p-3" data-testid="stacky-limit-sheet">
          <p className="text-sm font-semibold">{`That's your ${dailyCap} for today`}</p>
          <p className="mt-1 text-sm text-secondary">They come back tomorrow.</p>
          <div className="mt-3 flex gap-2">
            {!session.isPro && semester && (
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

      {photo && (
        <div className="px-4 pb-2">
          <button type="button" onClick={() => setPhoto(null)} className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-foreground">
            Photo attached · remove
          </button>
        </div>
      )}

      <form onSubmit={onSubmit} className="flex items-center gap-2 px-4 pb-2">
        <input
          ref={photoRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          aria-label="Attach a photo of a question"
          onChange={(event) => {
            onPhoto(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <button type="button" aria-label="Attach a photo" onClick={() => photoRef.current?.click()} className="grid size-12 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 8h3l2-2h6l2 2h3v11H4V8z" /><circle cx="12" cy="13" r="3.5" /></svg>
        </button>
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
        <button type="submit" disabled={!draft.trim() && !photo} aria-label="Send" className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 12h12M13 6l6 6-6 6" /></svg>
        </button>
      </form>

      {consentOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="stacky-consent-title" data-testid="stacky-consent">
          <div className="w-full max-w-md rounded-3xl border border-border bg-card p-4 text-card-foreground">
            <h2 id="stacky-consent-title" className="text-base font-bold">Before you ask Stacky</h2>
            <p className="mt-2 text-sm leading-relaxed">
              Your question, the past paper on screen, and your department, level, and courses are sent to a trusted AI partner to generate the answer. PaperStack keeps short notes when you correct Stacky, and how many explanations you have used today. You can delete a note on this screen.
            </p>
            {consentError && <p className="mt-2 text-sm text-destructive">{consentError}</p>}
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => void acceptConsent()} className="h-11 flex-1 rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                Continue
              </button>
              <button type="button" onClick={() => { if (paper) navigate(-1); else navigate('/home'); }} className="h-11 flex-1 rounded-full bg-muted text-sm font-semibold text-foreground">
                Not now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
