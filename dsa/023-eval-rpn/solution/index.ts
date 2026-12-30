const OPS = new Set(['+', '-', '*', '/']);
const PRECEDENCE: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 };
const INT = /^-?\d+$/;

function apply(op: string, a: number, b: number): number {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    default:
      if (b === 0) throw new RangeError('division by zero');
      return Math.trunc(a / b) + 0; // + 0 turns -0 into 0
  }
}

export function evalRPN(tokens: string[]): number {
  const stack: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    if (OPS.has(tok)) {
      if (stack.length < 2) throw new SyntaxError(`not enough operands for '${tok}' at token ${i}`);
      const b = stack.pop()!; // right operand is on top
      const a = stack.pop()!;
      stack.push(apply(tok, a, b));
    } else if (INT.test(tok)) {
      stack.push(Number(tok));
    } else {
      throw new SyntaxError(`unknown token '${tok}' at token ${i}`);
    }
  }
  if (stack.length !== 1) {
    throw new SyntaxError(`expected one result, found ${stack.length} at token ${tokens.length}`);
  }
  return stack[0]!;
}

export function toRPN(expr: string): string[] {
  const out: string[] = [];
  const ops: string[] = [];
  let expectOperand = true; // catches '1 2' and '+ 1' style errors
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i]!;
    if (ch === ' ') {
      i++;
    } else if (ch >= '0' && ch <= '9') {
      if (!expectOperand) throw new SyntaxError(`unexpected number at ${i}`);
      let j = i;
      while (j < expr.length && expr[j]! >= '0' && expr[j]! <= '9') j++;
      out.push(expr.slice(i, j));
      i = j;
      expectOperand = false;
    } else if (ch in PRECEDENCE) {
      if (expectOperand) throw new SyntaxError(`unexpected operator '${ch}' at ${i}`);
      // All four operators are left-associative, so pop while the top binds at least as tightly.
      while (ops.length > 0 && ops[ops.length - 1] !== '(' && PRECEDENCE[ops[ops.length - 1]!]! >= PRECEDENCE[ch]!) {
        out.push(ops.pop()!);
      }
      ops.push(ch);
      i++;
      expectOperand = true;
    } else if (ch === '(') {
      if (!expectOperand) throw new SyntaxError(`unexpected '(' at ${i}`);
      ops.push(ch);
      i++;
    } else if (ch === ')') {
      if (expectOperand) throw new SyntaxError(`unexpected ')' at ${i}`);
      while (ops.length > 0 && ops[ops.length - 1] !== '(') out.push(ops.pop()!);
      if (ops.length === 0) throw new SyntaxError(`unmatched ')' at ${i}`);
      ops.pop();
      i++;
    } else {
      throw new SyntaxError(`unexpected character '${ch}' at ${i}`);
    }
  }
  if (expectOperand) throw new SyntaxError('expression ends without an operand');
  while (ops.length > 0) {
    const op = ops.pop()!;
    if (op === '(') throw new SyntaxError("unmatched '('");
    out.push(op);
  }
  return out;
}

export function evalInfix(expr: string): number {
  return evalRPN(toRPN(expr));
}
