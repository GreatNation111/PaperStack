import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { IconSend } from './icons';
import { AI_NAME, SAMPLE_PROFILE } from './constants';
import { OfflineBadge } from './chrome';
import { MathText, StreamedMath } from './MathText';
import { answerFollowUp, QUICK_REPLIES } from './sampleData';
import { StackyBlob } from './StackyBlob';
import type { ChatMessage, PastQuestion, StackyMood } from './types';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

interface ChatScreenProps {
  topic: PastQuestion;
  fromQuestion: boolean;
}

function StackyBubble({ message, stream }: { message: ChatMessage; stream: boolean }) {
  const [done, setDone] = useState(!stream);
  const markDone = useCallback(() => setDone(true), []);

  useEffect(() => {
    if (!stream) setDone(true);
  }, [stream]);

  return (
    <div className="flex items-end gap-2">
      <StackyBlob mood={message.mood} size={32} />
      <div className="ai-fold max-w-[85%] rounded-2xl rounded-bl-md bg-[#FBF7EF] px-3 py-2 pr-5 text-[#0A2540] shadow-sm dark:bg-[#241C15] dark:text-[#F6F1E7]">
        {stream && !done ? <StreamedMath text={message.text} active onDone={markDone} /> : <MathText text={message.text} />}
        {message.offline && done && (
          <div className="mt-2">
            <OfflineBadge />
          </div>
        )}
      </div>
    </div>
  );
}

function openingLine(topic: PastQuestion, fromQuestion: boolean): string {
  if (fromQuestion) {
    return `${AI_NAME} kept ${topic.courseCode} question ${topic.number} on the desk. Ask for a simpler version, a similar question, or Pidgin.`;
  }
  return `${SAMPLE_PROFILE.name}. ${SAMPLE_PROFILE.courseCode} is in ${SAMPLE_PROFILE.daysToExam} days. Ask about the question that keeps coming back, or tell me to say it in Pidgin.`;
}

export function ChatScreen({ topic, fromQuestion }: ChatScreenProps) {
  const reduced = usePrefersReducedMotion();
  const idRef = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>(() => [{
    id: 'm0',
    role: 'stacky',
    text: openingLine(topic, fromQuestion),
    mood: 'idle',
    offline: true,
  }]);
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      setInset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    };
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
  }, [messages.length, reduced]);

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    const reply = answerFollowUp(topic, text);
    const studentId = `m${idRef.current++}`;
    const stackyId = `m${idRef.current++}`;
    setMessages((current) => [
      ...current,
      { id: studentId, role: 'student', text, mood: 'idle', offline: false },
      { id: stackyId, role: 'stacky', text: reply.text, mood: reply.mood, offline: reply.offline },
    ]);
    setDraft('');
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    send(draft);
  };

  const latestMood: StackyMood = messages[messages.length - 1]?.mood ?? 'idle';

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="screen-chat">
      <div className="mb-3 flex items-center gap-3">
        <StackyBlob mood={latestMood} size={52} />
        <div className="min-w-0">
          <p className="text-sm font-black text-foreground">{AI_NAME}</p>
          <p className="truncate text-xs font-semibold text-muted-foreground">
            {topic.courseCode} · {topic.courseTitle}
          </p>
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pb-3">
        {messages.map((message, index) => {
          const isLast = index === messages.length - 1;
          if (message.role === 'student') {
            return (
              <div key={message.id} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-[#4F46E5] px-3 py-2 text-sm font-semibold leading-relaxed text-white">
                  {message.text}
                </p>
              </div>
            );
          }
          return <StackyBubble key={message.id} message={message} stream={isLast} />;
        })}
        <div ref={endRef} />
      </div>
      <div className="flex w-full min-w-0 gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {QUICK_REPLIES.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className="shrink-0 rounded-full border border-border bg-card px-3 py-2 text-xs font-bold text-foreground"
            data-testid={`chat-${chip.id}`}
            onClick={() => send(chip.label)}
          >
            {chip.label}
          </button>
        ))}
      </div>
      <form
        onSubmit={onSubmit}
        className="flex items-center gap-2"
        style={{ paddingBottom: `calc(max(0.25rem, env(safe-area-inset-bottom)) + ${inset}px)` }}
      >
        <label className="sr-only" htmlFor="stacky-draft">Message {AI_NAME}</label>
        <input
          id="stacky-draft"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={`Ask ${AI_NAME} about this paper`}
          enterKeyHint="send"
          autoComplete="off"
          className="h-12 min-w-0 flex-1 rounded-2xl border border-border bg-card px-4 text-base text-foreground outline-none focus:border-[#4F46E5]"
        />
        <button type="submit" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#0A2540] text-white disabled:opacity-40 dark:bg-[#4F46E5]" disabled={!draft.trim()} aria-label="Send">
          <IconSend className="size-5" />
        </button>
      </form>
    </div>
  );
}
