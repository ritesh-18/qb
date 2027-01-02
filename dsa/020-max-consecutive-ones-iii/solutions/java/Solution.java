// L1/L2 longestOnes: sliding window with at most k zeros, O(n) time, O(1) space.
// L3 bestFlips: the same leftmost longest window, then list its zeros, O(n).
// L3 OnesStream: ring buffer of the last k + 1 zero positions, push O(1), memory O(k).
import java.util.*;

class Solution {
    static void checkK(int k) {
        if (k < 0) throw new IllegalArgumentException("k must be a non-negative integer");
    }

    /** Leftmost longest window with at most k zeros, as {start, length}. */
    private static int[] bestWindow(int[] nums, int k) {
        int left = 0, zeros = 0, bestStart = 0, bestLen = 0;
        for (int right = 0; right < nums.length; right++) {
            if (nums[right] == 0) zeros++;
            while (zeros > k) if (nums[left++] == 0) zeros--;
            if (right - left + 1 > bestLen) {
                bestLen = right - left + 1;
                bestStart = left;
            }
        }
        return new int[] { bestStart, bestLen };
    }

    public int longestOnes(int[] nums, int k) {
        checkK(k);
        return bestWindow(nums, k)[1];
    }

    public int[] bestFlips(int[] nums, int k) {
        checkK(k);
        int[] w = bestWindow(nums, k);
        List<Integer> flips = new ArrayList<>();
        for (int i = w[0]; i < w[0] + w[1]; i++) if (nums[i] == 0) flips.add(i);
        return flips.stream().mapToInt(Integer::intValue).toArray();
    }
}

class OnesStream {
    private final int k;
    private final long[] zeros; // ring buffer of recent zero positions
    private int zHead = 0, zCount = 0;
    private long count = 0; // bits seen so far
    private long left = 0;  // start of the current window
    private long best = 0;

    public OnesStream(int k) {
        Solution.checkK(k);
        this.k = k;
        this.zeros = new long[k + 1];
    }

    public int push(int bit) {
        if (bit != 0 && bit != 1) throw new IllegalArgumentException("bit must be 0 or 1");
        long pos = count++;
        if (bit == 0) {
            int cap = k + 1;
            zeros[(zHead + zCount) % cap] = pos;
            zCount++;
            if (zCount > k) { // too many zeros: the window must start after the oldest one
                left = zeros[zHead] + 1;
                zHead = (zHead + 1) % cap;
                zCount--;
            }
        }
        best = Math.max(best, pos - left + 1);
        return (int) best;
    }
}
