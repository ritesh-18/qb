// L1, L2: Bellman-Ford limited to k + 1 rounds; each round reads only the previous round's prices,
//         so one round never chains two flights. O(min(k, n) * E) time, O(n) space.
// L3: one more dimension: best[c][city] = cheapest price using exactly c half-price coupons;
//     each flight is taken at full price (c stays) or with a coupon (c + 1). O(k * C * E).
import java.util.*;

class Solution {
    private static final long INF = Long.MAX_VALUE / 4;

    private static void validate(int n, int[][] flights, int src, int dst, int k) {
        if (n < 1) throw new IllegalArgumentException("n must be a positive integer, got " + n);
        checkCity(src, n);
        checkCity(dst, n);
        if (k < 0) throw new IllegalArgumentException("k must be a non-negative integer, got " + k);
        for (int[] f : flights) {
            checkCity(f[0], n);
            checkCity(f[1], n);
            if (f[2] < 0) throw new IllegalArgumentException("price must be a non-negative integer, got " + f[2]);
        }
    }

    private static void checkCity(int x, int n) {
        if (x < 0 || x >= n) throw new IllegalArgumentException("city " + x + " is out of range [0, " + n + ")");
    }

    public int findCheapestPrice(int n, int[][] flights, int src, int dst, int k) {
        validate(n, flights, src, dst, k);
        long[] prev = new long[n];
        Arrays.fill(prev, INF);
        prev[src] = 0;
        int rounds = Math.min(k + 1, n - 1); // a cheapest route never needs more than n - 1 flights
        for (int r = 0; r < rounds; r++) {
            long[] cur = prev.clone();
            boolean changed = false;
            for (int[] f : flights) {
                if (prev[f[0]] == INF) continue;
                long cand = prev[f[0]] + f[2];
                if (cand < cur[f[1]]) {
                    cur[f[1]] = cand;
                    changed = true;
                }
            }
            prev = cur;
            if (!changed) break; // nothing improved, so later rounds can't either
        }
        return prev[dst] == INF ? -1 : (int) prev[dst];
    }

    public int findCheapestPriceWithCoupons(int n, int[][] flights, int src, int dst, int k, int coupons) {
        validate(n, flights, src, dst, k);
        if (coupons < 0) throw new IllegalArgumentException("coupons must be a non-negative integer, got " + coupons);
        int c2 = Math.min(coupons, k + 1); // can't use more coupons than flights
        long[][] prev = new long[c2 + 1][n];
        for (long[] row : prev) Arrays.fill(row, INF);
        prev[0][src] = 0;
        for (int r = 0; r < k + 1; r++) {
            long[][] cur = new long[c2 + 1][];
            for (int c = 0; c <= c2; c++) cur[c] = prev[c].clone();
            boolean changed = false;
            for (int c = 0; c <= c2; c++) {
                for (int[] f : flights) {
                    long base = prev[c][f[0]];
                    if (base == INF) continue;
                    if (base + f[2] < cur[c][f[1]]) {
                        cur[c][f[1]] = base + f[2];
                        changed = true;
                    }
                    if (c < c2 && base + f[2] / 2 < cur[c + 1][f[1]]) {
                        cur[c + 1][f[1]] = base + f[2] / 2;
                        changed = true;
                    }
                }
            }
            prev = cur;
            if (!changed) break;
        }
        long best = INF;
        for (int c = 0; c <= c2; c++) best = Math.min(best, prev[c][dst]);
        return best == INF ? -1 : (int) best;
    }
}
