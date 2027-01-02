// L1, L2: rolling DP: best = max(skip this house, best-before-previous + this house): O(n), O(1) space.
// L3: keep the full best[] table, then walk it backwards: a house was robbed exactly when
//     best[i] != best[i - 1]. O(n) time and space.
import java.util.*;

class Solution {
    private static void validate(int[] nums) {
        for (int x : nums) {
            if (x < 0) throw new IllegalArgumentException("amounts must be non-negative numbers");
        }
    }

    public long rob(int[] nums) {
        validate(nums);
        long skip = 0, take = 0; // best before the previous house, best so far
        for (int x : nums) {
            long next = Math.max(take, skip + x);
            skip = take;
            take = next;
        }
        return take;
    }

    public RobWithPlanResult robWithPlan(int[] nums) {
        validate(nums);
        int n = nums.length;
        long[] best = new long[n + 1]; // best[i] = best total using houses 0..i-1
        for (int i = 1; i <= n; i++) best[i] = Math.max(best[i - 1], (i >= 2 ? best[i - 2] : 0) + nums[i - 1]);
        List<Integer> houses = new ArrayList<>();
        for (int i = n; i >= 1; ) {
            if (best[i] == best[i - 1]) {
                i -= 1; // house i-1 was skipped
            } else {
                houses.add(i - 1); // house i-1 was robbed, so i-2 was not
                i -= 2;
            }
        }
        Collections.reverse(houses);
        return new RobWithPlanResult((int) best[n], houses.stream().mapToInt(Integer::intValue).toArray());
    }
}
