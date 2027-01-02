// 115 · Palindromic Substrings
// L1/L2 countSubstrings: expand around all 2n - 1 centres, counting each step. O(n²), O(1) space.
// L3 minPalindromeCuts: the same expansion; each palindrome s[lo..hi] offers
//    pieces[hi + 1] = pieces[lo] + 1. O(n²) time, O(n) space.
// Characters are compared by UTF-16 code unit (as the problem states), so the UTF-8 input
// is first converted to UTF-16.

class Solution {
    static u16string toUtf16(const string& in) {
        u16string out;
        for (size_t i = 0; i < in.size();) {
            unsigned char c = in[i];
            int extra = c < 0x80 ? 0 : c < 0xE0 ? 1 : c < 0xF0 ? 2 : 3;
            uint32_t cp = extra == 0 ? c : c & (0x3F >> extra);
            for (int k = 1; k <= extra && i + k < in.size(); k++) cp = (cp << 6) | (in[i + k] & 0x3F);
            i += extra + 1;
            if (cp >= 0x10000) {  // surrogate pair
                cp -= 0x10000;
                out.push_back(char16_t(0xD800 + (cp >> 10)));
                out.push_back(char16_t(0xDC00 + (cp & 0x3FF)));
            } else {
                out.push_back(char16_t(cp));
            }
        }
        return out;
    }

public:
    int countSubstrings(string& text) {
        u16string s = toUtf16(text);
        int n = s.size(), count = 0;
        for (int c = 0; c < 2 * n - 1; c++) {
            int lo = c >> 1, hi = lo + (c & 1);
            while (lo >= 0 && hi < n && s[lo] == s[hi]) {
                count++;
                lo--;
                hi++;
            }
        }
        return count;
    }

    int minPalindromeCuts(string& text) {
        u16string s = toUtf16(text);
        int n = s.size();
        if (n == 0) return 0;
        vector<int> pieces(n + 1);
        for (int i = 0; i <= n; i++) pieces[i] = i;  // worst case: every character alone
        for (int c = 0; c < 2 * n - 1; c++) {
            int lo = c >> 1, hi = lo + (c & 1);
            while (lo >= 0 && hi < n && s[lo] == s[hi]) {
                pieces[hi + 1] = min(pieces[hi + 1], pieces[lo] + 1);
                lo--;
                hi++;
            }
        }
        return pieces[n] - 1;
    }
};
