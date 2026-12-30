// ---------- L1 ----------

/** Balanced {...} / [...] spans in text, string-aware, in order of their start. */
function balancedSpans(text: string): string[] {
  const out: string[] = [];
  for (let start = 0; start < text.length; start++) {
    const open = text[start];
    if (open !== '{' && open !== '[') continue;
    let depth = 0;
    let quote: string | null = null;
    for (let i = start; i < text.length; i++) {
      const c = text[i]!;
      if (quote) {
        if (c === '\\') i++;
        else if (c === quote) quote = null;
        continue;
      }
      if (c === '"' || c === "'") quote = c;
      else if (c === '{' || c === '[') depth++;
      else if (c === '}' || c === ']') {
        depth--;
        if (depth === 0) {
          out.push(text.slice(start, i + 1));
          start = i; // continue searching after this span
          break;
        }
      }
    }
  }
  return out;
}

function parses(s: string): boolean {
  try {
    JSON.parse(s);
    return true;
  } catch {
    return false;
  }
}

/**
 * Candidates: fenced code blocks first, then balanced spans in the prose.
 * Return the first candidate that parses; otherwise the first candidate (so it can be repaired).
 */
export function extractJson(text: string): string | null {
  const candidates: string[] = [];
  for (const m of text.matchAll(/```[a-zA-Z0-9_-]*[^\S\n]*\n([\s\S]*?)```/g)) {
    const body = m[1]!.trim();
    if (body.startsWith('{') || body.startsWith('[')) candidates.push(body);
  }
  candidates.push(...balancedSpans(text));
  return candidates.find(parses) ?? candidates[0] ?? null;
}

export function parseLlmJson(text: string): unknown {
  const json = extractJson(text);
  if (json === null) throw new Error('no JSON found in model output');
  return JSON.parse(json); // throws SyntaxError
}

// ---------- L2 ----------

const PY_WORDS: Record<string, string> = { True: 'true', False: 'false', None: 'null' };

/** Fix the common ways LLMs break JSON. Text inside strings is never changed. */
export function repairJson(text: string): string {
  let out = '';
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i]!;
    if (c === '"') {
      // Copy a double-quoted string verbatim.
      let j = i + 1;
      while (j < n && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else if (c === "'") {
      // Convert a single-quoted string to double quotes.
      let j = i + 1;
      let body = '';
      while (j < n && text[j] !== "'") {
        if (text[j] === '\\' && text[j + 1] === "'") { body += "'"; j += 2; }
        else if (text[j] === '\\') { body += text.slice(j, j + 2); j += 2; }
        else if (text[j] === '"') { body += '\\"'; j++; }
        else { body += text[j]; j++; }
      }
      out += `"${body}"`;
      i = j + 1;
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < n && text[i] !== '\n') i++;
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? n : end + 2;
    } else if (/[A-Za-z_$]/.test(c)) {
      let j = i;
      while (j < n && /[\w$]/.test(text[j]!)) j++;
      const word = text.slice(i, j);
      let k = j;
      while (k < n && /\s/.test(text[k]!)) k++;
      if (text[k] === ':') out += JSON.stringify(word); // unquoted key
      else out += PY_WORDS[word] ?? word;
      i = j;
    } else if (c === '}' || c === ']') {
      out = out.replace(/,\s*$/, ''); // trailing comma
      out += c;
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** extract → parse → repair → parse. Throws SyntaxError if it still isn't JSON. */
export function parseLenient(text: string): unknown {
  const json = extractJson(text);
  if (json === null) throw new SyntaxError('no JSON found in model output');
  try {
    return JSON.parse(json);
  } catch {
    return JSON.parse(repairJson(json));
  }
}

// ---------- L3 ----------

export type Schema =
  | { type: 'object'; properties: Record<string, Schema>; required?: string[] }
  | { type: 'array'; items: Schema }
  | { type: 'string' | 'number' | 'integer' | 'boolean' | 'null'; enum?: unknown[] };

export type Issue = { path: string; message: string };

function typeOf(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

export function validate(value: unknown, schema: Schema, path = '$'): Issue[] {
  const actual = typeOf(value);
  const ok = schema.type === 'integer' ? Number.isInteger(value) : schema.type === actual;
  if (!ok) return [{ path, message: `expected ${schema.type}, got ${actual}` }];

  if (schema.type === 'object') {
    const obj = value as Record<string, unknown>;
    const issues: Issue[] = [];
    for (const key of schema.required ?? []) {
      if (!(key in obj)) issues.push({ path: `${path}.${key}`, message: 'missing required property' });
    }
    for (const [key, sub] of Object.entries(schema.properties)) {
      if (key in obj) issues.push(...validate(obj[key], sub, `${path}.${key}`));
    }
    return issues;
  }
  if (schema.type === 'array') {
    return (value as unknown[]).flatMap((item, i) => validate(item, schema.items, `${path}[${i}]`));
  }
  if (schema.enum && !schema.enum.includes(value)) {
    return [{ path, message: `must be one of: ${schema.enum.map((e) => JSON.stringify(e)).join(', ')}` }];
  }
  return [];
}

export const REPAIR_INSTRUCTION =
  'Your previous response was not valid. Fix these problems and reply with only the corrected JSON, with no explanation and no code fences.';

export function buildRepairPrompt(previousOutput: string, issues: Issue[], schema: Schema, maxEchoChars = 2000): string {
  const echo =
    previousOutput.length > maxEchoChars ? previousOutput.slice(0, maxEchoChars) + '\n...[truncated]' : previousOutput;
  return [
    REPAIR_INSTRUCTION,
    '',
    'Problems:',
    ...issues.map((i) => `- ${i.path}: ${i.message}`),
    '',
    'Schema:',
    JSON.stringify(schema, null, 2),
    '',
    'Previous response:',
    echo,
  ].join('\n');
}

export type CheckResult = { ok: true; value: unknown } | { ok: false; issues: Issue[]; repairPrompt: string };

export function checkLlmOutput(text: string, schema: Schema): CheckResult {
  let value: unknown;
  try {
    value = parseLenient(text);
  } catch (e) {
    const issues = [{ path: '$', message: `invalid JSON: ${(e as Error).message}` }];
    return { ok: false, issues, repairPrompt: buildRepairPrompt(text, issues, schema) };
  }
  const issues = validate(value, schema);
  if (issues.length === 0) return { ok: true, value };
  return { ok: false, issues, repairPrompt: buildRepairPrompt(text, issues, schema) };
}
