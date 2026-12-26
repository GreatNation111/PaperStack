import { StudentBack } from '@/app/components/StudentHeader';
import { isNativeApp, usesAndroidNavigation } from '@/native/platform';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { NairaAmount } from '@/app/components/NairaSymbol';
import { planById } from '@/lib/pricingPlans';
import { useLivePricing } from '@/lib/useLivePricing';
import type { StackyPaperRef } from './answerSource';
import { chatTitleFromMessage, createStackyChatId, groupStackyChats } from './chatList';
import { StackyAnswer } from './StackyAnswer';
import { StackyBlob } from './StackyBlob';
import {
  acceptStackyConsent,
  deleteStackyChat,
  forgetStackyNote,
  listStackyChats,
  openStackyChat,
  renameStackyChat,
  sendStackyFeedback,
  sendStackyReport,
  streamStackyChat,
  StackyApiError,
  type StackyChatSummary,
  type StackyServerEvent,
  type StackyStoredMessage,
} from './stackyApi';
import { useStackyLimit } from './useStackyLimit';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';
import { useStreamingText } from './useStreamingText';
import { markValueMoment } from '@/lib/growth';
import { trackPositiveMoment } from '@/lib/ratePrompt';
import { InviteFriends } from '@/app/components/InviteFriends';
import { fetchInvite, inviteMessage, nativeShare, openWhatsApp, type InviteLink } from '@/lib/growthClient';

const PROMPTS = [
  'Explain question 1',
  'Which of these questions repeat?',
  'Explain it in Pidgin',
];

const THINKING_LINES = ['Reading the paper…', 'Thinking it through…', 'Working it out…'];

const REPORT_REASONS = [
  { id: 'wrong_answer', label: 'Wrong answer' },
  { id: 'wrong_question', label: 'Wrong question' },
  { id: 'not_helpful', label: 'Not helpful' },
  { id: 'other', label: 'Something else' },
] as const;

interface ChatLine {
  id: string;
  role: 'student' | 'stacky';
  text: string;
  stream: boolean;
  live?: boolean;
  thinking?: boolean;
  saved: boolean;
  quiet?: boolean;
  cacheKey?: string;
  questionId?: string;
  tier?: string;
  model?: string;
  prompt?: string;
}

interface PhotoAttachment {
  mimeType: string;
  data: string;
}

interface ReportTarget {
  question: string;
  answer: string;
  tier: string;
  model: string;
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || '';
}

function helloText(name: string, paper: StackyPaperRef | null): string {
  const caution = 'I can make mistakes, so check anything important.';
  if (paper) return `Ask about ${paper.code}. I can explain a question, the ones that repeat, or say it in Pidgin. ${caution}`;
  return `${name ? `Hi ${name}. ` : ''}Open a paper and tap Ask Stacky, or ask me here. ${caution}`;
}

function Overlay({
  title,
  testId,
  labelledBy,
  onClose,
  children,
  footer,
  inset,
}: {
  title?: string;
  testId: string;
  labelledBy: string;
  onClose?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  inset: number;
}) {
  return (
    <div
      className="ps-stacky-overlay fixed inset-0 z-[80] flex items-end justify-center bg-black/40 sm:items-center"
      style={{
        paddingTop: 'max(1rem, var(--ps-content-top))',
        paddingLeft: '1rem',
        paddingRight: '1rem',
        paddingBottom: `calc(1rem + env(safe-area-inset-bottom, 0px) + ${isNativeApp() ? 0 : inset}px)`,
      }}
      role="presentation"
    >
      {onClose && <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        data-testid={testId}
        className="relative flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-3xl border border-border bg-card text-card-foreground"
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {title && <h2 id={labelledBy} className="text-base font-bold">{title}</h2>}
          {children}
        </div>
        {footer && <div className="shrink-0 px-4 pb-4">{footer}</div>}
      </div>
    </div>
  );
}

function ThinkingBlock({ reduced, pro }: { reduced: boolean; pro: boolean }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reduced) return undefined;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % THINKING_LINES.length), 1600);
    return () => window.clearInterval(timer);
  }, [reduced]);
  const line = reduced ? THINKING_LINES[1] : THINKING_LINES[index];
  return (
    <div className="flex items-end gap-2" data-testid="stacky-thinking">
      <StackyBlob size={32} mood="thinking" pro={pro} />
      <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-border bg-card px-3 py-2">
        <p className="text-sm font-medium text-secondary" aria-live="polite">{line}</p>
        <div className="mt-2 space-y-1.5" aria-hidden="true">
          <div className="h-2 w-40 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
          <div className="h-2 w-52 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
          <div className="h-2 w-28 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
        </div>
      </div>
    </div>
  );
}

