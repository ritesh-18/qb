// L1/L2 shipWithinDays: binary search on the capacity in [max weight, total weight]; a greedy load
//   counts the days needed. O(n log(total)).
// L3 shipSchedule: find the capacity, then replay the greedy loading to list each day's packages.
import java.util.*;

class Solution {
    public long shipWithinDays(int[] weights, int days) {
        if (weights.length == 0) throw new IllegalArgumentException("weights must not be empty");
        if (days < 1) throw new IllegalArgumentException("days must be an integer >= 1");
        long lo = 0, hi = 0; // must carry the heaviest package; never needs more than everything
        for (int w : weights) {
            lo = Math.max(lo, w);
            hi += w;
        }
        while (lo < hi) {
            long mid = lo + (hi - lo) / 2;
            if (daysNeeded(weights, mid) <= days) hi = mid;
            else lo = mid + 1;
        }
        return lo;
    }

    /** Days needed at this capacity, loading greedily. Assumes capacity >= every weight. */
    private static int daysNeeded(int[] weights, long capacity) {
        int days = 1;
        long load = 0;
        for (int w : weights) {
            if (load + w > capacity) {
                days++;
                load = 0;
            }
            load += w;
        }
        return days;
    }

    public int[][] shipSchedule(int[] weights, int days) {
        long capacity = shipWithinDays(weights, days);
        List<int[]> plan = new ArrayList<>();
        int start = 0;
        long load = 0;
        for (int i = 0; i < weights.length; i++) {
            if (load + weights[i] > capacity) {
                plan.add(Arrays.copyOfRange(weights, start, i));
                start = i;
                load = 0;
            }
            load += weights[i];
        }
        plan.add(Arrays.copyOfRange(weights, start, weights.length));
        return plan.toArray(new int[0][]);
    }
}
