import type { LevelId, LevelResult } from '@qbank/shared';

export interface ReadmeParts {
  intro: string; // everything before the first "## L1 · …"
  sections: Partial<Record<LevelId, string>>; // "## L2 · …" up to the next level (or other "## ") heading
  outro: string; // any "## …" sections after the levels (shown under every level)
}

/** Splits a question README into its intro and one section per level. */
export function splitReadme(md: string): ReadmeParts {
  const lines = md.split('\n');
  const parts: ReadmeParts = { intro: '', sections: {}, outro: '' };
  let current: LevelId | 'intro' | 'outro' = 'intro';
  const buf: Record<string, string[]> = { intro: [], outro: [] };
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const h2 = !inFence && /^##\s+(.*)$/.exec(line);
    if (h2) {
      const lv = /^(L[123])\b/.exec(h2[1]!.trim())?.[1] as LevelId | undefined;
      current = lv ?? (current === 'intro' ? 'intro' : 'outro');
    }
    (buf[current] ??= []).push(line);
  }
  parts.intro = buf.intro!.join('\n').replace(/\n-{3,}\s*$/, '').trim();
  parts.outro = buf.outro!.join('\n').trim();
  for (const lv of ['L1', 'L2', 'L3'] as const) if (buf[lv]) parts.sections[lv] = buf[lv]!.join('\n').trim();
  return parts;
}

export type LevelState = 'passed' | 'partial' | 'failed' | 'none';

export function levelState(results: LevelResult[], id: LevelId): { state: LevelState; passed: number; total: number } {
  const r = results.find((l) => l.level === id);
  if (!r || r.total === 0) return { state: 'none', passed: 0, total: 0 };
  return { state: r.passed === r.total ? 'passed' : r.passed > 0 ? 'partial' : 'failed', passed: r.passed, total: r.total };
}
