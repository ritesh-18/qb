// L1/L2 minEatingSpeed: binary search on the answer (speed in [1, max pile]) for the smallest speed
//   that finishes within h hours, O(n log max).
// L3 minSpeedOnTime: the same search over speeds 1..10^7, comparing in integer hundredths of an hour
//   so the check is exact, O(n log 10^7).
import java.util.*;

class Solution {
    public int minEatingSpeed(int[] piles, long h) {
        if (piles.length == 0) throw new IllegalArgumentException("piles must not be empty");
        if (h < piles.length) throw new IllegalArgumentException("h must be at least piles.length");
        int lo = 1, hi = 0;
        for (int p : piles) hi = Math.max(hi, p);
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (hoursAt(piles, mid) <= h) hi = mid;
            else lo = mid + 1;
        }
        return lo;
    }

    /** Hours needed to eat every pile at speed k. */
    private static long hoursAt(int[] piles, int k) {
        long hours = 0;
        for (int p : piles) hours += (p + (long) k - 1) / k;
        return hours;
    }

    private static final int MAX_SPEED = 10_000_000;

    public int minSpeedOnTime(int[] dist, double hour) {
        long budget = Math.round(hour * 100); // hundredths of an hour
        if (!canArrive(dist, budget, MAX_SPEED)) return -1;
        int lo = 1, hi = MAX_SPEED;
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (canArrive(dist, budget, mid)) hi = mid;
            else lo = mid + 1;
        }
        return lo;
    }

    private static boolean canArrive(int[] dist, long budget, int s) {
        int n = dist.length;
        long whole = 0; // whole hours used by every ride except the last (you wait for the next train)
        for (int i = 0; i < n - 1; i++) {
            whole += (dist[i] + (long) s - 1) / s;
            if (whole * 100 >= budget) return false; // no time left for the last ride
        }
        long left = budget - whole * 100; // hundredths left for the last ride
        // Need last / s <= left / 100, i.e. 100 * last <= left * s.
        return 100L * dist[n - 1] <= left * s;
    }
}
