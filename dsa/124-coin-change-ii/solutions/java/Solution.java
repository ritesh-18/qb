// L1, L2: unbounded-knapsack counting with the coin loop outside (each combination counted once):
//         O(amount * coins) time, O(amount) space; changeMod reduces mod 1e9+7.
// L3: bounded counts with a sliding-window recurrence (add next[x - coin], subtract the term that
//     would use limit + 1 coins): O(amount * coins). Ordered sequences put the amount loop outside.
import java.util.*;

class Solution {
    private static final int MOD = 1_000_000_007;

    private static int[] validate(int amount, int[] coins) {
        if (amount < 0) throw new IllegalArgumentException("amount must be a non-negative integer");
        for (int c : coins) {
            if (c <= 0) throw new IllegalArgumentException("coins must be positive integers");
        }
        return Arrays.stream(coins).distinct().toArray(); // the same coin listed twice is still one type
    }

    public int change(int amount, int[] coins) {
        int[] types = validate(amount, coins);
        long[] ways = new long[amount + 1];
        ways[0] = 1;
        for (int coin : types) {
            for (int x = coin; x <= amount; x++) ways[x] += ways[x - coin];
        }
        return (int) ways[amount];
    }

    public int changeMod(int amount, int[] coins) {
        int[] types = validate(amount, coins);
        int[] ways = new int[amount + 1];
        ways[0] = 1;
        for (int coin : types) {
            for (int x = coin; x <= amount; x++) ways[x] = (ways[x] + ways[x - coin]) % MOD;
        }
        return ways[amount];
    }

    public int changeBounded(int amount, int[] coins, int[] counts) {
        if (coins.length != counts.length) throw new IllegalArgumentException("coins and counts must have the same length");
        if (validate(amount, coins).length != coins.length) throw new IllegalArgumentException("coins must be distinct");
        for (int k : counts) {
            if (k < 0) throw new IllegalArgumentException("counts must be non-negative integers");
        }
        long[] prev = new long[amount + 1], next = new long[amount + 1];
        prev[0] = 1;
        for (int i = 0; i < coins.length; i++) {
            int coin = coins[i];
            long span = (long) (counts[i] + 1) * coin; // using counts[i] + 1 coins is not allowed
            for (int x = 0; x <= amount; x++) {
                long v = prev[x];
                if (x >= coin) v += next[x - coin];
                if (x >= span) v -= prev[(int) (x - span)];
                v %= MOD;
                if (v < 0) v += MOD;
                next[x] = v;
            }
            long[] t = prev; prev = next; next = t;
        }
        return (int) prev[amount];
    }

    public int countOrdered(int amount, int[] coins) {
        int[] types = validate(amount, coins);
        int[] ways = new int[amount + 1];
        ways[0] = 1;
        for (int x = 1; x <= amount; x++) {
            long v = 0;
            for (int coin : types) if (coin <= x) v += ways[x - coin];
            ways[x] = (int) (v % MOD);
        }
        return ways[amount];
    }
}
