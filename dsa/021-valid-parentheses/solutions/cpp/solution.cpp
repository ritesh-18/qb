// Valid Parentheses (stack).
// L1/L2 isValid: push openers, pop and compare on closers. O(n) time, O(n) space.
// L2 firstError: the same stack holding indices, so an unclosed opener can be reported. O(n).
// L3 minRemoveToMakeValid: mark unmatched ')' on the fly and unclosed '(' at the end, then rebuild. O(n).

namespace {

char openerFor(char close) { return close == ')' ? '(' : close == ']' ? '[' : close == '}' ? '{' : 0; }
bool isOpener(char c) { return c == '(' || c == '[' || c == '{'; }

}  // namespace

class Solution {
public:
    bool isValid(string& s) {
        if (s.size() % 2 == 1) return false;  // odd length can never balance
        vector<char> stack;
        for (char ch : s) {
            if (isOpener(ch)) stack.push_back(ch);
            else {
                if (stack.empty() || stack.back() != openerFor(ch)) return false;
                stack.pop_back();
            }
        }
        return stack.empty();
    }

    int firstError(string& s) {
        vector<int> stack;  // indices, so we can report where an unclosed opener is
        for (int i = 0; i < (int)s.size(); i++) {
            char ch = s[i];
            if (isOpener(ch)) stack.push_back(i);
            else if (openerFor(ch)) {
                if (stack.empty() || s[stack.back()] != openerFor(ch)) return i;
                stack.pop_back();
            }
        }
        return stack.empty() ? -1 : stack.front();
    }

    string minRemoveToMakeValid(string& s) {
        vector<char> remove(s.size(), 0);
        vector<int> open;
        for (int i = 0; i < (int)s.size(); i++) {
            if (s[i] == '(') open.push_back(i);
            else if (s[i] == ')') {
                if (!open.empty()) open.pop_back();
                else remove[i] = 1;  // a ')' with nothing to match
            }
        }
        for (int i : open) remove[i] = 1;  // '(' never closed
        string out;
        for (int i = 0; i < (int)s.size(); i++)
            if (!remove[i]) out += s[i];
        return out;
    }
};
