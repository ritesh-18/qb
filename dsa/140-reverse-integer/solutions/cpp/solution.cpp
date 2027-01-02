// 140 · Reverse Integer
// L1 reverseInteger: pop digits and push them onto the result, checking against the 32-bit
//    limits before each push (no wider arithmetic needed). O(digits).
// L3 isPalindromeNumber: reverse only the lower half and compare with the upper half.

class Solution {
    static void assertInt32(long long x) {
        if (x < INT_MIN || x > INT_MAX) throw invalid_argument("x must be a 32-bit signed integer");
    }

public:
    int reverseInteger(long long x) {
        assertInt32(x);
        int v = x, result = 0;
        while (v != 0) {
            int digit = v % 10;  // keeps the sign of v
            v /= 10;
            if (result > INT_MAX / 10 || (result == INT_MAX / 10 && digit > INT_MAX % 10)) return 0;
            if (result < INT_MIN / 10 || (result == INT_MIN / 10 && digit < INT_MIN % 10)) return 0;
            result = result * 10 + digit;
        }
        return result;
    }

    bool isPalindromeNumber(long long x) {
        assertInt32(x);
        if (x < 0) return false;
        if (x != 0 && x % 10 == 0) return false;  // a trailing zero would need a leading zero
        long long half = 0;
        while (x > half) {
            half = half * 10 + x % 10;
            x /= 10;
        }
        return x == half || x == half / 10;
    }
};
