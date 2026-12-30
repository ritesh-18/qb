const PAIRS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
const OPENERS = new Set(['(', '[', '{']);

export function isValid(s: string): boolean {
  if (s.length % 2 === 1) return false; // quick exit: odd length can never balance
  const stack: string[] = [];
  for (const ch of s) {
    if (OPENERS.has(ch)) stack.push(ch);
    else if (stack.pop() !== PAIRS[ch]) return false; // pop on empty gives undefined
  }
  return stack.length === 0;
}

export function firstError(s: string): number {
  // Store indices, not characters, so we can report where an unclosed opener is.
  const stack: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (OPENERS.has(ch)) {
      stack.push(i);
    } else if (ch in PAIRS) {
      const top = stack.pop();
      if (top === undefined || s[top] !== PAIRS[ch]) return i;
    }
  }
  return stack.length === 0 ? -1 : stack[0]!;
}

export function minRemoveToMakeValid(s: string): string {
  const remove = new Set<number>();
  const open: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') open.push(i);
    else if (ch === ')') {
      if (open.length > 0) open.pop();
      else remove.add(i); // a ')' with nothing to match
    }
  }
  for (const i of open) remove.add(i); // '(' never closed
  let out = '';
  for (let i = 0; i < s.length; i++) if (!remove.has(i)) out += s[i];
  return out;
}