function AnswerActions({
  text,
  onFeedback,
  onRetry,
  onReport,
}: {
  text: string;
  onFeedback: (vote: 'up' | 'down', note: string) => Promise<void>;
  onRetry: () => void;
  onReport: () => void;
}) {
  const [vote, setVote] = useState<'up' | 'down' | null>(null);
  const [note, setNote] = useState('');
  const [noted, setNoted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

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

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(''), 1600);
    } catch {
      setError('Could not copy that.');
    }
  };

  const share = async () => {
    const payload = `${text}\n\nvia PaperStack`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Stacky', text: payload });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    await copyText(payload, 'Copied');
  };

  const icon = 'grid size-8 shrink-0 place-items-center rounded-full bg-muted text-foreground';

  return (
    <div className="mt-2" data-testid="stacky-feedback">
      <div className="flex flex-nowrap items-center gap-1">
        <button type="button" title="Copy" aria-label="Copy" className={icon} onClick={() => void copyText(text, 'Copied')}>
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
        </button>
        <button type="button" title="Share" aria-label="Share" className={icon} onClick={() => void share()}>
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 16V4m0 0 4 4m-4-4-4 4" /><path d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" /></svg>
        </button>
        <button type="button" title="Retry" aria-label="Retry" className={icon} onClick={onRetry}>
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4v6h-6" /></svg>
        </button>
        <button type="button" title="Report" aria-label="Report" className={icon} onClick={onReport}>
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 21V4m0 0h11l-2 4 2 4H5" /></svg>
        </button>
        <button
          type="button"
          title="Good answer"
          aria-label="Good answer"
          aria-pressed={vote === 'up'}
          onClick={() => void choose('up')}
          className={`grid size-8 shrink-0 place-items-center rounded-full ${vote === 'up' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3zm0 0 4.2-6.2A2 2 0 0 1 14.8 6H15v5h4.2a2 2 0 0 1 2 2.3l-1 6A2 2 0 0 1 18.2 21H7" /></svg>
        </button>
        <button
          type="button"
          title="Bad answer"
          aria-label="Bad answer"
          aria-pressed={vote === 'down'}
          onClick={() => void choose('down')}
          className={`grid size-8 shrink-0 place-items-center rounded-full ${vote === 'down' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M17 13V4h3a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-3zm0 0-4.2 6.2A2 2 0 0 1 9.2 18H9v-5H4.8a2 2 0 0 1-2-2.3l1-6A2 2 0 0 1 5.8 3H17" /></svg>
        </button>
        <span className="sr-only" aria-live="polite">{copied}</span>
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
  reduced,
  onFeedback,
  onRetry,
  onReport,
}: {
  line: ChatLine;
  pro: boolean;
  reduced: boolean;
  onFeedback: (vote: 'up' | 'down', note: string) => Promise<void>;
  onRetry: () => void;
  onReport: () => void;
}) {
  const { text, done } = useStreamingText(line.text, line.stream && !line.live);
  const shown = line.live || !line.stream ? line.text : text;
  const waiting = Boolean(line.thinking) && !shown.trim();
  if (waiting) return <ThinkingBlock reduced={reduced} pro={pro} />;
  const ready = line.role === 'stacky' && !line.quiet && !line.thinking && !line.live && (!line.stream || done) && Boolean(shown.trim());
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
      <StackyBlob size={32} mood={line.live || line.thinking ? 'thinking' : 'idle'} pro={pro} />
      <div className="min-w-0 max-w-[85%] rounded-2xl rounded-bl-md border border-border bg-card px-3 py-2 text-sm leading-relaxed text-card-foreground">
        <StackyAnswer text={shown} />
        {line.saved && ready && (
          <p className="mt-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Saved</p>
        )}
        {ready && <p className="mt-2 text-[11px] leading-relaxed text-secondary">Stacky can make mistakes. Please check this.</p>}
        {ready && <AnswerActions text={shown} onFeedback={onFeedback} onRetry={onRetry} onReport={onReport} />}
      </div>
    </div>
  );
}

