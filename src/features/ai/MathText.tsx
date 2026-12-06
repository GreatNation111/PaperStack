import { useEffect, useState } from 'react';
import { splitMath } from './mathParts';
import { useStreamingText } from './useStreamingText';

interface KatexChunkProps {
  tex: string;
  display: boolean;
}

function KatexChunk({ tex, display }: KatexChunkProps) {
  const [html, setHtml] = useState('');

  useEffect(() => {
    let cancelled = false;
    void Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([katex]) => {
      if (cancelled) return;
      setHtml(katex.renderToString(tex, {
        throwOnError: false,
        displayMode: display,
        output: 'html',
        strict: 'ignore',
        trust: false,
      }));
    }).catch(() => {
      if (!cancelled) setHtml('');
    });
    return () => {
      cancelled = true;
    };
  }, [display, tex]);

  if (!html) {
    return (
      <span className={display ? 'my-1 block overflow-x-auto text-[0.95em]' : 'mx-0.5'}>
        {tex}
      </span>
    );
  }

  if (display) {
    return (
      <span
        className="my-1 block max-w-full overflow-x-auto"
        data-testid="math-display"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

export function MathText({ text, className = '', inline = false }: { text: string; className?: string; inline?: boolean }) {
  const parts = splitMath(text);
  const Tag = inline ? 'span' : 'div';
  return (
    <Tag className={inline ? className : `ai-math max-w-full break-words text-[15px] leading-relaxed ${className}`}>
      {parts.map((part, index) => {
        if (part.type === 'text') {
          return (
            <span key={index} className="whitespace-pre-wrap">
              {part.value}
            </span>
          );
        }
        return <KatexChunk key={`${part.type}-${index}`} tex={part.value} display={part.type === 'display'} />;
      })}
    </Tag>
  );
}

interface StreamedMathProps {
  text: string;
  active: boolean;
  onDone?: () => void;
}

export function StreamedMath({ text, active, onDone }: StreamedMathProps) {
  const { text: shown, done } = useStreamingText(text, active);

  useEffect(() => {
    if (done && active) onDone?.();
  }, [active, done, onDone]);

  return (
    <div className={done ? undefined : 'ai-caret'} aria-busy={!done}>
      <MathText text={shown} />
    </div>
  );
}
