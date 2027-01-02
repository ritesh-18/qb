// L1, L2: one pass: if the tank goes negative, no station up to here can be the start, so restart
//         after it; a solution exists iff total gas >= total cost. O(n), O(1).
// L3: with prefix sums P, start s works iff min(P[s+1..n]) - P[s] >= 0 (before wrapping) and
//     total + min(P[1..s]) - P[s] >= 0 (after wrapping): suffix and prefix minima give O(n).
import java.util.*;

class Solution {
    private static void validate(int[] gas, int[] cost) {
        if (gas.length == 0 || gas.length != cost.length) {
            throw new IllegalArgumentException("gas and cost must be non-empty and the same length");
        }
    }

    public int canCompleteCircuit(int[] gas, int[] cost) {
        validate(gas, cost);
        long total = 0, tank = 0;
        int start = 0;
        for (int i = 0; i < gas.length; i++) {
            long diff = (long) gas[i] - cost[i];
            total += diff;
            tank += diff;
            if (tank < 0) {
                start = i + 1;
                tank = 0;
            }
        }
        return total >= 0 ? start : -1;
    }

    public int[] allValidStarts(int[] gas, int[] cost) {
        validate(gas, cost);
        int n = gas.length;
        long[] p = new long[n + 1];
        for (int i = 0; i < n; i++) p[i + 1] = p[i] + gas[i] - cost[i];
        long total = p[n];
        if (total < 0) return new int[0];
        long[] sufMin = new long[n + 2];
        sufMin[n + 1] = Long.MAX_VALUE;
        for (int j = n; j >= 0; j--) sufMin[j] = Math.min(p[j], sufMin[j + 1]);
        List<Integer> result = new ArrayList<>();
        long preMin = Long.MAX_VALUE; // min(P[1..s])
        for (int s = 0; s < n; s++) {
            if (s >= 1) preMin = Math.min(preMin, p[s]);
            boolean beforeWrap = sufMin[s + 1] - p[s] >= 0;
            boolean afterWrap = s == 0 || total + preMin - p[s] >= 0;
            if (beforeWrap && afterWrap) result.add(s);
        }
        return result.stream().mapToInt(Integer::intValue).toArray();
    }
}
