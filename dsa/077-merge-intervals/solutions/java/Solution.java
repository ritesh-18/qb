// L1, L2: sort by start, then sweep and extend the last merged interval: O(n log n) time, O(n) space.
// L3: two-pointer walk over both sorted lists, advancing whichever ends first: O(n + m) time.
import java.util.*;

class Solution {
    public int[][] merge(int[][] intervals) {
        for (int[] iv : intervals) {
            if (iv[0] > iv[1]) throw new IllegalArgumentException("invalid interval [" + iv[0] + ", " + iv[1] + "]");
        }
        int[][] sorted = intervals.clone();
        Arrays.sort(sorted, (x, y) -> Integer.compare(x[0], y[0]));
        List<int[]> out = new ArrayList<>();
        for (int[] iv : sorted) {
            int[] last = out.isEmpty() ? null : out.get(out.size() - 1);
            if (last != null && iv[0] <= last[1]) {
                last[1] = Math.max(last[1], iv[1]);
            } else {
                out.add(new int[] {iv[0], iv[1]}); // a new array, never the caller's
            }
        }
        return out.toArray(new int[0][]);
    }

    public int[][] intervalIntersection(int[][] a, int[][] b) {
        List<int[]> out = new ArrayList<>();
        int i = 0, j = 0;
        while (i < a.length && j < b.length) {
            int lo = Math.max(a[i][0], b[j][0]);
            int hi = Math.min(a[i][1], b[j][1]);
            if (lo <= hi) out.add(new int[] {lo, hi});
            if (a[i][1] < b[j][1]) i++;
            else j++;
        }
        return out.toArray(new int[0][]);
    }
}