function paperFromChat(paper: StackyChatSummary['paper']): StackyPaperRef | null {
  if (!paper || (!paper.id && !paper.code)) return null;
  return {
    id: paper.id || '',
    code: paper.code || '',
    title: paper.title,
    year: paper.year,
    semester: paper.semester,
    courseId: paper.courseId,
    departmentId: paper.departmentId,
  };
}

function linesFromMessages(messages: StackyStoredMessage[]): ChatLine[] {
  const stored: ChatLine[] = [];
  let prompt = '';
  for (const message of messages) {
    if (!message.text.trim()) continue;
    if (message.role === 'student') {
      prompt = message.text;
      stored.push({ id: message.id, role: 'student', text: message.text, stream: false, saved: false });
      continue;
    }
    stored.push({
      id: message.id,
      role: 'stacky',
      text: message.text,
      stream: false,
      saved: false,
      cacheKey: message.cacheKey,
      questionId: message.questionId,
      tier: message.tier,
      model: message.model,
      prompt,
    });
  }
  return stored;
}

export function StackyScreen({ studentName, isPro }: { studentName: string; isPro: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const navState = location.state as { paper?: StackyPaperRef; snap?: { mimeType: string; data: string }; ask?: string } | null;
  const navPaper = navState?.paper ?? null;
  const navSnap = navState?.snap ?? null;
  const navAsk = navState?.ask || 'Explain this question.';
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
  const [consentMore, setConsentMore] = useState(false);
  const [consentError, setConsentError] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [inset, setInset] = useState(0);
  const [activePaper, setActivePaper] = useState<StackyPaperRef | null>(navPaper);
  const [chatId, setChatId] = useState<string | null>(null);
  const [chats, setChats] = useState<StackyChatSummary[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [chatQuery, setChatQuery] = useState('');
  const [renameId, setRenameId] = useState('');
  const [renameValue, setRenameValue] = useState('');
  const [confirmDelete, setConfirmDelete] = useState('');
  const [attachOpen, setAttachOpen] = useState(false);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [reportReason, setReportReason] = useState<'' | 'wrong_answer' | 'wrong_question' | 'not_helpful' | 'other'>('');
  const [reportNote, setReportNote] = useState('');
  const [reportError, setReportError] = useState('');
  const [offerHelp, setOfferHelp] = useState(false);
  const [invite, setInvite] = useState<InviteLink | null>(null);
  const idRef = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const snapSent = useRef(false);
  const consentRef = useRef(false);
  const chatRef = useRef<string | null>(null);
  const touched = useRef(false);
  const paperRef = useRef<StackyPaperRef | null>(navPaper);
  const name = firstName(studentName);
  const nameRef = useRef(name);
  nameRef.current = name;
  const [lines, setLines] = useState<ChatLine[]>(() => [{
    id: 'hello',
    role: 'stacky',
    stream: !reduced,
    saved: false,
    quiet: true,
    text: helloText(name, navPaper),
  }]);

  useEffect(() => {
    consentRef.current = session.consent;
  }, [session.consent]);

  useEffect(() => {
    paperRef.current = activePaper;
  }, [activePaper]);

  useEffect(() => {
    chatRef.current = chatId;
  }, [chatId]);

  useEffect(() => {
    if (session.loaded && session.enabled && !session.consent) setConsentOpen(true);
  }, [session.loaded, session.enabled, session.consent]);

  useEffect(() => {
    if (isNativeApp()) return undefined; // NativeShell supplies the unobscured viewport.
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const update = () => setInset(Math.abs(viewport.scale - 1) > 0.02 ? 0 : Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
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

  useEffect(() => {
    if (!session.user) return undefined;
    if (navPaper) touched.current = false;
    let cancel = false;
    const boot = async () => {
      try {
        const token = await session.user!.getIdToken();
        const list = await listStackyChats(token);
        if (cancel || touched.current) return;
        setChats(list);
        if (navPaper) {
          chatRef.current = null;
          paperRef.current = navPaper;
          setChatId(null);
          setActivePaper(navPaper);
          setLines([{
            id: 'hello',
            role: 'stacky',
            stream: !reduced,
            saved: false,
            quiet: true,
            text: helloText(nameRef.current, navPaper),
          }]);
          return;
        }
        if (!list[0]) return;
        const opened = await openStackyChat(token, list[0].id);
        if (cancel || touched.current) return;
        chatRef.current = opened.chat.id;
        paperRef.current = paperFromChat(opened.chat.paper);
        setChatId(opened.chat.id);
        setActivePaper(paperFromChat(opened.chat.paper));
        const stored = linesFromMessages(opened.messages);
        if (stored.length) setLines(stored);
      } catch {
        // The hello line still lets them ask.
      }
    };
    void boot();
    return () => {
      cancel = true;
    };
  }, [session.user, location.key, navPaper]);

  const rememberChat = (id: string, message: string) => {
    setChats((current) => {
      const existing = current.find((chat) => chat.id === id);
      const next: StackyChatSummary = {
        id,
        title: existing && existing.title !== 'New chat' ? existing.title : chatTitleFromMessage(message),
        preview: message.slice(0, 140),
        updatedAt: Date.now(),
        paper: paperRef.current,
      };
      return [next, ...current.filter((chat) => chat.id !== id)];
    });
  };

  const send = async (raw: string, options?: { consented?: boolean; image?: { mimeType: string; data: string } | null }) => {
    const typed = raw.trim();
    const attachment = options && 'image' in options ? options.image || null : photo;
    if ((!typed && !attachment) || busy.current) return;
    touched.current = true;
    const message = typed || 'Explain this photo.';
    if (session.loaded && session.enabled && !consentRef.current && !options?.consented) {
      if (attachment) setPhoto(attachment);
      setPending(message);
      setConsentOpen(true);
      return;
    }
    if (!session.user) return;
    busy.current = true;
    setDraft('');
    setPhoto(null);
    setBlocked(false);
    setAttachOpen(false);
    const nextChat = chatRef.current || createStackyChatId();
    chatRef.current = nextChat;
    setChatId(nextChat);
    const studentId = `m${idRef.current++}`;
    const stackyId = `m${idRef.current++}`;
    const history = lines
      .filter((line) => line.id !== 'hello' && !line.quiet && line.text.trim())
      .slice(-8)
      .map((line) => ({ role: line.role, text: line.text }));
    setLines((current) => [
      ...current.map((line) => ({ ...line, stream: false, thinking: false })),
      { id: studentId, role: 'student', text: message, stream: false, saved: false },
      { id: stackyId, role: 'stacky', text: '', stream: false, thinking: true, saved: false, prompt: message },
    ]);
    let live = false;
    try {
      const token = await session.user.getIdToken();
      await streamStackyChat(token, {
        message,
        paper: paperRef.current,
        history,
        image: attachment,
        chatId: nextChat,
      }, (event: StackyServerEvent) => {
        if (event.type === 'meta') {
          live = event.tier !== 'sample' && event.tier !== 'policy' && event.model !== 'paper' && !event.cached;
          if (event.chatId) {
            chatRef.current = event.chatId;
            setChatId(event.chatId);
          }
          session.apply({
            remaining: event.remaining,
            limit: event.limit,
            isPro: event.isPro,
          });
          setLines((current) => current.map((line) => (
            line.id === stackyId
              ? { ...line, thinking: true, cacheKey: event.cacheKey, questionId: event.questionId, tier: event.tier, model: event.model }
              : line
          )));
        } else if (event.type === 'delta') {
          setLines((current) => current.map((line) => (
            line.id === stackyId ? { ...line, thinking: false, live: true, text: line.text + event.text } : line
          )));
        } else if (event.type === 'done') {
          session.apply({ remaining: event.remaining });
          rememberChat(event.chatId || nextChat, message);
          if (event.text.trim()) {
            markValueMoment();
            trackPositiveMoment('stacky');
            setOfferHelp(true);
            if (session.user && !invite) {
              void session.user.getIdToken().then((token) => fetchInvite(token)).then((next) => {
                if (next) setInvite(next);
              }).catch(() => {});
            }
          }
          setLines((current) => current.map((line) => (
            line.id === stackyId
              ? {
                ...line,
                text: event.text,
                live: false,
                thinking: false,
                saved: event.cached,
                stream: !live && !reduced,
                cacheKey: event.cacheKey,
                questionId: event.questionId,
                tier: event.tier,
                model: event.model,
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
      } else if (coded?.code === 'rate') {
        const messageText = coded.message || 'Slow down a little, then ask again.';
        setLines((current) => current.map((line) => (
          line.id === stackyId
            ? { ...line, text: messageText, live: false, thinking: false, stream: false, quiet: true, saved: false }
            : line
        )));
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
                ? { ...line, live: false, thinking: false, stream: false, quiet: true, text: `${line.text}\n\n${messageText}` }
                : line
            ));
          }
          return [
            ...current.filter((line) => line.id !== stackyId),
            { id: stackyId, role: 'stacky', text: messageText, stream: false, live: false, thinking: false, saved: false, quiet: true },
          ];
        });
        void session.refresh();
      }
    } finally {
      busy.current = false;
    }
  };

  useEffect(() => {
    if (snapSent.current || !navSnap || !session.user) return;
    snapSent.current = true;
    void send(navAsk, { image: navSnap });
  }, [navAsk, navSnap, session.user]);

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
    setAttachOpen(false);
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
      paperId: paperRef.current?.id || '',
    });
    if (vote === 'down' && note) session.setMemory(result.memory);
  };

  const submitReport = async () => {
    if (!session.user || !report || !reportReason) return;
    setReportError('');
    try {
      const token = await session.user.getIdToken();
      const result = await sendStackyReport(token, {
        reason: reportReason,
        note: reportNote.trim(),
        question: report.question,
        answer: report.answer,
        chatId: chatRef.current || '',
        paperId: paperRef.current?.id || '',
        tier: report.tier,
        model: report.model,
      });
      session.setMemory(result.memory);
      setReport(null);
      setReportNote('');
      setReportReason('');
    } catch (error) {
      setReportError(error instanceof Error ? error.message : 'Could not send that.');
    }
  };

  const startNewChat = () => {
    touched.current = true;
    chatRef.current = null;
    paperRef.current = null;
    setChatId(null);
    setActivePaper(null);
    setHistoryOpen(false);
    setLines([{
      id: 'hello',
      role: 'stacky',
      stream: !reduced,
      saved: false,
      quiet: true,
      text: helloText(name, null),
    }]);
  };

  const chooseChat = async (id: string) => {
    if (!session.user) return;
    touched.current = true;
    try {
      const token = await session.user.getIdToken();
      const opened = await openStackyChat(token, id);
      chatRef.current = opened.chat.id;
      paperRef.current = paperFromChat(opened.chat.paper);
      setChatId(opened.chat.id);
      setActivePaper(paperFromChat(opened.chat.paper));
      const stored = linesFromMessages(opened.messages);
      setLines(stored.length ? stored : [{
        id: 'hello',
        role: 'stacky',
        stream: false,
        saved: false,
        quiet: true,
        text: helloText(name, paperFromChat(opened.chat.paper)),
      }]);
      setHistoryOpen(false);
    } catch {
      // Keep the chat they already have open.
    }
  };

  const saveRename = async () => {
    if (!session.user || !renameId) return;
    const title = renameValue.trim();
    if (!title) return;
    const previous = chats;
    setChats((current) => current.map((chat) => (chat.id === renameId ? { ...chat, title } : chat)));
    setRenameId('');
    try {
      const token = await session.user.getIdToken();
      await renameStackyChat(token, renameId, title);
    } catch {
      setChats(previous);
    }
  };

  const removeChat = async (id: string) => {
    if (!session.user) return;
    const previous = chats;
    setChats((current) => current.filter((chat) => chat.id !== id));
    setConfirmDelete('');
    if (chatRef.current === id) startNewChat();
    try {
      const token = await session.user.getIdToken();
      await deleteStackyChat(token, id);
    } catch {
      setChats(previous);
    }
  };

  const paper = activePaper;
  const paperChip = paper ? [paper.code, paper.year].filter(Boolean).join(' · ') : '';
  const limitCopy = session.statusError && !session.loaded ? 'Could not check today\'s explanations' : session.label;
  const filteredChats = chats.filter((chat) => {
    const hay = `${chat.title} ${chat.preview} ${chat.paper?.code || ''} ${chat.paper?.year || ''}`.toLowerCase();
    return hay.includes(chatQuery.trim().toLowerCase());
  });
  const grouped = groupStackyChats(filteredChats);
  const sheetOpen = consentOpen || attachOpen || Boolean(report) || historyOpen;
  useEffect(() => {
    if (!isNativeApp() || !sheetOpen) return;
    const close = (event: Event) => {
      event.preventDefault();
      if (report) setReport(null);
      else if (attachOpen) setAttachOpen(false);
      else if (historyOpen) setHistoryOpen(false);
      else if (consentOpen) { if (paper) navigate(-1); else navigate('/home'); }
    };
    document.addEventListener('paperstack:native-back', close);
    return () => document.removeEventListener('paperstack:native-back', close);
  }, [sheetOpen, consentOpen, attachOpen, historyOpen, report, paper, navigate]);

  return (
    <div
      className="flex flex-col bg-background text-foreground"
      style={{ height: isNativeApp() ? 'var(--ps-viewport-height, 100dvh)' : '100dvh', paddingBottom: isNativeApp() ? 'var(--ps-tab-space)' : usesAndroidNavigation() ? 'calc(var(--ps-android-nav-space, 80px) + ' + inset + 'px)' : 'calc(8rem + env(safe-area-inset-bottom, 0px) + ' + inset + 'px)' }}
      data-testid="stacky-screen"
    >
      <header data-android={usesAndroidNavigation()} className="ps-detail-header ps-safe-top flex items-center gap-2 border-b border-border bg-background px-3 py-2">
        {paper ? (
          <StudentBack onClick={() => navigate(-1)} label="Back" />
        ) : (
          <StackyBlob size={40} pro={session.isPro} />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-bold">{name && !paper ? `Hi ${name}` : 'Stacky'}</h1>
          <p className="truncate text-xs font-medium text-secondary" data-testid="stacky-limit">{limitCopy}</p>
        </div>
        <button
          type="button"
          aria-label="Chats"
          aria-expanded={historyOpen}
          onClick={() => setHistoryOpen(true)}
          className="grid size-11 shrink-0 place-items-center rounded-full text-foreground"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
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
          <Bubble
            key={line.id}
            line={line}
            pro={session.isPro}
            reduced={reduced}
            onFeedback={(vote, note) => replyTo(line, vote, note)}
            onRetry={() => { if (line.prompt) void send(line.prompt); }}
            onReport={() => {
              setReport({
                question: line.prompt || '',
                answer: line.text,
                tier: line.tier || '',
                model: line.model || '',
              });
              setReportReason('');
              setReportNote('');
              setReportError('');
            }}
          />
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

      {offerHelp && invite && (
        <div className="space-y-2 px-4 pb-2">
          {invite && (
            <InviteFriends
              joined={invite.joined}
              code={invite.code}
              pro={session.isPro}
              onWhatsApp={() => openWhatsApp(inviteMessage(invite.url))}
              onShare={typeof navigator.share === 'function' ? () => void nativeShare('PaperStack', inviteMessage(invite.url), invite.url) : null}
            />
          )}
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
        {PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => void send(prompt)}
            className="shrink-0 rounded-full border border-border bg-card px-3 py-2 text-left text-xs font-semibold leading-snug text-foreground"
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
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" aria-hidden="true" tabIndex={-1} onChange={(event) => { onPhoto(event.target.files?.[0]); event.target.value = ''; }} />
        <input ref={galleryRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" aria-hidden="true" tabIndex={-1} onChange={(event) => { onPhoto(event.target.files?.[0]); event.target.value = ''; }} />
        <button type="button" aria-label="Add a photo" aria-expanded={attachOpen} onClick={() => setAttachOpen(true)} className="grid size-12 shrink-0 place-items-center rounded-full border border-border bg-card text-lg font-semibold text-foreground">
          +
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
        <Overlay
          testId="stacky-consent"
          labelledBy="stacky-consent-title"
          title="Before you ask Stacky"
          inset={inset}
          footer={(
            <div className="flex gap-2">
              <button type="button" onClick={() => void acceptConsent()} className="h-11 flex-1 rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                Continue
              </button>
              <button type="button" onClick={() => { if (paper) navigate(-1); else navigate('/home'); }} className="h-11 flex-1 rounded-full bg-muted text-sm font-semibold text-foreground">
                Not now
              </button>
            </div>
          )}
        >
          <p className="mt-2 text-sm leading-relaxed">Stacky sends your question and this paper so it can answer. Answers can be wrong, so check them.</p>
          <p className="mt-1 text-sm leading-relaxed">We keep short notes you ask us to, and today's count.</p>
          <button type="button" className="mt-2 text-sm font-semibold text-primary" onClick={() => setConsentMore((open) => !open)}>
            What we keep
          </button>
          {consentMore && (
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Your question, this paper, and your department, level, and courses go to our AI partner. You can delete a note on this screen.
            </p>
          )}
          {consentError && <p className="mt-2 text-sm text-destructive">{consentError}</p>}
        </Overlay>
      )}

      {attachOpen && (
        <Overlay testId="stacky-attach" labelledBy="stacky-attach-title" title="Add a photo" onClose={() => setAttachOpen(false)} inset={inset}>
          <div className="mt-3 space-y-2">
            <button type="button" className="h-11 w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground" onClick={() => cameraRef.current?.click()}>
              Take photo
            </button>
            <button type="button" className="h-11 w-full rounded-full bg-muted text-sm font-semibold text-foreground" onClick={() => galleryRef.current?.click()}>
              Choose from gallery
            </button>
          </div>
        </Overlay>
      )}

      {report && (
        <Overlay
          testId="stacky-report"
          labelledBy="stacky-report-title"
          title="Report this answer"
          onClose={() => setReport(null)}
          inset={inset}
          footer={(
            <button type="button" disabled={!reportReason} onClick={() => void submitReport()} className="h-11 w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-40">
              Send report
            </button>
          )}
        >
          <div className="mt-3 space-y-2">
            {REPORT_REASONS.map((reason) => (
              <button
                key={reason.id}
                type="button"
                aria-pressed={reportReason === reason.id}
                onClick={() => setReportReason(reason.id)}
                className={`h-11 w-full rounded-full text-sm font-semibold ${reportReason === reason.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}
              >
                {reason.label}
              </button>
            ))}
            <label className="sr-only" htmlFor="stacky-report-note">Add a note</label>
            <input
              id="stacky-report-note"
              value={reportNote}
              onChange={(event) => setReportNote(event.target.value)}
              placeholder="Add a note (optional)"
              maxLength={180}
              className="h-11 w-full rounded-full border border-border bg-background px-3 text-sm outline-none focus:border-primary"
            />
            {reportError && <p className="text-sm text-destructive">{reportError}</p>}
          </div>
        </Overlay>
      )}

      {historyOpen && (
        <div className="fixed inset-0 z-[80]" data-testid="stacky-history">
          <button type="button" className="absolute inset-0 bg-black/40" aria-label="Close chats" onClick={() => setHistoryOpen(false)} />
          <aside
            className="absolute inset-y-0 left-0 flex w-[min(20rem,88vw)] flex-col border-r border-border bg-card text-card-foreground"
            style={{ paddingTop: 'var(--ps-content-top)', paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="flex items-center justify-between px-4 py-3">
              <h2 className="text-base font-bold">Chats</h2>
              <button type="button" onClick={startNewChat} className="h-10 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground">
                New chat
              </button>
            </div>
            <div className="px-4 pb-2">
              <label className="sr-only" htmlFor="stacky-chat-search">Search chats</label>
              <input
                id="stacky-chat-search"
                value={chatQuery}
                onChange={(event) => setChatQuery(event.target.value)}
                placeholder="Search"
                className="h-11 w-full rounded-full border border-border bg-background px-3 text-sm outline-none focus:border-primary"
              />
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-4">
              {([['Today', grouped.today], ['Earlier', grouped.earlier]] as const).map(([label, items]) => (
                items.length ? (
                  <section key={label}>
                    <h3 className="px-1 text-xs font-semibold text-secondary">{label}</h3>
                    <ul className="mt-1 space-y-1">
                      {items.map((chat) => (
                        <li key={chat.id} className={`rounded-2xl px-2 py-2 ${chat.id === chatId ? 'bg-muted' : ''}`}>
                          {renameId === chat.id ? (
                            <form onSubmit={(event) => { event.preventDefault(); void saveRename(); }} className="flex gap-2">
                              <input value={renameValue} onChange={(event) => setRenameValue(event.target.value)} className="h-10 min-w-0 flex-1 rounded-full border border-border bg-background px-3 text-sm" />
                              <button type="submit" className="text-xs font-semibold text-primary">Save</button>
                            </form>
                          ) : (
                            <button type="button" onClick={() => void chooseChat(chat.id)} className="block w-full text-left">
                              <span className="block truncate text-sm font-semibold">{chat.title}</span>
                              {chat.paper?.code && <span className="block truncate text-xs text-secondary">{[chat.paper.code, chat.paper.year].filter(Boolean).join(' · ')}</span>}
                            </button>
                          )}
                          <div className="mt-1 flex gap-3 px-0.5">
                            <button type="button" className="text-[11px] font-semibold text-secondary" onClick={() => { setRenameId(chat.id); setRenameValue(chat.title); }}>Rename</button>
                            {confirmDelete === chat.id ? (
                              <button type="button" className="text-[11px] font-semibold text-destructive" onClick={() => void removeChat(chat.id)}>Confirm</button>
                            ) : (
                              <button type="button" className="text-[11px] font-semibold text-secondary" onClick={() => setConfirmDelete(chat.id)}>Delete</button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null
              ))}
              {!filteredChats.length && <p className="px-1 text-sm text-secondary">No chats yet.</p>}
            </div>
          </aside>
        </div>
      )}
      <span className="sr-only">{sheetOpen ? 'Sheet open' : ''}</span>
    </div>
  );
}
