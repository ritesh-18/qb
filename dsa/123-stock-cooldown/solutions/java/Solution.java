// L1: three-state DP (held, just sold, resting) in O(n) time and O(1) space.
// L2: hold[i] / free[i] DP where a buy on day i reads free[i - cooldown - 1] and a sell pays the fee:
//     O(n) time, O(n) space.
// L3: walk the hold/free tables backwards to recover one optimal list of [buyDay, sellDay] trades.
import java.util.*;

class Solution {
    /** {fee, cooldown} with defaults 0 and 1. */
    private static int[] readOptions(TradeOptions opts) {
        int fee = opts == null || opts.fee == null ? 0 : opts.fee;
        int cooldown = opts == null || opts.cooldown == null ? 1 : opts.cooldown;
        if (fee < 0) throw new IllegalArgumentException("fee must be a non-negative number");
        if (cooldown < 0) throw new IllegalArgumentException("cooldown must be a non-negative integer");
        return new int[] {fee, cooldown};
    }

    /** Fills hold[i] (best profit holding a share after day i) and free[i] (best profit not holding). */
    private static void runStates(int[] prices, int fee, int cooldown, long[] hold, long[] free) {
        for (int i = 0; i < prices.length; i++) {
            long p = prices[i];
            long before = i - cooldown - 1 >= 0 ? free[i - cooldown - 1] : 0;
            hold[i] = i == 0 ? -p : Math.max(hold[i - 1], before - p);
            free[i] = i == 0 ? 0 : Math.max(free[i - 1], hold[i - 1] + p - fee);
        }
    }

    public int maxProfitCooldown(int[] prices) {
        long held = Long.MIN_VALUE / 2, sold = 0, rest = 0;
        for (int p : prices) {
            long prevSold = sold;
            sold = held + p;
            held = Math.max(held, rest - p);
            rest = Math.max(rest, prevSold);
        }
        return (int) Math.max(sold, rest);
    }

    public long maxProfitGeneral(int[] prices, TradeOptions opts) {
        int[] o = readOptions(opts);
        int n = prices.length;
        if (n == 0) return 0;
        long[] hold = new long[n], free = new long[n];
        runStates(prices, o[0], o[1], hold, free);
        return free[n - 1];
    }

    public int[][] bestTrades(int[] prices, TradeOptions opts) {
        int[] o = readOptions(opts);
        int cooldown = o[1];
        int n = prices.length;
        if (n == 0) return new int[0][];
        long[] hold = new long[n], free = new long[n];
        runStates(prices, o[0], cooldown, hold, free);
        List<int[]> trades = new ArrayList<>();
        int i = n - 1, sellDay = -1;
        boolean holding = false;
        while (i >= 0) {
            if (!holding) {
                if (i == 0) break;
                if (free[i] == free[i - 1]) {
                    i--;
                } else {
                    sellDay = i; // sold on day i, so we were holding at the end of day i - 1
                    holding = true;
                    i--;
                }
            } else if (i > 0 && hold[i] == hold[i - 1]) {
                i--;
            } else {
                trades.add(new int[] {i, sellDay}); // bought on day i
                holding = false;
                i = i - cooldown - 1;
            }
        }
        Collections.reverse(trades);
        return trades.toArray(new int[0][]);
    }
}
