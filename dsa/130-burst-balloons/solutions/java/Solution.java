// L1, L2: interval DP on the padded array [1, ...nums, 1]: best[l][r] = max over the LAST balloon k
//         burst strictly between l and r of best[l][k] + best[k][r] + v[l] * v[k] * v[r]. O(n^3) time.
// L3: remember the argmax k per interval and emit a post-order walk (both halves, then k) with an
//     explicit stack, giving one optimal burst order in original indices.
import java.util.*;

class Solution {
    private static final class Table {
        final long[][] best;
        final int[][] last;
        final int size;

        Table(long[][] best, int[][] last, int size) {
            this.best = best;
            this.last = last;
            this.size = size;
        }
    }

    private static Table solve(int[] nums) {
        for (int x : nums) {
            if (x < 0) throw new IllegalArgumentException("balloon values must be non-negative integers");
        }
        int size = nums.length + 2;
        long[] v = new long[size];
        v[0] = v[size - 1] = 1;
        for (int i = 0; i < nums.length; i++) v[i + 1] = nums[i];
        long[][] best = new long[size][size];
        int[][] last = new int[size][size];
        for (int gap = 2; gap < size; gap++) {
            for (int l = 0; l + gap < size; l++) {
                int r = l + gap;
                long edge = v[l] * v[r], top = -1;
                int arg = -1;
                for (int k = l + 1; k < r; k++) {
                    long total = best[l][k] + best[k][r] + edge * v[k];
                    if (total > top) {
                        top = total;
                        arg = k;
                    }
                }
                best[l][r] = top;
                last[l][r] = arg;
            }
        }
        return new Table(best, last, size);
    }

    public int maxCoins(int[] nums) {
        Table t = solve(nums);
        return (int) t.best[0][t.size - 1];
    }

    public int[] burstOrder(int[] nums) {
        Table t = solve(nums);
        int[] order = new int[nums.length];
        int count = 0;
        Deque<int[]> stack = new ArrayDeque<>(); // {l, r, emit}
        stack.push(new int[] {0, t.size - 1, 0});
        while (!stack.isEmpty()) {
            int[] top = stack.pop();
            int l = top[0], r = top[1];
            if (r - l < 2) continue;
            int k = t.last[l][r];
            if (top[2] == 1) {
                order[count++] = k - 1; // padded index -> original index
                continue;
            }
            stack.push(new int[] {l, r, 1}); // runs after both halves
            stack.push(new int[] {k, r, 0});
            stack.push(new int[] {l, k, 0}); // popped first
        }
        return order;
    }
}
