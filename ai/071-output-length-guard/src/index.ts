// Write your solution here. Keep exported names and signatures.

// ---------- L1 ----------

export function truncateAtSentence(text: string, maxChars: number): string {
  throw new Error('TODO');
}

// ---------- L2 ----------

export function stripStopSequences(text: string, stops: string[]): { text: string; stopped: string | null } {
  throw new Error('TODO');
}

export type MarkdownFix =
  | 'removed-empty-bullet'
  | 'removed-incomplete-link'
  | 'removed-dangling-bold'
  | 'removed-dangling-backtick'
  | 'closed-code-fence';

export function fixDanglingMarkdown(input: string): { text: string; fixes: MarkdownFix[] } {
  throw new Error('TODO');
}

export type CleanFix = MarkdownFix | 'stripped-stop-sequence' | 'truncated';

export function cleanOutput(
  text: string,
  opts: { stopSequences?: string[]; maxChars?: number } = {},
): { text: string; fixes: CleanFix[] } {
  throw new Error('TODO');
}

// ---------- L3 ----------

export type FormatSpec =
  | { kind: 'bullets'; min?: number; max?: number }
  | { kind: 'json'; requiredKeys: string[]; allowExtraKeys?: boolean };

export type FormatReport = { ok: boolean; text: string; fixes: string[]; problems: string[] };

export function enforceFormat(text: string, spec: FormatSpec): FormatReport {
  throw new Error('TODO');
}
