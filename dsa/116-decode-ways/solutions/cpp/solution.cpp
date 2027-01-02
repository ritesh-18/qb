// 116 · Decode Ways
// L1/L2: ways[i] = ways[i-1] (if s[i-1] is 1-9) + ways[i-2] (if s[i-2..i-1] is 10-26),
//    with two rolling values. O(n) time, O(1) space; numDecodingsMod reduces mod m.
// L3 numDecodingsWildcard: the same recurrence where '*' is any digit 1-9, counting how
//    many single / pair readings each position allows. O(n).

class Solution {
    static void assertDigits(const string& s, bool allowStar) {
        for (char c : s)
            if (!isdigit((unsigned char)c) && !(allowStar && c == '*'))
                throw TypeError(allowStar ? "s may contain only digits and *" : "s may contain only digits");
    }

    static long long decode(const string& s, long long mod) {
        if (s.empty()) return 0;
        long long prev2 = 1, prev1 = s[0] == '0' ? 0 : 1;
        for (size_t i = 2; i <= s.size(); i++) {
            int one = s[i - 1] - '0', two = (s[i - 2] - '0') * 10 + one;
            long long cur = 0;
            if (one >= 1) cur += prev1;
            if (two >= 10 && two <= 26) cur += prev2;
            if (mod > 0) cur %= mod;
            prev2 = prev1;
            prev1 = cur;
        }
        return prev1;
    }

    static long long singleWays(char c) { return c == '*' ? 9 : c == '0' ? 0 : 1; }

    static long long pairWays(char a, char b) {
        if (a == '*' && b == '*') return 15;             // 11..19 and 21..26
        if (a == '*') return b <= '6' ? 2 : 1;           // 1b always; 2b only if b <= 6
        if (b == '*') return a == '1' ? 9 : a == '2' ? 6 : 0;
        int v = (a - '0') * 10 + (b - '0');
        return v >= 10 && v <= 26 ? 1 : 0;
    }

public:
    int numDecodings(string& s) {
        assertDigits(s, false);
        return decode(s, 0);
    }

    int numDecodingsMod(string& s, int mod) {
        assertDigits(s, false);
        if (mod < 1) throw invalid_argument("mod must be a positive integer");
        return decode(s, mod) % mod;
    }

    int numDecodingsWildcard(string& s, int mod) {
        assertDigits(s, true);
        if (mod < 1) throw invalid_argument("mod must be a positive integer");
        if (s.empty()) return 0;
        long long prev2 = 1, prev1 = singleWays(s[0]) % mod;
        for (size_t i = 1; i < s.size(); i++) {
            long long cur = (singleWays(s[i]) * prev1 + pairWays(s[i - 1], s[i]) * prev2) % mod;
            prev2 = prev1;
            prev1 = cur;
        }
        return prev1;
    }
};
