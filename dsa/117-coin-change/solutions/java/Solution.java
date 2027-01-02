// L1, L2: bottom-up DP min[a] = 1 + min over coins of min[a - c]: O(amount * coins) time, O(amount) space.
// L3: rebuild a plan by walking the min table (take any coin that keeps the optimum), sorted
//     largest first; count combinations with the coin-outer unbounded-knapsack loop.
import java.util.*;

class Solution {
    private static final int INF = Integer.MAX_VALUE;

    private static int[] validate(int[] coins, int amount) {
        if (amount < 0) throw new IllegalArgumentException("amount must be a non-negative integer");
        for (int c : coins) {
            if (c < 1) throw new IllegalArgumentException("coins must be positive integers");
        }
        return Arrays.stream(coins).distinct().toArray();
    }

    private static int[] minTable(int[] coins, int amount) {
        int[] min = new int[amount + 1];
        Arrays.fill(min, INF);
        min[0] = 0;
        for (int a = 1; a <= amount; a++) {
            for (int c : coins) {
                if (c <= a && min[a - c] != INF) min[a] = Math.min(min[a], min[a - c] + 1);
            }
        }
        return min;
    }

    public int coinChange(int[] coins, int amount) {
        int[] unique = validate(coins, amount);
        int best = minTable(unique, amount)[amount];
        return best == INF ? -1 : best;
    }

    public int[] coinChangePlan(int[] coins, int amount) {
        int[] unique = validate(coins, amount);
        int[] min = minTable(unique, amount);
        if (min[amount] == INF) return null;
        int[] plan = new int[min[amount]];
        int a = amount, k = 0;
        while (a > 0) {
            for (int c : unique) {
                if (c <= a && min[a - c] == min[a] - 1) {
                    plan[k++] = c;
                    a -= c;
                    break;
                }
            }
        }
        Arrays.sort(plan);
        for (int i = 0, j = plan.length - 1; i < j; i++, j--) { int t = plan[i]; plan[i] = plan[j]; plan[j] = t; }
        return plan; // largest coin first
    }

    public int countCombinations(int[] coins, int amount) {
        int[] unique = validate(coins, amount);
        long[] ways = new long[amount + 1];
        ways[0] = 1;
        for (int c : unique) {
            for (int a = c; a <= amount; a++) ways[a] += ways[a - c];
        }
        return (int) ways[amount];
    }
}
