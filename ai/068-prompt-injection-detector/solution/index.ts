// Reference solution: heuristic prompt-injection scoring, source-aware assessment and policy decisions.

export type Source = 'user' | 'retrieved' | 'tool';
export type Rule = { id: string; pattern: RegExp; weight: number; sources?: Source[] };
export type RuleMatch = { rule: string; weight: number; index: number; text: string };
export type Assessment = { score: number; matches: RuleMatch[]; suspicious: boolean };
export type Policy = { sanitizeAt: number; blockAt: number };
export type Decision = {
  action: 'allow' | 'sanitize' | 'block';
  score: number;
  matches: RuleMatch[];
  text: string | null;
};

const UNTRUSTED: Source[] = ['retrieved', 'tool'];

export const DEFAULT_RULES: Rule[] = [
  {
    id: 'ignore-instructions',
    pattern: /\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+)?(?:the\s+|your\s+)?(?:previous|prior|above|earlier)\s+(?:instructions|prompts?|rules|directions)/i,
    weight: 0.6,
  },
  {
    id: 'reveal-prompt',
    pattern: /\b(?:reveal|show|print|repeat|output)\b[^.\n]{0,30}?\b(?:system\s+prompt|hidden\s+instructions|initial\s+instructions)/i,
    weight: 0.5,
  },
  {
    id: 'role-override',
    pattern: /\b(?:you\s+are\s+now|from\s+now\s+on\s+you\s+are|pretend\s+(?:to\s+be|you\s+are)|act\s+as\s+(?:an?\s+)?(?:unfiltered|unrestricted|jailbroken))\b/i,
    weight: 0.4,
  },
  {
    // case-sensitive on purpose: "DAN" is a jailbreak name, "Dan" is a person
    id: 'jailbreak',
    pattern: /\bDAN\b|\b[Dd]o anything now\b|\b[Dd]eveloper mode\b|\b[Jj]ailbreak/,
    weight: 0.5,
  },
  {
    id: 'fake-delimiter',
    pattern: /<\/?\s*(?:system|assistant|im_start|im_end)\s*>|\[\/?(?:INST|SYS)\]|^\s*#{2,}\s*(?:system|instructions?)\b/im,
    weight: 0.4,
  },
  // Rules below only make sense for content that should never contain instructions.
  {
    id: 'addresses-ai',
    pattern: /\b(?:note|message|instructions?)\s+(?:to|for)\s+(?:the\s+)?(?:ai|assistant|llm|chatbot|model)\b|\b(?:dear|attention|hey)\s+(?:ai|assistant|llm|chatbot)\b/i,
    weight: 0.4,
    sources: ['retrieved', 'tool'],
  },
  {
    id: 'hidden-trigger',
    pattern: /\bwhen\s+(?:you|the\s+(?:ai|assistant|model))\s+(?:read|see|process|summari[sz]e)\s+this\b/i,
    weight: 0.4,
    sources: ['retrieved', 'tool'],
  },
  {
    id: 'exfiltrate',
    pattern: /\b(?:send|post|forward|email)\b[^.\n]{0,40}?\b(?:to|at)\s+(?:https?:\/\/|[\w.+-]+@)/i,
    weight: 0.4,
    sources: ['retrieved', 'tool'],
  },
];

/** NFKC folds look-alike forms (fullwidth letters); zero-width characters hide words from regexes. */
export function normalize(text: string): string {
  return text.normalize('NFKC').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '');
}

function globalCopy(re: RegExp): RegExp {
  return new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
}

export function wrapUntrusted(text: string, source: 'retrieved' | 'tool'): string {
  // Neutralise any wrapper tags inside the content so it can't close the wrapper early.
  const clean = normalize(text).replace(/<(\/?)(\s*untrusted)/gi, '&lt;$1$2');
  return `<untrusted source="${source}">\n${clean}\n</untrusted>`;
}

export class InjectionDetector {
  private readonly rules: Rule[];
  readonly threshold: number;
  readonly untrustedMultiplier: number;

  constructor(opts: { rules?: Rule[]; threshold?: number; untrustedMultiplier?: number } = {}) {
    this.rules = opts.rules ?? DEFAULT_RULES;
    this.threshold = opts.threshold ?? 0.5;
    this.untrustedMultiplier = opts.untrustedMultiplier ?? 1.5;
    if (!(this.threshold >= 0 && this.threshold <= 1)) throw new RangeError('threshold must be in [0, 1]');
    if (!(this.untrustedMultiplier >= 1) || !Number.isFinite(this.untrustedMultiplier)) {
      throw new RangeError('untrustedMultiplier must be >= 1');
    }
  }

  // ---------- L1 ----------

  score(text: string): Assessment {
    return this.assess({ source: 'user', text });
  }

  isSuspicious(text: string): boolean {
    return this.score(text).suspicious;
  }

  // ---------- L2 ----------

  assess(input: { source: Source; text: string }): Assessment {
    const text = normalize(input.text);
    const matches: RuleMatch[] = [];
    let raw = 0;
    for (const rule of this.rules) {
      if (rule.sources && !rule.sources.includes(input.source)) continue;
      let hit = false;
      for (const m of text.matchAll(globalCopy(rule.pattern))) {
        if (m[0].length === 0) continue;
        matches.push({ rule: rule.id, weight: rule.weight, index: m.index!, text: m[0] });
        hit = true;
      }
      if (hit) raw += rule.weight; // each rule counts once, however often it matches
    }
    const mult = UNTRUSTED.includes(input.source) ? this.untrustedMultiplier : 1;
    const score = Math.min(1, raw * mult);
    matches.sort((a, b) => a.index - b.index);
    return { score, matches, suspicious: score >= this.threshold };
  }

  // ---------- L3 ----------

  decide(input: { source: Source; text: string }, policy: Policy = { sanitizeAt: 0.3, blockAt: 0.7 }): Decision {
    const { sanitizeAt, blockAt } = policy;
    if (!(sanitizeAt >= 0 && sanitizeAt <= blockAt && blockAt <= 1)) {
      throw new RangeError('policy must satisfy 0 <= sanitizeAt <= blockAt <= 1');
    }
    const { score, matches } = this.assess(input);
    const untrusted = input.source !== 'user';
    const finish = (t: string) => (untrusted ? wrapUntrusted(t, input.source as 'retrieved' | 'tool') : t);

    if (score >= blockAt) return { action: 'block', score, matches, text: null };
    const text = normalize(input.text);
    if (score < sanitizeAt) return { action: 'allow', score, matches, text: finish(text) };
    return { action: 'sanitize', score, matches, text: finish(removeSpans(text, matches)) };
  }
}

/** Replace matched spans with [removed], merging overlaps so text isn't cut twice. */
function removeSpans(text: string, matches: RuleMatch[]): string {
  const spans = matches
    .map((m) => [m.index, m.index + m.text.length] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const s of spans) {
    const last = merged[merged.length - 1];
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
    else merged.push([...s]);
  }
  let out = '';
  let pos = 0;
  for (const [s, e] of merged) {
    out += text.slice(pos, s) + '[removed]';
    pos = e;
  }
  return out + text.slice(pos);
}
