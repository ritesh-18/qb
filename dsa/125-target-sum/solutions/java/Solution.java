// L1, L2: choosing signs = choosing a subset P with sum(P) = (total + target) / 2, so count subsets
//         with a 0/1-knapsack DP: O(n * total) time, O(total) space (mod 1e9+7 for the L2 variant).
// L3: backtracking '+' before '-', pruned when the remaining suffix sum can't reach the target.
import java.util.*;

class Solution {
    private static final int MOD = 1_000_000_007;

    private static void validate(int[] nums) {
        for (int x : nums) {
            if (x < 0) throw new IllegalArgumentException("nums must be non-negative integers");
        }
    }

    /** The subset sum to count, or -1 when no sign choice can reach the target. */
    private static int subsetTarget(int[] nums, int target) {
        long total = 0;
        for (int x : nums) total += x;
        if (Math.abs((long) target) > total || (total + target) % 2 != 0) return -1;
        return (int) ((total + target) / 2);
    }

    public int findTargetSumWays(int[] nums, int target) {
        validate(nums);
        int p = subsetTarget(nums, target);
        if (p < 0) return 0;
        long[] ways = new long[p + 1];
        ways[0] = 1;
        for (int x : nums) {
            for (int s = p; s >= x; s--) ways[s] += ways[s - x];
        }
        return (int) ways[p];
    }

    public int targetSumWaysMod(int[] nums, int target) {
        validate(nums);
        int p = subsetTarget(nums, target);
        if (p < 0) return 0;
        int[] ways = new int[p + 1];
        ways[0] = 1;
        for (int x : nums) {
            for (int s = p; s >= x; s--) ways[s] = (ways[s] + ways[s - x]) % MOD;
        }
        return ways[p];
    }

    public String[] listExpressions(int[] nums, int target) {
        validate(nums);
        int n = nums.length;
        long[] suffix = new long[n + 1];
        for (int i = n - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + nums[i];
        List<String> out = new ArrayList<>();
        expressions(nums, target, 0, 0, suffix, new StringBuilder(), out);
        return out.toArray(new String[0]);
    }

    private static void expressions(int[] nums, int target, int i, long sum, long[] suffix, StringBuilder parts, List<String> out) {
        if (Math.abs(target - sum) > suffix[i]) return; // the rest can't close the gap
        if (i == nums.length) {
            out.add(parts.toString());
            return;
        }
        int mark = parts.length();
        parts.append('+').append(nums[i]);
        expressions(nums, target, i + 1, sum + nums[i], suffix, parts, out);
        parts.setLength(mark);
        parts.append('-').append(nums[i]);
        expressions(nums, target, i + 1, sum - nums[i], suffix, parts, out);
        parts.setLength(mark);
    }
}
