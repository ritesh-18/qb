// L1: ans[i] = ans[i >> 1] + (i & 1): O(n) time.
// L2: for each bit position, count full on/off cycles of length 2 * half in 0..n plus the partial
//     tail: O(log n).
// L3: per bit, (ones) * (zeros) pairs differ there; sum over 30 bits: O(30 n).
import java.util.*;

class Solution {
    private static final long MAX_TOTAL_N = 1L << 40;

    public int[] countBits(int n) {
        if (n < 0 || n > 10_000_000) throw new IllegalArgumentException("n must be an integer from 0 to 10^7");
        int[] ans = new int[n + 1];
        for (int i = 1; i <= n; i++) ans[i] = ans[i >> 1] + (i & 1);
        return ans;
    }

    public long totalSetBits(long n) {
        if (n < 0 || n > MAX_TOTAL_N) throw new IllegalArgumentException("n must be an integer from 0 to 2^40");
        long count = n + 1; // how many numbers are in 0..n
        long total = 0;
        for (long half = 1; half <= n; half *= 2) {
            long cycle = half * 2;
            total += (count / cycle) * half + Math.max(0, count % cycle - half);
        }
        return total;
    }

    public long totalHammingDistance(int[] nums) {
        long n = nums.length, total = 0;
        for (int bit = 0; bit < 30; bit++) { // 10^9 < 2^30
            long ones = 0;
            for (int x : nums) ones += (x >> bit) & 1;
            total += ones * (n - ones);
        }
        return total;
    }
}
