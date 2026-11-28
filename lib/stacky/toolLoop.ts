import type { GeminiContent, GeminiPart } from './gemini.js';
import { presentToolResult } from './safety.js';
import { STACKY_MAX_TOOL_CALLS } from './tools.js';

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface ToolTurn {
  text: string;
  calls: ToolCall[];
  modelContent: GeminiContent;
}

export async function runToolLoop(options: {
  initialContents: GeminiContent[];
  maxCalls?: number;
  ask: (state: { contents: GeminiContent[]; allowTools: boolean }) => Promise<ToolTurn>;
  runTool: (name: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;
}): Promise<string> {
  const maxCalls = options.maxCalls ?? STACKY_MAX_TOOL_CALLS;
  let contents = options.initialContents.slice();
  let used = 0;

  for (let round = 0; round < maxCalls + 1; round += 1) {
    const allowTools = used < maxCalls;
    const turn = await options.ask({ contents, allowTools });
    const calls = allowTools ? turn.calls.slice(0, maxCalls - used) : [];
    if (!calls.length) return turn.text.trim();

    contents = [...contents, turn.modelContent];
    const parts: GeminiPart[] = [];
    for (const call of calls) {
      used += 1;
      let response: Record<string, unknown>;
      try {
        response = await options.runTool(call.name, call.args || {});
      } catch {
        response = { error: 'That lookup failed.' };
      }
      parts.push({
        functionResponse: {
          name: call.name,
          response: presentToolResult(response),
        },
      });
    }
    contents = [...contents, { role: 'user', parts }];
  }
  return '';
}

export function chunkAnswer(text: string, size = 48): string[] {
  const parts: string[] = [];
  for (let index = 0; index < text.length; index += size) parts.push(text.slice(index, index + size));
  return parts;
}
