// 137 · Valid Parenthesis String
// L1/L2 checkValidString: track the range [lo, hi] of possible open counts; '*' widens it.
//    O(n) time, O(1) space.
// L3 resolveStars: match ')' with the latest '(' (else the latest '*'), then match each
//    leftover '(' with a later '*'; unused stars become '_'. O(n).

class Solution {
    static void validate(const string& s) {
        for (char c : s)
            if (c != '(' && c != ')' && c != '*') throw invalid_argument(string("unexpected character ") + c);
    }

public:
    bool checkValidString(string& s) {
        validate(s);
        int lo = 0, hi = 0;
        for (char c : s) {
            if (c == '(') {
                lo++;
                hi++;
            } else if (c == ')') {
                lo--;
                hi--;
            } else {
                lo--;
                hi++;
            }
            if (hi < 0) return false;  // too many ')' even if every '*' is '('
            lo = max(lo, 0);           // below zero is never a real option
        }
        return lo == 0;
    }

    optional<string> resolveStars(string& s) {
        validate(s);
        string out = s;
        vector<int> opens, stars;
        for (int i = 0; i < (int)s.size(); i++) {
            if (s[i] == '(') {
                opens.push_back(i);
            } else if (s[i] == '*') {
                stars.push_back(i);
            } else if (!opens.empty()) {
                opens.pop_back();
            } else if (!stars.empty()) {
                out[stars.back()] = '(';
                stars.pop_back();
            } else {
                return nullopt;
            }
        }
        while (!opens.empty()) {
            int open = opens.back();
            opens.pop_back();
            if (stars.empty() || stars.back() < open) return nullopt;
            out[stars.back()] = ')';
            stars.pop_back();
        }
        for (char& c : out)
            if (c == '*') c = '_';
        return out;
    }
};
