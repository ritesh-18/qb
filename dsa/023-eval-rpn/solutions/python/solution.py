# L1/L2: operand stack; an operator pops right then left -- O(n). Division truncates toward 0.
# L3: shunting-yard (left-associative, * / bind tighter than + -) to RPN, then evaluate -- O(n).
import re

PRECEDENCE = {"+": 1, "-": 1, "*": 2, "/": 2}
INT = re.compile(r"-?[0-9]+")


def _apply(op: str, a: int, b: int) -> int:
    if op == "+":
        return a + b
    if op == "-":
        return a - b
    if op == "*":
        return a * b
    if b == 0:
        raise ValueError("division by zero")
    q = abs(a) // abs(b)  # integer division that truncates toward zero
    return q if (a < 0) == (b < 0) else -q


def eval_rpn(tokens: List[str]) -> int:
    stack = []
    for i, tok in enumerate(tokens):
        if tok in PRECEDENCE:
            if len(stack) < 2:
                raise SyntaxError(f"not enough operands for '{tok}' at token {i}")
            b = stack.pop()  # right operand is on top
            a = stack.pop()
            stack.append(_apply(tok, a, b))
        elif INT.fullmatch(tok):
            stack.append(int(tok))
        else:
            raise SyntaxError(f"unknown token '{tok}' at token {i}")
    if len(stack) != 1:
        raise SyntaxError(f"expected one result, found {len(stack)} at token {len(tokens)}")
    return stack[0]


def to_rpn(expr: str) -> List[str]:
    out, ops = [], []
    expect_operand = True  # catches '1 2' and '+ 1' style errors
    i, n = 0, len(expr)
    while i < n:
        ch = expr[i]
        if ch == " ":
            i += 1
        elif "0" <= ch <= "9":
            if not expect_operand:
                raise SyntaxError(f"unexpected number at {i}")
            j = i
            while j < n and "0" <= expr[j] <= "9":
                j += 1
            out.append(expr[i:j])
            i = j
            expect_operand = False
        elif ch in PRECEDENCE:
            if expect_operand:
                raise SyntaxError(f"unexpected operator '{ch}' at {i}")
            # left-associative: pop while the top binds at least as tightly
            while ops and ops[-1] != "(" and PRECEDENCE[ops[-1]] >= PRECEDENCE[ch]:
                out.append(ops.pop())
            ops.append(ch)
            i += 1
            expect_operand = True
        elif ch == "(":
            if not expect_operand:
                raise SyntaxError(f"unexpected '(' at {i}")
            ops.append(ch)
            i += 1
        elif ch == ")":
            if expect_operand:
                raise SyntaxError(f"unexpected ')' at {i}")
            while ops and ops[-1] != "(":
                out.append(ops.pop())
            if not ops:
                raise SyntaxError(f"unmatched ')' at {i}")
            ops.pop()
            i += 1
        else:
            raise SyntaxError(f"unexpected character '{ch}' at {i}")
    if expect_operand:
        raise SyntaxError("expression ends without an operand")
    while ops:
        op = ops.pop()
        if op == "(":
            raise SyntaxError("unmatched '('")
        out.append(op)
    return out


def eval_infix(expr: str) -> int:
    return eval_rpn(to_rpn(expr))
