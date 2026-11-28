import { MathText } from './MathText';
import { parseStackyMarkdown, splitBold } from './stackyMarkdown';

function Inline({ text }: { text: string }) {
  const bits = splitBold(text);
  return (
    <>
      {bits.map((bit, index) => {
        const body = <MathText key={index} text={bit.text} inline />;
        if (!bit.bold) return body;
        return <strong key={index}>{body}</strong>;
      })}
    </>
  );
}

export function StackyAnswer({ text }: { text: string }) {
  const blocks = parseStackyMarkdown(text);
  if (!blocks.length) return null;
  return (
    <div className="stacky-answer max-w-full break-words" data-testid="stacky-answer">
      {blocks.map((block, index) => {
        if (block.type === 'p') {
          return (
            <p key={index} className="whitespace-pre-wrap break-words [&:not(:first-child)]:mt-2">
              <Inline text={block.text} />
            </p>
          );
        }
        const Tag = block.type === 'ul' ? 'ul' : 'ol';
        return (
          <Tag key={index} className={`my-1 space-y-0.5 pl-4 ${block.type === 'ul' ? 'list-disc' : 'list-decimal'}`}>
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex}>
                <Inline text={item} />
              </li>
            ))}
          </Tag>
        );
      })}
    </div>
  );
}
