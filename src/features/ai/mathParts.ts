export interface MathPart {
  type: 'text' | 'inline' | 'display';
  value: string;
}

const MATH_PATTERN = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;

export function splitMath(source: string): MathPart[] {
  const parts: MathPart[] = [];
  let last = 0;
  for (const match of source.matchAll(MATH_PATTERN)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ type: 'text', value: source.slice(last, index) });
    if (match[1] != null) parts.push({ type: 'display', value: match[1].trim() });
    else parts.push({ type: 'inline', value: (match[2] ?? '').trim() });
    last = index + match[0].length;
  }
  if (last < source.length) parts.push({ type: 'text', value: source.slice(last) });
  return parts;
}

/** Don't hand KaTeX a formula whose closing dollar has not streamed in yet. */
export function stableMathSlice(source: string, count: number): string {
  const end = Math.max(0, Math.min(source.length, count));
  const slice = source.slice(0, end);
  let dollars = 0;
  for (let index = 0; index < slice.length; index += 1) {
    if (slice[index] === '$') dollars += 1;
  }
  if (dollars % 2 === 1) return slice.slice(0, slice.lastIndexOf('$'));
  return slice;
}
