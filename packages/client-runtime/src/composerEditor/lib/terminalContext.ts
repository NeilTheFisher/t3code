import type { ThreadId } from "@t3tools/contracts/baseSchemas";

export const INLINE_TERMINAL_CONTEXT_PLACEHOLDER = "\uFFFC";

export interface TerminalContextDraft {
  readonly id: string;
  readonly threadId: ThreadId;
  readonly terminalId: string;
  readonly terminalLabel: string;
  readonly lineStart: number;
  readonly lineEnd: number;
  readonly text: string;
  readonly createdAt: string;
}
