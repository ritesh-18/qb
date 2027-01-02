// L1: backtracking where every node of the recursion tree is a subset: O(n * 2^n) time and output.
// L3: include/exclude backtracking pruned by the reachable sum range of the remaining numbers
//     (suffix sums of negatives and positives): O(n * 2^n) worst case, far less in practice.
import java.util.*;

class Solution {
    private static void assertDistinct(int[] nums) {
        Set<Integer> seen = new HashSet<>();
        for (int x : nums) {
            if (!seen.add(x)) {
                throw new IllegalArgumentException("subsets: nums must contain distinct values (see question 084 for duplicates)");
            }
        }
    }

    private static int[] toArray(Deque<Integer> cur) {
        int[] a = new int[cur.size()];
        int i = 0;
        for (Iterator<Integer> it = cur.descendingIterator(); it.hasNext(); ) a[i++] = it.next();
        return a;
    }

    public int[][] subsets(int[] nums) {
        assertDistinct(nums);
        List<int[]> out = new ArrayList<>();
        collect(nums, 0, new ArrayDeque<>(), out);
        return out.toArray(new int[0][]);
    }

    private void collect(int[] nums, int start, Deque<Integer> cur, List<int[]> out) {
        out.add(toArray(cur));
        for (int i = start; i < nums.length; i++) {
            cur.push(nums[i]);
            collect(nums, i + 1, cur, out);
            cur.pop();
        }
    }

    public int[][] subsetsWithSum(int[] nums, int target) {
        assertDistinct(nums);
        int n = nums.length;
        long[] minRest = new long[n + 1], maxRest = new long[n + 1];
        for (int i = n - 1; i >= 0; i--) {
            minRest[i] = minRest[i + 1] + Math.min(nums[i], 0);
            maxRest[i] = maxRest[i + 1] + Math.max(nums[i], 0);
        }
        List<int[]> out = new ArrayList<>();
        withSum(nums, 0, target, minRest, maxRest, new ArrayDeque<>(), out);
        return out.toArray(new int[0][]);
    }

    private void withSum(int[] nums, int i, long need, long[] minRest, long[] maxRest,
                         Deque<Integer> cur, List<int[]> out) {
        if (need < minRest[i] || need > maxRest[i]) return; // target unreachable from here
        if (i == nums.length) {
            if (need == 0) out.add(toArray(cur));
            return;
        }
        cur.push(nums[i]);
        withSum(nums, i + 1, need - nums[i], minRest, maxRest, cur, out);
        cur.pop();
        withSum(nums, i + 1, need, minRest, maxRest, cur, out);
    }
}
