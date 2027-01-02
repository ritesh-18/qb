// Evaluate Reverse Polish Notation.
// L1/L2 evalRPN: operand stack; an operator pops its right then left operand. O(n).
//    SyntaxError for malformed input, RangeError for division by zero.
// L3 toRPN: shunting-yard (all operators left-associative), with an expect-operand flag to reject
//    '1 2' and '+ 1'. O(n). evalInfix = evalRPN(toRPN(expr)).

namespace {

int precedence(char op) { return op == '+' || op == '-' ? 1 : op == '*' || op == '/' ? 2 : 0; }

bool isInteger(const string& tok) {
    size_t i = tok[0] == '-' ? 1 : 0;
    if (i >= tok.size()) return false;
    for (; i < tok.size(); i++)
        if (!isdigit((unsigned char)tok[i])) return false;
    return true;
}

long long apply(char op, long long a, long long b) {
    switch (op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        default:
            if (b == 0) throw RangeError("division by zero");
            return a / b;  // C++ division truncates toward zero
    }
}

}  // namespace

class Solution {
public:
    int evalRPN(vector<string>& tokens) {
        vector<long long> stack;
        for (size_t i = 0; i < tokens.size(); i++) {
            const string& tok = tokens[i];
            if (tok.size() == 1 && precedence(tok[0])) {
                if (stack.size() < 2)
                    throw SyntaxError("not enough operands for '" + tok + "' at token " + to_string(i));
                long long b = stack.back();  // right operand is on top
                stack.pop_back();
                long long a = stack.back();
                stack.pop_back();
                stack.push_back(apply(tok[0], a, b));
            } else if (isInteger(tok)) {
                stack.push_back(stoll(tok));
            } else {
                throw SyntaxError("unknown token '" + tok + "' at token " + to_string(i));
            }
        }
        if (stack.size() != 1)
            throw SyntaxError("expected one result, found " + to_string(stack.size()) + " at token " +
                              to_string(tokens.size()));
        return (int)stack[0];
    }

    vector<string> toRPN(string& expr) {
        vector<string> out;
        vector<char> ops;
        bool expectOperand = true;
        size_t i = 0;
        while (i < expr.size()) {
            char ch = expr[i];
            string at = " at " + to_string(i);
            if (ch == ' ') {
                i++;
            } else if (isdigit((unsigned char)ch)) {
                if (!expectOperand) throw SyntaxError("unexpected number" + at);
                size_t j = i;
                while (j < expr.size() && isdigit((unsigned char)expr[j])) j++;
                out.push_back(expr.substr(i, j - i));
                i = j;
                expectOperand = false;
            } else if (precedence(ch)) {
                if (expectOperand) throw SyntaxError(string("unexpected operator '") + ch + "'" + at);
                // Left-associative: pop while the top binds at least as tightly.
                while (!ops.empty() && ops.back() != '(' && precedence(ops.back()) >= precedence(ch)) {
                    out.push_back(string(1, ops.back()));
                    ops.pop_back();
                }
                ops.push_back(ch);
                i++;
                expectOperand = true;
            } else if (ch == '(') {
                if (!expectOperand) throw SyntaxError("unexpected '('" + at);
                ops.push_back(ch);
                i++;
            } else if (ch == ')') {
                if (expectOperand) throw SyntaxError("unexpected ')'" + at);
                while (!ops.empty() && ops.back() != '(') {
                    out.push_back(string(1, ops.back()));
                    ops.pop_back();
                }
                if (ops.empty()) throw SyntaxError("unmatched ')'" + at);
                ops.pop_back();
                i++;
            } else {
                throw SyntaxError(string("unexpected character '") + ch + "'" + at);
            }
        }
        if (expectOperand) throw SyntaxError("expression ends without an operand");
        while (!ops.empty()) {
            if (ops.back() == '(') throw SyntaxError("unmatched '('");
            out.push_back(string(1, ops.back()));
            ops.pop_back();
        }
        return out;
    }

    int evalInfix(string& expr) {
        vector<string> rpn = toRPN(expr);
        return evalRPN(rpn);
    }
};
