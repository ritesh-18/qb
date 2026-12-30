function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

export function decodeString(s: string): string {
  // Each frame remembers the text built before a '[' and the repeat count for the group.
  const stack: Array<{ before: string[]; times: number }> = [];
  let current: string[] = []; // pieces of the group being built (joined once, not repeated +=)
  let num = 0;
  for (const ch of s) {
    if (isDigit(ch)) {
      num = num * 10 + Number(ch);
    } else if (ch === '[') {
      stack.push({ before: current, times: num });
      current = [];
      num = 0;
    } else if (ch === ']') {
      const { before, times } = stack.pop()!;
      before.push(current.join('').repeat(times));
      current = before;
    } else {
      current.push(ch);
    }
  }
  return current.join('');
}

export function decodedLength(s: string): number {
  const stack: Array<{ before: number; times: number }> = [];
  let len = 0;
  let num = 0;
  for (const ch of s) {
    if (isDigit(ch)) num = num * 10 + Number(ch);
    else if (ch === '[') {
      stack.push({ before: len, times: num });
      len = 0;
      num = 0;
    } else if (ch === ']') {
      const { before, times } = stack.pop()!;
      len = before + times * len;
    } else len++;
  }
  return len;
}

// A parsed group: a list of parts, each a literal run of letters or a repeated subgroup.
type Part = { text: string } | { times: number; group: Group };
interface Group {
  parts: Part[];
  partLens: number[];
  length: number;
}

function parse(s: string): Group {
  const root: Group = { parts: [], partLens: [], length: 0 };
  const stack: Array<{ group: Group; times: number }> = [];
  let group = root;
  let num = 0;
  for (const ch of s) {
    if (isDigit(ch)) num = num * 10 + Number(ch);
    else if (ch === '[') {
      stack.push({ group, times: num });
      group = { parts: [], partLens: [], length: 0 };
      num = 0;
    } else if (ch === ']') {
      const { group: parent, times } = stack.pop()!;
      const len = times * group.length;
      parent.parts.push({ times, group });
      parent.partLens.push(len);
      parent.length += len;
      group = parent;
    } else {
      const last = group.parts[group.parts.length - 1];
      if (last && 'text' in last) {
        last.text += ch;
        group.partLens[group.partLens.length - 1]! += 1;
      } else {
        group.parts.push({ text: ch });
        group.partLens.push(1);
      }
      group.length += 1;
    }
  }
  return root;
}

export function charAtDecoded(s: string, k: number): string {
  let group = parse(s);
  if (!Number.isInteger(k) || k < 0 || k >= group.length) {
    throw new RangeError(`index ${k} out of range for decoded length ${group.length}`);
  }
  for (;;) {
    let i = 0;
    while (k >= group.partLens[i]!) k -= group.partLens[i++]!;
    const part = group.parts[i]!;
    if ('text' in part) return part.text[k]!;
    // Inside a repeated group, every copy is identical, so only the offset within one copy matters.
    group = part.group;
    k %= group.length;
  }
}
