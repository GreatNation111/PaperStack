export type StackyBlock =
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] };

export function stripStrayHtml(text: string): string {
  return String(text || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<p[^>]*>/gi, '')
    .replace(/<\/?[a-z][^>\n]*>/gi, '');
}

export function parseStackyMarkdown(source: string): StackyBlock[] {
  const lines = stripStrayHtml(source).replace(/\r\n/g, '\n').split('\n');
  const blocks: StackyBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    const text = paragraph.join('\n').trim();
    paragraph = [];
    if (text) blocks.push({ type: 'p', text });
  };
  for (const line of lines) {
    const bullet = line.match(/^\s*[-*]\s+(.+)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (bullet || numbered) {
      flush();
      const type = bullet ? 'ul' : 'ol';
      const item = (bullet?.[1] || numbered?.[1] || '').trim();
      const current = blocks[blocks.length - 1];
      if (current && current.type === type) current.items.push(item);
      else blocks.push(type === 'ul' ? { type: 'ul', items: [item] } : { type: 'ol', items: [item] });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

export function splitBold(text: string): Array<{ bold: boolean; text: string }> {
  return text.split(/(\*\*[^*\n]+\*\*)/g).filter((part) => part.length > 0).map((part) => {
    const match = part.match(/^\*\*([^*\n]+)\*\*$/);
    return match ? { bold: true, text: match[1] } : { bold: false, text: part };
  });
}
