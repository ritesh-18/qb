// L1: pop digits with % and /, checking for 32-bit overflow before each push: O(log x), O(1).
// L3: reverse only the lower half of the digits and compare with the upper half: O(log x), O(1).
// (L2, the 64-bit bigint version, is TypeScript-only for now.)
import java.util.*;

class Solution {
    private static void assertInt32(long x) {
        if (x < Integer.MIN_VALUE || x > Integer.MAX_VALUE) throw new IllegalArgumentException("x must be a 32-bit signed integer");
    }

    public int reverseInteger(long x) {
        assertInt32(x);
        int v = (int) x, result = 0;
        while (v != 0) {
            int digit = v % 10; // keeps the sign of v
            v /= 10;
            if (result > Integer.MAX_VALUE / 10 || (result == Integer.MAX_VALUE / 10 && digit > Integer.MAX_VALUE % 10)) return 0;
            if (result < Integer.MIN_VALUE / 10 || (result == Integer.MIN_VALUE / 10 && digit < Integer.MIN_VALUE % 10)) return 0;
            result = result * 10 + digit;
        }
        return result;
    }

    public boolean isPalindromeNumber(long x) {
        assertInt32(x);
        if (x < 0) return false;
        if (x != 0 && x % 10 == 0) return false; // a trailing zero would need a leading zero
        long half = 0;
        while (x > half) {
            half = half * 10 + x % 10;
            x /= 10;
        }
        return x == half || x == half / 10;
    }
}
