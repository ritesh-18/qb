// L1/L2 evalRPN: operand stack; an operator pops the right then the left operand. O(n).
// L3 toRPN: shunting-yard (all operators left-associative), validating operand/operator order. O(n).
// L3 evalInfix: toRPN, then evalRPN.
import java.util.*;

class Solution {
    private static int precedence(char op) {
        return op == '+' || op == '-' ? 1 : op == '*' || op == '/' ? 2 : 0;
    }

    private static boolean isInt(String tok) {
        int start = tok.startsWith("-") ? 1 : 0;
        if (tok.length() == start) return false;
        for (int i = start; i < tok.length(); i++) if (tok.charAt(i) < '0' || tok.charAt(i) > '9') return false;
        return true;
    }

    private static long apply(String op, long a, long b) {
        switch (op) {
            case "+": return a + b;
            case "-": return a - b;
            case "*": return a * b;
            default:
                if (b == 0) throw new IllegalArgumentException("division by zero");
                return a / b; // Java integer division truncates toward zero
        }
    }

    public int evalRPN(String[] tokens) {
        ArrayDeque<Long> stack = new ArrayDeque<>();
        for (int i = 0; i < tokens.length; i++) {
            String tok = tokens[i];
            if (tok.length() == 1 && precedence(tok.charAt(0)) > 0) {
                if (stack.size() < 2) throw new SyntaxError("not enough operands for '" + tok + "' at token " + i);
                long b = stack.pop(); // right operand is on top
                long a = stack.pop();
                stack.push(apply(tok, a, b));
            } else if (isInt(tok)) {
                stack.push(Long.parseLong(tok));
            } else {
                throw new SyntaxError("unknown token '" + tok + "' at token " + i);
            }
        }
        if (stack.size() != 1)
            throw new SyntaxError("expected one result, found " + stack.size() + " at token " + tokens.length);
        return (int) (long) stack.pop();
    }

    public String[] toRPN(String expr) {
        List<String> out = new ArrayList<>();
        ArrayDeque<Character> ops = new ArrayDeque<>();
        boolean expectOperand = true; // catches '1 2' and '+ 1' style errors
        int i = 0, n = expr.length();
        while (i < n) {
            char ch = expr.charAt(i);
            if (ch == ' ') {
                i++;
            } else if (ch >= '0' && ch <= '9') {
                if (!expectOperand) throw new SyntaxError("unexpected number at " + i);
                int j = i;
                while (j < n && expr.charAt(j) >= '0' && expr.charAt(j) <= '9') j++;
                out.add(expr.substring(i, j));
                i = j;
                expectOperand = false;
            } else if (precedence(ch) > 0) {
                if (expectOperand) throw new SyntaxError("unexpected operator '" + ch + "' at " + i);
                // Left-associative: pop while the top binds at least as tightly.
                while (!ops.isEmpty() && ops.peek() != '(' && precedence(ops.peek()) >= precedence(ch))
                    out.add(String.valueOf(ops.pop()));
                ops.push(ch);
                i++;
                expectOperand = true;
            } else if (ch == '(') {
                if (!expectOperand) throw new SyntaxError("unexpected '(' at " + i);
                ops.push(ch);
                i++;
            } else if (ch == ')') {
                if (expectOperand) throw new SyntaxError("unexpected ')' at " + i);
                while (!ops.isEmpty() && ops.peek() != '(') out.add(String.valueOf(ops.pop()));
                if (ops.isEmpty()) throw new SyntaxError("unmatched ')' at " + i);
                ops.pop();
                i++;
            } else {
                throw new SyntaxError("unexpected character '" + ch + "' at " + i);
            }
        }
        if (expectOperand) throw new SyntaxError("expression ends without an operand");
        while (!ops.isEmpty()) {
            char op = ops.pop();
            if (op == '(') throw new SyntaxError("unmatched '('");
            out.add(String.valueOf(op));
        }
        return out.toArray(new String[0]);
    }

    public int evalInfix(String expr) {
        return evalRPN(toRPN(expr));
    }
}
