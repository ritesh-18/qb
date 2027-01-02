// L1, L2: rolling DP over the last two prefixes: a digit 1-9 extends prev1, a pair 10-26 extends
//         prev2. O(n) time, O(1) space; the modular version reduces each step.
// L3: the same DP with '*' (any of 1-9): count the single and pair interpretations per position.
import java.util.*;

class Solution {
    private static void assertDigits(String s, boolean allowStar) {
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (!(ch >= '0' && ch <= '9') && !(allowStar && ch == '*')) {
                throw new TypeError(allowStar ? "s may contain only digits and *" : "s may contain only digits");
            }
        }
    }

    /** Number of decodings, reduced mod `mod` when mod > 0. */
    private static long decode(String s, long mod) {
        if (s.isEmpty()) return 0;
        long prev2 = 1; // ways for the prefix two characters back (empty prefix = 1)
        long prev1 = s.charAt(0) == '0' ? 0 : 1;
        for (int i = 2; i <= s.length(); i++) {
            int one = s.charAt(i - 1) - '0';
            int two = (s.charAt(i - 2) - '0') * 10 + one;
            long cur = 0;
            if (one >= 1) cur += prev1;
            if (two >= 10 && two <= 26) cur += prev2;
            if (mod > 0) cur %= mod;
            prev2 = prev1;
            prev1 = cur;
        }
        return prev1;
    }

    public int numDecodings(String s) {
        assertDigits(s, false);
        return (int) decode(s, 0);
    }

    public int numDecodingsMod(String s, int mod) {
        assertDigits(s, false);
        if (mod < 1) throw new IllegalArgumentException("mod must be a positive integer");
        return (int) (decode(s, mod) % mod);
    }

    private static int singleWays(char c) {
        if (c == '*') return 9;
        return c == '0' ? 0 : 1;
    }

    private static int pairWays(char a, char b) {
        if (a == '*' && b == '*') return 15;      // 11..19 and 21..26
        if (a == '*') return b <= '6' ? 2 : 1;    // 1b always; 2b only if b <= 6
        if (b == '*') {
            if (a == '1') return 9;               // 11..19
            if (a == '2') return 6;               // 21..26
            return 0;
        }
        int v = (a - '0') * 10 + (b - '0');
        return v >= 10 && v <= 26 ? 1 : 0;
    }

    public int numDecodingsWildcard(String s, int mod) {
        assertDigits(s, true);
        if (mod < 1) throw new IllegalArgumentException("mod must be a positive integer");
        if (s.isEmpty()) return 0;
        long prev2 = 1, prev1 = singleWays(s.charAt(0)) % mod;
        for (int i = 1; i < s.length(); i++) {
            long cur = (singleWays(s.charAt(i)) * prev1 + pairWays(s.charAt(i - 1), s.charAt(i)) * prev2) % mod;
            prev2 = prev1;
            prev1 = cur;
        }
        return (int) prev1;
    }
}
