// L1/L2 maxSlidingWindow: monotonic deque of indices (values decreasing head to tail); the head is
//   the window max. O(n) time, O(k) space.
// L3 SlidingWindowMax: the same deque over a stream; push/max amortised O(1), memory O(k).
// L3 longestSubarrayWithinLimit: variable window with a max-deque and a min-deque, O(n).
import java.util.*;

class Solution {
    static void checkK(int k) {
        if (k < 1) throw new IllegalArgumentException("k must be a positive integer");
    }

    public int[] maxSlidingWindow(int[] nums, int k) {
        checkK(k);
        int n = nums.length;
        if (k > n) return new int[0];
        int[] dq = new int[n];
        int head = 0, tail = 0; // dq[head..tail) is the deque
        int[] out = new int[n - k + 1];
        for (int i = 0; i < n; i++) {
            // Smaller values to the left of nums[i] can never be a max again.
            while (tail > head && nums[dq[tail - 1]] <= nums[i]) tail--;
            dq[tail++] = i;
            if (dq[head] <= i - k) head++; // the head slid out of the window
            if (i >= k - 1) out[i - k + 1] = nums[dq[head]];
        }
        return out;
    }

    public int longestSubarrayWithinLimit(int[] nums, int limit) {
        if (limit < 0) throw new IllegalArgumentException("limit must be a non-negative number");
        ArrayDeque<Integer> maxDq = new ArrayDeque<>(); // indices, values decreasing
        ArrayDeque<Integer> minDq = new ArrayDeque<>(); // indices, values increasing
        int left = 0, best = 0;
        for (int right = 0; right < nums.length; right++) {
            int x = nums[right];
            while (!maxDq.isEmpty() && nums[maxDq.peekLast()] <= x) maxDq.pollLast();
            while (!minDq.isEmpty() && nums[minDq.peekLast()] >= x) minDq.pollLast();
            maxDq.addLast(right);
            minDq.addLast(right);
            while ((long) nums[maxDq.peekFirst()] - nums[minDq.peekFirst()] > limit) {
                left++;
                if (maxDq.peekFirst() < left) maxDq.pollFirst();
                if (minDq.peekFirst() < left) minDq.pollFirst();
            }
            best = Math.max(best, right - left + 1);
        }
        return best;
    }
}

class SlidingWindowMax {
    private final int k;
    private long count = 0;
    private final ArrayDeque<long[]> dq = new ArrayDeque<>(); // {sequence number, value}, values decreasing

    public SlidingWindowMax(int k) {
        Solution.checkK(k);
        this.k = k;
    }

    public int push(int x) {
        while (!dq.isEmpty() && dq.peekLast()[1] <= x) dq.pollLast();
        dq.addLast(new long[] { count++, x });
        while (dq.peekFirst()[0] < count - k) dq.pollFirst();
        return (int) dq.peekFirst()[1];
    }

    public Integer max() {
        return dq.isEmpty() ? null : (int) dq.peekFirst()[1];
    }
}
